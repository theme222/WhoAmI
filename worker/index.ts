import {
  buildInspectPayload,
  formatAnsiOutput,
  isCliUserAgent,
} from "../functions/lib/inspectData";

export interface WorkerEnv {
  ASSETS: Fetcher;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
}

const MAX_SPEED_BYTES = 5 * 1024 * 1024;
const DEFAULT_SPEED_BYTES = 2 * 1024 * 1024;
const CHUNK_SIZE = 64 * 1024;

function handleSpeed(url: URL): Response {
  const raw = parseInt(url.searchParams.get("bytes") || "", 10);
  const totalBytes =
    Number.isFinite(raw) && raw > 0 ? Math.min(raw, MAX_SPEED_BYTES) : DEFAULT_SPEED_BYTES;

  const chunk = new Uint8Array(CHUNK_SIZE);
  for (let i = 0; i < CHUNK_SIZE; i++) {
    chunk[i] = (i * 31 + 17) & 0xff;
  }

  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      const remaining = totalBytes - sent;
      if (remaining <= 0) {
        controller.close();
        return;
      }
      const slice = remaining >= CHUNK_SIZE ? chunk : chunk.subarray(0, remaining);
      controller.enqueue(slice);
      sent += slice.byteLength;
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "application/octet-stream",
      "content-length": String(totalBytes),
      "cache-control": "no-store, no-transform",
    },
  });
}

async function handleOAuthExchange(request: Request, env: WorkerEnv): Promise<Response> {
  try {
    const body = (await request.json()) as {
      provider?: string;
      code?: string;
      redirectUri?: string;
    };

    if (body.provider !== "github") {
      return new Response(
        JSON.stringify({ error: "Only stateless GitHub exchange is handled at edge." }),
        { status: 400, headers: { "content-type": "application/json" } }
      );
    }

    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
      return new Response(
        JSON.stringify({
          error: "GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET not configured in Cloudflare secrets.",
        }),
        { status: 503, headers: { "content-type": "application/json" } }
      );
    }

    if (!body.code) {
      return new Response(JSON.stringify({ error: "Missing authorization code" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }

    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code: body.code,
        redirect_uri: body.redirectUri,
      }),
    });

    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenJson.access_token) {
      return new Response(
        JSON.stringify({
          error: tokenJson.error_description || tokenJson.error || "Token exchange failed",
        }),
        { status: 401, headers: { "content-type": "application/json" } }
      );
    }

    const profileRes = await fetch("https://api.github.com/user", {
      headers: {
        authorization: `Bearer ${tokenJson.access_token}`,
        "user-agent": "WhoAmI-Diagnostic-App",
        accept: "application/vnd.github+json",
      },
    });
    const profile = await profileRes.json();

    return new Response(
      JSON.stringify({
        provider: "github",
        scopes: tokenJson.scope ? tokenJson.scope.split(",") : [],
        profile,
      }),
      {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Exchange error" }),
      { status: 500, headers: { "content-type": "application/json" } }
    );
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    // 1. Edge Inspection API
    if (url.pathname === "/api/inspect" && request.method === "GET") {
      if (url.searchParams.get("ping") === "1") {
        return new Response(JSON.stringify({ ok: true, t: Date.now() }), {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      }
      return new Response(JSON.stringify(buildInspectPayload(request)), {
        status: 200,
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    }

    // 2. Speed Test Stream API
    if (url.pathname === "/api/speed" && request.method === "GET") {
      return handleSpeed(url);
    }

    // 3. Stateless GitHub OAuth Exchange
    if (url.pathname === "/api/oauth/exchange" && request.method === "POST") {
      return handleOAuthExchange(request, env);
    }

    // 4. Root CLI / curl / ?format=text|json Readout
    if (url.pathname === "/" || url.pathname === "") {
      const format = (url.searchParams.get("format") || "").toLowerCase();
      const accept = (request.headers.get("accept") || "").toLowerCase();
      const ua = request.headers.get("user-agent");

      if (format === "json") {
        return new Response(JSON.stringify(buildInspectPayload(request), null, 2), {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      }

      const wantsPlain = format === "text" || accept.startsWith("text/plain");
      const isCli = isCliUserAgent(ua);
      if (wantsPlain || isCli) {
        const body = formatAnsiOutput(buildInspectPayload(request), isCli && format !== "text");
        return new Response(body, {
          status: 200,
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      }
    }

    // 5. All normal browser requests -> serve static dist/ assets
    return env.ASSETS.fetch(request);
  },
};

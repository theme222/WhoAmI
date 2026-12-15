interface Env {
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const body = (await context.request.json()) as {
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

    const clientId = context.env.GITHUB_CLIENT_ID;
    const clientSecret = context.env.GITHUB_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return new Response(
        JSON.stringify({
          error: "GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET not configured in Cloudflare Pages secrets.",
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
        client_id: clientId,
        client_secret: clientSecret,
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
        JSON.stringify({ error: tokenJson.error_description || tokenJson.error || "Token exchange failed" }),
        { status: 401, headers: { "content-type": "application/json" } }
      );
    }

    // Fetch profile statelessly and immediately discard token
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
};

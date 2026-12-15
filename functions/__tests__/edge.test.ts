import { describe, expect, it } from "vitest";
import {
  buildInspectPayload,
  formatAnsiOutput,
  isCliUserAgent,
} from "../lib/inspectData";
import { onRequest as middleware } from "../_middleware";
import { onRequestGet as inspectGet } from "../api/inspect";
import { onRequestGet as speedGet } from "../api/speed";
import worker from "../../worker/index";

function makeContext(request: Request, nextBody = "<html>browser</html>") {
  return {
    request,
    next: async () => new Response(nextBody, { headers: { "content-type": "text/html" } }),
    env: {},
    params: {},
    data: {},
    functionPath: "",
    waitUntil: () => {},
    passThroughOnException: () => {},
  } as unknown as Parameters<PagesFunction>[0];
}

describe("Cloudflare Pages Edge Functions", () => {
  it("detects CLI User-Agents accurately", () => {
    expect(isCliUserAgent("curl/8.7.1")).toBe(true);
    expect(isCliUserAgent("Wget/1.21.4")).toBe(true);
    expect(isCliUserAgent("HTTPie/3.2.2")).toBe(true);
    expect(isCliUserAgent("Mozilla/5.0 (X11; Linux x86_64) Chrome/135.0")).toBe(false);
  });

  it("intercepts curl on / and returns ANSI terminal readout", async () => {
    const req = new Request("https://whoami.example/", {
      headers: {
        "user-agent": "curl/8.7.1",
        "cf-connecting-ip": "203.0.113.99",
        "accept-language": "en-US",
      },
    });
    const res = await middleware(makeContext(req));
    const text = await res.text();
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(text).toContain("WhoAmI");
    expect(text).toContain("203.0.113.99");
  });

  it("returns JSON on /?format=json and passes normal browsers through to static dist", async () => {
    const jsonReq = new Request("https://whoami.example/?format=json", {
      headers: { "user-agent": "Mozilla/5.0", "cf-connecting-ip": "198.51.100.5" },
    });
    const jsonRes = await middleware(makeContext(jsonReq));
    const parsed = (await jsonRes.json()) as { ip: string };
    expect(parsed.ip).toBe("198.51.100.5");

    const browserReq = new Request("https://whoami.example/", {
      headers: { "user-agent": "Mozilla/5.0 Chrome/135.0" },
    });
    const htmlRes = await middleware(makeContext(browserReq));
    expect(await htmlRes.text()).toBe("<html>browser</html>");
  });

  it("handles /api/inspect ping and full payload", async () => {
    const pingRes = await inspectGet(makeContext(new Request("https://whoami.example/api/inspect?ping=1")));
    const pingJson = (await pingRes.json()) as { ok: boolean };
    expect(pingJson.ok).toBe(true);

    const payload = buildInspectPayload(
      new Request("https://whoami.example/api/inspect", {
        headers: { "cf-connecting-ip": "1.1.1.1", "user-agent": "test-ua" },
      })
    );
    expect(payload.ip).toBe("1.1.1.1");
    expect(formatAnsiOutput(payload, false)).toContain("1.1.1.1");
  });

  it("caps /api/speed payload to prevent abuse", async () => {
    const res = await speedGet(
      makeContext(new Request("https://whoami.example/api/speed?bytes=999999999"))
    );
    expect(res.headers.get("content-length")).toBe(String(5 * 1024 * 1024));
    const smallRes = await speedGet(
      makeContext(new Request("https://whoami.example/api/speed?bytes=1024"))
    );
    const buf = await smallRes.arrayBuffer();
    expect(buf.byteLength).toBe(1024);
  });

  it("handles curl, /api/inspect, and browser asset fallback via unified Worker entrypoint", async () => {
    const mockEnv = {
      ASSETS: {
        fetch: async () => new Response("<html>static-dist</html>", { headers: { "content-type": "text/html" } }),
      } as unknown as Fetcher,
    };

    const curlRes = await worker.fetch(
      new Request("https://whoami.tongsima.com/", {
        headers: { "user-agent": "curl/8.7.1", "cf-connecting-ip": "203.0.113.7" },
      }),
      mockEnv
    );
    expect(await curlRes.text()).toContain("203.0.113.7");

    const browserRes = await worker.fetch(
      new Request("https://whoami.tongsima.com/", {
        headers: { "user-agent": "Mozilla/5.0 Chrome/135.0" },
      }),
      mockEnv
    );
    expect(await browserRes.text()).toBe("<html>static-dist</html>");

    const apiRes = await worker.fetch(
      new Request("https://whoami.tongsima.com/api/inspect?ping=1"),
      mockEnv
    );
    expect(((await apiRes.json()) as { ok: boolean }).ok).toBe(true);
  });
});

import {
  buildInspectPayload,
  formatAnsiOutput,
  isCliUserAgent,
} from "./lib/inspectData";

export const onRequest: PagesFunction = async (context) => {
  const { request, next } = context;
  const url = new URL(request.url);

  // Only intercept root endpoint "/" for CLI or explicit ?format=text|json
  if (url.pathname === "/" || url.pathname === "") {
    const format = (url.searchParams.get("format") || "").toLowerCase();
    const accept = (request.headers.get("accept") || "").toLowerCase();
    const ua = request.headers.get("user-agent");

    if (format === "json") {
      const payload = buildInspectPayload(request);
      return new Response(JSON.stringify(payload, null, 2), {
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
      const payload = buildInspectPayload(request);
      // Use ANSI colors for real CLI clients, plain text for browser ?format=text
      const body = formatAnsiOutput(payload, isCli && format !== "text");
      return new Response(body, {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "no-store",
        },
      });
    }
  }

  return next();
};

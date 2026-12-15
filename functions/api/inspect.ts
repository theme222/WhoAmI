import { buildInspectPayload } from "../lib/inspectData";

export const onRequestGet: PagesFunction = async (context) => {
  const url = new URL(context.request.url);

  if (url.searchParams.get("ping") === "1") {
    return new Response(JSON.stringify({ ok: true, t: Date.now() }), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  }

  const payload = buildInspectPayload(context.request);
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
};

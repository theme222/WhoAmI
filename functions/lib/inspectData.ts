export interface EdgeInspectPayload {
  source: "cloudflare-edge";
  timestamp: string;
  ip: string;
  geo: {
    country: string | null;
    region: string | null;
    city: string | null;
    postalCode: string | null;
    timezone: string | null;
    latitude: string | null;
    longitude: string | null;
    colo: string | null;
  };
  network: {
    asn: number | null;
    asOrganization: string | null;
    httpProtocol: string | null;
    tlsVersion: string | null;
    tlsCipher: string | null;
  };
  headers: Record<string, string>;
  clientHintHeaders: Record<string, string>;
}

const CLI_UA_REGEX =
  /^(curl|wget|httpie|fetch|lynx|w3m|links|libwww|lwp-|python-requests|python-urllib|go-http-client|powershell|xh\/|aria2)/i;

export function isCliUserAgent(ua: string | null): boolean {
  if (!ua) return false;
  return CLI_UA_REGEX.test(ua.trim());
}

export function buildInspectPayload(request: Request): EdgeInspectPayload {
  const cf = (request as unknown as { cf?: Record<string, unknown> }).cf || {};
  const headers: Record<string, string> = {};
  const clientHintHeaders: Record<string, string> = {};

  request.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    // Skip internal Cloudflare proxy headers that don't reflect the client
    if (lower.startsWith("cf-") && lower !== "cf-connecting-ip" && lower !== "cf-ipcountry") {
      return;
    }
    if (lower === "x-real-ip" || lower === "x-forwarded-proto") {
      return;
    }
    headers[key] = value;
    if (lower.startsWith("sec-ch-") || lower.startsWith("sec-fetch-")) {
      clientHintHeaders[key] = value;
    }
  });

  const ip =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";

  return {
    source: "cloudflare-edge",
    timestamp: new Date().toISOString(),
    ip,
    geo: {
      country: typeof cf.country === "string" ? cf.country : request.headers.get("cf-ipcountry"),
      region: typeof cf.region === "string" ? cf.region : null,
      city: typeof cf.city === "string" ? cf.city : null,
      postalCode: typeof cf.postalCode === "string" ? cf.postalCode : null,
      timezone: typeof cf.timezone === "string" ? cf.timezone : null,
      latitude: cf.latitude != null ? String(cf.latitude) : null,
      longitude: cf.longitude != null ? String(cf.longitude) : null,
      colo: typeof cf.colo === "string" ? cf.colo : null,
    },
    network: {
      asn: typeof cf.asn === "number" ? cf.asn : null,
      asOrganization: typeof cf.asOrganization === "string" ? cf.asOrganization : null,
      httpProtocol: typeof cf.httpProtocol === "string" ? cf.httpProtocol : null,
      tlsVersion: typeof cf.tlsVersion === "string" ? cf.tlsVersion : null,
      tlsCipher: typeof cf.tlsCipher === "string" ? cf.tlsCipher : null,
    },
    headers,
    clientHintHeaders,
  };
}

export function formatAnsiOutput(data: EdgeInspectPayload, useAnsi: boolean): string {
  const c = (code: string, text: string) =>
    useAnsi ? `\x1b[${code}m${text}\x1b[0m` : text;

  const loc = [data.geo.city, data.geo.region, data.geo.country].filter(Boolean).join(", ") || "Unknown";
  const asnStr = data.network.asn
    ? `AS${data.network.asn}${data.network.asOrganization ? ` · ${data.network.asOrganization}` : ""}`
    : "Unknown";
  const tlsStr = [data.network.httpProtocol, data.network.tlsVersion, data.network.tlsCipher]
    .filter(Boolean)
    .join(" · ") || "Unknown";

  const lines: string[] = [
    "",
    `  ${c("1;37", "WhoAmI")}${c("1;33", "?")}  ${c("90", "— L0 Edge HTTP Readout")}`,
    `  ${c("90", "──────────────────────────────────────────────")}`,
    `  ${c("1;36", "IP Address   ")} ${data.ip}`,
    `  ${c("1;36", "Location     ")} ${loc}${data.geo.colo ? ` (Edge: ${data.geo.colo})` : ""}`,
    `  ${c("1;36", "Timezone     ")} ${data.geo.timezone || "Unknown"}`,
    `  ${c("1;36", "ASN / ISP    ")} ${asnStr}`,
    `  ${c("1;36", "Transport    ")} ${tlsStr}`,
    `  ${c("1;36", "Timestamp    ")} ${data.timestamp}`,
    "",
    `  ${c("1;33", "Request Headers")}`,
    `  ${c("90", "──────────────────────────────────────────────")}`,
  ];

  const headerKeys = Object.keys(data.headers).sort();
  for (let i = 0; i < headerKeys.length; i++) {
    const k = headerKeys[i];
    lines.push(`  ${c("34", k.padEnd(22))} ${data.headers[k]}`);
  }

  lines.push("");
  lines.push(`  ${c("90", "Tip: add ?format=json for machine-readable output")}`);
  lines.push("");
  return lines.join("\n");
}

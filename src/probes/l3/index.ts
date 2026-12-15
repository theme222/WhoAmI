import { safeTry } from "@/core/runner";
import { UnsupportedError, type ProbeContext, type ProbeDefinition } from "@/core/types";

interface NormalizedEdgeData {
  source: "cloudflare-edge" | "public-fallback";
  ip: string;
  country: string | null;
  region: string | null;
  city: string | null;
  timezone: string | null;
  colo: string | null;
  asn: string | null;
  isp: string | null;
  httpProtocol: string | null;
  tlsVersion: string | null;
  tlsCipher: string | null;
  headers: Record<string, string>;
  clientHintHeaders: Record<string, string>;
}

function fetchEdgeInspect(ctx: ProbeContext): Promise<NormalizedEdgeData> {
  const cached = ctx.sharedCache.get("l3:inspect") as Promise<NormalizedEdgeData> | undefined;
  if (cached) return cached;

  const promise = (async (): Promise<NormalizedEdgeData> => {
    // 1. Try our own Cloudflare Pages Function first
    try {
      ctx.trackNetworkRequest(1);
      const res = await fetch("/api/inspect", { cache: "no-store" });
      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.indexOf("application/json") > -1) {
        const d = (await res.json()) as {
          ip: string;
          geo: Record<string, string | null>;
          network: {
            asn: number | null;
            asOrganization: string | null;
            httpProtocol: string | null;
            tlsVersion: string | null;
            tlsCipher: string | null;
          };
          headers: Record<string, string>;
          clientHintHeaders: Record<string, string>;
        };
        return {
          source: "cloudflare-edge",
          ip: d.ip || "Unknown",
          country: d.geo?.country || null,
          region: d.geo?.region || null,
          city: d.geo?.city || null,
          timezone: d.geo?.timezone || null,
          colo: d.geo?.colo || null,
          asn: d.network?.asn ? `AS${d.network.asn}` : null,
          isp: d.network?.asOrganization || null,
          httpProtocol: d.network?.httpProtocol || null,
          tlsVersion: d.network?.tlsVersion || null,
          tlsCipher: d.network?.tlsCipher || null,
          headers: d.headers || {},
          clientHintHeaders: d.clientHintHeaders || {},
        };
      }
    } catch {
      // Static-only environment (e.g. local vite dev / plain static host) -> fall through
    }

    // 2. Graceful public CORS fallback (ipwho.is)
    ctx.trackNetworkRequest(1);
    const fallbackRes = await fetch("https://ipwho.is/", { cache: "no-store" });
    if (!fallbackRes.ok) {
      throw new Error(`Fallback lookup failed (HTTP ${fallbackRes.status})`);
    }
    const fb = (await fallbackRes.json()) as {
      ip?: string;
      country_code?: string;
      region?: string;
      city?: string;
      timezone?: { id?: string };
      connection?: { asn?: number; isp?: string; org?: string };
    };
    return {
      source: "public-fallback",
      ip: fb.ip || "Unknown",
      country: fb.country_code || null,
      region: fb.region || null,
      city: fb.city || null,
      timezone: fb.timezone?.id || null,
      colo: null,
      asn: fb.connection?.asn ? `AS${fb.connection.asn}` : null,
      isp: fb.connection?.isp || fb.connection?.org || null,
      httpProtocol: null,
      tlsVersion: null,
      tlsCipher: null,
      headers: {},
      clientHintHeaders: {},
    };
  })();

  ctx.sharedCache.set("l3:inspect", promise);
  return promise;
}

async function gatherWebRtcCandidates(): Promise<{
  mdns: string[];
  localIps: string[];
  publicIps: string[];
}> {
  const RTCPC =
    (window as unknown as { RTCPeerConnection?: typeof RTCPeerConnection }).RTCPeerConnection ||
    (window as unknown as { webkitRTCPeerConnection?: typeof RTCPeerConnection })
      .webkitRTCPeerConnection;

  if (!RTCPC) throw new UnsupportedError("WebRTC (RTCPeerConnection) unavailable or disabled");

  return new Promise((resolve) => {
    const mdns = new Set<string>();
    const localIps = new Set<string>();
    const publicIps = new Set<string>();
    let done = false;

    const pc = new RTCPC({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });

    const finish = () => {
      if (done) return;
      done = true;
      try {
        pc.close();
      } catch {
        // ignore
      }
      resolve({
        mdns: Array.from(mdns),
        localIps: Array.from(localIps),
        publicIps: Array.from(publicIps),
      });
    };

    const timer = setTimeout(finish, 3200);

    pc.onicecandidate = (evt) => {
      if (!evt.candidate) {
        clearTimeout(timer);
        finish();
        return;
      }
      const cand = evt.candidate.candidate || "";
      const mdnsMatch = cand.match(/([a-f0-9-]+\.local)/i);
      if (mdnsMatch) mdns.add(mdnsMatch[1]);

      const ipv4Match = cand.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
      if (ipv4Match) {
        const ip = ipv4Match[1];
        if (
          ip.startsWith("10.") ||
          ip.startsWith("192.168.") ||
          /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
          ip.startsWith("127.")
        ) {
          localIps.add(ip);
        } else if (ip !== "0.0.0.0") {
          publicIps.add(ip);
        }
      }
    };

    try {
      pc.createDataChannel("whoami-ice");
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => {
          clearTimeout(timer);
          finish();
        });
    } catch {
      clearTimeout(timer);
      finish();
    }
  });
}

export const l3NetworkProbes: ProbeDefinition[] = [
  {
    id: "l3-ip-geo",
    name: "Public IP, Geo & ISP / ASN",
    layer: "l3",
    category: "Edge Request Inspection",
    tags: ["ip", "ipv4", "ipv6", "geo", "location", "asn", "isp", "cloudflare"],
    summary: "Public IP address, approximate city/country, and ISP/ASN observed over the wire.",
    explanation:
      "Calls /api/inspect on Cloudflare Pages Edge (or automatically falls back to ipwho.is in static-only dev mode) to show the exact public IP and network owner external servers see.",
    standard: "standard",
    updateMode: "manual",
    code: `const res = await fetch("/api/inspect", { cache: "no-store" });
const { ip, geo, network } = await res.json();`,
    detect: async (ctx) => {
      const data = await fetchEdgeInspect(ctx);
      const loc = [data.city, data.region, data.country].filter(Boolean).join(", ") || "Unknown";
      const net = [data.asn, data.isp].filter(Boolean).join(" · ") || "Unknown ISP";
      return {
        display: `${data.ip} · ${loc} · ${net}`,
        raw: data,
        details: {
          "Public IP": data.ip,
          Location: loc,
          "IP Timezone": data.timezone || "Unknown",
          "ASN": data.asn || "Unknown",
          "ISP / Org": data.isp || "Unknown",
          "Edge PoP (Colo)": data.colo || "N/A (static fallback)",
          "Source": data.source,
        },
      };
    },
  },
  {
    id: "l3-http-tls",
    name: "HTTP Protocol & TLS Handshake",
    layer: "l3",
    category: "Edge Request Inspection",
    tags: ["http2", "http3", "quic", "tls", "ssl", "cipher", "cloudflare"],
    summary: "Negotiated HTTP version (HTTP/1.1, 2, 3) and TLS cipher suite seen at the edge.",
    explanation:
      "Cloudflare's edge exposes the exact transport protocol and TLS cipher your client negotiated—handy for debugging old OS TLS stacks (like Win7/IE11), proxies, or QUIC/HTTP3 support.",
    standard: "standard",
    updateMode: "manual",
    code: `// Cloudflare Pages Function (functions/api/inspect.ts):
const { httpProtocol, tlsVersion, tlsCipher } = request.cf;`,
    detect: async (ctx) => {
      const data = await fetchEdgeInspect(ctx);
      if (data.source !== "cloudflare-edge" || !data.httpProtocol) {
        throw new UnsupportedError(
          "Requires Cloudflare Pages Edge deployment (unavailable on local/static fallback)"
        );
      }
      return {
        display: `${data.httpProtocol} · ${data.tlsVersion || "TLS ?"} · ${data.tlsCipher || "?"}`,
        details: {
          "HTTP Protocol": data.httpProtocol,
          "TLS Version": data.tlsVersion || "Unknown",
          "TLS Cipher Suite": data.tlsCipher || "Unknown",
        },
      };
    },
  },
  {
    id: "l3-http-headers",
    name: "Raw HTTP Request Headers",
    layer: "l3",
    category: "Edge Request Inspection",
    tags: ["headers", "accept", "accept-language", "sec-ch-ua", "sec-fetch", "http"],
    summary: "All HTTP headers your browser actually transmitted to the server.",
    explanation:
      "Shows the real HTTP headers received by /api/inspect, including User-Agent, Accept-Encoding (gzip/br/zstd), Accept-Language, Sec-CH-UA client hints, and Sec-Fetch metadata.",
    standard: "standard",
    updateMode: "manual",
    code: `// Echoed by functions/api/inspect.ts:
const { headers, clientHintHeaders } = await fetch("/api/inspect").then(r => r.json());`,
    detect: async (ctx) => {
      const data = await fetchEdgeInspect(ctx);
      const keys = Object.keys(data.headers);
      if (data.source !== "cloudflare-edge" || keys.length === 0) {
        throw new UnsupportedError(
          "Requires Cloudflare Pages Edge deployment (unavailable on local/static fallback)"
        );
      }
      const chCount = Object.keys(data.clientHintHeaders).length;
      const details: Record<string, string> = {};
      keys.sort().forEach((k) => {
        details[k] = data.headers[k];
      });
      return {
        display: `${keys.length} headers received (${chCount} Sec-CH/Fetch headers)`,
        details,
      };
    },
  },
  {
    id: "l3-dual-stack",
    name: "Dual-Stack IPv4 / IPv6 Check",
    layer: "l3",
    category: "Connectivity & Leaks",
    tags: ["ipv4", "ipv6", "dual-stack", "network", "connectivity"],
    summary: "Independently probes IPv4 and IPv6 outbound reachability.",
    explanation:
      "Calls dedicated IPv4-only (api.ipify.org) and IPv6-capable (api64.ipify.org) endpoints to verify whether your network supports IPv4, IPv6, or full Dual-Stack.",
    standard: "standard",
    updateMode: "manual",
    code: `const v4 = await fetch("https://api.ipify.org?format=json").then(r => r.json());
const v6 = await fetch("https://api6.ipify.org?format=json").then(r => r.json());`,
    detect: async (ctx) => {
      ctx.trackNetworkRequest(2);
      const [v4Res, v6Res] = await Promise.allSettled([
        fetch("https://api.ipify.org?format=json", { cache: "no-store" }).then((r) => r.json()),
        fetch("https://api6.ipify.org?format=json", { cache: "no-store" }).then((r) => r.json()),
      ]);
      const ipv4 = v4Res.status === "fulfilled" ? (v4Res.value as { ip?: string }).ip || null : null;
      const ipv6 = v6Res.status === "fulfilled" ? (v6Res.value as { ip?: string }).ip || null : null;
      const stack =
        ipv4 && ipv6
          ? "Dual-Stack (IPv4 + IPv6)"
          : ipv6
            ? "IPv6 Only"
            : ipv4
              ? "IPv4 Only"
              : "Blocked / Offline";
      return {
        display: `${stack}${ipv4 ? ` · ${ipv4}` : ""}`,
        details: {
          "Stack Mode": stack,
          "IPv4 Address": ipv4 || "Unavailable / Blocked",
          "IPv6 Address": ipv6 || "Unavailable / Not routed",
        },
      };
    },
  },
  {
    id: "l3-latency",
    name: "Edge Latency (RTT & Jitter)",
    layer: "l3",
    category: "Connectivity & Leaks",
    tags: ["ping", "latency", "rtt", "jitter", "network", "speed"],
    summary: "Measures 4 tiny round-trip pings to compute min/avg/max RTT and jitter.",
    explanation:
      "Fires 4 sequential minimal requests to /api/inspect?ping=1 (or current origin fallback) and calculates median/average round-trip latency and jitter in milliseconds.",
    standard: "standard",
    updateMode: "manual",
    code: `const t0 = performance.now();
await fetch("/api/inspect?ping=1", { cache: "no-store" });
const rttMs = performance.now() - t0;`,
    detect: async (ctx) => {
      const samples: number[] = [];
      for (let i = 0; i < 4; i++) {
        ctx.trackNetworkRequest(1);
        const t0 = safeTry(() => performance.now(), Date.now());
        try {
          await fetch(`/api/inspect?ping=1&n=${i}&t=${Date.now()}`, { cache: "no-store" });
        } catch {
          await fetch(`/?ping=${i}&t=${Date.now()}`, { cache: "no-store" });
        }
        const dt = Math.max(1, (safeTry(() => performance.now(), Date.now())) - t0);
        samples.push(Math.round(dt));
      }
      const min = Math.min(...samples);
      const max = Math.max(...samples);
      const avg = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
      let jitterSum = 0;
      for (let i = 1; i < samples.length; i++) {
        jitterSum += Math.abs(samples[i] - samples[i - 1]);
      }
      const jitter = Math.round(jitterSum / Math.max(1, samples.length - 1));
      return {
        display: `Avg ${avg} ms · Min ${min} ms · Jitter ±${jitter} ms`,
        details: {
          "Average RTT": `${avg} ms`,
          "Min / Max RTT": `${min} ms / ${max} ms`,
          "Jitter": `±${jitter} ms`,
          "Samples": samples.map((s) => `${s}ms`).join(", "),
        },
      };
    },
  },
  {
    id: "l3-speed-test",
    name: "Download Speed Test (2 MB)",
    layer: "l3",
    category: "Connectivity & Leaks",
    tags: ["speed", "bandwidth", "throughput", "mbps", "download", "opt-in"],
    summary: "Opt-in 2 MB download stream from Cloudflare Edge to estimate throughput (Mbps).",
    explanation:
      "Never runs automatically so it doesn't waste mobile data. Clicking 'Run Speed Test' streams a 2 MB non-cached payload from /api/speed and computes TTFB and download speed in Mbps.",
    standard: "standard",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Run Speed Test",
    timeoutMs: 20000,
    code: `const t0 = performance.now();
const res = await fetch("/api/speed?bytes=2097152", { cache: "no-store" });
const ttfb = performance.now() - t0;
const buf = await res.arrayBuffer();
const sec = (performance.now() - t0) / 1000;
const mbps = (buf.byteLength * 8) / (sec * 1e6);`,
    detect: async (ctx) => {
      ctx.trackNetworkRequest(1);
      const bytes = 2 * 1024 * 1024;
      const t0 = safeTry(() => performance.now(), Date.now());
      const res = await fetch(`/api/speed?bytes=${bytes}&t=${Date.now()}`, {
        cache: "no-store",
      });
      const ct = res.headers.get("content-type") || "";
      if (!res.ok || ct.indexOf("application/octet-stream") === -1) {
        throw new UnsupportedError(
          "Speed endpoint (/api/speed) requires Cloudflare Pages Functions"
        );
      }
      const ttfb = Math.round((safeTry(() => performance.now(), Date.now())) - t0);
      const buf = await res.arrayBuffer();
      const totalMs = Math.max(1, (safeTry(() => performance.now(), Date.now())) - t0);
      const mbps = (buf.byteLength * 8) / ((totalMs / 1000) * 1_000_000);
      return {
        display: `${mbps.toFixed(1)} Mbps · TTFB ${ttfb} ms (${(buf.byteLength / 1048576).toFixed(1)} MB)`,
        details: {
          "Download Speed": `${mbps.toFixed(2)} Mbps`,
          "Time to First Byte (TTFB)": `${ttfb} ms`,
          "Payload Size": `${(buf.byteLength / 1048576).toFixed(2)} MB`,
          "Total Duration": `${Math.round(totalMs)} ms`,
        },
      };
    },
  },
  {
    id: "l3-webrtc-leak",
    name: "WebRTC ICE / LAN & STUN Leak",
    layer: "l3",
    category: "Connectivity & Leaks",
    tags: ["webrtc", "stun", "lan", "mdns", "vpn", "leak", "local ip"],
    summary: "Checks whether WebRTC leaks private LAN IPs or reflexive public IPs via STUN.",
    explanation:
      "Creates a temporary RTCPeerConnection against a STUN server to see if the browser masks your LAN IP with an mDNS (.local) UUID or leaks raw 192.168.x.x / public VPN-bypass IPs. (Full LAN scanning of adjacent devices is blocked by browser CORS/PNA security.)",
    privacyNote:
      "Misconfigured VPNs can leak your real ISP IP through WebRTC STUN candidates even when HTTP traffic is tunneled.",
    standard: "standard",
    updateMode: "manual",
    code: `const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
pc.createDataChannel("test");
pc.onicecandidate = (e) => console.log(e.candidate?.candidate);`,
    detect: async (ctx) => {
      ctx.trackNetworkRequest(1);
      const res = await gatherWebRtcCandidates();
      const hasRawLan = res.localIps.length > 0;
      const summary = hasRawLan
        ? `Raw LAN IP exposed: ${res.localIps.join(", ")}`
        : res.publicIps.length
          ? `mDNS masked · STUN IP: ${res.publicIps.join(", ")}`
          : res.mdns.length
            ? `Protected (mDNS only: ${res.mdns[0]})`
            : "No ICE candidates exposed (WebRTC restricted)";
      return {
        display: summary,
        flagged: hasRawLan,
        raw: res,
        details: {
          "Private LAN IPs": res.localIps.length ? res.localIps.join(", ") : "Masked / None",
          "mDNS Hostnames": res.mdns.length ? res.mdns.join(", ") : "None",
          "STUN Reflexive Public IPs": res.publicIps.length ? res.publicIps.join(", ") : "None",
          "Adjacent LAN Device Scan": "Blocked by browser CORS & Private Network Access (PNA)",
        },
      };
    },
  },
  {
    id: "l3-vpn-consistency",
    name: "Cross-Layer VPN / Timezone Consistency",
    layer: "l3",
    category: "Cross-Layer Consistency",
    tags: ["vpn", "proxy", "spoof", "timezone", "mismatch", "consistency"],
    summary: "Cross-references Layer 1 client timezone & WebRTC IP against Layer 3 IP geolocation.",
    explanation:
      "Anti-fraud systems compare your browser's OS timezone (Layer 1) against the geographic timezone of your public IP (Layer 3). A mismatch strongly signals a VPN, Tor exit node, or spoofed timezone.",
    privacyNote:
      "Even with a VPN active, your OS timezone and Accept-Language can still reveal your physical region.",
    standard: "standard",
    updateMode: "manual",
    code: `const clientTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const mismatch = clientTz !== edgeInspect.geo.timezone;`,
    detect: async (ctx) => {
      const data = await fetchEdgeInspect(ctx);
      const clientTz = safeTry(
        () => Intl.DateTimeFormat().resolvedOptions().timeZone,
        "Unknown"
      );
      const ipTz = data.timezone || "Unknown";
      const tzMismatch =
        clientTz !== "Unknown" && ipTz !== "Unknown" && clientTz !== ipTz;

      const webrtcState = ctx.getResult("l3-webrtc-leak");
      const webrtcIps =
        (webrtcState?.value?.raw as { publicIps?: string[] } | undefined)?.publicIps || [];
      const ipMismatch =
        webrtcIps.length > 0 &&
        data.ip !== "Unknown" &&
        !webrtcIps.includes(data.ip);

      const flagged = tzMismatch || ipMismatch;
      const verdict = tzMismatch
        ? `Mismatch: JS ${clientTz} ≠ IP ${ipTz}`
        : ipMismatch
          ? `WebRTC IP (${webrtcIps[0]}) ≠ HTTP IP (${data.ip})`
          : `Consistent (${clientTz})`;

      return {
        display: verdict,
        flagged,
        details: {
          "Layer 1 JS Timezone": clientTz,
          "Layer 3 IP Geo Timezone": ipTz,
          "Timezone Match": tzMismatch ? "Mismatch (VPN / Proxy / Spoofed)" : "Match",
          "HTTP Public IP": data.ip,
          "WebRTC Public IP Match":
            webrtcIps.length === 0
              ? "Not exposed"
              : ipMismatch
                ? `Mismatch (${webrtcIps.join(", ")})`
                : "Matches HTTP IP",
        },
      };
    },
  },
];

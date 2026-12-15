import { fnv1aHash, safeTry } from "@/core/runner";
import { getVisitMeta } from "@/core/storage";
import { UnsupportedError, type ProbeDefinition, type ProbeValue } from "@/core/types";

interface NetworkInformation extends EventTarget {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  type?: string;
}

function readOnlineAndConnection(): ProbeValue {
  const online = safeTry(() => navigator.onLine, true);
  const conn = safeTry(
    () => (navigator as unknown as { connection?: NetworkInformation }).connection,
    undefined
  );
  const base = online ? "Online" : "Offline";
  if (!conn) {
    return {
      display: `${base} · NetworkInfo API unsupported`,
      details: {
        "navigator.onLine": String(online),
        "Network Information API": "Unsupported (Chromium-only)",
      },
    };
  }
  return {
    display: `${base} · ${conn.effectiveType || "?"} · ${conn.downlink ?? "?"} Mbps · RTT ${conn.rtt ?? "?"}ms`,
    details: {
      "navigator.onLine": String(online),
      "Effective Type": conn.effectiveType || "Unknown",
      "Connection Type": conn.type || "Unknown",
      "Downlink Estimate": conn.downlink !== undefined ? `${conn.downlink} Mbps` : "Unknown",
      "RTT Estimate": conn.rtt !== undefined ? `${conn.rtt} ms` : "Unknown",
      "Data Saver (saveData)": String(!!conn.saveData),
    },
  };
}

function readVisibility(): ProbeValue {
  const vis = safeTry(() => document.visibilityState, "visible");
  const focus = safeTry(() => document.hasFocus(), true);
  return {
    display: `${vis} · ${focus ? "Focused" : "Unfocused"}`,
    details: {
      "document.visibilityState": vis,
      "document.hasFocus()": String(focus),
    },
  };
}

export const l1StorageAndRuntimeProbes: ProbeDefinition[] = [
  {
    id: "l1-storage-persistence",
    name: "Web Storage & Persistence",
    layer: "l1",
    category: "Storage & Security",
    tags: ["localStorage", "sessionStorage", "cookies", "indexeddb", "incognito", "sandbox", "iframe"],
    summary: "Tests localStorage, sessionStorage, cookies, and cross-reload persistence.",
    explanation:
      "Performs live read/write checks on localStorage, sessionStorage, and cookies, and tracks a benign visit counter in localStorage so you can verify whether your browser persists storage across restarts or wipes it (Incognito, Tor, Safari ITP).",
    standard: "standard",
    updateMode: "static",
    code: `localStorage.setItem("__test", "1");
localStorage.removeItem("__test");
document.cookie = "__whoami_t=1; SameSite=Lax";`,
    detect: () => {
      let ls = "Blocked";
      try {
        window.localStorage.setItem("__whoami_rw", "1");
        window.localStorage.removeItem("__whoami_rw");
        ls = "R/W OK";
      } catch (e) {
        ls = `Blocked (${e instanceof Error ? e.name : "Error"})`;
      }

      let ss = "Blocked";
      try {
        window.sessionStorage.setItem("__whoami_rw", "1");
        window.sessionStorage.removeItem("__whoami_rw");
        ss = "R/W OK";
      } catch (e) {
        ss = `Blocked (${e instanceof Error ? e.name : "Error"})`;
      }

      let cookieRW = "Blocked";
      try {
        document.cookie = "__whoami_c=1; SameSite=Lax; path=/";
        if (document.cookie.indexOf("__whoami_c=1") > -1) {
          cookieRW = "R/W OK";
          document.cookie = "__whoami_c=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
        }
      } catch {
        cookieRW = "Blocked";
      }

      const meta = getVisitMeta();
      const totalVisits = meta?.visitCount ?? 1;
      const tabReloads = meta?.tabReloadCount ?? 1;
      const visitText = meta
        ? `Browser visits: ${totalVisits} · Tab reloads: ${tabReloads}`
        : "Not persisted";

      return {
        display: `${visitText} · LS: ${ls} · SS: ${ss}`,
        details: {
          "Browser Visits (localStorage)": `${totalVisits} (${meta?.persistedAcrossLoads ? "Persisted across loads" : "First visit in this profile"})`,
          "Tab Reloads (sessionStorage)": `${tabReloads} (survives F5, resets on new tab)`,
          "First Visit (this browser)": meta?.firstVisitAt || "N/A",
          "Tab Opened At": meta?.tabStartedAt || "N/A",
          localStorage: ls,
          sessionStorage: ss,
          "Cookies R/W": cookieRW,
          IndexedDB: typeof indexedDB !== "undefined" ? "Available" : "Unavailable",
          "Cache API": typeof caches !== "undefined" ? "Available" : "Unavailable",
        },
      };
    },
  },
  {
    id: "l1-storage-quota",
    name: "Storage Quota & OPFS",
    layer: "l1",
    category: "Storage & Security",
    tags: ["quota", "storage", "opfs", "disk", "incognito", "estimate"],
    summary: "Estimated browser origin storage quota, usage, and OPFS availability.",
    explanation:
      "navigator.storage.estimate() returns this origin's available storage quota. Abnormally small quotas (e.g. a few hundred MB instead of many GB) are a well-known heuristic for Private/Incognito windows.",
    privacyNote:
      "Storage quota size is derived from available disk space and differs sharply between normal and private browsing modes.",
    standard: "standard",
    updateMode: "static",
    code: `const { quota, usage } = await navigator.storage.estimate();
const hasOPFS = typeof navigator.storage?.getDirectory === "function";`,
    detect: async () => {
      if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
        throw new UnsupportedError("StorageManager API unsupported");
      }
      const est = await navigator.storage.estimate();
      const quotaMB = est.quota ? (est.quota / (1024 * 1024)).toFixed(0) : "?";
      const usageKB = est.usage ? (est.usage / 1024).toFixed(1) : "0";
      const opfs = typeof navigator.storage.getDirectory === "function";
      const persisted = navigator.storage.persisted
        ? await navigator.storage.persisted().catch(() => false)
        : false;
      return {
        display: `${quotaMB} MB quota · ${usageKB} KB used · OPFS: ${opfs ? "Yes" : "No"}`,
        details: {
          "Origin Quota": `${quotaMB} MB`,
          "Origin Usage": `${usageKB} KB`,
          "Persistent Storage": persisted ? "Granted" : "Best-effort",
          "OPFS (getDirectory)": opfs ? "Supported" : "Unsupported",
        },
      };
    },
  },
  {
    id: "l1-security-context",
    name: "Security, Isolation & Embed Context",
    layer: "l1",
    category: "Storage & Security",
    tags: ["https", "isSecureContext", "crossOriginIsolated", "iframe", "sandbox", "embed"],
    summary: "HTTPS secure context, Cross-Origin Isolation, and iframe embedding check.",
    explanation:
      "Modern Web APIs (WebCrypto, WebGPU, WebHID, Clipboard, Geolocation) require a Secure Context (HTTPS or localhost). crossOriginIsolated controls SharedArrayBuffer/high-res timers, and window.self !== window.top detects iframes (like Claude Artifacts).",
    standard: "standard",
    updateMode: "static",
    code: `window.isSecureContext;
window.crossOriginIsolated;
window.self !== window.top; // true if embedded in an iframe`,
    detect: () => {
      const secure = safeTry(() => !!window.isSecureContext, false);
      const coi = safeTry(() => !!(window as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated, false);
      const embedded = safeTry(() => window.self !== window.top, true);
      const proto = safeTry(() => window.location.protocol, "unknown");
      return {
        display: `${secure ? "Secure" : "Insecure"} (${proto}) · ${embedded ? "Embedded iframe" : "Top-level"}`,
        details: {
          "isSecureContext": String(secure),
          "crossOriginIsolated": String(coi),
          "Embedded in iframe": embedded ? "Yes" : "No",
          "Origin": safeTry(() => window.location.origin, "opaque"),
          "Protocol": proto,
        },
      };
    },
  },
  {
    id: "l1-visibility-focus",
    name: "Document Visibility & Focus",
    layer: "l1",
    category: "Storage & Security",
    tags: ["visibility", "focus", "tab", "blur", "live"],
    summary: "Live tab visibility and active window focus state.",
    explanation:
      "Websites can tell the exact instant you switch away from a tab (visibilitychange) or click another window (blur/focus). WhoAmI? uses this hook to pause background polling.",
    standard: "standard",
    updateMode: "hook",
    code: `document.addEventListener("visibilitychange", () => {
  console.log(document.visibilityState, document.hasFocus());
});`,
    detect: () => readVisibility(),
    subscribe: (emit) => {
      const update = () => emit(readVisibility());
      document.addEventListener("visibilitychange", update);
      window.addEventListener("focus", update);
      window.addEventListener("blur", update);
      return () => {
        document.removeEventListener("visibilitychange", update);
        window.removeEventListener("focus", update);
        window.removeEventListener("blur", update);
      };
    },
  },
  {
    id: "l1-privacy-signals",
    name: "Privacy Signals (DNT & GPC)",
    layer: "l1",
    category: "Privacy & Local Connection",
    tags: ["dnt", "doNotTrack", "gpc", "globalPrivacyControl", "privacy"],
    summary: "Do Not Track and Global Privacy Control opt-out signals exposed to JS.",
    explanation:
      "Do Not Track (deprecated) and Global Privacy Control (active legal opt-out standard in Brave, Firefox, DuckDuckGo, and privacy extensions) inform sites not to sell or share your data.",
    standard: "standard",
    updateMode: "static",
    code: `navigator.doNotTrack;
navigator.globalPrivacyControl;`,
    detect: () => {
      const dnt = safeTry(() => navigator.doNotTrack || "unspecified", "unavailable");
      const gpc = safeTry(
        () => (navigator as unknown as { globalPrivacyControl?: boolean }).globalPrivacyControl,
        undefined
      );
      const gpcStr = gpc === true ? "Enabled (true)" : gpc === false ? "Disabled (false)" : "Not set";
      return {
        display: `DNT: ${dnt} · GPC: ${gpcStr}`,
        details: {
          "Do Not Track (doNotTrack)": dnt,
          "Global Privacy Control (GPC)": gpcStr,
        },
      };
    },
  },
  {
    id: "l1-local-connection",
    name: "Online Status & Connection API",
    layer: "l1",
    category: "Privacy & Local Connection",
    tags: ["online", "offline", "connection", "downlink", "rtt", "saveData", "live"],
    summary: "Live online/offline state and local link speed estimates (zero external calls).",
    explanation:
      "Hooks directly into window online/offline and Chromium's navigator.connection.onchange events without making any outbound network requests.",
    standard: "experimental",
    updateMode: "hook",
    code: `navigator.onLine;
navigator.connection?.effectiveType;
navigator.connection?.downlink;`,
    detect: () => readOnlineAndConnection(),
    subscribe: (emit) => {
      const update = () => emit(readOnlineAndConnection());
      window.addEventListener("online", update);
      window.addEventListener("offline", update);
      const conn = safeTry(
        () => (navigator as unknown as { connection?: NetworkInformation }).connection,
        undefined
      );
      try {
        conn?.addEventListener("change", update);
      } catch {
        // ignore
      }
      return () => {
        window.removeEventListener("online", update);
        window.removeEventListener("offline", update);
        try {
          conn?.removeEventListener("change", update);
        } catch {
          // ignore
        }
      };
    },
  },
  {
    id: "l1-nav-timing",
    name: "Page Load & Navigation Timing",
    layer: "l1",
    category: "Privacy & Local Connection",
    tags: ["timing", "performance", "ttfb", "dns", "tcp", "tls", "load"],
    summary: "DNS, TCP, TLS, TTFB, and DOM load milestones for the current page load.",
    explanation:
      "Reads Navigation Timing Level 2 metrics recorded by the browser while loading this document—zero extra network calls required.",
    standard: "standard",
    updateMode: "static",
    code: `const [nav] = performance.getEntriesByType("navigation");
console.log("TTFB:", nav.responseStart - nav.requestStart);`,
    detect: () => {
      const entry = safeTry(
        () => performance.getEntriesByType?.("navigation")?.[0] as PerformanceNavigationTiming | undefined,
        undefined
      );
      if (!entry) throw new UnsupportedError("Navigation Timing L2 unsupported");
      const ms = (v: number) => `${Math.max(0, Math.round(v))} ms`;
      const ttfb = entry.responseStart - entry.requestStart;
      const dns = entry.domainLookupEnd - entry.domainLookupStart;
      const tcp = entry.connectEnd - entry.connectStart;
      const domReady = entry.domContentLoadedEventEnd;
      return {
        display: `TTFB: ${ms(ttfb)} · DOM Ready: ${ms(domReady)} · ${entry.nextHopProtocol || "local"}`,
        details: {
          "Protocol (nextHopProtocol)": entry.nextHopProtocol || "N/A",
          "Navigation Type": entry.type,
          "DNS Lookup": ms(dns),
          "TCP Connect": ms(tcp),
          "TTFB": ms(ttfb),
          "DOM Interactive": ms(entry.domInteractive),
          "DOM Content Loaded": ms(domReady),
        },
      };
    },
  },
  {
    id: "l1-js-features",
    name: "JS Runtime & Concurrency Matrix",
    layer: "l1",
    category: "JS Runtime & Engine",
    tags: ["es6", "proxy", "bigint", "workers", "serviceWorker", "crypto", "sharedArrayBuffer"],
    summary: "Probes ECMAScript language features, Workers, Web Crypto, and SharedArrayBuffer.",
    explanation:
      "Tests which JavaScript engine primitives and concurrency APIs exist in this runtime—useful for differentiating legacy engines (IE11, old WebViews) from modern V8/SpiderMonkey/JSC builds.",
    standard: "standard",
    updateMode: "static",
    code: `typeof Proxy; typeof BigInt; typeof SharedArrayBuffer;
typeof Worker; Boolean(crypto?.subtle);`,
    detect: () => {
      const checks: [string, boolean][] = [
        ["Symbol/Map/Set", typeof Symbol !== "undefined" && typeof Map !== "undefined"],
        ["Proxy", typeof Proxy !== "undefined"],
        ["BigInt", typeof BigInt !== "undefined"],
        ["structuredClone", typeof structuredClone === "function"],
        ["Web Workers", typeof Worker !== "undefined"],
        ["Service Worker", safeTry(() => "serviceWorker" in navigator, false)],
        ["Web Crypto (subtle)", safeTry(() => !!(crypto && crypto.subtle), false)],
        ["SharedArrayBuffer", typeof SharedArrayBuffer !== "undefined"],
        ["BroadcastChannel", typeof BroadcastChannel !== "undefined"],
      ];
      const passed = checks.filter((c) => c[1]).length;
      const details: Record<string, string> = {};
      checks.forEach(([k, v]) => {
        details[k] = v ? "Supported" : "Unsupported";
      });
      return {
        display: `${passed}/${checks.length} JS & concurrency APIs available`,
        details,
      };
    },
  },
  {
    id: "l1-math-fingerprint",
    name: "JS Engine Inference (Math IEEE-754)",
    layer: "l1",
    category: "JS Runtime & Engine",
    tags: ["math", "fingerprint", "v8", "spidermonkey", "jsc", "engine", "infer"],
    summary: "Infers your true JS engine (V8 / SpiderMonkey / JSC) from floating-point Math precision + hash.",
    explanation:
      "Transcendental Math functions (Math.tan, Math.acos, Math.expm1, Math.sinh) rely on each engine's underlying C math library (V8 uses fdlibm, Firefox/SpiderMonkey uses OS glibc/fdlibm, Safari/JSC uses Apple libm). Combining known IEEE-754 trailing-bit signatures with engine-specific Error.stack syntax lets sites infer your true JS engine even if your User-Agent is completely spoofed.",
    privacyNote:
      "Math fingerprinting reveals your true underlying JavaScript engine regardless of User-Agent spoofing.",
    standard: "standard",
    updateMode: "static",
    code: `// Known IEEE-754 transcendental outputs differ across JS engines:
const tanVal = Math.tan(-1e300); // V8: -1.4214488238747245, SpiderMonkey: -4.987183803371025
const hasV8Stack = typeof Error.captureStackTrace === "function";
const hasInstallTrigger = typeof window.InstallTrigger !== "undefined";`,
    detect: () => {
      const tanVal = Math.tan(-1e300);
      const acosVal = Math.acos(0.123456789);
      const atanVal = Math.atan(2);
      const sinVal = Math.sin(1e10);
      const expm1Val = typeof Math.expm1 === "function" ? Math.expm1(1) : 0;
      const sinhVal = typeof Math.sinh === "function" ? Math.sinh(1) : 0;
      const cbrtVal = typeof Math.cbrt === "function" ? Math.cbrt(100) : 0;

      const values = [tanVal, acosVal, atanVal, sinVal, expm1Val, sinhVal, cbrtVal];
      const hash = fnv1aHash(values.join("|"));

      // Infer JS engine from known IEEE-754 outputs + runtime quirks (independent of UA!)
      const hasV8Capture = safeTry(
        () => typeof (Error as unknown as { captureStackTrace?: unknown }).captureStackTrace === "function",
        false
      );
      const stackSample = safeTry(() => new Error().stack || "", "");
      const isSpiderStack = /@.+:\d+:\d+/.test(stackSample) && !/\bat\s/.test(stackSample);
      const isV8Tan = String(tanVal).startsWith("-1.4214488238747245");
      const isGeckoTan = String(tanVal).startsWith("-4.987183803371025");

      let inferredEngine = "Unknown JS Engine";
      let inferenceReason = "Transcendental output did not match V8/Gecko/JSC presets";

      if (hasV8Capture || isV8Tan) {
        inferredEngine = "V8 (Chromium / Blink)";
        inferenceReason = hasV8Capture && isV8Tan
          ? "Error.captureStackTrace + V8 fdlibm Math.tan(-1e300) match"
          : hasV8Capture
            ? "V8-specific Error.captureStackTrace present"
            : "V8 fdlibm Math.tan(-1e300) precision match";
      } else if (isGeckoTan || (isSpiderStack && !safeTry(() => "safari" in window, false))) {
        inferredEngine = "SpiderMonkey (Firefox / Gecko)";
        inferenceReason = isGeckoTan
          ? "SpiderMonkey Math.tan(-1e300) precision match"
          : "SpiderMonkey '@' stack-trace format";
      } else if (isSpiderStack || safeTry(() => /Apple/i.test(navigator.vendor || ""), false)) {
        inferredEngine = "JavaScriptCore (Safari / WebKit)";
        inferenceReason = "WebKit/JSC stack format & Apple libm transcendental output";
      }

      return {
        display: `${inferredEngine} · Hash #${hash}`,
        details: {
          "Inferred JS Engine": inferredEngine,
          "How It Was Inferred": inferenceReason,
          "Math Signature Hash (FNV-1a)": `#${hash}`,
          "Math.tan(-1e300)": String(tanVal),
          "Math.acos(0.123456789)": String(acosVal),
          "Math.expm1(1)": String(expm1Val),
          "Error.captureStackTrace": hasV8Capture ? "Present (V8)" : "Absent",
        },
      };
    },
  },
];

import { safeTry } from "@/core/runner";
import type { ProbeDefinition, ProbeValue } from "@/core/types";

function readViewport(): ProbeValue {
  const iw = safeTry(() => window.innerWidth, 0);
  const ih = safeTry(() => window.innerHeight, 0);
  const ow = safeTry(() => window.outerWidth, 0);
  const oh = safeTry(() => window.outerHeight, 0);
  const dpr = safeTry(() => window.devicePixelRatio || 1, 1);
  return {
    display: `${iw} × ${ih} viewport · @${Number(dpr.toFixed(2))}x DPR`,
    details: {
      "Viewport (inner)": `${iw} × ${ih} px`,
      "Window (outer)": `${ow} × ${oh} px`,
      "Browser Chrome Delta": `${Math.max(0, ow - iw)}w × ${Math.max(0, oh - ih)}h px`,
      "Device Pixel Ratio": Number(dpr.toFixed(3)),
    },
  };
}

function readOrientation(): ProbeValue {
  const orient = safeTry(() => screen.orientation, undefined);
  const type = orient?.type || (window.innerWidth >= window.innerHeight ? "landscape-primary" : "portrait-primary");
  const angle = orient?.angle ?? 0;
  return {
    display: `${type} (${angle}°)`,
    details: {
      Type: type,
      Angle: `${angle}°`,
      "screen.orientation API": orient ? "Supported" : "Inferred from viewport",
    },
  };
}

function readClock(): ProbeValue {
  const now = new Date();
  return {
    display: `${now.toLocaleTimeString()} · ${now.toISOString().slice(0, 10)}`,
    details: {
      "Local Time": now.toLocaleString(),
      "UTC ISO": now.toISOString(),
      "Unix Epoch (s)": Math.floor(now.getTime() / 1000),
    },
  };
}

export const l1ScreenAndLocaleProbes: ProbeDefinition[] = [
  {
    id: "l1-screen-geo",
    name: "Screen Resolution & Depth",
    layer: "l1",
    category: "Screen & Window",
    tags: ["screen", "resolution", "monitor", "colorDepth", "multi-screen", "display"],
    summary: "Physical screen dimensions, usable workspace area, color depth, and multi-monitor flag.",
    explanation:
      "screen.width/height reports the display resolution in CSS pixels, while availWidth/availHeight subtracts OS taskbars/docks. screen.isExtended (Chromium) reveals whether a second monitor is attached.",
    privacyNote:
      "Taskbar height (height - availHeight) and multi-screen flags help differentiate OSes and setups.",
    standard: "standard",
    updateMode: "static",
    code: `screen.width; screen.height;
screen.availWidth; screen.availHeight;
screen.colorDepth;
screen.isExtended; // Multi-monitor flag`,
    detect: () => {
      const sw = safeTry(() => screen.width, 0);
      const sh = safeTry(() => screen.height, 0);
      const aw = safeTry(() => screen.availWidth, 0);
      const ah = safeTry(() => screen.availHeight, 0);
      const depth = safeTry(() => screen.colorDepth, 24);
      const ext = safeTry(() => (screen as unknown as { isExtended?: boolean }).isExtended, undefined);
      return {
        display: `${sw} × ${sh} · ${depth}-bit${ext === true ? " · Multi-screen" : ""}`,
        details: {
          "Screen Resolution": `${sw} × ${sh} px`,
          "Available Workspace": `${aw} × ${ah} px`,
          "Taskbar / Dock Offset": `${Math.max(0, sw - aw)}w × ${Math.max(0, sh - ah)}h px`,
          "Color / Pixel Depth": `${depth}-bit / ${safeTry(() => screen.pixelDepth, depth)}-bit`,
          "Multi-Screen (isExtended)": ext === undefined ? "Unsupported" : ext ? "Yes" : "No",
        },
      };
    },
  },
  {
    id: "l1-viewport-dpr",
    name: "Viewport Size & Pixel Ratio",
    layer: "l1",
    category: "Screen & Window",
    tags: ["viewport", "resize", "zoom", "dpr", "devicePixelRatio", "live"],
    summary: "Live inner/outer window dimensions and HiDPI / browser zoom scaling.",
    explanation:
      "Updates automatically on window resize. Comparing outerWidth/outerHeight to innerWidth/innerHeight can even hint at docked DevTools panels, and devicePixelRatio changes when you zoom the page.",
    standard: "standard",
    updateMode: "hook",
    code: `window.addEventListener("resize", () => {
  console.log(window.innerWidth, window.innerHeight, window.devicePixelRatio);
});`,
    detect: () => readViewport(),
    subscribe: (emit) => {
      const onResize = () => emit(readViewport());
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    },
  },
  {
    id: "l1-window-pos",
    name: "Window Position & Orientation",
    layer: "l1",
    category: "Screen & Window",
    tags: ["screenX", "screenY", "orientation", "position", "window", "live"],
    summary: "Window coordinates on the desktop and live screen orientation angle.",
    explanation:
      "window.screenX and screenY expose where your browser window sits on the monitor (negative or large values often indicate a secondary display!). Orientation updates live on rotation.",
    standard: "standard",
    updateMode: "hook",
    code: `window.screenX; window.screenY;
screen.orientation?.type;
screen.orientation?.angle;`,
    detect: () => {
      const o = readOrientation();
      const sx = safeTry(() => window.screenX, 0);
      const sy = safeTry(() => window.screenY, 0);
      return {
        display: `(${sx}, ${sy}) · ${o.display}`,
        details: {
          "window.screenX": sx,
          "window.screenY": sy,
          ...o.details,
        },
      };
    },
    subscribe: (emit) => {
      const onChange = () => {
        const o = readOrientation();
        const sx = safeTry(() => window.screenX, 0);
        const sy = safeTry(() => window.screenY, 0);
        emit({
          display: `(${sx}, ${sy}) · ${o.display}`,
          details: { "window.screenX": sx, "window.screenY": sy, ...o.details },
        });
      };
      try {
        screen.orientation?.addEventListener("change", onChange);
      } catch {
        // ignore
      }
      window.addEventListener("orientationchange", onChange);
      return () => {
        try {
          screen.orientation?.removeEventListener("change", onChange);
        } catch {
          // ignore
        }
        window.removeEventListener("orientationchange", onChange);
      };
    },
  },
  {
    id: "l1-languages",
    name: "Preferred Languages",
    layer: "l1",
    category: "Locale & Time",
    tags: ["language", "languages", "locale", "bcp47", "intl"],
    summary: "Ordered BCP-47 language preferences configured in browser settings.",
    explanation:
      "navigator.languages lists every preferred language in priority order (mirroring the Accept-Language HTTP header). Cross-checked against IP country in Layer 3.",
    standard: "standard",
    updateMode: "hook",
    code: `navigator.language;
navigator.languages;`,
    detect: () => {
      const langs = safeTry(() => Array.from(navigator.languages || []), []);
      const primary = safeTry(() => navigator.language || "Unknown", "Unknown");
      const list = langs.length ? langs.join(", ") : primary;
      return {
        display: list,
        details: {
          "Primary (navigator.language)": primary,
          "All Preferred (navigator.languages)": list,
          Count: langs.length || 1,
        },
      };
    },
    subscribe: (emit) => {
      const onLang = () => {
        const langs = safeTry(() => Array.from(navigator.languages || []), []);
        const primary = safeTry(() => navigator.language || "Unknown", "Unknown");
        emit({
          display: langs.length ? langs.join(", ") : primary,
          details: {
            "Primary (navigator.language)": primary,
            "All Preferred (navigator.languages)": langs.join(", ") || primary,
          },
        });
      };
      window.addEventListener("languagechange", onLang);
      return () => window.removeEventListener("languagechange", onLang);
    },
  },
  {
    id: "l1-timezone",
    name: "Timezone, UTC Offset & Formatting",
    layer: "l1",
    category: "Locale & Time",
    tags: ["timezone", "tz", "utc", "dst", "intl", "calendar", "currency"],
    summary: "System IANA timezone, UTC offset, DST status, and Intl formatting options.",
    explanation:
      "Intl.DateTimeFormat().resolvedOptions() reveals your exact IANA timezone (e.g. Asia/Bangkok), calendar system, numbering system, and locale. In Layer 3, this is compared with IP geolocation to flag VPN mismatches.",
    privacyNote:
      "Even when using a VPN, your OS timezone continues to reveal your real geographic region unless spoofed.",
    standard: "standard",
    updateMode: "static",
    code: `const opts = Intl.DateTimeFormat().resolvedOptions();
console.log(opts.timeZone, opts.calendar, opts.numberingSystem);
console.log("UTC offset (min):", -new Date().getTimezoneOffset());`,
    detect: () => {
      const opts = safeTry(() => Intl.DateTimeFormat().resolvedOptions(), {
        timeZone: "Unknown",
        locale: "Unknown",
        calendar: "Unknown",
        numberingSystem: "Unknown",
      } as Intl.ResolvedDateTimeFormatOptions);
      const offsetMin = -new Date().getTimezoneOffset();
      const sign = offsetMin >= 0 ? "+" : "-";
      const hrs = Math.floor(Math.abs(offsetMin) / 60);
      const mins = Math.abs(offsetMin) % 60;
      const utcStr = `UTC${sign}${hrs}${mins ? `:${String(mins).padStart(2, "0")}` : ""}`;

      const jan = new Date(new Date().getFullYear(), 0, 1).getTimezoneOffset();
      const jul = new Date(new Date().getFullYear(), 6, 1).getTimezoneOffset();
      const observesDst = jan !== jul;
      const dstActive = observesDst && new Date().getTimezoneOffset() < Math.max(jan, jul);

      return {
        display: `${opts.timeZone || "Unknown"} (${utcStr})`,
        raw: { timeZone: opts.timeZone, offsetMin, locale: opts.locale },
        details: {
          "IANA Timezone": opts.timeZone || "Unknown",
          "UTC Offset": utcStr,
          "Observes DST": observesDst ? (dstActive ? "Yes (Active)" : "Yes (Inactive)") : "No",
          "Intl Locale": opts.locale || "Unknown",
          "Calendar / Numbering": `${opts.calendar || "?"} / ${opts.numberingSystem || "?"}`,
          "Sample Number": safeTry(() => (1234567.89).toLocaleString(), "1234567.89"),
        },
      };
    },
  },
  {
    id: "l1-live-clock",
    name: "Live System Clock",
    layer: "l1",
    category: "Locale & Time",
    tags: ["clock", "time", "date", "epoch", "live"],
    summary: "Real-time client clock ticking every second (pauses when tab is hidden).",
    explanation:
      "Reads the client OS clock via Date(). Comparing client time against server timestamps in Layer 3 reveals clock skew.",
    standard: "standard",
    updateMode: "poll",
    pollIntervalMs: 1000,
    code: `new Date().toLocaleTimeString();
new Date().toISOString();`,
    detect: () => readClock(),
  },
];

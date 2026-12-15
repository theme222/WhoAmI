import { safeTry } from "@/core/runner";
import { UnsupportedError, type ProbeDefinition } from "@/core/types";

interface UADataBrand {
  brand: string;
  version: string;
}

interface NavigatorUAData {
  brands?: UADataBrand[];
  mobile?: boolean;
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
}

export function parseBrowserFromUA(ua: string): {
  browser: string;
  version: string;
  engine: string;
} {
  if (!ua) return { browser: "Unknown", version: "", engine: "Unknown" };

  let engine = "Unknown";
  if (/Gecko\/\d/i.test(ua) && !/like Gecko/i.test(ua)) engine = "Gecko";
  else if (/Trident\/|MSIE /i.test(ua)) engine = "Trident";
  else if (/Edge\/\d/i.test(ua)) engine = "EdgeHTML";
  else if (/Chrome\/|Chromium\/|Edg\//i.test(ua)) engine = "Blink";
  else if (/AppleWebKit\//i.test(ua)) engine = "WebKit";

  const rules: [string, RegExp][] = [
    ["Brave", /Brave\/([\d.]+)/i],
    ["Vivaldi", /Vivaldi\/([\d.]+)/i],
    ["Opera", /(?:OPR|Opera)\/([\d.]+)/i],
    ["Edge", /Edg(?:A|iOS)?\/([\d.]+)/i],
    ["Samsung Internet", /SamsungBrowser\/([\d.]+)/i],
    ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/i],
    ["IE", /(?:MSIE |rv:)([\d.]+)/i],
    ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/i],
    ["Safari", /Version\/([\d.]+).*Safari/i],
  ];

  for (let i = 0; i < rules.length; i++) {
    const [name, rx] = rules[i];
    if (name === "IE" && !/MSIE |Trident\//i.test(ua)) continue;
    const match = ua.match(rx);
    if (match) {
      return { browser: name, version: match[1] || "", engine };
    }
  }
  return { browser: "Unknown Browser", version: "", engine };
}

export const l1BrowserProbes: ProbeDefinition[] = [
  {
    id: "l1-browser-engine",
    name: "Browser & Rendering Engine",
    layer: "l1",
    category: "Browser & Engine",
    tags: ["browser", "chrome", "firefox", "safari", "edge", "engine", "blink", "gecko", "webkit"],
    summary: "Parsed browser name, version, and underlying rendering engine.",
    explanation:
      "Inferred from navigator.userAgent (and navigator.brave where available). Chromium-based browsers often identify as Chrome to maximize website compatibility.",
    standard: "standard",
    updateMode: "static",
    code: `const ua = navigator.userAgent;
const brands = navigator.userAgentData?.brands;
const isBrave = await navigator.brave?.isBrave?.();`,
    detect: async () => {
      const ua = safeTry(() => navigator.userAgent || "", "");
      const parsed = parseBrowserFromUA(ua);
      let browserName = parsed.browser;
      const isBrave = await safeTry(async () => {
        const nav = navigator as unknown as { brave?: { isBrave?: () => Promise<boolean> } };
        return nav.brave?.isBrave ? await nav.brave.isBrave() : false;
      }, Promise.resolve(false));
      if (isBrave) browserName = "Brave";

      const display = `${browserName}${parsed.version ? " " + parsed.version : ""} (${parsed.engine})`;
      return {
        display,
        details: {
          Browser: browserName,
          Version: parsed.version || "Unknown",
          "Rendering Engine": parsed.engine,
          "Brave API Detected": isBrave ? "Yes" : "No",
          "Vendor": safeTry(() => navigator.vendor || "(empty)", "(unavailable)"),
        },
      };
    },
  },
  {
    id: "l1-user-agent",
    name: "Raw User-Agent String",
    layer: "l1",
    category: "Browser & Engine",
    tags: ["userAgent", "ua", "navigator", "string", "x11", "wayland", "linux"],
    summary: "The full unparsed navigator.userAgent string exposed to scripts.",
    explanation:
      "Sent in every HTTP request and readable via navigator.userAgent. Modern Chromium freezes minor version and OS build details here in favor of User-Agent Client Hints. Note on Linux: both Chrome and Firefox intentionally hardcode 'X11; Linux x86_64' even when running natively on Wayland (for legacy web-compat and anti-fingerprinting).",
    privacyNote:
      "Uncommon or outdated User-Agent strings significantly increase browser uniqueness.",
    standard: "standard",
    updateMode: "static",
    code: `console.log(navigator.userAgent);`,
    detect: () => {
      const ua = safeTry(() => navigator.userAgent, "");
      if (!ua) throw new UnsupportedError("navigator.userAgent unavailable");
      const isFrozenX11 = /X11;\s*Linux/i.test(ua);
      return {
        display: ua,
        details: {
          "userAgent": ua,
          "Length": `${ua.length} chars`,
          ...(isFrozenX11
            ? {
                "Why X11 on Wayland?":
                  "Browsers intentionally hardcode 'X11; Linux' on all Linux desktops (including native Wayland) for web compatibility and anti-fingerprinting.",
              }
            : {}),
          "productSub": safeTry(() => navigator.productSub || "(empty)", "(unavailable)"),
        },
      };
    },
  },
  {
    id: "l1-uach",
    name: "User-Agent Client Hints",
    layer: "l1",
    category: "Browser & Engine",
    tags: ["userAgentData", "ua-ch", "brands", "architecture", "bitness", "high-entropy"],
    summary: "Structured browser brands, platform version, and CPU architecture via UA-CH.",
    explanation:
      "Chromium's modern replacement for User-Agent strings. Low-entropy brands/mobile/platform are synchronous; architecture, bitness, model, and full versions are retrieved asynchronously via getHighEntropyValues().",
    standard: "experimental",
    updateMode: "static",
    code: `const uaData = navigator.userAgentData;
const hi = await uaData.getHighEntropyValues([
  "architecture", "bitness", "model", "platformVersion", "fullVersionList"
]);`,
    detect: async () => {
      const uaData = safeTry(
        () => (navigator as unknown as { userAgentData?: NavigatorUAData }).userAgentData,
        undefined
      );
      if (!uaData) {
        throw new UnsupportedError("navigator.userAgentData unsupported (Chromium-only)");
      }
      const brands = (uaData.brands || [])
        .filter((b) => !/Not.?A.?Brand/i.test(b.brand))
        .map((b) => `${b.brand} ${b.version}`)
        .join(", ");

      let hi: Record<string, unknown> = {};
      if (uaData.getHighEntropyValues) {
        try {
          hi = await uaData.getHighEntropyValues([
            "architecture",
            "bitness",
            "model",
            "platformVersion",
            "wow64",
          ]);
        } catch {
          // ignore if blocked
        }
      }

      const arch = hi.architecture ? `${String(hi.architecture)} ${String(hi.bitness || "")}bit`.trim() : "N/A";
      return {
        display: `${brands || "No brands"} · ${uaData.platform || "?"} (${arch})`,
        details: {
          Brands: brands || "None",
          Platform: uaData.platform || "Unknown",
          "Platform Version": hi.platformVersion ? String(hi.platformVersion) : "N/A",
          Architecture: hi.architecture ? String(hi.architecture) : "N/A",
          Bitness: hi.bitness ? `${String(hi.bitness)}-bit` : "N/A",
          Model: hi.model ? String(hi.model) : "(empty)",
          Mobile: String(!!uaData.mobile),
        },
      };
    },
  },
  {
    id: "l1-pdf-cookies",
    name: "PDF Viewer & Cookies Flags",
    layer: "l1",
    category: "Browser & Engine",
    tags: ["pdf", "pdfViewerEnabled", "cookieEnabled", "plugins"],
    summary: "Built-in inline PDF support and browser cookie capability flag.",
    explanation:
      "navigator.pdfViewerEnabled reports whether the browser can render PDFs natively inline. navigator.cookieEnabled reports whether cookies are globally allowed (note: strict site settings can still block cookies even when true).",
    standard: "standard",
    updateMode: "static",
    code: `navigator.pdfViewerEnabled;
navigator.cookieEnabled;
navigator.plugins?.length;`,
    detect: () => {
      const pdf = safeTry(
        () =>
          typeof navigator.pdfViewerEnabled === "boolean"
            ? navigator.pdfViewerEnabled
              ? "Enabled"
              : "Disabled"
            : "Unsupported",
        "Unsupported"
      );
      const cookies = safeTry(() => (navigator.cookieEnabled ? "Enabled" : "Disabled"), "Unknown");
      const plugins = safeTry(() => navigator.plugins?.length ?? 0, 0);
      return {
        display: `PDF: ${pdf} · Cookies: ${cookies} · Plugins: ${plugins}`,
        details: {
          "pdfViewerEnabled": pdf,
          "cookieEnabled": cookies,
          "navigator.plugins.length": plugins,
        },
      };
    },
  },
  {
    id: "l1-automation",
    name: "Automation & Headless Signals",
    layer: "l1",
    category: "Browser & Engine",
    tags: ["webdriver", "puppeteer", "playwright", "selenium", "headless", "bot"],
    summary: "Checks navigator.webdriver and common browser automation indicators.",
    explanation:
      "Browsers controlled by Selenium, Playwright, Puppeteer, or WebDriver set navigator.webdriver = true. Anti-bot scripts also inspect User-Agent for 'HeadlessChrome' and missing window.chrome objects.",
    standard: "standard",
    updateMode: "static",
    code: `navigator.webdriver;
/HeadlessChrome/i.test(navigator.userAgent);`,
    detect: () => {
      const wd = safeTry(() => !!navigator.webdriver, false);
      const headlessUA = safeTry(() => /HeadlessChrome|PhantomJS|SlimerJS/i.test(navigator.userAgent), false);
      const flagged = wd || headlessUA;
      return {
        display: flagged ? "Automation detected" : "Normal interactive browser",
        flagged,
        details: {
          "navigator.webdriver": String(wd),
          "Headless UA Token": headlessUA ? "Detected" : "None",
          "document.compatMode": safeTry(() => document.compatMode, "Unknown"),
        },
      };
    },
  },
  {
    id: "l1-nav-context",
    name: "Navigation & Document Context",
    layer: "l1",
    category: "Browser & Engine",
    tags: ["referrer", "history", "charset", "compatMode", "document"],
    summary: "Referrer URL, tab history depth, document charset, and rendering mode.",
    explanation:
      "Websites can read where you navigated from (document.referrer unless stripped by Referrer-Policy), how many pages are in the current tab's history stack, and whether the page rendered in Standards mode (CSS1Compat) or Quirks mode.",
    standard: "standard",
    updateMode: "static",
    code: `document.referrer;
window.history.length;
document.characterSet;
document.compatMode;`,
    detect: () => {
      const ref = safeTry(() => document.referrer || "(direct / none)", "(unavailable)");
      const hist = safeTry(() => window.history.length, 0);
      const charset = safeTry(() => document.characterSet || "Unknown", "Unknown");
      const mode = safeTry(() => document.compatMode || "Unknown", "Unknown");
      return {
        display: `History: ${hist} · ${mode} · ${charset}`,
        details: {
          "document.referrer": ref,
          "history.length": hist,
          "document.compatMode": mode,
          "document.characterSet": charset,
        },
      };
    },
  },
];

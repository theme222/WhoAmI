import { safeTry } from "@/core/runner";
import type { ProbeDefinition, ProbeValue } from "@/core/types";

function mq(query: string): boolean {
  return safeTry(
    () => !!(typeof window !== "undefined" && window.matchMedia && window.matchMedia(query).matches),
    false
  );
}

function cssSup(condition: string): boolean {
  return safeTry(() => {
    if (typeof window === "undefined" || !window.CSS || !window.CSS.supports) return false;
    return window.CSS.supports(condition);
  }, false);
}

function listenMediaQueries(queries: string[], onChange: () => void): () => void {
  const cleanups: (() => void)[] = [];
  for (let i = 0; i < queries.length; i++) {
    try {
      const mql = window.matchMedia(queries[i]);
      if (mql.addEventListener) {
        mql.addEventListener("change", onChange);
        cleanups.push(() => mql.removeEventListener("change", onChange));
      } else if (mql.addListener) {
        mql.addListener(onChange);
        cleanups.push(() => mql.removeListener(onChange));
      }
    } catch {
      // ignore on legacy engines
    }
  }
  return () => cleanups.forEach((fn) => fn());
}

function readColorAndMotion(): ProbeValue {
  const scheme = mq("(prefers-color-scheme: dark)")
    ? "dark"
    : mq("(prefers-color-scheme: light)")
      ? "light"
      : "no-preference";
  const motion = mq("(prefers-reduced-motion: reduce)") ? "reduce" : "no-preference";
  const contrast = mq("(prefers-contrast: more)")
    ? "more"
    : mq("(prefers-contrast: less)")
      ? "less"
      : "no-preference";
  const forced = mq("(forced-colors: active)") ? "active" : "none";
  const transp = mq("(prefers-reduced-transparency: reduce)") ? "reduce" : "no-preference";
  return {
    display: `${scheme} · motion: ${motion}`,
    details: {
      "prefers-color-scheme": scheme,
      "prefers-reduced-motion": motion,
      "prefers-contrast": contrast,
      "forced-colors": forced,
      "prefers-reduced-transparency": transp,
    },
  };
}

function readPointerHover(): ProbeValue {
  const pointer = mq("(pointer: fine)")
    ? "fine (mouse/trackpad)"
    : mq("(pointer: coarse)")
      ? "coarse (touch)"
      : "none";
  const hover = mq("(hover: hover)") ? "hover" : "no-hover";
  return {
    display: `${pointer} · ${hover}`,
    details: {
      "Primary pointer": pointer,
      "Primary hover": hover,
      "any-pointer: fine": mq("(any-pointer: fine)") ? "Yes" : "No",
      "any-pointer: coarse": mq("(any-pointer: coarse)") ? "Yes" : "No",
      "any-hover: hover": mq("(any-hover: hover)") ? "Yes" : "No",
    },
  };
}

function readGamutHdr(): ProbeValue {
  const gamut = mq("(color-gamut: rec2020)")
    ? "Rec. 2020"
    : mq("(color-gamut: p3)")
      ? "Display P3"
      : mq("(color-gamut: srgb)")
        ? "sRGB"
        : "Unknown";
  const hdr = mq("(dynamic-range: high)") ? "HDR (high)" : "SDR (standard)";
  const mono = mq("(monochrome)") ? "Monochrome" : "Color";
  return {
    display: `${gamut} · ${hdr}`,
    details: {
      "color-gamut": gamut,
      "dynamic-range": hdr,
      "monochrome": mono,
    },
  };
}

function readDisplayModeAndScripting(): ProbeValue {
  const mode = mq("(display-mode: standalone)")
    ? "standalone (PWA)"
    : mq("(display-mode: fullscreen)")
      ? "fullscreen"
      : mq("(display-mode: minimal-ui)")
        ? "minimal-ui"
        : "browser";
  const scripting = mq("(scripting: enabled)")
    ? "enabled"
    : mq("(scripting: none)")
      ? "none"
      : mq("(scripting: initial-only)")
        ? "initial-only"
        : "query unsupported";
  const orient = mq("(orientation: portrait)") ? "portrait" : "landscape";
  return {
    display: `${mode} · ${orient} · scripting: ${scripting}`,
    details: {
      "display-mode": mode,
      "orientation": orient,
      "scripting": scripting,
      "resolution >= 2dppx": mq("(min-resolution: 2dppx)") ? "Yes (HiDPI)" : "No",
    },
  };
}

export const l0Probes: ProbeDefinition[] = [
  {
    id: "l0-color-motion",
    name: "Color Scheme & Accessibility",
    layer: "l0",
    category: "CSS Media Queries",
    tags: ["css", "dark mode", "light mode", "motion", "contrast", "forced-colors", "a11y"],
    summary: "OS theme, reduced motion, contrast, and forced-colors readable purely via CSS.",
    explanation:
      "Even with JavaScript completely disabled, CSS @media queries expose your OS dark/light preference, reduced-motion flag, high-contrast mode, and Windows Forced Colors. When JS is off, WhoAmI? still renders this live via pure CSS rules.",
    privacyNote:
      "Combining OS theme and accessibility media queries leaks passive fingerprinting bits even in JavaScript-disabled browsers via conditional CSS background URLs.",
    standard: "standard",
    updateMode: "hook",
    codeLang: "css",
    code: `/* Works with zero JavaScript! */
@media (prefers-color-scheme: dark) {
  .scheme::after { content: "dark"; }
}
@media (prefers-reduced-motion: reduce) {
  .motion::after { content: "reduce"; }
}
@media (forced-colors: active) {
  .forced::after { content: "active"; }
}`,
    detect: () => readColorAndMotion(),
    subscribe: (emit) =>
      listenMediaQueries(
        [
          "(prefers-color-scheme: dark)",
          "(prefers-reduced-motion: reduce)",
          "(prefers-contrast: more)",
          "(forced-colors: active)",
        ],
        () => emit(readColorAndMotion())
      ),
  },
  {
    id: "l0-pointer-hover",
    name: "Pointer & Hover Precision",
    layer: "l0",
    category: "CSS Media Queries",
    tags: ["css", "mouse", "touch", "pointer", "hover", "input", "mobile"],
    summary: "Distinguishes mouse/trackpad vs touch input without JavaScript.",
    explanation:
      "CSS Interaction Media Features report whether your primary input is a fine pointer (mouse/stylus) or coarse pointer (finger), and whether it supports hover. Useful for spotting spoofed mobile/desktop User-Agents.",
    standard: "standard",
    updateMode: "hook",
    codeLang: "css",
    code: `@media (pointer: fine) and (hover: hover) {
  /* Mouse or trackpad */
}
@media (pointer: coarse) and (hover: none) {
  /* Touch-first phone or tablet */
}`,
    detect: () => readPointerHover(),
    subscribe: (emit) =>
      listenMediaQueries(["(pointer: fine)", "(pointer: coarse)", "(hover: hover)"], () =>
        emit(readPointerHover())
      ),
  },
  {
    id: "l0-gamut-hdr",
    name: "Color Gamut & HDR Range",
    layer: "l0",
    category: "CSS Media Queries",
    tags: ["css", "hdr", "p3", "srgb", "rec2020", "display", "monitor"],
    summary: "Display color space (sRGB / P3 / Rec.2020) and HDR capability.",
    explanation:
      "Modern laptops, phones, and HDR monitors advertise wide-gamut color spaces (Display P3 / Rec. 2020) and high dynamic range directly to CSS stylesheets.",
    standard: "standard",
    updateMode: "hook",
    codeLang: "css",
    code: `@media (color-gamut: p3) { /* Wide gamut display */ }
@media (dynamic-range: high) { /* HDR capable display */ }`,
    detect: () => readGamutHdr(),
    subscribe: (emit) =>
      listenMediaQueries(["(color-gamut: p3)", "(dynamic-range: high)"], () =>
        emit(readGamutHdr())
      ),
  },
  {
    id: "l0-display-scripting",
    name: "Display Mode, Orientation & Scripting",
    layer: "l0",
    category: "CSS Media Queries",
    tags: ["css", "pwa", "standalone", "orientation", "scripting", "dpi", "retina"],
    summary: "Browser vs PWA standalone mode, orientation, HiDPI, and CSS scripting status.",
    explanation:
      "CSS Media Queries Level 5 includes @media (scripting: none | enabled) to let stylesheets react directly to whether JavaScript is running, alongside orientation and standalone PWA detection.",
    standard: "standard",
    updateMode: "hook",
    codeLang: "css",
    code: `@media (scripting: none) {
  .status::after { content: "JavaScript disabled"; }
}
@media (display-mode: standalone) {
  /* Installed PWA */
}`,
    detect: () => readDisplayModeAndScripting(),
    subscribe: (emit) =>
      listenMediaQueries(["(orientation: portrait)", "(min-resolution: 2dppx)"], () =>
        emit(readDisplayModeAndScripting())
      ),
  },
  {
    id: "l0-css-layout",
    name: "CSS Layout Engine Support",
    layer: "l0",
    category: "CSS Engine Matrix",
    tags: ["css", "supports", "grid", "flexbox", "subgrid", "container", "ie11"],
    summary: "Probes Flexbox, CSS Grid, Subgrid, Aspect-Ratio, and Container Queries.",
    explanation:
      "Tests which layout specs your rendering engine implements via @supports / CSS.supports. Especially useful on IE11, old embedded WebViews, or experimental Rust engines like Servo and Ladybird.",
    standard: "standard",
    updateMode: "static",
    codeLang: "css",
    code: `@supports (display: grid) { /* CSS Grid */ }
@supports (grid-template-columns: subgrid) { /* Subgrid */ }
@supports (container-type: inline-size) { /* Container Queries */ }`,
    detect: () => {
      const checks: [string, boolean][] = [
        ["Flexbox", cssSup("(display: flex)")],
        ["Grid", cssSup("(display: grid)")],
        ["Subgrid", cssSup("(grid-template-columns: subgrid)")],
        ["Aspect-Ratio", cssSup("(aspect-ratio: 1 / 1)")],
        ["@container", cssSup("(container-type: inline-size)")],
      ];
      const passed = checks.filter((c) => c[1]).length;
      const details: Record<string, string> = {};
      checks.forEach(([k, v]) => {
        details[k] = v ? "Supported" : "Unsupported";
      });
      return {
        display: `${passed}/${checks.length} · ${checks.map(([k, v]) => `${v ? "✓" : "✕"} ${k}`).join("  ")}`,
        details,
      };
    },
  },
  {
    id: "l0-css-modern",
    name: "Modern CSS Color, Selectors & Visuals",
    layer: "l0",
    category: "CSS Engine Matrix",
    tags: ["css", "supports", "oklch", "color-mix", "has", "variables", "backdrop-filter", "houdini"],
    summary: "Checks CSS Variables, oklch(), color-mix(), :has(), backdrop-filter, and View Transitions.",
    explanation:
      "Every browser engine supports a different slice of modern CSS. Checking these capabilities reveals engine generation and whether privacy policies restrict advanced CSS features.",
    standard: "standard",
    updateMode: "static",
    codeLang: "css",
    code: `@supports (--token: 0) { /* CSS Custom Properties */ }
@supports (color: oklch(0.6 0.1 200)) { /* CSS Color 4 */ }
@supports selector(:has(*)) { /* Relational :has() */ }
@supports (backdrop-filter: blur(1px)) { /* Backdrop Filter */ }`,
    detect: () => {
      const checks: [string, boolean][] = [
        ["CSS Vars", cssSup("(--whoami: 0)")],
        ["oklch()", cssSup("(color: oklch(0.6 0.1 200))")],
        ["color-mix()", cssSup("(color: color-mix(in srgb, red, blue))")],
        [":has()", cssSup("selector(:has(*))")],
        ["backdrop-filter", cssSup("(backdrop-filter: blur(1px))")],
        ["Scroll Timeline", cssSup("(animation-timeline: scroll())")],
        ["Anchor Pos", cssSup("(anchor-name: --a)")],
      ];
      const passed = checks.filter((c) => c[1]).length;
      const details: Record<string, string> = {};
      checks.forEach(([k, v]) => {
        details[k] = v ? "Supported" : "Unsupported";
      });
      return {
        display: `${passed}/${checks.length} · ${checks.slice(0, 4).map(([k, v]) => `${v ? "✓" : "✕"} ${k}`).join("  ")}`,
        details,
      };
    },
  },
  {
    id: "l0-cli-curl",
    name: "Raw HTTP & Terminal curl Mode",
    layer: "l0",
    category: "CLI & Raw HTTP",
    tags: ["curl", "wget", "cli", "http", "noscript", "terminal", "cloudflare"],
    summary: "Hit this URL with curl, wget, or /?format=text for zero-JS edge diagnostics.",
    explanation:
      "On Cloudflare Pages, our Edge Middleware detects CLI User-Agents (curl, wget, HTTPie, PowerShell, lynx) or ?format=text / ?format=json on / and streams back a live ANSI-colored readout of your IP, Geo/ASN, HTTP protocol, TLS cipher, and raw request headers—with zero JavaScript.",
    standard: "standard",
    updateMode: "static",
    codeLang: "bash",
    code: `# Live ANSI readout in your terminal:
curl ${typeof location !== "undefined" ? location.origin : "https://whoami.pages.dev"}

# Machine-readable JSON:
curl -s "${typeof location !== "undefined" ? location.origin : "https://whoami.pages.dev"}/?format=json"`,
    detect: () => {
      const origin = safeTry(() => window.location.origin, "https://whoami.pages.dev");
      const url = origin && origin !== "null" ? origin : "https://whoami.pages.dev";
      return {
        display: `curl ${url}`,
        details: {
          "Terminal Command": `curl ${url}`,
          "Plain Text Link": `${url}/?format=text`,
          "JSON Link": `${url}/?format=json`,
          "Engine": "Cloudflare Pages _middleware.ts",
        },
      };
    },
  },
];

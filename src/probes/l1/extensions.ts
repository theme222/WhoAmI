import { safeTry } from "@/core/runner";
import type { ProbeDefinition } from "@/core/types";

interface ExtensionMatch {
  name: string;
  signal: string;
}

function scanDomAndGlobals(): ExtensionMatch[] {
  const found: ExtensionMatch[] = [];
  if (typeof document === "undefined" || typeof window === "undefined") return found;

  const w = window as unknown as Record<string, unknown>;

  const selectorChecks: [string, string][] = [
    ["Proton Pass", '[data-protonpass-role], [id*="protonpass"], [class*="protonpass"]'],
    ["1Password", "com-1password-button, [data-1p-ignore], [data-onepassword-extension]"],
    ["Bitwarden", "[data-bwautofill], bitwarden-notification, [class*='bitwarden']"],
    ["LastPass", "[data-lastpass-root], [data-lastpass-icon-root], #__lpform_"],
    ["Dashlane", "[data-dashlane-rid], [data-dashlane-label]"],
    ["Keeper", "keeper-lock, [data-keeper-lock]"],
    ["Grammarly", "grammarly-desktop-integration, [data-grammarly-shadow-root]"],
    ["Dark Reader", 'meta[name="darkreader"], style.darkreader, [data-darkreader-mode]'],
    ["Vimium / Tridactyl", ".vimiumReset, #vimiumHintMarkerContainer, iframe.cleanslate"],
    ["Honey / Shopping", "#honey-container, [data-honey-extension]"],
  ];

  for (let i = 0; i < selectorChecks.length; i++) {
    const [name, sel] = selectorChecks[i];
    try {
      if (document.querySelector(sel)) {
        found.push({ name, signal: `DOM (${sel.split(",")[0]})` });
      }
    } catch {
      // ignore invalid selector in legacy DOM
    }
  }

  // Also scan top-level custom element tag names (catches randomized suffixes like <protonpass-root-73a4>)
  try {
    const children = document.documentElement?.children || [];
    const bodyChildren = document.body?.children || [];
    const all = [
      ...Array.from(children),
      ...Array.from(bodyChildren),
    ];
    for (let i = 0; i < all.length; i++) {
      const tag = (all[i].tagName || "").toLowerCase();
      if (tag.indexOf("protonpass") > -1 && !found.some((f) => f.name === "Proton Pass")) {
        found.push({ name: "Proton Pass", signal: `<${tag}>` });
      } else if (tag.indexOf("grammarly") > -1 && !found.some((f) => f.name === "Grammarly")) {
        found.push({ name: "Grammarly", signal: `<${tag}>` });
      } else if (tag.indexOf("1password") > -1 && !found.some((f) => f.name === "1Password")) {
        found.push({ name: "1Password", signal: `<${tag}>` });
      }
    }
  } catch {
    // ignore
  }

  const globalChecks: [string, string][] = [
    ["React DevTools", "__REACT_DEVTOOLS_GLOBAL_HOOK__"],
    ["Vue DevTools", "__VUE_DEVTOOLS_GLOBAL_HOOK__"],
    ["Redux DevTools", "__REDUX_DEVTOOLS_EXTENSION__"],
    ["Solid DevTools", "Solid$$"],
    ["Web3 Ethereum Wallet (MetaMask/Rabby/etc.)", "ethereum"],
    ["Solana Wallet (Phantom/etc.)", "solana"],
  ];

  for (let i = 0; i < globalChecks.length; i++) {
    const [name, prop] = globalChecks[i];
    if (safeTry(() => typeof w[prop] !== "undefined", false)) {
      found.push({ name, signal: `window.${prop}` });
    }
  }

  return found;
}

function testCosmeticAdBlocker(): boolean {
  if (typeof document === "undefined" || !document.body) return false;
  try {
    const bait = document.createElement("div");
    bait.className = "adsbox ad-banner ad-placeholder pub_300x250 text-ad";
    bait.style.position = "absolute";
    bait.style.left = "-9999px";
    bait.style.top = "-9999px";
    bait.style.width = "10px";
    bait.style.height = "10px";
    bait.innerHTML = "&nbsp;";
    document.body.appendChild(bait);
    const style = window.getComputedStyle ? window.getComputedStyle(bait) : null;
    const blocked =
      bait.offsetHeight === 0 ||
      bait.offsetParent === null ||
      style?.display === "none" ||
      style?.visibility === "hidden";
    document.body.removeChild(bait);
    return blocked;
  } catch {
    return false;
  }
}

export const l1ExtensionProbes: ProbeDefinition[] = [
  {
    id: "l1-extensions-dom",
    name: "Injected Extensions & DevTools",
    layer: "l1",
    category: "Extensions & Content Filters",
    tags: ["extensions", "protonpass", "1password", "bitwarden", "darkreader", "grammarly", "devtools", "metamask"],
    summary: "Passively detects extensions that inject custom DOM elements or window globals.",
    explanation:
      "Password managers (like Proton Pass's <protonpass-root-*>), writing assistants, theme overrides (Dark Reader), DevTools, and Web3 wallets often inject telltale DOM nodes or window globals into every visited page. Silent background extensions that never modify the page remain invisible.",
    privacyNote:
      "Even without requesting special permissions, websites can fingerprint installed extensions whenever an extension injects content scripts or custom elements into the page DOM.",
    standard: "non-standard",
    updateMode: "manual",
    code: `// Example passive DOM & global checks (zero network calls):
document.querySelector("[data-protonpass-role], meta[name='darkreader']");
Boolean(window.__REACT_DEVTOOLS_GLOBAL_HOOK__ || window.ethereum);`,
    detect: () => {
      const matches = scanDomAndGlobals();
      const details: Record<string, string> = {};
      if (matches.length === 0) {
        details["Detected Signatures"] = "None observed on this page";
        details["Note"] = "Background-only extensions or extensions awaiting form inputs stay hidden";
        return {
          display: "None detected in DOM/globals",
          details,
        };
      }
      matches.forEach((m) => {
        details[m.name] = m.signal;
      });
      return {
        display: `${matches.length} detected: ${matches.map((m) => m.name).join(", ")}`,
        details,
      };
    },
  },
  {
    id: "l1-cosmetic-adblock",
    name: "Cosmetic Ad-Blocker Check",
    layer: "l1",
    category: "Extensions & Content Filters",
    tags: ["adblock", "ublock", "brave", "adguard", "cosmetic", "filter", "privacy"],
    summary: "Checks whether uBlock Origin, AdGuard, or Brave Shields hides ad-class elements.",
    explanation:
      "Temporarily mounts an offscreen 10×10 bait element with standard ad classes (.adsbox, .ad-banner) and checks if a content blocker collapsed or hid it via cosmetic CSS rules—zero external network calls.",
    standard: "non-standard",
    updateMode: "static",
    code: `const bait = document.createElement("div");
bait.className = "adsbox ad-banner pub_300x250";
document.body.appendChild(bait);
const blocked = getComputedStyle(bait).display === "none" || bait.offsetHeight === 0;
bait.remove();`,
    detect: () => {
      const blocked = testCosmeticAdBlocker();
      return {
        display: blocked ? "Cosmetic blocker active (bait hidden)" : "Not detected (bait visible)",
        details: {
          "Cosmetic Filtering": blocked ? "Active" : "Not observed",
          "Method": "Offscreen DOM bait element (0 network requests)",
        },
      };
    },
  },
];

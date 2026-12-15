import { safeTry } from "@/core/runner";
import { UnsupportedError, type ProbeDefinition } from "@/core/types";

const SIGNATURE_FONTS = [
  // Windows
  "Segoe UI",
  "Consolas",
  "Cascadia Code",
  "Calibri",
  "Tahoma",
  "Comic Sans MS",
  // macOS / iOS
  "SF Pro Display",
  "Helvetica Neue",
  "Menlo",
  "Monaco",
  "Avenir",
  // Linux
  "Ubuntu",
  "Cantarell",
  "DejaVu Sans",
  "Liberation Sans",
  "Noto Sans",
  "Droid Sans",
  // Thai & CJK
  "Noto Sans Thai",
  "Leelawadee UI",
  "Thonburi",
  "Loma",
  "Sarabun",
  // Dev / Common
  "Fira Code",
  "JetBrains Mono",
  "Roboto",
  "Arial",
  "Times New Roman",
  "Courier New",
  "Georgia",
  "Verdana",
];

function detectInstalledFonts(): string[] {
  if (typeof document === "undefined") return [];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return [];

  const testStr = "mmmmmmmmmmlli10OQกขคง";
  const baseFamilies = ["monospace", "sans-serif", "serif"];
  const baseWidths = baseFamilies.map((f) => {
    ctx.font = `72px ${f}`;
    return ctx.measureText(testStr).width;
  });

  const detected: string[] = [];
  for (let i = 0; i < SIGNATURE_FONTS.length; i++) {
    const font = SIGNATURE_FONTS[i];
    let matched = false;
    for (let j = 0; j < baseFamilies.length; j++) {
      ctx.font = `72px "${font}", ${baseFamilies[j]}`;
      const w = ctx.measureText(testStr).width;
      if (Math.abs(w - baseWidths[j]) > 0.5) {
        matched = true;
        break;
      }
    }
    if (matched) detected.push(font);
  }
  return detected;
}

export const l2FontsAndBenchProbes: ProbeDefinition[] = [
  {
    id: "l2-font-overrides",
    name: "Page Font Override & @font-face Check",
    layer: "l2",
    category: "Fonts & Text",
    tags: ["fonts", "font-face", "override", "noscript", "firefox", "chakra", "jetbrains"],
    summary: "Detects whether your browser allows or blocks/overrides self-hosted page fonts.",
    explanation:
      "Checks document.fonts to verify whether WhoAmI?'s self-hosted Chakra Petch and JetBrains Mono webfonts actually loaded or were blocked/overridden by browser privacy settings (e.g. Firefox 'use_document_fonts = 0' or NoScript remote font blocking).",
    standard: "standard",
    updateMode: "static",
    lazy: true,
    code: `await document.fonts.ready;
document.fonts.check('16px "Chakra Petch"');
document.fonts.check('16px "JetBrains Mono"');`,
    detect: async () => {
      if (typeof document === "undefined" || !document.fonts) {
        throw new UnsupportedError("CSS Font Loading API (document.fonts) unsupported");
      }
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise((r) => setTimeout(r, 1500)),
        ]);
      } catch {
        // ignore
      }
      const hasChakra = safeTry(() => document.fonts.check('16px "Chakra Petch"'), false);
      const hasMono = safeTry(() => document.fonts.check('16px "JetBrains Mono"'), false);
      const loadedCount = safeTry(() => {
        let count = 0;
        document.fonts.forEach((f) => {
          if (f.status === "loaded") count++;
        });
        return count;
      }, 0);
      const overridden = !hasChakra && !hasMono;
      return {
        display: overridden
          ? "Webfonts blocked or overridden (using system fallback)"
          : `Webfonts active (${loadedCount} faces loaded)`,
        flagged: overridden,
        details: {
          "Chakra Petch Loaded": hasChakra ? "Yes" : "Blocked / Fallback",
          "JetBrains Mono Loaded": hasMono ? "Yes" : "Blocked / Fallback",
          "Loaded Font Faces": loadedCount,
          "Total Declared Faces": safeTry(() => document.fonts.size, 0),
        },
      };
    },
  },
  {
    id: "l2-system-fonts",
    name: "Installed System Fonts Probe",
    layer: "l2",
    category: "Fonts & Text",
    tags: ["fonts", "system fonts", "fingerprint", "thai", "os", "installed"],
    summary: "Measures canvas glyph widths across 30 signature OS & dev fonts without prompts.",
    explanation:
      "Without requesting any permission, websites can infer installed OS fonts (Windows Segoe UI, macOS SF Pro, Linux Ubuntu/Cantarell, Thai fonts, developer monospace fonts) by comparing rendered text widths against default fallbacks.",
    privacyNote:
      "Font lists strongly correlate with OS, installed software (Office/Adobe/Dev tools), and regional language packs. For the complete Chromium font list, try Layer 4's opt-in queryLocalFonts().",
    standard: "standard",
    updateMode: "static",
    lazy: true,
    code: `ctx.font = '72px "Segoe UI", monospace';
const width = ctx.measureText("mmmmmmmmmmlli").width;
// Differs from baseline monospace width if Segoe UI is installed`,
    detect: () => {
      const detected = detectInstalledFonts();
      if (!detected.length) {
        return {
          display: "0 of 30 signature fonts distinguished (metrics uniform/blocked)",
          details: {
            Tested: SIGNATURE_FONTS.length,
            Detected: "None (possible Tor/Firefox font restriction)",
          },
        };
      }
      return {
        display: `${detected.length}/${SIGNATURE_FONTS.length} detected: ${detected.slice(0, 5).join(", ")}${detected.length > 5 ? "…" : ""}`,
        raw: detected,
        details: {
          "Matched Count": `${detected.length} / ${SIGNATURE_FONTS.length}`,
          "Detected Fonts": detected.join(", "),
        },
      };
    },
  },
  {
    id: "l2-compute-bench",
    name: "Quick JS Compute Micro-Benchmark",
    layer: "l2",
    category: "Compute & Performance",
    tags: ["cpu", "benchmark", "speed", "performance", "jit", "opt-in"],
    summary: "Opt-in ~50ms single-thread compute burst to compare relative device JS speed.",
    explanation:
      "Never runs on page load so it won't slow down weak devices. Click 'Run 50ms Test' to measure how many integer/floating-point iterations your JS JIT executes in 50ms—great for comparing phones, VMs, and old browsers.",
    standard: "standard",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Run 50ms Test",
    code: `const end = performance.now() + 50;
let ops = 0, acc = 0;
while (performance.now() < end) {
  acc = (acc + Math.imul(ops, 2654435761)) | 0;
  ops++;
}`,
    detect: () => {
      const start = safeTry(() => performance.now(), Date.now());
      const deadline = start + 50;
      let ops = 0;
      let acc = 0;
      while ((safeTry(() => performance.now(), Date.now())) < deadline) {
        for (let k = 0; k < 2000; k++) {
          acc = (acc + Math.imul(ops + k, 2654435761)) | 0;
        }
        ops += 2000;
      }
      const elapsed = Math.max(1, (safeTry(() => performance.now(), Date.now())) - start);
      const kOpsPerMs = Math.round(ops / elapsed);
      return {
        display: `${kOpsPerMs.toLocaleString()} ops/ms (${(ops / 1e6).toFixed(2)}M ops in ${Math.round(elapsed)}ms)`,
        details: {
          "Throughput": `${kOpsPerMs.toLocaleString()} ops/ms`,
          "Total Iterations": ops.toLocaleString(),
          "Elapsed Time": `${elapsed.toFixed(1)} ms`,
          "Checksum": acc,
        },
      };
    },
  },
  {
    id: "l2-crypto-hash-bench",
    name: "Crypto Hashing & PoW Speed Benchmark",
    layer: "l2",
    category: "Compute & Performance",
    tags: ["crypto", "sha256", "sha512", "hash", "mining", "pow", "benchmark", "webcrypto", "opt-in"],
    summary: "Opt-in benchmark measuring hardware Web Crypto SHA-256/512 MB/s and JS Proof-of-Work hashes/sec.",
    explanation:
      "Demonstrates how fast a website can compute cryptographic hashes in your browser! Runs two short (~100ms) tests: (1) Native hardware-accelerated Web Crypto SHA-256 & SHA-512 throughput in MB/s (using your CPU's SHA-NI / ARMv8 Crypto instructions where available), and (2) small-nonce SHA-256 Proof-of-Work hash rate (hashes/sec) similar to browser anti-bot challenges (Altcha/Anubis) or historical JS/WASM crypto-miners.",
    privacyNote:
      "Hardware SHA throughput and PoW hash rate indirectly reveal CPU class (mobile vs desktop vs VM). Browser crypto-mining uses WASM + Web Workers, though it is still billions of times slower than Bitcoin ASICs.",
    standard: "standard",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Run Hash Benchmark",
    timeoutMs: 12000,
    code: `// 1. Hardware-accelerated Web Crypto SHA-256 throughput (64 KB blocks)
const block = new Uint8Array(65536);
await crypto.subtle.digest("SHA-256", block);

// 2. Small-nonce Proof-of-Work SHA-256 loop (hashes/sec)
const enc = new TextEncoder();
await crypto.subtle.digest("SHA-256", enc.encode("whoami:" + nonce));`,
    detect: async () => {
      if (typeof crypto === "undefined" || !crypto.subtle?.digest) {
        throw new UnsupportedError("Web Crypto API (crypto.subtle) unavailable (requires HTTPS)");
      }
      const now = () => safeTry(() => performance.now(), Date.now());

      // 1. Bulk SHA-256 throughput (64 KB block for ~90ms)
      const block = new Uint8Array(65536);
      for (let i = 0; i < block.length; i += 257) block[i] = i & 0xff;

      let sha256Blocks = 0;
      const t256 = now();
      while (now() - t256 < 90) {
        await crypto.subtle.digest("SHA-256", block);
        sha256Blocks++;
      }
      const dt256 = Math.max(1, now() - t256) / 1000;
      const sha256MBs = (sha256Blocks * 65536) / (1024 * 1024) / dt256;

      // 2. Bulk SHA-512 throughput (64 KB block for ~90ms)
      let sha512Blocks = 0;
      const t512 = now();
      while (now() - t512 < 90) {
        await crypto.subtle.digest("SHA-512", block);
        sha512Blocks++;
      }
      const dt512 = Math.max(1, now() - t512) / 1000;
      const sha512MBs = (sha512Blocks * 65536) / (1024 * 1024) / dt512;

      // 3. Small-message PoW hash rate (batching 16 concurrent micro-digests for ~90ms)
      const enc = new TextEncoder();
      let powHashes = 0;
      const tPow = now();
      while (now() - tPow < 90) {
        const batch: Promise<ArrayBuffer>[] = [];
        for (let b = 0; b < 16; b++) {
          batch.push(crypto.subtle.digest("SHA-256", enc.encode(`whoami:${powHashes + b}`)));
        }
        await Promise.all(batch);
        powHashes += 16;
      }
      const dtPow = Math.max(1, now() - tPow) / 1000;
      const hashesPerSec = Math.round(powHashes / dtPow);
      const kHs = (hashesPerSec / 1000).toFixed(1);

      const cores = safeTry(() => navigator.hardwareConcurrency || 1, 1);
      const estMultiCoreKHs = ((hashesPerSec * cores) / 1000).toFixed(1);

      return {
        display: `SHA-256: ${sha256MBs.toFixed(0)} MB/s · PoW: ${kHs} kH/s (1 thread)`,
        details: {
          "Web Crypto SHA-256 (Bulk)": `${sha256MBs.toFixed(1)} MB/s (${sha256Blocks} × 64KB)`,
          "Web Crypto SHA-512 (Bulk)": `${sha512MBs.toFixed(1)} MB/s (${sha512Blocks} × 64KB)`,
          "SHA-256 PoW Rate (1 thread)": `${hashesPerSec.toLocaleString()} hashes/sec (${kHs} kH/s)`,
          "Estimated All-Core PoW (Web Workers)": `~${estMultiCoreKHs} kH/s across ${cores} threads`,
          "Context":
            "Enough to solve a 16-bit anti-bot PoW in ~1–5s; still ~10^10× slower than a Bitcoin ASIC (~200 TH/s).",
        },
      };
    },
  },
];

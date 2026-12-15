import { safeTry } from "@/core/runner";
import { BlockedError, UnsupportedError, type ProbeDefinition } from "@/core/types";

// Minimal valid 8-byte WASM binary: magic (\0asm) + version (1)
const MINIMAL_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

// Minimal valid WASM binaries testing optional feature proposals
const WASM_SIMD = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
  0x03, 0x02, 0x01, 0x00, 0x0a, 0x0a, 0x01, 0x08, 0x00, 0x41, 0x00, 0xfd, 0x0f, 0x26, 0x0b,
]);

const WASM_BULK_MEM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
  0x03, 0x02, 0x01, 0x00, 0x05, 0x03, 0x01, 0x00, 0x01, 0x0a, 0x0e, 0x01, 0x0c, 0x00,
  0x41, 0x00, 0x41, 0x00, 0x41, 0x00, 0xfc, 0x0b, 0x00, 0x0b,
]);

const WASM_MULTI_VALUE = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x06, 0x01, 0x60, 0x00, 0x02,
  0x7f, 0x7f, 0x03, 0x02, 0x01, 0x00, 0x0a, 0x08, 0x01, 0x06, 0x00, 0x41, 0x00, 0x41, 0x00, 0x0b,
]);

const WASM_REF_TYPES = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x05, 0x01, 0x60, 0x00, 0x01,
  0x6f, 0x03, 0x02, 0x01, 0x00, 0x0a, 0x06, 0x01, 0x04, 0x00, 0xd0, 0x6f, 0x0b,
]);

export const l2WasmProbes: ProbeDefinition[] = [
  {
    id: "l2-wasm-core",
    name: "WebAssembly Execution Test",
    layer: "l2",
    category: "WebAssembly (WASM)",
    tags: ["wasm", "webassembly", "noscript", "tor", "csp", "jit"],
    summary: "Compiles & instantiates a real 8-byte WASM binary to detect NoScript/CSP blocks.",
    explanation:
      "Simply checking typeof WebAssembly isn't enough—NoScript and strict CSP headers often block compilation even when the global exists. Actually instantiating a minimal valid module proves whether WASM execution works.",
    privacyNote:
      "Tor Browser 'Safer/Safest' and NoScript disable WebAssembly to shrink JIT and memory attack surfaces.",
    standard: "standard",
    updateMode: "static",
    lazy: true,
    code: `const bytes = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
const valid = WebAssembly.validate(bytes);
const { instance } = await WebAssembly.instantiate(bytes);`,
    detect: async () => {
      if (typeof WebAssembly !== "object") {
        throw new UnsupportedError("WebAssembly global unavailable");
      }
      const valid = safeTry(() => WebAssembly.validate(MINIMAL_WASM), false);
      if (!valid) {
        throw new BlockedError("WebAssembly.validate() returned false");
      }
      try {
        await WebAssembly.instantiate(MINIMAL_WASM);
      } catch (e) {
        throw new BlockedError(
          `Blocked during instantiation (${e instanceof Error ? e.message : "CSP/NoScript"})`
        );
      }
      return {
        display: "Enabled (8-byte module compiled & instantiated)",
        details: {
          "Global Present": "Yes",
          "Binary Validation": "Passed",
          "Instantiation": "Succeeded (not blocked by CSP/NoScript)",
          "Streaming API": typeof WebAssembly.instantiateStreaming === "function" ? "Supported" : "No",
        },
      };
    },
  },
  {
    id: "l2-wasm-extensions",
    name: "WASM Proposals & Extensions",
    layer: "l2",
    category: "WebAssembly (WASM)",
    tags: ["wasm", "simd", "threads", "bigint", "bulk-memory", "multi-value"],
    summary: "Tests WASM SIMD 128-bit, Threads (SharedArrayBuffer), Bulk Memory, and Reference Types.",
    explanation:
      "Probes optional WebAssembly extensions using tiny spec-compliant test binaries via WebAssembly.validate(), differentiating modern engines from older or restricted runtimes.",
    standard: "standard",
    updateMode: "static",
    lazy: true,
    code: `WebAssembly.validate(simdModuleBytes);
const threads = typeof SharedArrayBuffer !== "undefined" && typeof Atomics !== "undefined";`,
    detect: () => {
      if (typeof WebAssembly !== "object" || typeof WebAssembly.validate !== "function") {
        throw new UnsupportedError("WebAssembly unavailable");
      }
      const simd = safeTry(() => WebAssembly.validate(WASM_SIMD), false);
      const bulk = safeTry(() => WebAssembly.validate(WASM_BULK_MEM), false);
      const multi = safeTry(() => WebAssembly.validate(WASM_MULTI_VALUE), false);
      const refTypes = safeTry(() => WebAssembly.validate(WASM_REF_TYPES), false);
      const threads =
        typeof SharedArrayBuffer !== "undefined" &&
        typeof Atomics !== "undefined" &&
        safeTry(() => !!(window as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated, false);
      const bigint = typeof BigInt !== "undefined";

      const items: [string, boolean][] = [
        ["SIMD", simd],
        ["Threads", threads],
        ["BulkMem", bulk],
        ["MultiVal", multi],
        ["RefTypes", refTypes],
        ["BigInt", bigint],
      ];
      const passed = items.filter((x) => x[1]).length;
      const details: Record<string, string> = {};
      items.forEach(([k, v]) => {
        details[k] = v ? "Supported" : "Unavailable";
      });
      return {
        display: `${passed}/${items.length} · ${items.slice(0, 4).map(([k, v]) => `${v ? "✓" : "✕"} ${k}`).join("  ")}`,
        details,
      };
    },
  },
];

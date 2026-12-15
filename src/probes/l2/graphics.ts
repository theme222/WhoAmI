import { fnv1aHash, safeTry } from "@/core/runner";
import { BlockedError, UnsupportedError, type ProbeDefinition } from "@/core/types";

function drawCanvasSample(): string {
  const canvas = document.createElement("canvas");
  canvas.width = 240;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new UnsupportedError("Canvas 2D context unavailable");
  ctx.textBaseline = "top";
  ctx.font = "14px sans-serif";
  ctx.fillStyle = "#f2c656";
  ctx.fillRect(10, 6, 110, 26);
  ctx.fillStyle = "#29364a";
  ctx.fillText("WhoAmI? 0123456789 ☀", 14, 12);
  ctx.strokeStyle = "#ee6c7d";
  ctx.beginPath();
  ctx.arc(200, 24, 14, 0, Math.PI * 1.5);
  ctx.stroke();
  return canvas.toDataURL();
}

export const l2GraphicsProbes: ProbeDefinition[] = [
  {
    id: "l2-canvas-2d",
    name: "Canvas 2D Fingerprint & Noise Check",
    layer: "l2",
    category: "Canvas & WebGL / WebGPU",
    tags: ["canvas", "fingerprint", "brave", "librewolf", "tor", "randomization", "offscreencanvas"],
    summary: "Hashes a 2D canvas draw twice to detect anti-fingerprinting pixel noise.",
    explanation:
      "Browsers render subpixel fonts and shapes slightly differently across GPUs and OSes. Drawing the exact same scene twice catches privacy browsers (Brave Shields, LibreWolf, CanvasBlocker) that inject random per-readback pixel noise.",
    privacyNote:
      "Canvas fingerprinting is one of the most common passive tracking vectors; differing hashes across two identical draws prove noise protection is active.",
    standard: "standard",
    updateMode: "static",
    lazy: true,
    code: `const a = drawSample().toDataURL();
const b = drawSample().toDataURL();
const randomized = a !== b;`,
    detect: () => {
      if (typeof document === "undefined") {
        throw new UnsupportedError("DOM unavailable");
      }
      let first = "";
      let second = "";
      try {
        first = drawCanvasSample();
        second = drawCanvasSample();
      } catch (e) {
        if (e instanceof UnsupportedError) throw e;
        throw new BlockedError(
          `Canvas readback blocked (${e instanceof Error ? e.message : "policy"})`
        );
      }
      const hash1 = fnv1aHash(first);
      const hash2 = fnv1aHash(second);
      const randomized = hash1 !== hash2;
      const offscreen = typeof OffscreenCanvas !== "undefined";
      return {
        display: randomized
          ? `Anti-Fingerprint Noise Active (#${hash1} ≠ #${hash2})`
          : `Deterministic (Trackable) · Hash #${hash1}`,
        flagged: randomized,
        details: {
          "Inferred Protection": randomized
            ? "Canvas randomization active (e.g. Brave Shields / LibreWolf / CanvasBlocker)"
            : "Unprotected deterministic canvas (stable across renders)",
          "How It Was Inferred":
            "Drew the exact same text/arc scene twice; differing pixel hashes prove per-readback noise injection.",
          "Render 1 Hash": `#${hash1}`,
          "Render 2 Hash": `#${hash2}`,
          "OffscreenCanvas": offscreen ? "Supported" : "Unsupported",
        },
      };
    },
  },
  {
    id: "l2-webgl-gpu",
    name: "GPU Vendor & Renderer (WebGL)",
    layer: "l2",
    category: "Canvas & WebGL / WebGPU",
    tags: ["gpu", "webgl", "webgl2", "graphics", "renderer", "nvidia", "amd", "intel", "apple", "mesa"],
    summary: "Reads unmasked GPU/driver strings via WebGL and immediately disposes context.",
    explanation:
      "Queries WEBGL_debug_renderer_info along with WebGL 1/2 capabilities and max texture limits, then immediately calls WEBGL_lose_context so zero GPU memory stays allocated.",
    privacyNote:
      "Exact GPU model and driver strings provide high hardware entropy; hardened browsers spoof this as 'Mozilla' or disable WebGL.",
    standard: "standard",
    updateMode: "static",
    lazy: true,
    code: `const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
const dbg = gl.getExtension("WEBGL_debug_renderer_info");
const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
gl.getExtension("WEBGL_lose_context")?.loseContext();`,
    detect: () => {
      if (typeof document === "undefined") throw new UnsupportedError("DOM unavailable");
      const canvas = document.createElement("canvas");
      const gl2 = safeTry(() => canvas.getContext("webgl2"), null);
      const gl = gl2 || safeTry(() => canvas.getContext("webgl") || canvas.getContext("experimental-webgl"), null) as WebGLRenderingContext | null;
      if (!gl) {
        throw new UnsupportedError("WebGL 1 & 2 disabled or unavailable");
      }

      const dbg = safeTry(() => gl.getExtension("WEBGL_debug_renderer_info"), null);
      const vendor = String(
        dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR) || "Unknown"
      );
      const renderer = String(
        dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || "Unknown"
      );
      const version = String(gl.getParameter(gl.VERSION) || "Unknown");
      const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0);
      const exts = safeTry(() => gl.getSupportedExtensions() || [], []);
      const hash = fnv1aHash(`${vendor}|${renderer}|${maxTex}|${exts.join(",")}`);

      // Explicit GPU cleanup so low-end / software GPUs keep zero contexts allocated
      safeTry(() => gl.getExtension("WEBGL_lose_context")?.loseContext(), undefined);

      const combinedGpu = `${vendor} ${renderer}`;
      let gpuClass = "Hardware GPU";
      if (/SwiftShader|llvmpipe|Software|Microsoft Basic Render/i.test(combinedGpu)) {
        gpuClass = "Software Renderer (CPU Emulated)";
      } else if (/NVIDIA|GeForce|RTX|GTX|Quadro/i.test(combinedGpu)) {
        gpuClass = "NVIDIA Hardware GPU";
      } else if (/AMD|Radeon|RADV/i.test(combinedGpu)) {
        gpuClass = "AMD Hardware GPU";
      } else if (/Apple/i.test(combinedGpu)) {
        gpuClass = "Apple Silicon / Metal GPU";
      } else if (/Intel|Iris|UHD|Mesa Intel/i.test(combinedGpu)) {
        gpuClass = "Intel Integrated / Arc GPU";
      } else if (/Adreno|Mali|PowerVR/i.test(combinedGpu)) {
        gpuClass = "Mobile GPU";
      }

      return {
        display: `${gpuClass} · ${renderer}`,
        raw: { vendor, renderer, webgl2: !!gl2, gpuClass },
        details: {
          "Inferred GPU Class": gpuClass,
          "How It Was Inferred":
            "Matched vendor/driver tokens (ANGLE, Mesa RADV/llvmpipe, SwiftShader, Metal) against UNMASKED_RENDERER_WEBGL.",
          "Unmasked Renderer": renderer,
          "Unmasked Vendor": vendor,
          "WebGL Version": gl2 ? `WebGL 2 (${version})` : `WebGL 1 (${version})`,
          "Max Texture Size": `${maxTex} × ${maxTex} px`,
          "Extensions Count": exts.length,
          "Capability Hash": `#${hash}`,
        },
      };
    },
  },
  {
    id: "l2-webgpu",
    name: "WebGPU Adapter & Limits",
    layer: "l2",
    category: "Canvas & WebGL / WebGPU",
    tags: ["webgpu", "gpu", "adapter", "compute", "vulkan", "metal", "dx12"],
    summary: "Checks next-gen WebGPU availability and requests adapter metadata.",
    explanation:
      "navigator.gpu exposes modern Vulkan/Metal/D3D12 compute capabilities and hardware adapter info (vendor, architecture, device) in newer browser builds.",
    standard: "experimental",
    updateMode: "static",
    lazy: true,
    code: `const adapter = await navigator.gpu?.requestAdapter();
console.log(adapter?.info, adapter?.features.size);`,
    detect: async () => {
      const gpu = safeTry(
        () =>
          (
            navigator as unknown as {
              gpu?: {
                requestAdapter?: () => Promise<{
                  info?: Record<string, string>;
                  features?: Set<string>;
                  limits?: { maxTextureDimension2D?: number; maxBufferSize?: number };
                } | null>;
              };
            }
          ).gpu,
        undefined
      );
      if (!gpu?.requestAdapter) {
        throw new UnsupportedError("WebGPU (navigator.gpu) unsupported");
      }
      const adapter = await gpu.requestAdapter();
      if (!adapter) {
        throw new UnsupportedError("WebGPU API present, but no GPU adapter returned");
      }
      const info = adapter.info || {};
      const label = [info.vendor, info.architecture, info.description || info.device]
        .filter(Boolean)
        .join(" · ");
      const featCount = adapter.features?.size ?? 0;
      return {
        display: label || `Adapter active (${featCount} features)`,
        details: {
          Vendor: info.vendor || "Hidden / N/A",
          Architecture: info.architecture || "Hidden / N/A",
          Device: info.device || "Hidden / N/A",
          Description: info.description || "Hidden / N/A",
          "Supported Features": featCount,
          "Max 2D Texture": adapter.limits?.maxTextureDimension2D
            ? `${adapter.limits.maxTextureDimension2D} px`
            : "N/A",
        },
      };
    },
  },
];

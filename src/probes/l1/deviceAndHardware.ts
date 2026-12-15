import { safeTry } from "@/core/runner";
import { UnsupportedError, type ProbeDefinition, type ProbeValue } from "@/core/types";

interface BatteryManager extends EventTarget {
  charging: boolean;
  chargingTime: number;
  dischargingTime: number;
  level: number;
}

export function detectOSName(ua: string, platform: string): string {
  if (/Windows NT 10/i.test(ua)) return "Windows 10/11";
  if (/Windows NT 6\.3/i.test(ua)) return "Windows 8.1";
  if (/Windows NT 6\.1/i.test(ua)) return "Windows 7";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Android ([\d.]+)/i.test(ua)) return `Android ${ua.match(/Android ([\d.]+)/i)?.[1] || ""}`;
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS / iPadOS";
  if (/CrOS/i.test(ua)) return "ChromeOS";
  if (/Mac OS X/i.test(ua)) return "macOS";
  if (/Linux/i.test(ua)) return "Linux";
  return platform || "Unknown OS";
}

function formatBattery(b: BatteryManager): ProbeValue {
  const pct = Math.round(b.level * 100);
  const state = b.charging ? "Charging" : "Discharging";
  const fmtSec = (s: number) =>
    !isFinite(s) || s === 0 ? "N/A" : `${Math.floor(s / 60)} min`;
  return {
    display: `${pct}% · ${state}`,
    details: {
      Level: `${pct}%`,
      Charging: b.charging ? "Yes" : "No",
      "Time to Full": fmtSec(b.chargingTime),
      "Time Remaining": fmtSec(b.dischargingTime),
    },
  };
}

function readGamepads(): ProbeValue {
  if (typeof navigator === "undefined" || !navigator.getGamepads) {
    throw new UnsupportedError("Gamepad API unsupported");
  }
  const pads = Array.from(navigator.getGamepads() || []).filter(Boolean) as Gamepad[];
  if (!pads.length) {
    return {
      display: "0 gamepads connected",
      details: { Connected: 0, Hint: "Press any button on a controller to wake it" },
    };
  }
  const details: Record<string, string | number> = { Connected: pads.length };
  pads.forEach((p, i) => {
    details[`Pad #${i + 1}`] = `${p.id} (${p.buttons.length} btns, ${p.axes.length} axes)`;
  });
  return {
    display: `${pads.length} connected · ${pads[0].id}`,
    details,
  };
}

let lastLoopTime = 0;
let lastLagMs = 0;

export const l1DeviceAndHardwareProbes: ProbeDefinition[] = [
  {
    id: "l1-os-device",
    name: "Operating System & Platform",
    layer: "l1",
    category: "OS & Device",
    tags: ["os", "windows", "macos", "linux", "android", "ios", "platform", "device", "mobile"],
    summary: "Detected OS, navigator.platform token, and device form factor.",
    explanation:
      "Combines User-Agent parsing, navigator.platform (deprecated but widely exposed), and touch/viewport heuristics to identify your OS and form factor.",
    standard: "standard",
    updateMode: "static",
    code: `navigator.platform;
navigator.userAgent;
navigator.maxTouchPoints;`,
    detect: () => {
      const ua = safeTry(() => navigator.userAgent || "", "");
      const platform = safeTry(() => navigator.platform || "Unknown", "Unknown");
      const os = detectOSName(ua, platform);
      const isTablet = /iPad|Tablet|PlayBook/i.test(ua);
      const isMobile = !isTablet && /Mobi|Android|iPhone|iPod/i.test(ua);
      const formFactor = isTablet ? "Tablet" : isMobile ? "Mobile" : "Desktop";
      const touch = safeTry(() => navigator.maxTouchPoints ?? 0, 0);
      return {
        display: `${os} · ${formFactor} (${platform})`,
        details: {
          "Operating System": os,
          "Form Factor": formFactor,
          "navigator.platform": platform,
          "Max Touch Points": touch,
          "PointerEvent API": typeof PointerEvent !== "undefined" ? "Supported" : "No",
        },
      };
    },
  },
  {
    id: "l1-cpu-ram",
    name: "CPU Cores & Device Memory",
    layer: "l1",
    category: "Hardware Basics",
    tags: ["cpu", "cores", "hardwareConcurrency", "ram", "memory", "deviceMemory"],
    summary: "Logical CPU thread count and coarse system RAM tier.",
    explanation:
      "navigator.hardwareConcurrency returns the number of logical CPU cores available for threads. navigator.deviceMemory (Chromium) returns a rounded power-of-two RAM bucket capped at 8 GB to reduce fingerprinting.",
    privacyNote:
      "Tor Browser and some hardened Firefox configs spoof hardwareConcurrency to 2 or 4.",
    standard: "standard",
    updateMode: "static",
    code: `navigator.hardwareConcurrency; // Logical threads
navigator.deviceMemory;        // Chromium-only GB bucket (capped at 8)`,
    detect: () => {
      const cores = safeTry(() => navigator.hardwareConcurrency, undefined);
      const mem = safeTry(
        () => (navigator as unknown as { deviceMemory?: number }).deviceMemory,
        undefined
      );
      if (cores === undefined && mem === undefined) {
        throw new UnsupportedError("CPU and RAM APIs unavailable");
      }
      return {
        display: `${cores ?? "?"} logical cores · ${mem ? `${mem} GB RAM (capped)` : "RAM API unsupported"}`,
        details: {
          "hardwareConcurrency": cores ?? "Unsupported",
          "deviceMemory": mem ? `${mem} GB (power-of-2, max 8 GB)` : "Unsupported (Chromium-only)",
        },
      };
    },
  },
  {
    id: "l1-battery",
    name: "Battery Status",
    layer: "l1",
    category: "Hardware Basics",
    tags: ["battery", "power", "charging", "level", "live"],
    summary: "Live battery charge percentage, charging state, and remaining time.",
    explanation:
      "The Battery Status API (Chromium) exposes charge level and charging state with live event listeners. Firefox and Safari deliberately removed it due to short-term tracking risks.",
    privacyNote:
      "Precise battery level and discharge seconds can correlate sessions across tabs/incognito windows.",
    standard: "non-standard",
    updateMode: "hook",
    code: `const battery = await navigator.getBattery();
console.log(battery.level * 100 + "%", battery.charging);
battery.addEventListener("levelchange", update);`,
    detect: async () => {
      const getBattery = safeTry(
        () => (navigator as unknown as { getBattery?: () => Promise<BatteryManager> }).getBattery,
        undefined
      );
      if (!getBattery) {
        throw new UnsupportedError("Battery Status API unsupported (blocked in Firefox/Safari)");
      }
      const b = await getBattery.call(navigator);
      return formatBattery(b);
    },
    subscribe: (emit) => {
      let cleanup: (() => void) | undefined;
      const getBattery = safeTry(
        () => (navigator as unknown as { getBattery?: () => Promise<BatteryManager> }).getBattery,
        undefined
      );
      if (!getBattery) return;
      getBattery
        .call(navigator)
        .then((b) => {
          const onUpdate = () => emit(formatBattery(b));
          b.addEventListener("levelchange", onUpdate);
          b.addEventListener("chargingchange", onUpdate);
          b.addEventListener("chargingtimechange", onUpdate);
          b.addEventListener("dischargingtimechange", onUpdate);
          cleanup = () => {
            b.removeEventListener("levelchange", onUpdate);
            b.removeEventListener("chargingchange", onUpdate);
            b.removeEventListener("chargingtimechange", onUpdate);
            b.removeEventListener("dischargingtimechange", onUpdate);
          };
        })
        .catch(() => {});
      return () => cleanup?.();
    },
  },
  {
    id: "l1-js-heap",
    name: "Tab JS Heap Memory",
    layer: "l1",
    category: "Hardware Basics",
    tags: ["memory", "heap", "ram", "performance", "live", "usage"],
    summary: "Live JavaScript heap allocation and limit for this tab (pauses in background).",
    explanation:
      "Browsers hide true OS RAM usage for security, but Chromium exposes this tab's V8 JavaScript heap via performance.memory (used, allocated, and heap ceiling). Automatically pauses polling when the tab is hidden.",
    standard: "non-standard",
    updateMode: "poll",
    pollIntervalMs: 3000,
    code: `const mem = performance.memory; // Chromium only
console.log((mem.usedJSHeapSize / 1048576).toFixed(1) + " MB");`,
    detect: () => {
      const mem = safeTry(
        () =>
          (
            performance as unknown as {
              memory?: {
                usedJSHeapSize: number;
                totalJSHeapSize: number;
                jsHeapSizeLimit: number;
              };
            }
          ).memory,
        undefined
      );
      if (!mem) {
        throw new UnsupportedError("performance.memory unsupported (Chromium-only)");
      }
      const mb = (n: number) => `${(n / (1024 * 1024)).toFixed(1)} MB`;
      const pct = Math.round((mem.usedJSHeapSize / mem.jsHeapSizeLimit) * 100);
      return {
        display: `${mb(mem.usedJSHeapSize)} used / ${mb(mem.jsHeapSizeLimit)} limit (${pct}%)`,
        details: {
          "Used JS Heap": mb(mem.usedJSHeapSize),
          "Allocated JS Heap": mb(mem.totalJSHeapSize),
          "JS Heap Limit": mb(mem.jsHeapSizeLimit),
          "Note": "OS-wide RAM % is hidden by browser sandboxes",
        },
      };
    },
  },
  {
    id: "l1-event-loop",
    name: "Main-Thread Event-Loop Jitter",
    layer: "l1",
    category: "Hardware Basics",
    tags: ["cpu", "usage", "lag", "jitter", "performance", "main-thread", "live"],
    summary: "Live scheduling drift indicating main-thread load (works in every browser).",
    explanation:
      "Because browsers block real OS CPU % readings to prevent side-channel attacks, measuring how many milliseconds a periodic timer drifts past its scheduled tick gives a lightweight real-time signal of main-thread contention.",
    standard: "standard",
    updateMode: "poll",
    pollIntervalMs: 2500,
    code: `const expected = performance.now() + 2500;
setTimeout(() => {
  const lagMs = Math.max(0, performance.now() - expected);
}, 2500);`,
    detect: () => {
      const now = safeTry(() => performance.now(), Date.now());
      if (lastLoopTime > 0) {
        const elapsed = now - lastLoopTime;
        lastLagMs = Math.max(0, Math.round(elapsed - 2500));
      }
      lastLoopTime = now;
      const health = lastLagMs < 15 ? "Smooth" : lastLagMs < 60 ? "Moderate load" : "Busy / Throttled";
      return {
        display: `${lastLagMs} ms drift · ${health}`,
        details: {
          "Measured Timer Drift": `${lastLagMs} ms`,
          "Responsiveness": health,
          "Note": "True OS CPU % is intentionally hidden by browsers",
        },
      };
    },
  },
  {
    id: "l1-gamepads",
    name: "Connected Gamepads",
    layer: "l1",
    category: "Hardware Basics",
    tags: ["gamepad", "controller", "xbox", "playstation", "joystick", "live"],
    summary: "Detects connected game controllers live as they wake or plug in.",
    explanation:
      "navigator.getGamepads() reports active controllers along with their USB/Bluetooth product strings, button counts, and axis counts once a user presses a button.",
    standard: "standard",
    updateMode: "hook",
    code: `window.addEventListener("gamepadconnected", (e) => {
  console.log(e.gamepad.id, e.gamepad.buttons.length);
});`,
    detect: () => readGamepads(),
    subscribe: (emit) => {
      const onChange = () => {
        try {
          emit(readGamepads());
        } catch {
          // ignore
        }
      };
      window.addEventListener("gamepadconnected", onChange);
      window.addEventListener("gamepaddisconnected", onChange);
      return () => {
        window.removeEventListener("gamepadconnected", onChange);
        window.removeEventListener("gamepaddisconnected", onChange);
      };
    },
  },
];

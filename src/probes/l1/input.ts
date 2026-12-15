import type { ProbeDefinition, ProbeValue } from "@/core/types";

interface InputTrackerState {
  x: number;
  y: number;
  clicks: number;
  lastButton: string;
  pointerType: string;
  lastKey: string;
  lastCode: string;
  keyCount: number;
}

const tracker: InputTrackerState = {
  x: 0,
  y: 0,
  clicks: 0,
  lastButton: "None",
  pointerType: "unknown",
  lastKey: "None",
  lastCode: "—",
  keyCount: 0,
};

function buttonName(btn: number): string {
  switch (btn) {
    case 0:
      return "Left";
    case 1:
      return "Middle";
    case 2:
      return "Right";
    case 3:
      return "Back (M4)";
    case 4:
      return "Forward (M5)";
    default:
      return `Button ${btn}`;
  }
}

function formatInputValue(): ProbeValue {
  const pos = `(${tracker.x}, ${tracker.y})`;
  const keyStr = tracker.lastKey !== "None" ? `${tracker.lastCode} ("${tracker.lastKey}")` : "No key yet";
  return {
    display: `Mouse ${pos} · ${tracker.clicks} clicks · Key: ${keyStr}`,
    details: {
      "Pointer Position (clientX, clientY)": pos,
      "Pointer Type": tracker.pointerType,
      "Total Clicks": tracker.clicks,
      "Last Mouse Button": tracker.lastButton,
      "Last Key (event.key)": tracker.lastKey,
      "Physical Key (event.code)": tracker.lastCode,
      "Total Key Presses": tracker.keyCount,
    },
  };
}

export const l1InputProbes: ProbeDefinition[] = [
  {
    id: "l1-input-tester",
    name: "Mouse, Clicks & Keyboard Tester",
    layer: "l1",
    category: "Live Input & Key Tester",
    tags: ["mouse", "cursor", "pointer", "click", "keyboard", "key", "tester", "live", "input"],
    summary: "Tracks live pointer coordinates, clicks, and keypresses — click to open the full interactive Key & Mouse Tester.",
    explanation:
      "Websites receive real-time pointermove, pointerdown, keydown, and keyup events whenever you interact with a page, exposing cursor trajectories, mouse buttons (including Back/Forward side buttons), physical key codes (event.code), and modifier states. Click this card to open the interactive Keyboard & Mouse Tester.",
    privacyNote:
      "Keystroke dynamics (hold duration and flight time between keys) and mouse movement curves are used by behavioral biometrics and anti-bot systems.",
    standard: "standard",
    updateMode: "hook",
    code: `window.addEventListener("pointermove", (e) => {
  console.log(e.clientX, e.clientY, e.pointerType);
});
window.addEventListener("keydown", (e) => {
  console.log({ key: e.key, code: e.code, location: e.location });
});`,
    detect: () => formatInputValue(),
    subscribe: (emit) => {
      if (typeof window === "undefined") return;
      let lastMoveEmit = 0;

      const onPointerMove = (e: PointerEvent) => {
        tracker.x = Math.round(e.clientX);
        tracker.y = Math.round(e.clientY);
        tracker.pointerType = e.pointerType || "mouse";
        const now = Date.now();
        // Throttle card text updates to ~15fps so potato CPUs never choke
        if (now - lastMoveEmit >= 65) {
          lastMoveEmit = now;
          emit(formatInputValue());
        }
      };

      const onPointerDown = (e: PointerEvent) => {
        tracker.x = Math.round(e.clientX);
        tracker.y = Math.round(e.clientY);
        tracker.pointerType = e.pointerType || "mouse";
        tracker.clicks += 1;
        tracker.lastButton = buttonName(e.button);
        emit(formatInputValue());
      };

      const onKeyDown = (e: KeyboardEvent) => {
        tracker.lastKey = e.key === " " ? "Space" : e.key;
        tracker.lastCode = e.code || e.key;
        tracker.keyCount += 1;
        emit(formatInputValue());
      };

      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerdown", onPointerDown, { passive: true });
      window.addEventListener("keydown", onKeyDown);

      return () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("keydown", onKeyDown);
      };
    },
  },
];

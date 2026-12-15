import { useEffect, useState } from "preact/hooks";

interface KeyDef {
  code: string;
  label: string;
  w?: number;
}

const KEY_ROWS: KeyDef[][] = [
  [
    { code: "Escape", label: "Esc" },
    { code: "F1", label: "F1" },
    { code: "F2", label: "F2" },
    { code: "F3", label: "F3" },
    { code: "F4", label: "F4" },
    { code: "F5", label: "F5" },
    { code: "F6", label: "F6" },
    { code: "F7", label: "F7" },
    { code: "F8", label: "F8" },
    { code: "F9", label: "F9" },
    { code: "F10", label: "F10" },
    { code: "F11", label: "F11" },
    { code: "F12", label: "F12" },
    { code: "Delete", label: "Del" },
  ],
  [
    { code: "Backquote", label: "`" },
    { code: "Digit1", label: "1" },
    { code: "Digit2", label: "2" },
    { code: "Digit3", label: "3" },
    { code: "Digit4", label: "4" },
    { code: "Digit5", label: "5" },
    { code: "Digit6", label: "6" },
    { code: "Digit7", label: "7" },
    { code: "Digit8", label: "8" },
    { code: "Digit9", label: "9" },
    { code: "Digit0", label: "0" },
    { code: "Minus", label: "-" },
    { code: "Equal", label: "=" },
    { code: "Backspace", label: "Bksp", w: 2 },
  ],
  [
    { code: "Tab", label: "Tab", w: 1.5 },
    { code: "KeyQ", label: "Q" },
    { code: "KeyW", label: "W" },
    { code: "KeyE", label: "E" },
    { code: "KeyR", label: "R" },
    { code: "KeyT", label: "T" },
    { code: "KeyY", label: "Y" },
    { code: "KeyU", label: "U" },
    { code: "KeyI", label: "I" },
    { code: "KeyO", label: "O" },
    { code: "KeyP", label: "P" },
    { code: "BracketLeft", label: "[" },
    { code: "BracketRight", label: "]" },
    { code: "Backslash", label: "\\", w: 1.5 },
  ],
  [
    { code: "CapsLock", label: "Caps", w: 1.75 },
    { code: "KeyA", label: "A" },
    { code: "KeyS", label: "S" },
    { code: "KeyD", label: "D" },
    { code: "KeyF", label: "F" },
    { code: "KeyG", label: "G" },
    { code: "KeyH", label: "H" },
    { code: "KeyJ", label: "J" },
    { code: "KeyK", label: "K" },
    { code: "KeyL", label: "L" },
    { code: "Semicolon", label: ";" },
    { code: "Quote", label: "'" },
    { code: "Enter", label: "Enter", w: 2.25 },
  ],
  [
    { code: "ShiftLeft", label: "Shift", w: 2.25 },
    { code: "KeyZ", label: "Z" },
    { code: "KeyX", label: "X" },
    { code: "KeyC", label: "C" },
    { code: "KeyV", label: "V" },
    { code: "KeyB", label: "B" },
    { code: "KeyN", label: "N" },
    { code: "KeyM", label: "M" },
    { code: "Comma", label: "," },
    { code: "Period", label: "." },
    { code: "Slash", label: "/" },
    { code: "ShiftRight", label: "Shift", w: 1.75 },
    { code: "ArrowUp", label: "↑" },
  ],
  [
    { code: "ControlLeft", label: "Ctrl", w: 1.25 },
    { code: "MetaLeft", label: "Meta", w: 1.25 },
    { code: "AltLeft", label: "Alt", w: 1.25 },
    { code: "Space", label: "Space", w: 5 },
    { code: "AltRight", label: "Alt", w: 1.25 },
    { code: "ControlRight", label: "Ctrl", w: 1.25 },
    { code: "ArrowLeft", label: "←" },
    { code: "ArrowDown", label: "↓" },
    { code: "ArrowRight", label: "→" },
  ],
];

const MOUSE_BUTTONS = [
  { bit: 1, label: "Left (M1)" },
  { bit: 4, label: "Middle (M3)" },
  { bit: 2, label: "Right (M2)" },
  { bit: 8, label: "Back (M4)" },
  { bit: 16, label: "Forward (M5)" },
];

interface KeyEventSnapshot {
  key: string;
  code: string;
  location: string;
  repeat: boolean;
  mods: string;
}

interface InputTesterProps {
  captureKeys: boolean;
  onToggleCapture: (next: boolean) => void;
}

function locationLabel(loc: number): string {
  if (loc === 1) return "Left (1)";
  if (loc === 2) return "Right (2)";
  if (loc === 3) return "Numpad (3)";
  return "Standard (0)";
}

export function InputTester({ captureKeys, onToggleCapture }: InputTesterProps) {
  const [pressed, setPressed] = useState<Set<string>>(() => new Set());
  const [tested, setTested] = useState<Set<string>>(() => new Set());
  const [history, setHistory] = useState<string[]>([]);
  const [lastEvent, setLastEvent] = useState<KeyEventSnapshot | null>(null);

  const [mousePos, setMousePos] = useState({ cx: 0, cy: 0, sx: 0, sy: 0, type: "mouse" });
  const [buttonsMask, setButtonsMask] = useState(0);
  const [testedButtons, setTestedButtons] = useState(0);
  const [wheelDir, setWheelDir] = useState("—");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (captureKeys) {
        e.preventDefault();
        e.stopPropagation();
      }
      const code = e.code || e.key;
      setPressed((prev) => {
        const next = new Set(prev);
        next.add(code);
        return next;
      });
      setTested((prev) => {
        if (prev.has(code)) return prev;
        const next = new Set(prev);
        next.add(code);
        return next;
      });
      setHistory((prev) => [code, ...prev.slice(0, 9)]);
      const mods = [
        e.ctrlKey && "Ctrl",
        e.shiftKey && "Shift",
        e.altKey && "Alt",
        e.metaKey && "Meta",
      ]
        .filter(Boolean)
        .join(" + ");
      setLastEvent({
        key: e.key === " " ? "Space (\" \")" : e.key,
        code,
        location: locationLabel(e.location),
        repeat: e.repeat,
        mods: mods || "None",
      });
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (captureKeys) {
        e.preventDefault();
        e.stopPropagation();
      }
      const code = e.code || e.key;
      setPressed((prev) => {
        if (!prev.has(code)) return prev;
        const next = new Set(prev);
        next.delete(code);
        return next;
      });
    };

    const onBlur = () => {
      setPressed(new Set());
      setButtonsMask(0);
    };

    const onPointerMove = (e: PointerEvent) => {
      setMousePos({
        cx: Math.round(e.clientX),
        cy: Math.round(e.clientY),
        sx: Math.round(e.screenX),
        sy: Math.round(e.screenY),
        type: e.pointerType || "mouse",
      });
      setButtonsMask(e.buttons);
    };

    const onPointerDown = (e: PointerEvent) => {
      setButtonsMask(e.buttons);
      setTestedButtons((prev) => prev | e.buttons);
    };

    const onPointerUp = (e: PointerEvent) => {
      setButtonsMask(e.buttons);
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });

    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [captureKeys]);

  const resetAll = () => {
    setPressed(new Set());
    setTested(new Set());
    setHistory([]);
    setLastEvent(null);
    setTestedButtons(0);
    setWheelDir("—");
  };

  return (
    <div class="input-tester">
      <div class="section-label">
        <span>Interactive Key &amp; Mouse Tester ({tested.size} keys tested)</span>
        <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
          <button
            type="button"
            class={captureKeys ? "pill-action" : "pill-secondary"}
            onClick={() => onToggleCapture(!captureKeys)}
            title="Prevent Esc, Tab, Space, and function keys from leaving the tester"
          >
            {captureKeys ? "Keys Locked (Testing Esc/Tab)" : "Lock Keys (Test Esc/Tab)"}
          </button>
          <button type="button" class="pill-secondary" onClick={resetAll}>
            Reset
          </button>
        </div>
      </div>

      {/* Mouse / Pointer Pad */}
      <div
        class="mouse-pad"
        onContextMenu={(e) => e.preventDefault()}
        onWheel={(e) => {
          setWheelDir(e.deltaY < 0 ? "Scroll Up" : e.deltaY > 0 ? "Scroll Down" : "Horizontal");
        }}
      >
        <div class="mouse-stats">
          <span>
            Client: <strong>{mousePos.cx}, {mousePos.cy}</strong>
          </span>
          <span>
            Screen: <strong>{mousePos.sx}, {mousePos.sy}</strong>
          </span>
          <span>
            Type: <strong>{mousePos.type}</strong>
          </span>
          <span>
            Wheel: <strong>{wheelDir}</strong>
          </span>
        </div>
        <div class="mouse-btn-row">
          {MOUSE_BUTTONS.map((b) => {
            const isDown = (buttonsMask & b.bit) !== 0;
            const wasTested = (testedButtons & b.bit) !== 0;
            return (
              <span
                key={b.bit}
                class={`mouse-pill${isDown ? " down" : wasTested ? " tested" : ""}`}
              >
                {b.label}
              </span>
            );
          })}
        </div>
        <div class="mouse-hint">Click (left/middle/right/side) or scroll inside this pad to test buttons.</div>
      </div>

      {/* Visual Keyboard Matrix */}
      <div class="kb-wrap" aria-label="Interactive keyboard tester">
        {KEY_ROWS.map((row, rIdx) => (
          <div key={rIdx} class="kb-row">
            {row.map((k) => {
              const isDown = pressed.has(k.code);
              const isTested = tested.has(k.code);
              return (
                <div
                  key={k.code}
                  class={`kb-key${isDown ? " down" : isTested ? " tested" : ""}`}
                  style={{ flexGrow: k.w || 1 }}
                  title={k.code}
                >
                  {k.label}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Last Key Event Breakdown & History */}
      <div class="kb-readout">
        {lastEvent ? (
          <div class="kb-event-grid">
            <span>event.key: <strong>{lastEvent.key}</strong></span>
            <span>event.code: <strong>{lastEvent.code}</strong></span>
            <span>location: <strong>{lastEvent.location}</strong></span>
            <span>modifiers: <strong>{lastEvent.mods}</strong></span>
          </div>
        ) : (
          <div class="kb-event-empty">Press any key on your keyboard to test it live…</div>
        )}
        {history.length > 0 && (
          <div class="kb-history">
            {history.map((c, idx) => (
              <span key={`${c}-${idx}`} class="kb-hist-pill">
                {c}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

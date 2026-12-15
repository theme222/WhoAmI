import { beforeEach, describe, expect, it } from "vitest";
import {
  getInitialEnabledLayers,
  recordVisitMeta,
  safeLocalGet,
  safeLocalRemove,
  safeLocalSet,
  safeSessionRemove,
  savePrefs,
} from "../storage";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
  };
}

describe("Safe storage & privacy invariants", () => {
  beforeEach(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: createMemoryStorage(),
    });
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      value: createMemoryStorage(),
    });
    safeLocalRemove("whoami:prefs");
    safeLocalRemove("whoami:visit_meta");
    safeSessionRemove("whoami:session_ui");
  });

  it("falls back to in-memory map when localStorage throws SecurityError (sandboxed iframe)", () => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        const err = new Error("Blocked in sandbox");
        err.name = "SecurityError";
        throw err;
      },
    });

    const ok = safeLocalSet("test-sandbox-key", "hello");
    expect(ok).toBe(false);
    expect(safeLocalGet("test-sandbox-key")).toBe("hello");
  });

  it("never persists L3-L5 as ON across fresh browser sessions", () => {
    savePrefs({
      localLayers: { l0: true, l1: true, l2: false },
    });

    const initial = getInitialEnabledLayers();
    expect(initial.l0).toBe(true);
    expect(initial.l1).toBe(true);
    expect(initial.l2).toBe(false);
    expect(initial.l3).toBe(false);
    expect(initial.l4).toBe(false);
    expect(initial.l5).toBe(false);
  });

  it("records visitMeta to prove localStorage & sessionStorage persistence across loads", () => {
    const first = recordVisitMeta();
    expect(first.visitCount).toBe(1);
    expect(first.tabReloadCount).toBe(1);
    expect(first.persistedAcrossLoads).toBe(false);

    const second = recordVisitMeta();
    expect(second.visitCount).toBe(2);
    expect(second.tabReloadCount).toBe(2);
    expect(second.persistedAcrossLoads).toBe(true);
  });
});

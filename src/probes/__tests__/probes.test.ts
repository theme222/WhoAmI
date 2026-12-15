import { describe, expect, it } from "vitest";
import { runProbeSafe } from "@/core/runner";
import type { ProbeContext } from "@/core/types";
import { ALL_PROBES } from "../index";
import { parseBrowserFromUA } from "../l1/browser";
import { detectOSName } from "../l1/deviceAndHardware";

const ctx: ProbeContext = {
  getResult: () => undefined,
  trackNetworkRequest: () => {},
  sharedCache: new Map(),
};

describe("Probe Registry & L0/L1/L2 Smoke Tests", () => {
  it("contains unique probe IDs across all layers", () => {
    const ids = new Set<string>();
    for (const p of ALL_PROBES) {
      expect(ids.has(p.id), `Duplicate probe ID: ${p.id}`).toBe(false);
      ids.add(p.id);
      expect(p.code.trim().length).toBeGreaterThan(0);
    }
    expect(ALL_PROBES.length).toBeGreaterThanOrEqual(35);
  });

  it("executes all non-optIn L0, L1, and L2 probes without uncaught exceptions", async () => {
    const localProbes = ALL_PROBES.filter(
      (p) => (p.layer === "l0" || p.layer === "l1" || p.layer === "l2") && !p.optIn
    );
    const results = await Promise.all(localProbes.map((p) => runProbeSafe(p, ctx)));
    for (const res of results) {
      expect(["detected", "unsupported", "blocked", "error"]).toContain(res.status);
      expect(res.value?.display).toBeTruthy();
    }
  });

  it("parses modern and legacy IE11 User-Agents accurately", () => {
    const ie11 = parseBrowserFromUA(
      "Mozilla/5.0 (Windows NT 6.1; WOW64; Trident/7.0; rv:11.0) like Gecko"
    );
    expect(ie11.browser).toBe("IE");
    expect(ie11.version).toBe("11.0");
    expect(ie11.engine).toBe("Trident");
    expect(detectOSName("Mozilla/5.0 (Windows NT 6.1; Trident/7.0; rv:11.0)", "Win32")).toBe(
      "Windows 7"
    );

    const ff = parseBrowserFromUA(
      "Mozilla/5.0 (X11; Linux x86_64; rv:136.0) Gecko/20100101 Firefox/136.0"
    );
    expect(ff.browser).toBe("Firefox");
    expect(ff.engine).toBe("Gecko");
  });
});

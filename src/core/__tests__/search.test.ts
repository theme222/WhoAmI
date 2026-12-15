import { describe, expect, it } from "vitest";
import { filterAndGroupProbes } from "../search";
import type { OnionLayer, ProbeDefinition, ProbeRuntimeState } from "../types";

const sampleProbes: ProbeDefinition[] = [
  {
    id: "p1",
    name: "Timezone",
    layer: "l1",
    category: "Locale",
    tags: ["tz", "intl"],
    summary: "Client timezone",
    explanation: "",
    standard: "standard",
    updateMode: "static",
    code: "",
    detect: () => ({ display: "Asia/Bangkok" }),
  },
  {
    id: "p2",
    name: "WebGL GPU",
    layer: "l2",
    category: "Graphics",
    tags: ["gpu", "webgl"],
    summary: "GPU renderer",
    explanation: "",
    standard: "standard",
    updateMode: "static",
    code: "",
    detect: () => ({ display: "ANGLE NVIDIA" }),
  },
  {
    id: "p3",
    name: "Viewport",
    layer: "l1",
    category: "Screen",
    tags: ["resize"],
    summary: "Live viewport",
    explanation: "",
    standard: "standard",
    updateMode: "hook",
    code: "",
    detect: () => ({ display: "1920x1080" }),
  },
];

const states = new Map<string, ProbeRuntimeState>([
  ["p1", { id: "p1", status: "detected", value: { display: "Asia/Bangkok" }, updatedAt: 1, liveActive: false }],
  ["p2", { id: "p2", status: "unsupported", value: { display: "Disabled" }, updatedAt: 1, liveActive: false }],
  ["p3", { id: "p3", status: "detected", value: { display: "1920x1080" }, updatedAt: 1, liveActive: true }],
]);

const layersOn: Record<OnionLayer, boolean> = {
  l0: true,
  l1: true,
  l2: true,
  l3: false,
  l4: false,
  l5: false,
};

describe("filterAndGroupProbes", () => {
  it("respects enabled layer toggles", () => {
    const groups = filterAndGroupProbes(
      sampleProbes,
      states,
      { ...layersOn, l2: false },
      "",
      "all"
    );
    expect(groups.flatMap((g) => g.probes).map((p) => p.id)).toEqual(["p1", "p3"]);
  });

  it("matches live probe values in search", () => {
    const groups = filterAndGroupProbes(sampleProbes, states, layersOn, "bangkok", "all");
    expect(groups).toHaveLength(1);
    expect(groups[0].probes[0].id).toBe("p1");
  });

  it("filters by live hook status and unsupported status", () => {
    const liveGroups = filterAndGroupProbes(sampleProbes, states, layersOn, "", "live");
    expect(liveGroups.flatMap((g) => g.probes).map((p) => p.id)).toEqual(["p3"]);

    const unsupGroups = filterAndGroupProbes(sampleProbes, states, layersOn, "", "unsupported");
    expect(unsupGroups.flatMap((g) => g.probes).map((p) => p.id)).toEqual(["p2"]);
  });
});

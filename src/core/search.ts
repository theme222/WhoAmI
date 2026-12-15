import type {
  OnionLayer,
  ProbeDefinition,
  ProbeRuntimeState,
  StatusFilter,
} from "./types";

export interface ProbeGroup {
  key: string;
  layer: OnionLayer;
  category: string;
  probes: ProbeDefinition[];
}

export function filterAndGroupProbes(
  probes: ProbeDefinition[],
  states: Map<string, ProbeRuntimeState>,
  enabledLayers: Record<OnionLayer, boolean>,
  query: string,
  statusFilter: StatusFilter
): ProbeGroup[] {
  const q = query.trim().toLowerCase();
  const groupMap = new Map<string, ProbeGroup>();

  for (let i = 0; i < probes.length; i++) {
    const probe = probes[i];
    if (!enabledLayers[probe.layer]) continue;

    const runtime = states.get(probe.id);
    const status = runtime?.status ?? "idle";
    const isLive =
      probe.updateMode === "hook" || probe.updateMode === "poll";

    if (statusFilter === "detected" && status !== "detected") continue;
    if (statusFilter === "live" && !isLive) continue;
    if (
      statusFilter === "unsupported" &&
      status !== "unsupported" &&
      status !== "blocked" &&
      status !== "error"
    ) {
      continue;
    }

    if (q) {
      const valueText = runtime?.value?.display ?? "";
      const haystack = `${probe.name} ${probe.category} ${probe.summary} ${probe.tags.join(" ")} ${valueText}`.toLowerCase();
      if (haystack.indexOf(q) === -1) continue;
    }

    const key = `${probe.layer}::${probe.category}`;
    let group = groupMap.get(key);
    if (!group) {
      group = {
        key,
        layer: probe.layer,
        category: probe.category,
        probes: [],
      };
      groupMap.set(key, group);
    }
    group.probes.push(probe);
  }

  return Array.from(groupMap.values());
}

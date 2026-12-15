import { getLayerMeta } from "@/core/layers";
import type { ProbeGroup } from "@/core/search";
import type { ProbeDefinition, ProbeRuntimeState, ViewMode } from "@/core/types";
import { IconChevronDown, IconPopOut } from "./Icons";
import { ProbeIcon } from "./ProbeIcon";

interface ProbeSectionProps {
  group: ProbeGroup;
  states: Map<string, ProbeRuntimeState>;
  view: ViewMode;
  collapsed: boolean;
  onToggleCollapse: (key: string) => void;
  onSelectProbe: (id: string) => void;
  onTriggerOptIn: (id: string) => void;
}

function getValueClass(runtime?: ProbeRuntimeState): string {
  const status = runtime?.status;
  let cls = "probe-val-box";
  if (status === "unsupported" || status === "idle") cls += " is-unsupported";
  if (status === "blocked" || status === "error" || runtime?.value?.flagged) {
    cls += " is-flagged";
  }
  return cls;
}

function getDisplayValue(probe: ProbeDefinition, runtime?: ProbeRuntimeState): string {
  if (!runtime || runtime.status === "idle") {
    return probe.optIn
      ? `Idle — click "${probe.optInLabel || "Test"}"`
      : "Pending…";
  }
  if (runtime.status === "running") {
    return runtime.value?.display || "Probing…";
  }
  return runtime.value?.display || runtime.errorMessage || "Unavailable";
}

export function ProbeSection({
  group,
  states,
  view,
  collapsed,
  onToggleCollapse,
  onSelectProbe,
  onTriggerOptIn,
}: ProbeSectionProps) {
  const layerMeta = getLayerMeta(group.layer);

  return (
    <section class={`panel${collapsed ? " collapsed" : ""}`}>
      <button
        type="button"
        class="panel-head panel-head-clickable"
        aria-expanded={!collapsed}
        onClick={() => onToggleCollapse(group.key)}
      >
        <div class="panel-title-wrap">
          <IconChevronDown />
          <span class="layer-tag-pill" style={{ backgroundColor: layerMeta.colorVar }}>
            {layerMeta.num}
          </span>
          <h2 class="panel-title">{group.category}</h2>
          <span class="panel-count">{group.probes.length}</span>
        </div>
      </button>

      {!collapsed && (
        <div class="panel-body">
          {view === "cards" ? (
            <div class="probe-grid">
              {group.probes.map((probe) => {
                const runtime = states.get(probe.id);
                const valText = getDisplayValue(probe, runtime);
                const valCls = getValueClass(runtime);

                return (
                  <article
                    key={probe.id}
                    class="probe-card"
                    onClick={() => onSelectProbe(probe.id)}
                  >
                    <div class="card-title-row">
                      <h3 class="card-title">
                        <ProbeIcon probeId={probe.id} />
                        <span>{probe.name}</span>
                        <IconPopOut />
                      </h3>
                    </div>

                    <p class="card-desc">{probe.summary}</p>

                    <div class={valCls}>{valText}</div>

                    {probe.optIn && (
                      <div class="optin-row">
                        <button
                          type="button"
                          class="pill-action"
                          onClick={(e) => {
                            e.stopPropagation();
                            onTriggerOptIn(probe.id);
                          }}
                        >
                          {runtime?.status === "running"
                            ? "Running…"
                            : probe.optInLabel || "Run Probe"}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div class="list-wrap">
              {group.probes.map((probe) => {
                const runtime = states.get(probe.id);
                const valText = getDisplayValue(probe, runtime);
                const valCls = `${getValueClass(runtime)} list-val`;

                return (
                  <div
                    key={probe.id}
                    class="list-row"
                    onClick={() => onSelectProbe(probe.id)}
                  >
                    <div class="list-left">
                      <span class="list-name">
                        <ProbeIcon probeId={probe.id} />
                        <span>{probe.name}</span>
                        <IconPopOut />
                      </span>
                      <span class="list-desc">{probe.summary}</span>
                    </div>

                    <div class={valCls}>{valText}</div>

                    {probe.optIn && (
                      <button
                        type="button"
                        class="pill-action"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTriggerOptIn(probe.id);
                        }}
                      >
                        {runtime?.status === "running"
                          ? "Running…"
                          : probe.optInLabel || "Run"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

import type { RefObject } from "preact";
import { LAYERS } from "@/core/layers";
import type { OnionLayer, StatusFilter, ViewMode } from "@/core/types";
import {
  IconChevronLeft,
  IconChevronRight,
  IconGrid,
  IconList,
  IconSearch,
} from "./Icons";

interface CommandBarProps {
  search: string;
  statusFilter: StatusFilter;
  view: ViewMode;
  enabledLayers: Record<OnionLayer, boolean>;
  highestEnabledIdx: number;
  searchInputRef: RefObject<HTMLInputElement>;
  onSearchChange: (val: string) => void;
  onStatusFilterChange: (f: StatusFilter) => void;
  onViewChange: (v: ViewMode) => void;
  onToggleLayer: (l: OnionLayer) => void;
  onStepCeiling: (delta: number) => void;
}

const STATUS_OPTIONS: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "detected", label: "Detected" },
  { id: "live", label: "Live" },
  { id: "unsupported", label: "N/A" },
];

export function CommandBar({
  search,
  statusFilter,
  view,
  enabledLayers,
  highestEnabledIdx,
  searchInputRef,
  onSearchChange,
  onStatusFilterChange,
  onViewChange,
  onToggleLayer,
  onStepCeiling,
}: CommandBarProps) {
  const activeCount = LAYERS.filter((l) => enabledLayers[l.id]).length;
  const maxLayer = highestEnabledIdx >= 0 ? LAYERS[highestEnabledIdx] : null;

  return (
    <section class="panel" aria-label="Search and Permission Layers">
      <div class="command-top">
        <div class="search-box">
          <IconSearch />
          <input
            ref={searchInputRef}
            class="search-input"
            type="search"
            value={search}
            onInput={(e) => onSearchChange((e.target as HTMLInputElement).value)}
            placeholder="Search probes, values, APIs across active layers..."
            aria-label="Search probes"
          />
          <span class="search-kbd">/</span>
        </div>

        <div class="chip-group" role="group" aria-label="Filter by status">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              class={`chip${statusFilter === opt.id ? " active" : ""}`}
              onClick={() => onStatusFilterChange(opt.id)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div class="view-group" role="group" aria-label="View layout">
          <button
            type="button"
            class={`icon-btn${view === "cards" ? " active" : ""}`}
            onClick={() => onViewChange("cards")}
            title="Card grid view"
            aria-label="Card grid view"
          >
            <IconGrid />
          </button>
          <button
            type="button"
            class={`icon-btn${view === "list" ? " active" : ""}`}
            onClick={() => onViewChange("list")}
            title="List view"
            aria-label="List view"
          >
            <IconList />
          </button>
        </div>
      </div>

      <div class="layers-bar-wrap">
        <div class="layers-bar-meta">
          <span>LEAST ACCESS → MOST ACCESS</span>
          <span class="layers-bar-hint">
            {maxLayer
              ? `${activeCount} of ${LAYERS.length} layers active · Max access: ${maxLayer.num} (${maxLayer.permShort})`
              : "No layers active — click any layer to enable"}
          </span>
        </div>

        <div class="layers-rail-row">
          <button
            type="button"
            class="step-arrow"
            disabled={highestEnabledIdx <= 0}
            onClick={() => onStepCeiling(-1)}
            title="Decrease max permission layer"
            aria-label="Decrease max permission layer"
          >
            <IconChevronLeft />
          </button>

          <div class="layer-toggles">
            {LAYERS.map((layer) => {
              const isOn = !!enabledLayers[layer.id];
              return (
                <button
                  key={layer.id}
                  type="button"
                  class={`layer-toggle${isOn ? " on" : ""}`}
                  aria-pressed={isOn}
                  style={isOn ? { backgroundColor: layer.colorVar } : undefined}
                  onClick={() => onToggleLayer(layer.id)}
                  title={`Toggle ${layer.num}: ${layer.name} (${layer.permShort})`}
                >
                  <div class="lt-top">
                    <span>{layer.num}</span>
                    <span>{isOn ? "ON" : "OFF"}</span>
                  </div>
                  <div class="lt-name">{layer.shortName}</div>
                  <div class="lt-perm">{layer.permShort}</div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            class="step-arrow"
            disabled={highestEnabledIdx >= LAYERS.length - 1}
            onClick={() => onStepCeiling(1)}
            title="Increase max permission layer"
            aria-label="Increase max permission layer"
          >
            <IconChevronRight />
          </button>
        </div>
      </div>
    </section>
  );
}

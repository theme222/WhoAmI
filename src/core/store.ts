import { LAYER_ORDER } from "./layers";
import { runProbeSafe } from "./runner";
import {
  getInitialEnabledLayers,
  getInitialTheme,
  loadPrefs,
  readHashParams,
  recordVisitMeta,
  savePrefs,
  syncHashParams,
} from "./storage";
import type {
  OnionLayer,
  ProbeContext,
  ProbeDefinition,
  ProbeRuntimeState,
  StatusFilter,
  ThemeMode,
  ViewMode,
} from "./types";

type Listener = () => void;

export class ProbeStore {
  private probes: ProbeDefinition[];
  private probeMap = new Map<string, ProbeDefinition>();
  private states = new Map<string, ProbeRuntimeState>();
  private listeners = new Set<Listener>();
  private unsubscribers = new Map<string, () => void>();
  private pollTimers = new Map<string, ReturnType<typeof setInterval>>();
  private initializedLayers = new Set<OnionLayer>();
  private sharedCache = new Map<string, Promise<unknown>>();
  private visibilityCleanup: (() => void) | null = null;

  public enabledLayers: Record<OnionLayer, boolean>;
  public theme: ThemeMode;
  public view: ViewMode;
  public search: string;
  public statusFilter: StatusFilter = "all";
  public selectedProbeId: string | null = null;
  public collapsedCategories: Set<string>;
  public networkRequestCount = 0;

  constructor(probes: ProbeDefinition[]) {
    this.probes = probes;
    for (let i = 0; i < probes.length; i++) {
      const p = probes[i];
      this.probeMap.set(p.id, p);
      this.states.set(p.id, {
        id: p.id,
        status: p.optIn ? "idle" : "idle",
        value: p.optIn
          ? { display: `Idle — click "${p.optInLabel || "Test"}" to run` }
          : null,
        updatedAt: null,
        liveActive: false,
      });
    }

    const prefs = loadPrefs();
    const hashParams = readHashParams();

    this.theme = getInitialTheme();
    this.view = prefs.view === "list" ? "list" : "cards";
    this.collapsedCategories = new Set(prefs.collapsedCategories || []);
    this.enabledLayers = getInitialEnabledLayers();
    this.search = hashParams.q || "";
    this.selectedProbeId =
      hashParams.probe && this.probeMap.has(hashParams.probe)
        ? hashParams.probe
        : null;

    this.applyThemeAttribute();
  }

  public getProbes(): ProbeDefinition[] {
    return this.probes;
  }

  public getProbe(id: string): ProbeDefinition | undefined {
    return this.probeMap.get(id);
  }

  public getStates(): Map<string, ProbeRuntimeState> {
    return this.states;
  }

  public getState(id: string): ProbeRuntimeState | undefined {
    return this.states.get(id);
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // isolate subscriber errors
      }
    });
  }

  private createContext(): ProbeContext {
    return {
      getResult: (id: string) => this.states.get(id),
      trackNetworkRequest: (count = 1) => {
        this.networkRequestCount += count;
        this.emit();
      },
      sharedCache: this.sharedCache,
    };
  }

  public boot(): void {
    recordVisitMeta();

    // Pause throttled polling cleanly while tab is hidden
    const onVis = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        this.refreshPolledProbes();
      }
    };
    try {
      document.addEventListener("visibilitychange", onVis);
      this.visibilityCleanup = () =>
        document.removeEventListener("visibilitychange", onVis);
    } catch {
      // ignore
    }

    // Boot enabled layers (L0, L1 immediately; L2 staggered so first paint is instant)
    if (this.enabledLayers.l0) this.initLayer("l0");
    if (this.enabledLayers.l1) this.initLayer("l1");
    if (this.enabledLayers.l2) {
      setTimeout(() => this.initLayer("l2"), 40);
    }
    if (this.enabledLayers.l3) this.initLayer("l3");
    if (this.enabledLayers.l4) this.initLayer("l4");
  }

  public destroy(): void {
    this.unsubscribers.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
    this.unsubscribers.clear();
    this.pollTimers.forEach((t) => clearInterval(t));
    this.pollTimers.clear();
    if (this.visibilityCleanup) {
      this.visibilityCleanup();
      this.visibilityCleanup = null;
    }
  }

  public initLayer(layer: OnionLayer, forceRerun = false): void {
    if (layer === "l5") return;
    if (this.initializedLayers.has(layer) && !forceRerun) return;
    this.initializedLayers.add(layer);

    if (forceRerun && layer === "l3") {
      this.sharedCache.clear();
    }

    const layerProbes = this.probes.filter((p) => p.layer === layer);
    const immediate = layerProbes.filter((p) => !p.lazy && !p.optIn);
    const lazy = layerProbes.filter((p) => p.lazy && !p.optIn);

    for (let i = 0; i < immediate.length; i++) {
      void this.runProbe(immediate[i].id);
      this.attachLive(immediate[i]);
    }

    lazy.forEach((probe, idx) => {
      setTimeout(() => {
        void this.runProbe(probe.id);
        this.attachLive(probe);
      }, 25 + idx * 18);
    });
  }

  private attachLive(probe: ProbeDefinition): void {
    if (probe.subscribe && !this.unsubscribers.has(probe.id)) {
      try {
        const ctx = this.createContext();
        const unsub = probe.subscribe((value) => {
          this.states.set(probe.id, {
            id: probe.id,
            status: "detected",
            value,
            updatedAt: Date.now(),
            liveActive: true,
          });
          this.emit();
        }, ctx);
        if (typeof unsub === "function") {
          this.unsubscribers.set(probe.id, unsub);
        }
      } catch {
        // ignore hook failure on legacy engines
      }
    }

    if (
      probe.updateMode === "poll" &&
      probe.pollIntervalMs &&
      !this.pollTimers.has(probe.id)
    ) {
      const timer = setInterval(() => {
        if (typeof document !== "undefined" && document.hidden) return;
        if (!this.enabledLayers[probe.layer]) return;
        void this.runProbe(probe.id);
      }, probe.pollIntervalMs);
      this.pollTimers.set(probe.id, timer);
    }
  }

  private refreshPolledProbes(): void {
    this.probes.forEach((p) => {
      if (p.updateMode === "poll" && this.enabledLayers[p.layer]) {
        void this.runProbe(p.id);
      }
    });
  }

  public async runProbe(id: string): Promise<void> {
    const probe = this.probeMap.get(id);
    if (!probe) return;

    const prev = this.states.get(id);
    this.states.set(id, {
      id,
      status: "running",
      value: prev?.value ?? null,
      updatedAt: prev?.updatedAt ?? null,
      liveActive: prev?.liveActive ?? false,
    });
    this.emit();

    const result = await runProbeSafe(probe, this.createContext());
    this.states.set(id, result);
    this.emit();
  }

  public refreshActiveLayers(): void {
    this.sharedCache.clear();
    for (let i = 0; i < LAYER_ORDER.length; i++) {
      const layer = LAYER_ORDER[i];
      if (this.enabledLayers[layer] && layer !== "l5") {
        this.initLayer(layer, true);
      }
    }
  }

  public toggleLayer(layer: OnionLayer): void {
    const next = !this.enabledLayers[layer];
    this.enabledLayers = { ...this.enabledLayers, [layer]: next };

    // Only persist local layers (L0-L2); never persist L3-L5 across restarts
    savePrefs({
      localLayers: {
        l0: this.enabledLayers.l0,
        l1: this.enabledLayers.l1,
        l2: this.enabledLayers.l2,
      },
    });

    if (next) {
      this.initLayer(layer);
    }
    this.emit();
  }

  public getHighestEnabledIndex(): number {
    for (let i = LAYER_ORDER.length - 1; i >= 0; i--) {
      if (this.enabledLayers[LAYER_ORDER[i]]) return i;
    }
    return -1;
  }

  public stepLayerCeiling(delta: number): void {
    const hi = this.getHighestEnabledIndex();
    let next = hi + delta;
    if (next < 0) next = 0;
    if (next >= LAYER_ORDER.length) next = LAYER_ORDER.length - 1;

    const updated = { ...this.enabledLayers };
    for (let i = 0; i < LAYER_ORDER.length; i++) {
      updated[LAYER_ORDER[i]] = i <= next;
    }
    this.enabledLayers = updated;

    savePrefs({
      localLayers: {
        l0: updated.l0,
        l1: updated.l1,
        l2: updated.l2,
      },
    });

    for (let i = 0; i <= next; i++) {
      this.initLayer(LAYER_ORDER[i]);
    }
    this.emit();
  }

  public setTheme(theme: ThemeMode): void {
    this.theme = theme;
    this.applyThemeAttribute();
    savePrefs({ theme });
    this.emit();
  }

  public toggleTheme(): void {
    this.setTheme(this.theme === "dark" ? "light" : "dark");
  }

  private applyThemeAttribute(): void {
    try {
      document.documentElement.setAttribute("data-theme", this.theme);
    } catch {
      // ignore
    }
  }

  public setView(view: ViewMode): void {
    this.view = view;
    savePrefs({ view });
    this.emit();
  }

  public setSearch(query: string): void {
    this.search = query;
    syncHashParams(this.search, this.selectedProbeId);
    this.emit();
  }

  public setStatusFilter(filter: StatusFilter): void {
    this.statusFilter = filter;
    this.emit();
  }

  public toggleCategory(key: string): void {
    if (this.collapsedCategories.has(key)) {
      this.collapsedCategories.delete(key);
    } else {
      this.collapsedCategories.add(key);
    }
    savePrefs({
      collapsedCategories: Array.from(this.collapsedCategories),
    });
    this.emit();
  }

  public openModal(probeId: string): void {
    this.selectedProbeId = probeId;
    syncHashParams(this.search, this.selectedProbeId);
    this.emit();
  }

  public closeModal(): void {
    this.selectedProbeId = null;
    syncHashParams(this.search, null);
    this.emit();
  }
}

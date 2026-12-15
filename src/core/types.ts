export type OnionLayer = "l0" | "l1" | "l2" | "l3" | "l4" | "l5";

export type ProbeStatus =
  | "idle"
  | "running"
  | "detected"
  | "unsupported"
  | "blocked"
  | "error";

export type StandardStatus =
  | "standard"
  | "experimental"
  | "deprecated"
  | "non-standard";

export type UpdateMode = "static" | "hook" | "poll" | "manual" | "opt-in";

export type ThemeMode = "dark" | "light";
export type ViewMode = "cards" | "list";
export type StatusFilter = "all" | "detected" | "live" | "unsupported";

export interface ProbeValue {
  /** Primary concise string shown in card/list value well */
  display: string;
  /** Optional structured breakdown shown in the Detail Modal KV table */
  details?: Record<string, string | number | boolean | null | undefined>;
  /** Optional raw machine-readable payload */
  raw?: unknown;
  /** Marks anomalies (e.g. VPN timezone mismatch, canvas noise detected) */
  flagged?: boolean;
}

export interface ProbeContext {
  /** Read another probe's latest runtime state (for cross-layer consistency checks) */
  getResult: (probeId: string) => ProbeRuntimeState | undefined;
  /** Increment external network request counter (used by L3 probes) */
  trackNetworkRequest: (count?: number) => void;
  /** Shared cache for single-fetch endpoints like /api/inspect */
  sharedCache: Map<string, Promise<unknown>>;
}

export interface ProbeDefinition {
  id: string;
  name: string;
  layer: OnionLayer;
  category: string;
  tags: string[];
  summary: string;
  explanation: string;
  privacyNote?: string;
  standard: StandardStatus;
  updateMode: UpdateMode;
  pollIntervalMs?: number;
  /** Stagger execution slightly after initial paint */
  lazy?: boolean;
  /** If true, never auto-runs; user must click an explicit action button */
  optIn?: boolean;
  optInLabel?: string;
  requirements?: string[];
  code: string;
  codeLang?: "javascript" | "css" | "json" | "bash";
  timeoutMs?: number;
  detect: (ctx: ProbeContext) => Promise<ProbeValue> | ProbeValue;
  subscribe?: (
    emit: (value: ProbeValue) => void,
    ctx: ProbeContext
  ) => (() => void) | void;
}

export interface ProbeRuntimeState {
  id: string;
  status: ProbeStatus;
  value: ProbeValue | null;
  errorMessage?: string;
  updatedAt: number | null;
  liveActive: boolean;
}

export interface LayerMetadata {
  id: OnionLayer;
  num: string;
  shortName: string;
  name: string;
  permShort: string;
  colorVar: string;
  description: string;
}

export class UnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedError";
  }
}

export class BlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BlockedError";
  }
}

export interface OAuthProviderDef {
  id: string;
  name: string;
  abbr: string;
  iconKey: string;
  flow: string;
  scopes: string[];
  clientIdEnv: string;
  authUrl: string;
  profileEndpoint: string;
  usesPkce: boolean;
  usesEdgeExchange?: boolean;
  explanation: string;
  code: string;
  samplePayload: Record<string, unknown>;
}

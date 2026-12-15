import type { OnionLayer, ThemeMode, ViewMode } from "./types";

const PREFS_KEY = "whoami:prefs";
const VISIT_META_KEY = "whoami:visit_meta";
const TAB_META_KEY = "whoami:tab_meta";
const SESSION_UI_KEY = "whoami:session_ui";
const OAUTH_PKCE_KEY = "whoami:oauth_pkce";

const memoryLocal = new Map<string, string>();
const memorySession = new Map<string, string>();

export interface StoredPrefs {
  theme?: ThemeMode;
  view?: ViewMode;
  collapsedCategories?: string[];
  localLayers?: { l0: boolean; l1: boolean; l2: boolean };
}

export interface VisitMeta {
  visitCount: number;
  firstVisitAt: string;
  lastVisitAt: string;
  persistedAcrossLoads: boolean;
  tabReloadCount: number;
  tabStartedAt: string;
}

export interface SessionUIState {
  search?: string;
  oauthReturnLayers?: Record<OnionLayer, boolean>;
}

export interface OAuthPkceState {
  providerId: string;
  state: string;
  codeVerifier: string;
  createdAt: number;
}

export function safeLocalGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryLocal.get(key) ?? null;
  }
}

export function safeLocalSet(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    memoryLocal.set(key, value);
    return false;
  }
}

export function safeLocalRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    memoryLocal.delete(key);
  }
}

export function safeSessionGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return memorySession.get(key) ?? null;
  }
}

export function safeSessionSet(key: string, value: string): boolean {
  try {
    window.sessionStorage.setItem(key, value);
    return true;
  } catch {
    memorySession.set(key, value);
    return false;
  }
}

export function safeSessionRemove(key: string): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    memorySession.delete(key);
  }
}

export function loadPrefs(): StoredPrefs {
  const raw = safeLocalGet(PREFS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as StoredPrefs;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function savePrefs(partial: Partial<StoredPrefs>): void {
  const current = loadPrefs();
  const next: StoredPrefs = { ...current, ...partial };
  safeLocalSet(PREFS_KEY, JSON.stringify(next));
}

export function getInitialTheme(): ThemeMode {
  const prefs = loadPrefs();
  if (prefs.theme === "dark" || prefs.theme === "light") {
    return prefs.theme;
  }
  try {
    if (
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: light)").matches
    ) {
      return "light";
    }
  } catch {
    // ignore
  }
  return "dark";
}

/**
 * Records visit count in localStorage (browser profile lifetime) and reload count
 * in sessionStorage (current tab lifetime) so Layer 1 can prove storage persistence.
 */
export function recordVisitMeta(): VisitMeta {
  const now = new Date().toISOString();

  // 1. Track tab reloads in sessionStorage
  let tabReloadCount = 1;
  let tabStartedAt = now;
  const tabRaw = safeSessionGet(TAB_META_KEY);
  if (tabRaw) {
    try {
      const prevTab = JSON.parse(tabRaw) as { tabReloadCount?: number; tabStartedAt?: string };
      tabReloadCount = (prevTab.tabReloadCount || 1) + 1;
      tabStartedAt = prevTab.tabStartedAt || now;
    } catch {
      // ignore
    }
  }
  safeSessionSet(TAB_META_KEY, JSON.stringify({ tabReloadCount, tabStartedAt }));

  // 2. Track browser-profile visits in localStorage
  const raw = safeLocalGet(VISIT_META_KEY);
  if (raw) {
    try {
      const prev = JSON.parse(raw) as VisitMeta;
      const updated: VisitMeta = {
        visitCount: (prev.visitCount || 1) + 1,
        firstVisitAt: prev.firstVisitAt || now,
        lastVisitAt: now,
        persistedAcrossLoads: true,
        tabReloadCount,
        tabStartedAt,
      };
      safeLocalSet(VISIT_META_KEY, JSON.stringify(updated));
      return updated;
    } catch {
      // fall through
    }
  }
  const fresh: VisitMeta = {
    visitCount: 1,
    firstVisitAt: now,
    lastVisitAt: now,
    persistedAcrossLoads: false,
    tabReloadCount,
    tabStartedAt,
  };
  safeLocalSet(VISIT_META_KEY, JSON.stringify(fresh));
  return fresh;
}

export function getVisitMeta(): VisitMeta | null {
  const raw = safeLocalGet(VISIT_META_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as VisitMeta;
    const tabRaw = safeSessionGet(TAB_META_KEY);
    if (tabRaw) {
      const tab = JSON.parse(tabRaw) as { tabReloadCount?: number; tabStartedAt?: string };
      parsed.tabReloadCount = tab.tabReloadCount || parsed.tabReloadCount || 1;
      parsed.tabStartedAt = tab.tabStartedAt || parsed.tabStartedAt || parsed.lastVisitAt;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Returns initial enabled layers.
 * Privacy invariant: L3, L4, L5 ALWAYS default to OFF on fresh sessions.
 * They are only restored from sessionStorage when returning from an active OAuth redirect.
 */
export function getInitialEnabledLayers(): Record<OnionLayer, boolean> {
  const prefs = loadPrefs();
  const base: Record<OnionLayer, boolean> = {
    l0: prefs.localLayers?.l0 ?? true,
    l1: prefs.localLayers?.l1 ?? true,
    l2: prefs.localLayers?.l2 ?? true,
    l3: false,
    l4: false,
    l5: false,
  };

  // Restore same-tab OAuth redirect state if present, then clear it
  const sessionRaw = safeSessionGet(SESSION_UI_KEY);
  if (sessionRaw) {
    try {
      const parsed = JSON.parse(sessionRaw) as SessionUIState;
      if (parsed.oauthReturnLayers) {
        base.l5 = !!parsed.oauthReturnLayers.l5;
        safeSessionRemove(SESSION_UI_KEY);
      }
    } catch {
      // ignore
    }
  }
  return base;
}

export function saveOAuthPkce(data: OAuthPkceState): void {
  safeSessionSet(OAUTH_PKCE_KEY, JSON.stringify(data));
}

export function consumeOAuthPkce(): OAuthPkceState | null {
  const raw = safeSessionGet(OAUTH_PKCE_KEY);
  safeSessionRemove(OAUTH_PKCE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as OAuthPkceState;
  } catch {
    return null;
  }
}

export function saveOAuthReturnSession(state: SessionUIState): void {
  safeSessionSet(SESSION_UI_KEY, JSON.stringify(state));
}

export function readHashParams(): { q?: string; probe?: string } {
  try {
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash) return {};
    const params = new URLSearchParams(hash);
    return {
      q: params.get("q") || undefined,
      probe: params.get("probe") || undefined,
    };
  } catch {
    return {};
  }
}

export function syncHashParams(q: string, probeId: string | null): void {
  try {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (probeId) params.set("probe", probeId);
    const str = params.toString();
    const nextHash = str ? `#${str}` : "";
    if (window.location.hash !== nextHash) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search + nextHash
      );
    }
  } catch {
    // Sandboxed iframes & file:// may forbid history.replaceState — ignore safely
  }
}

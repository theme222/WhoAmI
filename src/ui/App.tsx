import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { filterAndGroupProbes } from "@/core/search";
import { ProbeStore } from "@/core/store";
import { ALL_PROBES } from "@/probes";
import { handleOAuthCallbackIfPresent } from "@/probes/l5/providers";
import { CommandBar } from "./CommandBar";
import { DetailModal } from "./DetailModal";
import { Header } from "./Header";
import { OAuthModal } from "./OAuthModal";
import { OAuthSection } from "./OAuthSection";
import { ProbeSection } from "./ProbeSection";
import type { OAuthProviderDef } from "@/core/types";

export function App() {
  const store = useMemo(() => new ProbeStore(ALL_PROBES), []);
  const [, setTick] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [captureKeys, setCaptureKeys] = useState(false);
  const [selectedOAuth, setSelectedOAuth] = useState<OAuthProviderDef | null>(null);
  const [oauthPayloads, setOauthPayloads] = useState<Record<string, Record<string, unknown>>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captureKeysRef = useRef(false);
  captureKeysRef.current = captureKeys;
  const selectedOAuthRef = useRef<OAuthProviderDef | null>(null);
  selectedOAuthRef.current = selectedOAuth;

  const notify = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 1900);
  };

  useEffect(() => {
    const unsub = store.subscribe(() => setTick((t) => t + 1));
    store.boot();

    handleOAuthCallbackIfPresent()
      .then((res) => {
        if (res) {
          setOauthPayloads((prev) => ({ ...prev, [res.providerId]: res.payload }));
          const errText =
            typeof res.payload.error === "string" ? res.payload.error : "";
          notify(
            errText
              ? `${res.providerId} OAuth: ${errText.slice(0, 80)}`
              : `Connected ${res.providerId} (in-memory only)`
          );
        }
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : "OAuth callback error";
        notify(`OAuth error: ${msg.slice(0, 80)}`);
      });

    const onKeyDown = (e: KeyboardEvent) => {
      if (captureKeysRef.current) return;
      if (e.key === "Escape") {
        if (selectedOAuthRef.current) {
          setSelectedOAuth(null);
          return;
        }
        if (store.selectedProbeId) {
          store.closeModal();
          return;
        }
      } else if (
        e.key === "/" &&
        document.activeElement !== searchInputRef.current &&
        !(document.activeElement instanceof HTMLInputElement)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      unsub();
      document.removeEventListener("keydown", onKeyDown);
      store.destroy();
    };
  }, [store]);

  const groups = filterAndGroupProbes(
    store.getProbes(),
    store.getStates(),
    store.enabledLayers,
    store.search,
    store.statusFilter
  );

  const selectedProbe = store.selectedProbeId
    ? store.getProbe(store.selectedProbeId)
    : undefined;

  const handleCopy = (text: string, label: string) => {
    try {
      navigator.clipboard.writeText(text);
      notify(label);
    } catch {
      notify("Clipboard unavailable in this context");
    }
  };

  const hasAnyContent = groups.length > 0 || store.enabledLayers.l5;

  return (
    <>
      <Header
        theme={store.theme}
        networkRequestCount={store.networkRequestCount}
        onToggleTheme={() => store.toggleTheme()}
        onRefresh={() => {
          store.refreshActiveLayers();
          notify("Active layers refreshed");
        }}
      />

      <main class="container">
        <CommandBar
          search={store.search}
          statusFilter={store.statusFilter}
          view={store.view}
          enabledLayers={store.enabledLayers}
          highestEnabledIdx={store.getHighestEnabledIndex()}
          searchInputRef={searchInputRef}
          onSearchChange={(val) => store.setSearch(val)}
          onStatusFilterChange={(f) => store.setStatusFilter(f)}
          onViewChange={(v) => store.setView(v)}
          onToggleLayer={(l) => store.toggleLayer(l)}
          onStepCeiling={(d) => store.stepLayerCeiling(d)}
        />

        {groups.map((group) => (
          <ProbeSection
            key={group.key}
            group={group}
            states={store.getStates()}
            view={store.view}
            collapsed={store.collapsedCategories.has(group.key)}
            onToggleCollapse={(key) => store.toggleCategory(key)}
            onSelectProbe={(id) => store.openModal(id)}
            onTriggerOptIn={(id) => void store.runProbe(id)}
          />
        ))}

        {store.enabledLayers.l5 && (
          <OAuthSection
            theme={store.theme}
            view={store.view}
            search={store.search}
            collapsed={store.collapsedCategories.has("l5::oauth")}
            livePayloads={oauthPayloads}
            onToggleCollapse={() => store.toggleCategory("l5::oauth")}
            onSelectProvider={(prov) => setSelectedOAuth(prov)}
          />
        )}

        {!hasAnyContent && (
          <div class="panel">
            <div class="empty-state">
              No matching probes in active layers. Try toggling more layers on above or clearing your search.
            </div>
          </div>
        )}
      </main>

      {selectedProbe && (
        <DetailModal
          probe={selectedProbe}
          runtime={store.getState(selectedProbe.id)}
          captureKeys={captureKeys}
          onToggleCaptureKeys={setCaptureKeys}
          onClose={() => {
            setCaptureKeys(false);
            store.closeModal();
          }}
          onRerun={(id) => {
            void store.runProbe(id);
            notify("Probe refreshed");
          }}
          onCopy={handleCopy}
        />
      )}

      {selectedOAuth && (
        <OAuthModal
          provider={selectedOAuth}
          livePayload={oauthPayloads[selectedOAuth.id]}
          onClose={() => setSelectedOAuth(null)}
          onDisconnect={(pid) =>
            setOauthPayloads((prev) => {
              const next = { ...prev };
              delete next[pid];
              return next;
            })
          }
          onCopy={handleCopy}
          onNotify={notify}
        />
      )}

      {toastMsg && (
        <div class="toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </>
  );
}

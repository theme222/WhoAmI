import { useEffect, useState } from "preact/hooks";
import { highlightCode } from "@/core/highlight";
import { getLayerMeta } from "@/core/layers";
import type { ProbeDefinition, ProbeRuntimeState } from "@/core/types";
import { IconClose, IconCopy, IconRefresh } from "./Icons";
import { InputTester } from "./InputTester";
import { CameraTester, MicrophoneTester } from "./MediaTesters";
import { ProbeIcon } from "./ProbeIcon";

interface DetailModalProps {
  probe: ProbeDefinition;
  runtime?: ProbeRuntimeState;
  captureKeys: boolean;
  onToggleCaptureKeys: (next: boolean) => void;
  onClose: () => void;
  onRerun: (id: string) => void;
  onCopy: (text: string, label: string) => void;
}

export function DetailModal({
  probe,
  runtime,
  captureKeys,
  onToggleCaptureKeys,
  onClose,
  onRerun,
  onCopy,
}: DetailModalProps) {
  const [codeHtml, setCodeHtml] = useState<string>("");
  const layerMeta = getLayerMeta(probe.layer);
  const lang = probe.codeLang || "javascript";

  useEffect(() => {
    let active = true;
    highlightCode(probe.code, lang).then((html) => {
      if (active) setCodeHtml(html);
    });
    return () => {
      active = false;
    };
  }, [probe.id, probe.code, lang]);

  const valueDisplay =
    runtime?.value?.display ||
    runtime?.errorMessage ||
    (probe.optIn ? `Idle — click "${probe.optInLabel || "Run"}"` : "Pending…");

  const detailsObj = runtime?.value?.details || { Value: valueDisplay };
  const detailEntries = Object.entries(detailsObj).filter(
    ([, v]) => v !== undefined && v !== null
  );

  return (
    <div
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="modal">
        <div class="modal-head">
          <div style={{ minWidth: 0 }}>
            <div class="modal-crumb">
              {layerMeta.num} · {layerMeta.name} / {probe.category}
            </div>
            <h2 id="detail-modal-title" class="modal-title">
              <ProbeIcon probeId={probe.id} />
              <span>{probe.name}</span>
            </h2>
          </div>

          <div style={{ display: "flex", gap: "0.4rem" }}>
            <button
              type="button"
              class="icon-btn"
              onClick={() => onRerun(probe.id)}
              title="Re-run probe"
              aria-label="Re-run probe"
            >
              <IconRefresh />
            </button>
            <button
              type="button"
              class="icon-btn"
              onClick={onClose}
              title="Close modal (Esc)"
              aria-label="Close modal"
            >
              <IconClose />
            </button>
          </div>
        </div>

        <div class="modal-body">
          {probe.id === "l1-input-tester" && (
            <InputTester
              captureKeys={captureKeys}
              onToggleCapture={onToggleCaptureKeys}
            />
          )}
          {probe.id === "l4-optin-camera" && <CameraTester />}
          {probe.id === "l4-optin-microphone" && <MicrophoneTester />}

          <div>
            <div class="section-label">
              <span>Detected Value</span>
              <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                {probe.optIn && (
                  <button
                    type="button"
                    class="pill-action"
                    onClick={() => onRerun(probe.id)}
                  >
                    {runtime?.status === "running"
                      ? "Running…"
                      : probe.optInLabel || "Run Probe"}
                  </button>
                )}
                <button
                  type="button"
                  class="icon-btn"
                  style={{ minWidth: "1.85rem", minHeight: "1.85rem" }}
                  onClick={() => onCopy(valueDisplay, "Value copied")}
                  title="Copy value"
                  aria-label="Copy value"
                >
                  <IconCopy />
                </button>
              </div>
            </div>

            <div class="probe-val-box" style={{ marginBottom: "0.7rem" }}>
              {valueDisplay}
            </div>

            <table class="kv-table">
              <tbody>
                {detailEntries.map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{String(v)}</td>
                  </tr>
                ))}
                <tr>
                  <td>Spec / Mode</td>
                  <td>
                    {probe.standard} · {probe.updateMode}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div>
            <div class="section-label">
              <span>What This Means</span>
            </div>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.86rem" }}>
              {probe.explanation}
            </p>
          </div>

          {probe.privacyNote && (
            <div class="privacy-callout">
              <strong>Privacy Note:</strong> {probe.privacyNote}
            </div>
          )}

          <div>
            <div class="section-label">
              <span>Code Snippet</span>
            </div>
            <div class="code-box">
              <div class="code-head">
                <span>{lang}</span>
                <button
                  type="button"
                  class="icon-btn"
                  style={{
                    minWidth: "1.75rem",
                    minHeight: "1.75rem",
                    backgroundColor: "#353d52",
                    color: "#f2ece3",
                  }}
                  onClick={() => onCopy(probe.code.trim(), "Code snippet copied")}
                  title="Copy snippet"
                  aria-label="Copy snippet"
                >
                  <IconCopy />
                </button>
              </div>
              <pre class="code-pre">
                <code
                  dangerouslySetInnerHTML={{
                    __html: codeHtml || probe.code.trim(),
                  }}
                />
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

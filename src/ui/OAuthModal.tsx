import { useEffect, useState } from "preact/hooks";
import { highlightCode } from "@/core/highlight";
import type { OAuthProviderDef } from "@/core/types";
import { getProviderClientId, startOAuthLogin } from "@/probes/l5/providers";
import { IconClose, IconCopy } from "./Icons";

interface OAuthModalProps {
  provider: OAuthProviderDef;
  livePayload?: Record<string, unknown>;
  onClose: () => void;
  onDisconnect: (providerId: string) => void;
  onCopy: (text: string, label: string) => void;
  onNotify: (msg: string) => void;
}

function buildOAuthSnippet(p: OAuthProviderDef): string {
  if (p.usesPkce) {
    return `// 1. Redirect user with PKCE challenge\nconst url = "${p.authUrl}?client_id=YOUR_ID&response_type=code&scope=${encodeURIComponent(
      p.scopes.join(" ")
    )}&code_challenge=...&code_challenge_method=S256";\nwindow.location.assign(url);\n\n// 2. Exchange code for token & fetch profile\n${p.code.trim()}`;
  }
  if (p.usesEdgeExchange) {
    return `// 1. Redirect user to GitHub authorize\nwindow.location.assign("${p.authUrl}?client_id=YOUR_ID&scope=${encodeURIComponent(
      p.scopes.join(" ")
    )}");\n\n// 2. Stateless Cloudflare Function (/api/oauth/exchange) swaps code & fetches profile\n${p.code.trim()}`;
  }
  return `// 1. Redirect user for browser token\nwindow.location.assign("${p.authUrl}?client_id=YOUR_ID&response_type=token&scope=${encodeURIComponent(
    p.scopes.join(" ")
  )}");\n\n// 2. Fetch profile directly in browser (RAM-only token)\n${p.code.trim()}`;
}

export function OAuthModal({
  provider,
  livePayload,
  onClose,
  onDisconnect,
  onCopy,
  onNotify,
}: OAuthModalProps) {
  const [codeHtml, setCodeHtml] = useState("");
  const clientId = getProviderClientId(provider);
  const configured = Boolean(clientId);
  const snippet = buildOAuthSnippet(provider);
  const payloadToShow = livePayload || provider.samplePayload;
  const payloadJson = JSON.stringify(payloadToShow, null, 2);

  useEffect(() => {
    let active = true;
    highlightCode(snippet, "javascript").then((html) => {
      if (active) setCodeHtml(html);
    });
    return () => {
      active = false;
    };
  }, [provider.id, snippet]);

  const handleSignIn = async () => {
    try {
      await startOAuthLogin(provider);
    } catch (e) {
      onNotify(e instanceof Error ? e.message : "OAuth sign-in failed");
    }
  };

  return (
    <div
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="oauth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="modal">
        <div class="modal-head">
          <div style={{ minWidth: 0 }}>
            <div class="modal-crumb">L5 · Identity &amp; OAuth / {provider.flow}</div>
            <h2 id="oauth-modal-title" class="modal-title">
              {provider.name}
            </h2>
          </div>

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

        <div class="modal-body">
          {/* Action & Status */}
          <div>
            <div class="section-label">
              <span>{livePayload ? "Live Session (RAM Only)" : "Sample Payload Preview"}</span>
              <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                {configured && !livePayload && (
                  <button
                    type="button"
                    class="pill-action"
                    onClick={() => void handleSignIn()}
                  >
                    Sign in with {provider.name}
                  </button>
                )}
                {livePayload && (
                  <button
                    type="button"
                    class="pill-action"
                    onClick={() => {
                      onDisconnect(provider.id);
                      onNotify(`${provider.name} session wiped from RAM`);
                    }}
                  >
                    Disconnect (Wipe RAM)
                  </button>
                )}
                <button
                  type="button"
                  class="icon-btn"
                  style={{ minWidth: "1.85rem", minHeight: "1.85rem" }}
                  onClick={() => onCopy(payloadJson, "Payload JSON copied")}
                  title="Copy payload JSON"
                  aria-label="Copy payload JSON"
                >
                  <IconCopy />
                </button>
              </div>
            </div>

            <pre class="oauth-code" style={{ marginBottom: "0.7rem" }}>
              {payloadJson}
            </pre>

            <table class="kv-table">
              <tbody>
                <tr>
                  <td>OAuth Flow</td>
                  <td>{provider.flow}</td>
                </tr>
                <tr>
                  <td>Requested Scopes</td>
                  <td>{provider.scopes.join(", ")}</td>
                </tr>
                <tr>
                  <td>Client ID Env Var</td>
                  <td>
                    {provider.clientIdEnv} ({configured ? "Configured" : "Not configured"})
                  </td>
                </tr>
                {provider.usesEdgeExchange && (
                  <tr>
                    <td>Edge Secrets Needed</td>
                    <td>GITHUB_CLIENT_ID &amp; GITHUB_CLIENT_SECRET (Cloudflare Pages)</td>
                  </tr>
                )}
                <tr>
                  <td>Token Persistence</td>
                  <td>RAM only (never written to disk or database)</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div>
            <div class="section-label">
              <span>What This Means</span>
            </div>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.86rem" }}>
              {provider.explanation}
            </p>
          </div>

          <div>
            <div class="section-label">
              <span>Code Snippet</span>
            </div>
            <div class="code-box">
              <div class="code-head">
                <span>javascript</span>
                <button
                  type="button"
                  class="icon-btn"
                  style={{
                    minWidth: "1.75rem",
                    minHeight: "1.75rem",
                    backgroundColor: "#353d52",
                    color: "#f2ece3",
                  }}
                  onClick={() => onCopy(snippet, "Code snippet copied")}
                  title="Copy snippet"
                  aria-label="Copy snippet"
                >
                  <IconCopy />
                </button>
              </div>
              <pre class="code-pre">
                <code
                  dangerouslySetInnerHTML={{
                    __html: codeHtml || snippet,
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

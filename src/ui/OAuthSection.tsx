import type { OAuthProviderDef, ThemeMode, ViewMode } from "@/core/types";
import { getProviderClientId, OAUTH_PROVIDERS } from "@/probes/l5/providers";
import { IconChevronDown, IconPopOut } from "./Icons";

import googleSvg from "@/assets/svg/google.svg";
import githubLightSvg from "@/assets/svg/github_light.svg";
import githubDarkSvg from "@/assets/svg/github_dark.svg";
import discordSvg from "@/assets/svg/discord.svg";
import microsoftSvg from "@/assets/svg/microsoft.svg";
import spotifySvg from "@/assets/svg/spotify.svg";
import twitchSvg from "@/assets/svg/twitch.svg";

interface OAuthSectionProps {
  theme: ThemeMode;
  view: ViewMode;
  search: string;
  collapsed: boolean;
  livePayloads: Record<string, Record<string, unknown>>;
  onToggleCollapse: () => void;
  onSelectProvider: (provider: OAuthProviderDef) => void;
}

function getProviderIcon(key: string, theme: ThemeMode): string {
  switch (key) {
    case "google":
      return googleSvg;
    case "github":
      return theme === "dark" ? githubDarkSvg : githubLightSvg;
    case "discord":
      return discordSvg;
    case "microsoft":
      return microsoftSvg;
    case "spotify":
      return spotifySvg;
    case "twitch":
      return twitchSvg;
    default:
      return googleSvg;
  }
}

function getOAuthCardValue(
  p: OAuthProviderDef,
  livePayload?: Record<string, unknown>
): string {
  if (livePayload) {
    const label =
      (livePayload.email as string) ||
      (livePayload.login as string) ||
      (livePayload.username as string) ||
      (livePayload.displayName as string) ||
      (livePayload.name as string) ||
      "Profile loaded";
    return `Connected · ${label}`;
  }
  const configured = Boolean(getProviderClientId(p));
  if (configured) {
    return `Ready to sign in · ${p.flow}`;
  }
  return `Sample ready · ${p.flow} · Scopes: ${p.scopes.join(", ")}`;
}

export function OAuthSection({
  theme,
  view,
  search,
  collapsed,
  livePayloads,
  onToggleCollapse,
  onSelectProvider,
}: OAuthSectionProps) {
  const q = search.trim().toLowerCase();

  const visible = OAUTH_PROVIDERS.filter((p) => {
    if (!q) return true;
    const hay = `${p.name} ${p.flow} ${p.scopes.join(" ")} oauth identity login`.toLowerCase();
    return hay.indexOf(q) > -1;
  });

  if (visible.length === 0) return null;

  return (
    <section class={`panel${collapsed ? " collapsed" : ""}`}>
      <button
        type="button"
        class="panel-head panel-head-clickable"
        aria-expanded={!collapsed}
        onClick={onToggleCollapse}
      >
        <div class="panel-title-wrap">
          <IconChevronDown />
          <span class="layer-tag-pill" style={{ backgroundColor: "var(--l5)" }}>
            L5
          </span>
          <h2 class="panel-title">OAuth Identity Providers</h2>
          <span class="panel-count">{visible.length}</span>
        </div>
      </button>

      {!collapsed && (
        <div class="panel-body">
          {view === "cards" ? (
            <div class="probe-grid">
              {visible.map((p) => {
                const live = livePayloads[p.id];
                const valText = getOAuthCardValue(p, live);
                return (
                  <article
                    key={p.id}
                    class="probe-card"
                    onClick={() => onSelectProvider(p)}
                  >
                    <div class="card-title-row">
                      <h3 class="card-title">
                        <img
                          class="oauth-icon-sm"
                          src={getProviderIcon(p.iconKey, theme)}
                          alt=""
                          width={18}
                          height={18}
                        />
                        <span>{p.name}</span>
                        <IconPopOut />
                      </h3>
                    </div>
                    <p class="card-desc">{p.explanation}</p>
                    <div class={`probe-val-box${live ? "" : " is-unsupported"}`}>
                      {valText}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div class="list-wrap">
              {visible.map((p) => {
                const live = livePayloads[p.id];
                const valText = getOAuthCardValue(p, live);
                return (
                  <div
                    key={p.id}
                    class="list-row"
                    onClick={() => onSelectProvider(p)}
                  >
                    <div class="list-left">
                      <span class="list-name">
                        <img
                          class="oauth-icon-sm"
                          src={getProviderIcon(p.iconKey, theme)}
                          alt=""
                          width={16}
                          height={16}
                        />
                        <span>{p.name}</span>
                        <IconPopOut />
                      </span>
                      <span class="list-desc">{p.explanation}</span>
                    </div>
                    <div class={`probe-val-box list-val${live ? "" : " is-unsupported"}`}>
                      {valText}
                    </div>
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

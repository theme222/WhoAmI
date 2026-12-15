import type { ThemeMode } from "@/core/types";
import { IconMoon, IconRefresh, IconSun } from "./Icons";

interface HeaderProps {
  theme: ThemeMode;
  networkRequestCount: number;
  onToggleTheme: () => void;
  onRefresh: () => void;
}

export function Header({
  theme,
  networkRequestCount,
  onToggleTheme,
  onRefresh,
}: HeaderProps) {
  const hasNet = networkRequestCount > 0;
  return (
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand-left">
          <h1 class="brand-title">
            WhoAmI<span class="brand-q">?</span>
          </h1>
          <span class={`net-badge${hasNet ? " active" : ""}`}>
            <span class="dot" />
            <span>
              {hasNet
                ? `${networkRequestCount} external request${networkRequestCount === 1 ? "" : "s"}`
                : "0 external requests"}
            </span>
          </span>
        </div>

        <div class="topbar-right">
          <button
            type="button"
            class="icon-btn"
            onClick={onRefresh}
            title="Refresh active layers"
            aria-label="Refresh active layers"
          >
            <IconRefresh />
          </button>
          <button
            type="button"
            class="icon-btn"
            onClick={onToggleTheme}
            title={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
            aria-label={`Switch to ${theme === "dark" ? "Light" : "Dark"} mode`}
          >
            {theme === "dark" ? <IconSun /> : <IconMoon />}
          </button>
        </div>
      </div>
    </header>
  );
}

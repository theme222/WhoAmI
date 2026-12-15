# WhoAmI? — Project Guide & Engineering Standards

## What This Project Is
**WhoAmI?** is a single-endpoint diagnostic web application that inspects any browsing or HTTP environment across **6 concentric capability/permission layers** (`L0` → `L5`). It is built to test any device, browser, WebView, hardened privacy configuration (NoScript, Tor Browser, LibreWolf, Brave Shields), legacy browser (IE11 on Windows 7), embedded frame (Minecraft mods, Claude artifacts), or terminal client (`curl` / `wget`)—extracting as much accurate environment information as possible with the minimum permissions required.

---

## Hard Requirements

1. **Adaptability (Explicit Compatibility Tiers)**:
   - **Tier 0 (`curl`, `wget`, `lynx`, JS-disabled / NoScript Untrusted)**:
     - Static `index.html` ships **Layer 0 (`L0`)** as 100% pure HTML + CSS (`@media`, `@supports`, `<details>`/`<summary>`), plus a zero-JS link to `/?format=text`.
     - Cloudflare Pages `_middleware.ts` intercepts CLI User-Agents (or `?format=text` / `?format=json`) on `/` and returns a live ANSI terminal readout (or JSON) of IP, Geo/ASN, HTTP protocol, TLS version/cipher, and raw request headers.
   - **Tier 1 (Legacy & Minimal Browsers — IE11 on Win7, old Android WebViews, Minecraft MCEF/CEF, Servo/Ladybird, sandboxed iframes)**:
     - Built with **Preact + TypeScript + Vite + `@vitejs/plugin-legacy`** (`targets: ['ie >= 11', 'defaults']`) emitting both a modern ESM bundle and an automatic ES5 `nomodule` bundle with polyfills.
     - No `Proxy`-dependent reactivity (no SolidJS, Vue 3, or Svelte 5).
     - Every `window.*`, `navigator.*`, `localStorage`, `sessionStorage`, and `history.*` access is wrapped in defensive `try/catch` guards.
   - **Tier 2 (Modern Browsers)**:
     - Native ES2020 ESM bundle with full modern Web API probes (UA-CH, WebGPU, WebHID/WebUSB/WebSerial, Permissions `onchange`, Battery, HDR/Gamut, OPFS, Network Information API).
   - **Screen Size & Zoom Floor**:
     - Full reflow with zero horizontal overflow from **240px → 3840px+ (4K)** and **25% → 500% zoom** (pure `rem`/`em` sizing, `minmax(min(100%, ...), 1fr)` grids, `overflow-wrap: anywhere`, no viewport-trapping sticky headers).

2. **Usability**:
   - Single-endpoint SPA (`/`) with optional hash deep-linking (`#q=...&probe=...`).
   - Top unified command bar: **Search first** (`/` shortcut across all active layers) + **Toggleable multi-select Permission Layers (`L0`–`L5`)** arranged `Least Access → Most Access` with `‹` / `›` ceiling steppers.
   - Cards & List view toggle, collapsible category panels, centered detail modal popup (`Esc` / backdrop / `×` to close) with structured key-value breakdowns, plain-English explanations, privacy notes, and syntax-highlighted code snippets (`highlight.js/lib/core` with `javascript`, `css`, `json`, `bash` only).

3. **Deployment & Free CI/CD**:
   - **Frontend-first static build + 3 tiny stateless Cloudflare Pages Functions** (free tier: unlimited static requests + 100k Function invocations/day; zero database).
   - Package manager standardized on **Bun** (`bun.lock`).
   - Graceful static-only fallback if deployed without Cloudflare Functions (Layer 1–2 work 100% offline; Layer 3 falls back to public CORS APIs).

4. **Granularity & Modular Architecture (Zero Spaghetti)**:
   - Core domain entity is **`Probe`** (`ProbeDefinition`).
   - Strict separation:
     - `src/core/`: Types, isolated `ProbeRunner` (timeouts + error boundaries), non-Proxy reactive `ProbeStore`, Search/Filter engine, safe storage adapter.
     - `src/probes/`: Pure declarative TypeScript probe modules organized by layer (`l0-css/`, `l1-js/`, `l2-engines/`, `l3-network/`, `l4-permissions/`, `l5-oauth/`). UI never hardcodes individual browser APIs.
     - `src/ui/`: Thin presentational Preact components + CSS Modules.
     - `functions/`: Cloudflare Pages Functions (`_middleware.ts`, `api/inspect.ts`, `api/speed.ts`, `api/oauth/exchange.ts`).

5. **Performance**:
   - Hardware floor: smooth on 1-core CPUs, <512 MB RAM, and software-rendered GPUs.
   - Zero `backdrop-filter: blur(...)`, zero continuous `requestAnimationFrame` loops, zero 3D CSS transforms, zero heavy multi-layer blurred shadows.
   - WebGL and AudioContext probe instances are explicitly disposed (`WEBGL_lose_context` / `close()`) immediately after measurement.
   - Heavy `L2` probes run staggered after initial paint; `highlight.js` loads lazily when the detail modal opens.

6. **Up-To-Date (Hook-First Reactivity)**:
   - Native browser event hooks wherever available (`resize`, `online`/`offline`, `matchMedia.onchange`, `connection.onchange`, `battery`, `PermissionStatus.onchange`, `visibilitychange`, `focus`/`blur`, `gamepadconnected`, `orientationchange`).
   - Throttled polling only when no event exists (live clock, JS heap memory, window screenX/Y, event-loop lag), automatically **paused when `document.hidden === true`**.

7. **Privacy & Storage Rules**:
   - **Zero external third-party requests on load**: Fonts (`Chakra Petch`, `JetBrains Mono`) are **self-hosted** locally via `@fontsource` `.woff2` files bundled into `dist/`. `L3`–`L5` start **OFF** by default.
   - **`localStorage`**: UI preferences only (`theme`, `view`, `collapsedCategories`, `localLayers` for `L0–L2`) + diagnostic `visitMeta` (`visitCount`, `firstVisitAt` to prove storage persistence across restarts). **`L3–L5` NEVER persist as ON across browser restarts.**
   - **`sessionStorage`**: Temporary OAuth PKCE handoff (`code_verifier`, `state`, `providerId` — deleted immediately after callback) + same-tab UI state during OAuth redirects.
   - **RAM only**: All OAuth tokens, profile payloads, `L3` network results, and `L4` opt-in results are never written to disk.

---

## Visual Design System (Locked In)

- **Style**: Borderless tonal surfaces (zero thin borders; pure tonal contrast + whisper-soft shadows), subtle directional blue-to-purple canvas gradient, compact cards (**Title + inline pop-out icon → Description → Recessed Monospace Value Box**), centered modal popup, icon-driven controls, and `WhoAmI?` wordmark with a glowing accent `?` on hover.
- **Typography** *(self-hosted via `@fontsource`)*:
  - UI Font: **`Chakra Petch`** (angled geometric sans, fallback system sans)
  - Probed Values & Code: **`JetBrains Mono`** (fallback system monospace)
- **Dark Mode Palette (Soft Nordic Dusk — NO Midnight Black)**:
  - Canvas: `#2E3444` solid fallback / `linear-gradient(135deg, #29364A 0%, #2E3444 52%, #36324C 100%)`
  - Header: `#252A3B` | Section Panel: `#353D52` | Section Header: `#3E4760`
  - Probe Card: `#46516A` (hover `#505D79`) | Recessed Value & Code Well: `#212332`
  - Text: `#F2ECE3` primary, `#C5D1D8` secondary, `#93A3AC` muted
  - Accents: Warm Sand `#D8A574` (hover `#E5B789`, ink `#1D2030`), Warm Cream `#F2DEC4`
- **Light Mode Palette (Airy Sky Blue → Soft Purple + Cream/Honey-Yellow Accents)**:
  - Canvas: `#D9ECFC` solid fallback / `linear-gradient(135deg, #CDE6FC 0%, #DCEDFE 52%, #E4E0FB 100%)`
  - Header: `#EAF4FE` | Section Panel: `#EEF6FE` | Section Header: `#E0EEFC`
  - Probe Card: `#FFFFFF` (hover `#FFFCF3`) | Recessed Value Well: `#DCEBFA` | Code Well: `#212638`
  - Text: `#0F2544` primary, `#415A7A` secondary, `#6981A0` muted
  - Accents: Warm Honey-Cream Gold `#F3C453` (hover `#F8D274`, text accent `#A6710E`, ink `#182032`), Butter Cream `#FFF2CC`
- **Vibrant Borderless 6-Layer Colors** *(dark `#141824` ink text on active tiles)*:
  - `L0`: `#99A9EE` / `#8598EE` | `L1`: `#5FDA9F` / `#45CF8C` | `L2`: `#5CC2F5` / `#42B7F2`
  - `L3`: `#F5C656` / `#F5C644` | `L4`: `#EE924E` / `#F59438` | `L5`: `#EE6C7D` / `#F05A6F`

### Progressive CSS Feature Ladder (Auto-Detected by Browser)
- **Tier 4**: `@media (prefers-reduced-motion: no-preference)` + `@supports (transition: ...)` / `@supports (animation: ...)` + `@supports selector(:focus-visible)` → subtle micro-transitions, modal fade-in, glowing `?` tilt, keyboard-only focus rings.
- **Tier 3**: `@supports (display: grid)` + `min()` + `gap` → fluid zero-overflow grids + `overflow-wrap: anywhere`.
- **Tier 2**: CSS Custom Properties (`var(--...)`) + `linear-gradient` + light shadows → runtime Light/Dark theming.
- **Tier 1**: Static hex color fallbacks before every `var()` + Flexbox wrap + negative-margin gutters + `word-wrap: break-word` → IE11 & minimal WebViews.
- **Tier 0**: Clean semantic HTML5 + `<details>`/`<summary>` → readable even with zero CSS.

---

## Development Commands

```bash
bun install          # Install dependencies
bun run dev          # Start Vite dev server
bun run typecheck    # Run strict TypeScript check (tsc --noEmit)
bun run test         # Run Vitest unit & edge function tests
bun run build        # Build modern ESM + legacy ES5 production bundle into dist/
bun run preview      # Preview production build locally
```

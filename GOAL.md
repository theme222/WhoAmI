# WhoAmI? — Goals, User Flows, Tasks & Edge Cases

## Mission
Build a fast, ultra-compatible, modular diagnostic web app (**WhoAmI?**) that reveals everything a browser or HTTP client exposes across **6 progressive permission layers (`L0`–`L5`)**, working seamlessly everywhere from `curl` and JS-disabled browsers to IE11, embedded WebViews, phones, and modern desktop browsers.

---

## The 6 Permission Layers

| Layer | Name | Access Level | Default State | Highlights |
|---|---|---|---|---|
| **L0** | HTTP & CSS | Zero JavaScript | **ON** *(shipped statically in `index.html`)* | Pure-CSS `@media` & `@supports` probes, `<details>` code expanders, `/?format=text` link & `curl` CLI mode |
| **L1** | Core JavaScript | Baseline DOM Only | **ON** *(once JS boots)* | Browser/UA/UA-CH, OS/Device, CPU/RAM/Battery/Heap/Event-Loop Lag, Screen/Viewport/DPR, Locale/TZ/Clock, Storage/Security/Persistence Check, Privacy/Local Connection, JS Runtime/Math Fingerprint, **Extensions & Cosmetic Ad-Blocker Detection** |
| **L2** | Engines & Media | Client Subsystems | **ON** *(staggered after paint)* | **WASM** binary execution + extensions matrix, Canvas 2D fingerprint + noise detection, WebGL unmasked GPU + cleanup, WebGPU, WebAudio fingerprint + Speech Voices, Video/Audio/Image Codecs + DRM, **Fonts & Font-Override Detection**, Opt-In 50ms JS/WASM Speed Benchmark |
| **L3** | Network & Edge | Outbound Requests | **OFF** *(auto-runs once when toggled ON)* | Cloudflare Edge `/api/inspect` (IP, Geo, ASN, HTTP/TLS, raw Headers, Sec-CH/Fetch) with static public-API fallback, Dual-Stack IPv4/IPv6, **RTT Latency & Jitter**, **Opt-In Download Speed Test (`/api/speed`)**, WebRTC LAN/mDNS/STUN leak check, Cross-Layer VPN/Spoof Consistency |
| **L4** | Permissions & Hardware | OS & Hardware Gates | **OFF** *(passive audit on toggle; prompts opt-in only)* | Passive 22-permission matrix (4 domain groups with live `onchange` hooks), Passive Media Devices count + Bus APIs (`hid`/`usb`/`serial`/`bluetooth` already-paired check), **Opt-In Interactive Pickers**: **WebHID (VIA/ATKHub style + Linux udev error check)**, WebUSB, Web Serial, Web Bluetooth, Geolocation, Media Labels, Clipboard, Local Fonts, Motion Sensors, Multi-Screen, Notifications |
| **L5** | Identity & OAuth | Third-Party Account | **OFF** *(user-initiated only)* | **Google, GitHub, Discord, Microsoft Entra, Spotify, Twitch** — live PKCE/OAuth/Edge-exchange when configured via env vars + **Sample Payload Preview** mode when unconfigured; in-memory tokens only + instant Disconnect |

---

## User Flows

1. **Zero-JS / NoScript Visit (`L0` Only)**:
   - Static `index.html` immediately displays `WhoAmI?` styled via `@media (prefers-color-scheme)` with working pure-CSS `@media`/`@supports` probes, `<details>` code snippets, a notice explaining JS is disabled (`L1–L5` locked), and a zero-JS link to `/?format=text`.
2. **Terminal CLI Visit (`curl` / `wget` / `HTTPie`)**:
   - Requesting `/` from a CLI User-Agent (or `?format=text` / `?format=json`) hits Cloudflare `_middleware.ts` and returns a live ANSI-colored readout (or JSON) of IP, Geo/ASN, HTTP protocol, TLS version/cipher, and raw request headers.
3. **Standard Browser Cold Boot**:
   - Pre-paint inline theme script avoids light/dark flash.
   - Preact boots, activates `L0` + `L1` + `L2` (`L3–L5` stay OFF → `0 external requests`), renders immediately, staggers `L2` heavy probes, and attaches live event hooks.
4. **Cross-Layer Search & Inspection**:
   - Typing in the top search bar (or pressing `/`) filters across all enabled layers simultaneously (matching name, description, category, tags, and live detected value).
   - Clicking any card or list row opens the **Centered Modal Popup** with structured key-value details, explanation, privacy note, lazily-highlighted `JetBrains Mono` code snippet, Copy buttons, and single-probe Re-run.
5. **Permission Escalation (`L3` → `L4` → `L5`)**:
   - Toggling `L3` ON fires network probes once (with cached session values if toggled OFF/ON again, plus manual Refresh and Opt-In Speed Test).
   - Toggling `L4` ON runs zero-popup passive checks and reveals explicit opt-in buttons for prompts & WebHID/WebUSB/etc. device pickers.
   - Toggling `L5` ON reveals OAuth provider cards with live sign-in (if configured) and Sample Payload Preview.
6. **Live Reactivity & Background Tab Sleep**:
   - Window resize, zoom, OS theme switch, online/offline, battery, connection change, gamepad connect, and permission state changes update live.
   - Switching tabs (`document.hidden === true`) pauses all throttled pollers until the tab returns to focus.
7. **Closing & Returning (`localStorage` / `sessionStorage` / RAM)**:
   - `localStorage` remembers only safe UI preferences (`theme`, `view`, `collapsedCategories`, `localLayers` for `L0–L2`) and diagnostic `visitMeta` (`visitCount`, `firstVisitAt`).
   - **`L3`, `L4`, and `L5` ALWAYS reset to OFF on a new browser session** so returning visitors never trigger surprise outbound requests.
   - `sessionStorage` stores only temporary OAuth PKCE redirect state (deleted immediately upon return) and same-tab layer visibility across OAuth redirects.
   - Sensitive data (OAuth tokens, profile JSON, IP/Geo, GPS/Clipboard) lives strictly in RAM.

---

## Edge Cases & Guardrails

| Edge Case | Expected Behavior |
|---|---|
| **Sandboxed iframe / Claude Artifact** (`localStorage` / `sessionStorage` / `history` throw `SecurityError`) | Safe storage adapter transparently falls back to an in-memory `Map`; zero uncaught exceptions; Layer 1 accurately reports `localStorage: Blocked`. |
| **IE11 / Old CEF / Minecraft WebView** | Loads `@vitejs/plugin-legacy` ES5 `nomodule` bundle + polyfills; applies Tier 1/2 CSS fallbacks; unsupported APIs cleanly report `Unsupported` without breaking other probes. |
| **NoScript / Tor / LibreWolf selective blocks** (WASM blocked via CSP, WebGL disabled, Canvas randomized, remote fonts blocked) | WASM binary validation catches CSP/NoScript blocks; Canvas/Audio double-render checks detect randomization noise; `document.fonts.check()` detects blocked `@font-face` overrides. |
| **Extreme Zoom (25%–500%) & Tiny Screens (240px)** | Zero horizontal overflow (`minmax(min(100%, ...), 1fr)` + `overflow-wrap: anywhere` + `rem`/`em` units + non-sticky headers + stacked modal KV tables below `24rem`). |
| **Static Hosting Without Cloudflare Functions** (`vite preview`, `file://`, plain static host) | Layer 3 detects `/api/inspect` failure and falls back cleanly to public CORS endpoints (e.g. `api64.ipify.org`, `ipwho.is`); Speed Test & GitHub OAuth clearly note they require the Edge Function. |
| **Linux WebHID / WebUSB `udev` Permission Failure** | Opt-in device picker catches `NotAllowedError` / `SecurityError` on `device.open()` and displays a clear diagnostic message explaining Linux `udev` / `hidraw` permissions. |
| **Probe Hanging / Slow Hardware** | Every probe runs through `ProbeRunner` with a hard timeout (`6000ms` default) and `try/catch` isolation; WebGL & Audio contexts are explicitly closed right after measurement. |

---

## Implementation Milestones

- [x] **M1 — Project Foundation**: Standardize on Bun, remove old SolidJS/Tailwind v4 files & duplicate lockfiles, prune unused SVGs, configure Preact + TypeScript + Vite (`@vitejs/plugin-legacy`) + PostCSS + Vitest + self-hosted `@fontsource/chakra-petch` & `@fontsource/jetbrains-mono`.
- [x] **M2 — Core Engine & Storage**: Build `src/core/` (`types`, `layers`, `runner`, `storage`, `store`, `search`, `highlight`).
- [x] **M3 — Pure Zero-JS Layer 0 (`index.html` + `l0`)**: Ship complete pure-HTML/CSS `L0` in `index.html` + matching hydrated `L0` probe definitions.
- [x] **M4 — Layer 1 & Layer 2 Probes**: Implement full `L1` Core JS (including Extensions/Ad-Blocker & Event-Loop Lag) and `L2` Engines & Media (WASM validation, Canvas noise checks, WebGL GPU, Codecs, Fonts & Font-Override detection, Opt-In Benchmark).
- [x] **M5 — Layer 3, Layer 4, Layer 5 & Cloudflare Functions**: Implement `functions/` (`_middleware.ts`, `api/inspect.ts`, `api/speed.ts`, `api/oauth/exchange.ts`), `L3` Network + Speed Test + Cross-Layer Consistency, `L4` Passive Permissions + Opt-In WebHID/WebUSB/WebSerial/WebBluetooth/Geolocation/Sensors, and `L5` OAuth (6 providers + Sample Mode).
- [x] **M6 — UI Components & Progressive Styles**: Build borderless tonal Dark/Light CSS tokens + Tier 0–4 progressive ladder, `WhoAmI?` glowing header, Top Search + Toggleable Layers bar, compact Cards/List views, OAuth view, and Centered Modal.
- [x] **M7 — Verification & Cloudflare Setup Guide**: Pass `bun run typecheck`, `bun run test` (unit + edge tests), `bun run build` (modern + legacy ES5 verification), and deliver walkthrough + Cloudflare Pages & OAuth setup guide.

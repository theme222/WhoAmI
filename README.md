# WhoAmI?

A single-endpoint, 6-layer browser and HTTP environment diagnostic tool built to run anywhere—from `curl` and JavaScript-disabled browsers (NoScript / Tor Safest) to IE11 on Windows 7, embedded WebViews, mobile phones, and modern desktop browsers.

## Features
- **6 Toggleable Permission Layers (`L0` → `L5`)**:
  - **L0 — HTTP & CSS**: Shipped directly in static `index.html` with 100% pure HTML + CSS (`@media`, `@supports`, `<details>`), plus live `curl` / `/?format=text` / `/?format=json` output via Cloudflare Edge Middleware.
  - **L1 — Core JavaScript**: Browser/Engine, UA/UA-CH, OS/Device, CPU/RAM/Battery/Heap/Event-Loop Lag, Screen/Viewport/DPR, Locale/Timezone/Clock, Storage & Cross-Session Persistence, Privacy/Local Connection, JS Runtime/Math Fingerprint, and Passive Extension & Cosmetic Ad-Blocker detection.
  - **L2 — Engines & Media**: Real 8-byte WASM execution test + WASM extensions, Canvas 2D noise detection, WebGL GPU renderer (with immediate `WEBGL_lose_context` cleanup), WebGPU, WebAudio & Speech Voices, Video/Audio/Image/DRM codecs, Font Override & System Font metric probing, and an Opt-In 50ms Compute Benchmark.
  - **L3 — Network & Edge** *(OFF by default)*: Cloudflare Edge `/api/inspect` (IP, Geo/ASN, HTTP/TLS, Raw Headers) with automatic public CORS fallback, Dual-Stack IPv4/IPv6, Edge RTT & Jitter, Opt-In 2 MB Download Speed Test (`/api/speed`), WebRTC LAN/mDNS/STUN leak check, and Cross-Layer VPN/Timezone consistency.
  - **L4 — Permissions & Hardware** *(OFF by default)*: Passive 22-permission matrix (live `onchange` hooks), passive Media Devices & Bus API audit, plus explicit Opt-In pickers for **WebHID (VIA/ATKHub + Linux `udev` open check)**, WebUSB, Web Serial/Bluetooth, Geolocation, Media Labels, Clipboard, Local Fonts, Multi-Screen, and Notifications.
  - **L5 — Identity & OAuth** *(OFF by default)*: Google, GitHub, Discord, Microsoft Entra, Spotify, and Twitch with live sign-in (when configured) and built-in **Sample Payload Preview** mode. Tokens stay strictly in RAM.
- **Zero Third-Party Requests on Load**: Self-hosted `Chakra Petch` and `JetBrains Mono` via `@fontsource`. `L3`–`L5` always reset to OFF on new browser sessions.
- **Broad Compatibility**: Preact + TypeScript + Vite + `@vitejs/plugin-legacy` (modern ESM + ES5 `nomodule` bundle) + Progressive Tier 0–4 CSS ladder + full reflow from 240px → 4K and 25% → 500% zoom.

---

## Local Development

```bash
bun install
bun run dev        # Start local dev server (http://localhost:3000)
bun run typecheck  # Strict TypeScript check
bun run test       # Run Vitest unit & edge function tests
bun run build      # Build modern ESM + legacy ES5 bundles into dist/
bun run preview    # Preview production build
```

---

## Deploying to Cloudflare Pages (Free Tier)

Cloudflare Pages hosts the static `dist/` frontend **and** automatically compiles and deploys everything in `functions/` (`_middleware.ts`, `/api/inspect`, `/api/speed`, `/api/oauth/exchange`) on the free tier (unlimited static requests + 100,000 Function invocations/day).

### Option A — Git Integration (Recommended, Auto-Deploys on Push)
1. Push this repository to GitHub.
2. Go to the **Cloudflare Dashboard** → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Select your `WhoAmI` repository.
4. Set the build configuration:
   - **Framework preset**: `None` (or `Vite`)
   - **Build command**: `bun run build`
   - **Build output directory**: `dist`
   - **Environment variable** *(Build settings)*: `BUN_VERSION` = `1.2.0` (or latest Bun)
5. Click **Save and Deploy**.
6. Once live, test CLI mode from any terminal:
   ```bash
   curl https://your-project.pages.dev
   curl -s "https://your-project.pages.dev/?format=json"
   ```

### Option B — Optional OAuth Live Sign-In Setup (Layer 5)
Every OAuth provider works immediately in **Preview Sample Payload** mode. To enable live sign-in for any provider:
1. Create a free OAuth App in the provider's developer portal and register your deployed root URL (`https://your-project.pages.dev/`) as the **Redirect URI**.
2. Add the corresponding Client IDs in **Cloudflare Pages → Settings → Environment variables** (see [`.env.example`](.env.example)):
   - `VITE_OAUTH_GOOGLE_CLIENT_ID`
   - `VITE_OAUTH_GITHUB_CLIENT_ID` *(also add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` as server-side secrets for `/api/oauth/exchange`)*
   - `VITE_OAUTH_DISCORD_CLIENT_ID`
   - `VITE_OAUTH_MICROSOFT_CLIENT_ID`
   - `VITE_OAUTH_SPOTIFY_CLIENT_ID`
   - `VITE_OAUTH_TWITCH_CLIENT_ID`
3. Trigger a redeploy so Vite embeds the `VITE_*` public Client IDs.

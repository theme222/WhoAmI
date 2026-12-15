export type ProbeIconName =
  | "palette"
  | "pointer"
  | "spark"
  | "monitor"
  | "layout"
  | "layers"
  | "terminal"
  | "globe"
  | "tag"
  | "file"
  | "bot"
  | "compass"
  | "laptop"
  | "cpu"
  | "battery"
  | "memory"
  | "activity"
  | "gamepad"
  | "maximize"
  | "move"
  | "language"
  | "clock"
  | "database"
  | "harddrive"
  | "shield"
  | "eye"
  | "eyeoff"
  | "wifi"
  | "gauge"
  | "code"
  | "hash"
  | "puzzle"
  | "keyboard"
  | "cube"
  | "gpu"
  | "audio"
  | "mic"
  | "video"
  | "lock"
  | "font"
  | "mapPin"
  | "network"
  | "radar"
  | "camera"
  | "bell"
  | "usb"
  | "key"
  | "clipboard";

const PROBE_ICON_MAP: Record<string, ProbeIconName> = {
  // L0
  "l0-color-motion": "palette",
  "l0-pointer-hover": "pointer",
  "l0-gamut-hdr": "spark",
  "l0-display-scripting": "monitor",
  "l0-css-layout": "layout",
  "l0-css-modern": "layers",
  "l0-cli-curl": "terminal",
  // L1
  "l1-browser-engine": "globe",
  "l1-user-agent": "tag",
  "l1-uach": "layers",
  "l1-pdf-cookies": "file",
  "l1-automation": "bot",
  "l1-nav-context": "compass",
  "l1-os-device": "laptop",
  "l1-cpu-ram": "cpu",
  "l1-battery": "battery",
  "l1-js-heap": "memory",
  "l1-event-loop": "activity",
  "l1-gamepads": "gamepad",
  "l1-screen-geo": "monitor",
  "l1-viewport-dpr": "maximize",
  "l1-window-pos": "move",
  "l1-languages": "language",
  "l1-timezone": "clock",
  "l1-live-clock": "clock",
  "l1-storage-persistence": "database",
  "l1-storage-quota": "harddrive",
  "l1-security-context": "shield",
  "l1-visibility-focus": "eye",
  "l1-privacy-signals": "eyeoff",
  "l1-local-connection": "wifi",
  "l1-nav-timing": "gauge",
  "l1-js-features": "code",
  "l1-math-fingerprint": "hash",
  "l1-extensions-dom": "puzzle",
  "l1-cosmetic-adblock": "shield",
  "l1-input-tester": "keyboard",
  // L2
  "l2-wasm-core": "cube",
  "l2-wasm-extensions": "cube",
  "l2-canvas-2d": "palette",
  "l2-webgl-gpu": "gpu",
  "l2-webgpu": "gpu",
  "l2-webaudio": "audio",
  "l2-speech-voices": "mic",
  "l2-video-codecs": "video",
  "l2-audio-codecs": "audio",
  "l2-drm-eme": "lock",
  "l2-font-overrides": "font",
  "l2-system-fonts": "font",
  "l2-compute-bench": "gauge",
  "l2-crypto-hash-bench": "hash",
  // L3
  "l3-ip-geo": "mapPin",
  "l3-http-tls": "lock",
  "l3-http-headers": "file",
  "l3-dual-stack": "network",
  "l3-latency": "activity",
  "l3-speed-test": "gauge",
  "l3-webrtc-leak": "radar",
  "l3-vpn-consistency": "shield",
  // L4
  "l4-perm-media": "camera",
  "l4-perm-sensors": "compass",
  "l4-perm-storage": "database",
  "l4-perm-system": "bell",
  "l4-media-devices-passive": "mic",
  "l4-physical-bus-apis": "usb",
  "l4-ux-device-apis": "key",
  "l4-optin-webhid": "keyboard",
  "l4-optin-webusb": "usb",
  "l4-optin-webserial-ble": "usb",
  "l4-optin-geolocation": "mapPin",
  "l4-optin-camera": "camera",
  "l4-optin-microphone": "mic",
  "l4-optin-clipboard": "clipboard",
  "l4-optin-local-fonts": "font",
  "l4-optin-sensors-screens": "monitor",
  "l4-optin-notification": "bell",
};

function renderPaths(name: ProbeIconName) {
  switch (name) {
    case "palette":
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <circle cx="9" cy="10" r="1" />
          <circle cx="15" cy="10" r="1" />
          <circle cx="12" cy="15" r="1" />
        </>
      );
    case "pointer":
      return <path d="M5 3l14 8-6 2-2 6z" />;
    case "spark":
      return <path d="M12 2l2.6 6.4L21 11l-6.4 2.6L12 20l-2.6-6.4L3 11l6.4-2.6z" />;
    case "monitor":
      return (
        <>
          <rect x="2" y="3" width="20" height="14" rx="2" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
        </>
      );
    case "layout":
      return (
        <>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <line x1="3" y1="9" x2="21" y2="9" />
          <line x1="9" y1="21" x2="9" y2="9" />
        </>
      );
    case "layers":
      return (
        <>
          <polygon points="12 2 2 7 12 12 22 7 12 2" />
          <polyline points="2 12 12 17 22 12" />
          <polyline points="2 17 12 22 22 17" />
        </>
      );
    case "terminal":
      return (
        <>
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" y1="19" x2="20" y2="19" />
        </>
      );
    case "globe":
      return (
        <>
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </>
      );
    case "tag":
      return (
        <>
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
          <line x1="7" y1="7" x2="7.01" y2="7" />
        </>
      );
    case "file":
      return (
        <>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </>
      );
    case "bot":
      return (
        <>
          <rect x="4" y="8" width="16" height="12" rx="2" />
          <line x1="12" y1="4" x2="12" y2="8" />
          <circle cx="9" cy="14" r="1" />
          <circle cx="15" cy="14" r="1" />
        </>
      );
    case "compass":
      return (
        <>
          <circle cx="12" cy="12" r="10" />
          <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
        </>
      );
    case "laptop":
      return (
        <>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <line x1="2" y1="20" x2="22" y2="20" />
        </>
      );
    case "cpu":
      return (
        <>
          <rect x="5" y="5" width="14" height="14" rx="2" />
          <rect x="9" y="9" width="6" height="6" />
          <line x1="9" y1="1" x2="9" y2="4" />
          <line x1="15" y1="1" x2="15" y2="4" />
          <line x1="9" y1="20" x2="9" y2="23" />
          <line x1="15" y1="20" x2="15" y2="23" />
          <line x1="20" y1="9" x2="23" y2="9" />
          <line x1="20" y1="15" x2="23" y2="15" />
          <line x1="1" y1="9" x2="4" y2="9" />
          <line x1="1" y1="15" x2="4" y2="15" />
        </>
      );
    case "battery":
      return (
        <>
          <rect x="2" y="7" width="17" height="10" rx="2" />
          <line x1="22" y1="10" x2="22" y2="14" />
          <line x1="6" y1="11" x2="13" y2="11" />
        </>
      );
    case "memory":
      return (
        <>
          <rect x="3" y="7" width="18" height="10" rx="2" />
          <line x1="7" y1="7" x2="7" y2="17" />
          <line x1="12" y1="7" x2="12" y2="17" />
          <line x1="17" y1="7" x2="17" y2="17" />
        </>
      );
    case "activity":
      return <polyline points="22 12 18 12 15 20 9 4 6 12 2 12" />;
    case "gamepad":
      return (
        <>
          <rect x="2" y="6" width="20" height="12" rx="4" />
          <line x1="6" y1="12" x2="10" y2="12" />
          <line x1="8" y1="10" x2="8" y2="14" />
          <circle cx="15" cy="11" r="1" />
          <circle cx="17" cy="13" r="1" />
        </>
      );
    case "maximize":
      return (
        <>
          <polyline points="15 3 21 3 21 9" />
          <polyline points="9 21 3 21 3 15" />
          <line x1="21" y1="3" x2="14" y2="10" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </>
      );
    case "move":
      return (
        <>
          <polyline points="5 9 2 12 5 15" />
          <polyline points="9 5 12 2 15 5" />
          <polyline points="15 19 12 22 9 19" />
          <polyline points="19 9 22 12 19 15" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <line x1="12" y1="2" x2="12" y2="22" />
        </>
      );
    case "language":
      return (
        <>
          <path d="M4 5h10M9 3v2M5 13c2-2 4-5 5-8M5 8c2 3 4 5 7 7" />
          <path d="M13 20l4-10 4 10M14.5 17h5" />
        </>
      );
    case "clock":
      return (
        <>
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </>
      );
    case "database":
      return (
        <>
          <ellipse cx="12" cy="5" rx="8" ry="3" />
          <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
          <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
        </>
      );
    case "harddrive":
      return (
        <>
          <line x1="22" y1="12" x2="2" y2="12" />
          <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
        </>
      );
    case "shield":
      return <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />;
    case "eye":
      return (
        <>
          <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
          <circle cx="12" cy="12" r="3" />
        </>
      );
    case "eyeoff":
      return (
        <>
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </>
      );
    case "wifi":
      return (
        <>
          <path d="M5 12.55a11 11 0 0 1 14.08 0" />
          <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
          <line x1="12" y1="20" x2="12.01" y2="20" />
        </>
      );
    case "gauge":
      return (
        <>
          <path d="M4 18a9 9 0 1 1 16 0" />
          <line x1="12" y1="14" x2="16" y2="9" />
        </>
      );
    case "code":
      return (
        <>
          <polyline points="16 18 22 12 16 6" />
          <polyline points="8 6 2 12 8 18" />
        </>
      );
    case "hash":
      return (
        <>
          <line x1="4" y1="9" x2="20" y2="9" />
          <line x1="4" y1="15" x2="20" y2="15" />
          <line x1="10" y1="3" x2="8" y2="21" />
          <line x1="16" y1="3" x2="14" y2="21" />
        </>
      );
    case "puzzle":
      return <path d="M19 13h-1a2 2 0 0 1 0-4h1V6a2 2 0 0 0-2-2h-3v1a2 2 0 0 1-4 0V4H7a2 2 0 0 0-2 2v3h1a2 2 0 0 1 0 4H5v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2z" />;
    case "keyboard":
      return (
        <>
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="6" y1="9" x2="6.01" y2="9" />
          <line x1="10" y1="9" x2="10.01" y2="9" />
          <line x1="14" y1="9" x2="14.01" y2="9" />
          <line x1="18" y1="9" x2="18.01" y2="9" />
          <line x1="7" y1="15" x2="17" y2="15" />
        </>
      );
    case "cube":
      return (
        <>
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </>
      );
    case "gpu":
      return (
        <>
          <rect x="2" y="6" width="20" height="12" rx="2" />
          <circle cx="8" cy="12" r="2.5" />
          <circle cx="16" cy="12" r="2.5" />
        </>
      );
    case "audio":
      return (
        <>
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </>
      );
    case "mic":
      return (
        <>
          <rect x="9" y="2" width="6" height="11" rx="3" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="23" />
        </>
      );
    case "video":
      return (
        <>
          <polygon points="23 7 16 12 23 17 23 7" />
          <rect x="1" y="5" width="15" height="14" rx="2" />
        </>
      );
    case "lock":
      return (
        <>
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </>
      );
    case "font":
      return (
        <>
          <polyline points="4 7 4 4 20 4 20 7" />
          <line x1="12" y1="4" x2="12" y2="20" />
          <line x1="9" y1="20" x2="15" y2="20" />
        </>
      );
    case "mapPin":
      return (
        <>
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
          <circle cx="12" cy="10" r="3" />
        </>
      );
    case "network":
      return (
        <>
          <circle cx="12" cy="5" r="2.5" />
          <circle cx="5" cy="19" r="2.5" />
          <circle cx="19" cy="19" r="2.5" />
          <line x1="12" y1="7.5" x2="12" y2="13" />
          <line x1="12" y1="13" x2="6.5" y2="17" />
          <line x1="12" y1="13" x2="17.5" y2="17" />
        </>
      );
    case "radar":
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="4" />
          <line x1="12" y1="12" x2="19" y2="7" />
        </>
      );
    case "camera":
      return (
        <>
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
          <circle cx="12" cy="13" r="4" />
        </>
      );
    case "bell":
      return (
        <>
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </>
      );
    case "usb":
      return (
        <>
          <circle cx="12" cy="18" r="2" />
          <line x1="12" y1="16" x2="12" y2="4" />
          <polyline points="9 7 12 4 15 7" />
          <path d="M12 13l-5-3V8" />
          <path d="M12 11l5-3V6" />
        </>
      );
    case "key":
      return (
        <>
          <circle cx="7.5" cy="15.5" r="4.5" />
          <path d="M21 2l-9.6 9.6" />
          <path d="M15.5 7.5l3 3" />
          <path d="M18 5l2.5 2.5" />
        </>
      );
    case "clipboard":
      return (
        <>
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        </>
      );
  }
}

export function ProbeIcon({ probeId }: { probeId: string }) {
  const iconName: ProbeIconName = PROBE_ICON_MAP[probeId] || "code";
  return (
    <svg
      class="svg-icon probe-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      {renderPaths(iconName)}
    </svg>
  );
}

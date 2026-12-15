import { BlockedError, UnsupportedError, type ProbeDefinition } from "@/core/types";

interface HIDDeviceLike {
  productName?: string;
  vendorId: number;
  productId: number;
  opened: boolean;
  collections?: Array<{ usagePage: number; usage: number }>;
  open: () => Promise<void>;
  close: () => Promise<void>;
}

interface USBDeviceLike {
  manufacturerName?: string;
  productName?: string;
  vendorId: number;
  productId: number;
  usbVersionMajor?: number;
  usbVersionMinor?: number;
  deviceClass?: number;
}

function hexId(n: number): string {
  return `0x${n.toString(16).toUpperCase().padStart(4, "0")}`;
}

export const l4OptInHardwareProbes: ProbeDefinition[] = [
  {
    id: "l4-optin-webhid",
    name: "WebHID Peripheral Picker (VIA / ATKHub)",
    layer: "l4",
    category: "Opt-In Interactive Probes",
    tags: ["webhid", "via", "atkhub", "qmk", "keyboard", "mouse", "udev", "linux", "opt-in"],
    summary: "Opens Chrome's WebHID picker, reads VendorID/ProductID, and tests Linux udev open access.",
    explanation:
      "Uses the exact navigator.hid.requestDevice() API used by VIA, QMK, Wooting, and ATKHub. After you select a keyboard/mouse, WhoAmI? inspects its Vendor/Product IDs and attempts a transient device.open() + close() so you can immediately verify whether Linux udev / hidraw permissions allow access!",
    standard: "experimental",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Pick HID Device",
    timeoutMs: 30000,
    code: `const [device] = await navigator.hid.requestDevice({ filters: [] });
console.log(device.productName, device.vendorId.toString(16), device.productId.toString(16));
await device.open(); // Fails on Linux if udev hidraw rules are missing!
await device.close();`,
    detect: async () => {
      const hid = (navigator as unknown as {
        hid?: { requestDevice: (opts: { filters: unknown[] }) => Promise<HIDDeviceLike[]> };
      }).hid;
      if (!hid?.requestDevice) {
        throw new UnsupportedError("WebHID unsupported (Chromium desktop + HTTPS only)");
      }
      const devices = await hid.requestDevice({ filters: [] });
      if (!devices.length) {
        return { display: "Picker cancelled (no device chosen)" };
      }
      const dev = devices[0];
      let openResult = "Opened & closed cleanly (full R/W access!)";
      let flagged = false;
      try {
        if (!dev.opened) {
          await dev.open();
          await dev.close();
        }
      } catch (e) {
        flagged = true;
        openResult = `Failed to open: ${e instanceof Error ? e.message : String(e)} (Check Linux udev/hidraw rules!)`;
      }
      return {
        display: `${dev.productName || "HID Device"} (${hexId(dev.vendorId)}:${hexId(dev.productId)})`,
        flagged,
        details: {
          "Product Name": dev.productName || "Unknown",
          "Vendor ID (VID)": hexId(dev.vendorId),
          "Product ID (PID)": hexId(dev.productId),
          "HID Collections": dev.collections?.length ?? 0,
          "Open / Access Check": openResult,
        },
      };
    },
  },
  {
    id: "l4-optin-webusb",
    name: "WebUSB Device Picker",
    layer: "l4",
    category: "Opt-In Interactive Probes",
    tags: ["webusb", "usb", "hardware", "peripheral", "opt-in"],
    summary: "Opens browser USB chooser and inspects manufacturer, product, VID/PID, and USB version.",
    explanation:
      "Calls navigator.usb.requestDevice({ filters: [] }) on explicit click to reveal USB descriptors without altering device state.",
    standard: "experimental",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Pick USB Device",
    timeoutMs: 30000,
    code: `const device = await navigator.usb.requestDevice({ filters: [] });
console.log(device.manufacturerName, device.productName, device.vendorId);`,
    detect: async () => {
      const usb = (navigator as unknown as {
        usb?: { requestDevice: (opts: { filters: unknown[] }) => Promise<USBDeviceLike> };
      }).usb;
      if (!usb?.requestDevice) {
        throw new UnsupportedError("WebUSB unsupported (Chromium + HTTPS only)");
      }
      try {
        const dev = await usb.requestDevice({ filters: [] });
        return {
          display: `${dev.productName || "USB Device"} (${hexId(dev.vendorId)}:${hexId(dev.productId)})`,
          details: {
            Manufacturer: dev.manufacturerName || "Unknown",
            Product: dev.productName || "Unknown",
            "VID : PID": `${hexId(dev.vendorId)}:${hexId(dev.productId)}`,
            "USB Version": `${dev.usbVersionMajor ?? "?"}.${dev.usbVersionMinor ?? "?"}`,
            "Device Class": dev.deviceClass ?? "Unknown",
          },
        };
      } catch (e) {
        if (e instanceof Error && e.name === "NotFoundError") {
          return { display: "Picker cancelled (no USB device chosen)" };
        }
        throw e;
      }
    },
  },
  {
    id: "l4-optin-webserial-ble",
    name: "Web Serial & Bluetooth Picker",
    layer: "l4",
    category: "Opt-In Interactive Probes",
    tags: ["serial", "com", "tty", "bluetooth", "ble", "opt-in"],
    summary: "Tests Web Serial port picker (or falls back to Web Bluetooth scan).",
    explanation:
      "Lets you verify whether COM/ttyUSB serial devices (Arduino, ESP32, routers) or nearby BLE peripherals are reachable from this browser.",
    standard: "experimental",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Pick Serial / BLE",
    timeoutMs: 30000,
    code: `const port = await navigator.serial.requestPort();
console.log(port.getInfo()); // { usbVendorId, usbProductId }`,
    detect: async () => {
      const nav = navigator as unknown as {
        serial?: { requestPort: () => Promise<{ getInfo: () => { usbVendorId?: number; usbProductId?: number } }> };
        bluetooth?: { requestDevice: (o: { acceptAllDevices: boolean }) => Promise<{ id: string; name?: string }> };
      };
      if (nav.serial?.requestPort) {
        try {
          const port = await nav.serial.requestPort();
          const info = port.getInfo();
          return {
            display: info.usbVendorId
              ? `Serial Port (${hexId(info.usbVendorId)}:${hexId(info.usbProductId || 0)})`
              : "Serial port selected (non-USB / virtual)",
            details: {
              "API Used": "Web Serial",
              "USB Vendor ID": info.usbVendorId ? hexId(info.usbVendorId) : "N/A",
              "USB Product ID": info.usbProductId ? hexId(info.usbProductId) : "N/A",
            },
          };
        } catch (e) {
          if (e instanceof Error && e.name === "NotFoundError") {
            return { display: "Serial picker cancelled" };
          }
          throw e;
        }
      }
      if (nav.bluetooth?.requestDevice) {
        const dev = await nav.bluetooth.requestDevice({ acceptAllDevices: true });
        return {
          display: `BLE: ${dev.name || "Unnamed"} (${dev.id})`,
          details: { "API Used": "Web Bluetooth", Name: dev.name || "Unnamed", ID: dev.id },
        };
      }
      throw new UnsupportedError("Neither Web Serial nor Web Bluetooth is supported");
    },
  },
  {
    id: "l4-optin-geolocation",
    name: "Geolocation Coordinates",
    layer: "l4",
    category: "Opt-In Interactive Probes",
    tags: ["geolocation", "gps", "location", "latitude", "longitude", "opt-in"],
    summary: "Triggers the location prompt to inspect exact GPS/Wi-Fi coordinates & accuracy radius.",
    explanation:
      "Calls navigator.geolocation.getCurrentPosition() with high accuracy enabled so you can see how precisely this device pinpoints your location once granted.",
    standard: "standard",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Test Location",
    timeoutMs: 15000,
    code: `navigator.geolocation.getCurrentPosition((pos) => {
  const { latitude, longitude, accuracy } = pos.coords;
}, console.error, { enableHighAccuracy: true });`,
    detect: async () => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        throw new UnsupportedError("Geolocation API unsupported");
      }
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        });
      }).catch((err: GeolocationPositionError) => {
        if (err && err.code === 1) {
          throw new BlockedError("Location permission denied by user/browser");
        }
        throw new Error(err?.message || "Location unavailable");
      });
      const c = pos.coords;
      return {
        display: `${c.latitude.toFixed(5)}, ${c.longitude.toFixed(5)} (±${Math.round(c.accuracy)}m)`,
        details: {
          Latitude: c.latitude,
          Longitude: c.longitude,
          "Accuracy Radius": `±${Math.round(c.accuracy)} meters`,
          Altitude: c.altitude != null ? `${c.altitude.toFixed(1)} m` : "N/A",
          Speed: c.speed != null ? `${c.speed.toFixed(1)} m/s` : "N/A",
          Heading: c.heading != null ? `${c.heading.toFixed(1)}°` : "N/A",
        },
      };
    },
  },
  {
    id: "l4-optin-camera",
    name: "Camera Live Feed & Capabilities",
    layer: "l4",
    category: "Opt-In Interactive Probes",
    tags: ["camera", "webcam", "video", "getUserMedia", "resolution", "fps", "opt-in"],
    summary: "Dedicated webcam probe — open modal for live video preview, exact model name, resolution, FPS & capabilities.",
    explanation:
      "Requests video-only getUserMedia() when you click 'Test Camera' (or 'Start Camera' inside the modal). Inspects videoTrack.getSettings() and getCapabilities() to show the exact camera model, active resolution, framerate, aspect ratio, facing mode, and hardware min/max limits. All tracks stop automatically when you close the modal.",
    standard: "standard",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Probe Camera",
    timeoutMs: 20000,
    code: `const stream = await navigator.mediaDevices.getUserMedia({ video: true });
const [track] = stream.getVideoTracks();
console.log(track.label, track.getSettings(), track.getCapabilities?.());
track.stop();`,
    detect: async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new UnsupportedError("Camera API (getUserMedia) unsupported (requires HTTPS)");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      try {
        const [track] = stream.getVideoTracks();
        const settings = track?.getSettings ? track.getSettings() : {};
        const caps =
          track && typeof track.getCapabilities === "function"
            ? (track.getCapabilities() as Record<string, unknown>)
            : {};
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        const cams = devices.filter((d) => d.kind === "videoinput");

        const resStr =
          settings.width && settings.height
            ? `${settings.width}×${settings.height}${settings.frameRate ? ` @${Math.round(settings.frameRate)}fps` : ""}`
            : "Active";

        const maxW = (caps.width as { max?: number } | undefined)?.max;
        const maxH = (caps.height as { max?: number } | undefined)?.max;
        const maxFps = (caps.frameRate as { max?: number } | undefined)?.max;

        return {
          display: `${track?.label || "Camera"} · ${resStr}`,
          details: {
            "Camera Label": track?.label || "Unknown",
            "Active Resolution": settings.width && settings.height ? `${settings.width} × ${settings.height} px` : "Unknown",
            "Active Frame Rate": settings.frameRate ? `${Number(settings.frameRate.toFixed(1))} fps` : "Unknown",
            "Aspect Ratio": settings.aspectRatio ? settings.aspectRatio.toFixed(2) : "Unknown",
            "Facing Mode": settings.facingMode || "N/A (desktop)",
            "Max Hardware Resolution": maxW && maxH ? `${maxW} × ${maxH} px` : "Not reported",
            "Max Hardware FPS": maxFps ? `${Math.round(maxFps)} fps` : "Not reported",
            "Total Video Inputs": `${cams.length} (${cams.map((c) => c.label).filter(Boolean).join(", ") || "1"})`,
          },
        };
      } finally {
        stream.getTracks().forEach((t) => t.stop());
      }
    },
  },
  {
    id: "l4-optin-microphone",
    name: "Microphone Live Amplitude & Audio Specs",
    layer: "l4",
    category: "Opt-In Interactive Probes",
    tags: ["microphone", "mic", "audio", "amplitude", "volume", "db", "getUserMedia", "opt-in"],
    summary: "Dedicated mic probe — open modal for a live amplitude/dB meter, exact mic model, sample rate & DSP flags.",
    explanation:
      "Requests audio-only getUserMedia() when triggered, connects an AnalyserNode to render a real-time amplitude & Peak dB meter inside the modal, and extracts exact microphone hardware name, sample rate, channel count, latency, echo cancellation, and noise suppression settings. Automatically stops & closes AudioContext on modal close.",
    standard: "standard",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Probe Microphone",
    timeoutMs: 20000,
    code: `const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
const [track] = stream.getAudioTracks();
console.log(track.label, track.getSettings());
const analyser = new AudioContext().createAnalyser();
// Read real-time RMS amplitude from analyser.getByteTimeDomainData(buf)`,
    detect: async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new UnsupportedError("Microphone API (getUserMedia) unsupported (requires HTTPS)");
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      try {
        const [track] = stream.getAudioTracks();
        const settings = (track?.getSettings ? track.getSettings() : {}) as MediaTrackSettings & {
          latency?: number;
        };
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        const mics = devices.filter((d) => d.kind === "audioinput");

        const sr = settings.sampleRate ? `${settings.sampleRate} Hz` : "Default Hz";
        const ch = settings.channelCount ? `${settings.channelCount} ch` : "";
        return {
          display: `${track?.label || "Microphone"} · ${sr}${ch ? ` · ${ch}` : ""}`,
          details: {
            "Microphone Label": track?.label || "Unknown",
            "Sample Rate": settings.sampleRate ? `${settings.sampleRate} Hz` : "Not reported",
            "Sample Size": settings.sampleSize ? `${settings.sampleSize}-bit` : "Not reported",
            "Channel Count": settings.channelCount ?? "Not reported",
            "Hardware Latency":
              typeof settings.latency === "number"
                ? `${(settings.latency * 1000).toFixed(1)} ms`
                : "Not reported",
            "Echo Cancellation": String(settings.echoCancellation ?? "Unknown"),
            "Noise Suppression": String(settings.noiseSuppression ?? "Unknown"),
            "Auto Gain Control": String(settings.autoGainControl ?? "Unknown"),
            "Total Audio Inputs": `${mics.length} (${mics.map((m) => m.label).filter(Boolean).slice(0, 3).join(", ") || "1"})`,
          },
        };
      } finally {
        stream.getTracks().forEach((t) => t.stop());
      }
    },
  },
  {
    id: "l4-optin-clipboard",
    name: "Clipboard Read Preview",
    layer: "l4",
    category: "Opt-In Interactive Probes",
    tags: ["clipboard", "paste", "readText", "opt-in"],
    summary: "Requests clipboard-read permission to preview current clipboard text length & snippet.",
    explanation:
      "Demonstrates what navigator.clipboard.readText() exposes once a user grants clipboard access. Never stored or transmitted anywhere.",
    standard: "standard",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Read Clipboard",
    code: `const text = await navigator.clipboard.readText();
console.log(text.length, text.slice(0, 60));`,
    detect: async () => {
      if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
        throw new UnsupportedError("Clipboard readText() unsupported (requires HTTPS + focus)");
      }
      const text = await navigator.clipboard.readText();
      const preview = text.length > 60 ? `${text.slice(0, 60)}…` : text;
      return {
        display: text ? `"${preview}" (${text.length} chars)` : "(Clipboard is empty or non-text)",
        details: {
          "Character Count": text.length,
          Preview: preview || "(empty)",
        },
      };
    },
  },
  {
    id: "l4-optin-local-fonts",
    name: "Local Installed Fonts (Full OS List)",
    layer: "l4",
    category: "Opt-In Interactive Probes",
    tags: ["fonts", "queryLocalFonts", "installed", "opt-in"],
    summary: "Uses Chromium's Local Font Access API to enumerate every font family installed on your OS.",
    explanation:
      "Once granted, window.queryLocalFonts() returns every font family, style, and PostScript name installed on your machine.",
    standard: "experimental",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "List Local Fonts",
    code: `const fonts = await window.queryLocalFonts();
const families = [...new Set(fonts.map(f => f.family))];`,
    detect: async () => {
      const fn = (window as unknown as {
        queryLocalFonts?: () => Promise<Array<{ family: string; fullName: string }>>;
      }).queryLocalFonts;
      if (!fn) {
        throw new UnsupportedError("window.queryLocalFonts() unsupported (Chromium desktop only)");
      }
      const fonts = await fn();
      const families = Array.from(new Set(fonts.map((f) => f.family))).sort();
      return {
        display: `${families.length} families (${fonts.length} font faces)`,
        details: {
          "Unique Families": families.length,
          "Total Font Faces": fonts.length,
          "Sample Families": families.slice(0, 15).join(", "),
        },
      };
    },
  },
  {
    id: "l4-optin-sensors-screens",
    name: "Multi-Screen Details & Motion Sensors",
    layer: "l4",
    category: "Opt-In Interactive Probes",
    tags: ["screens", "monitors", "getScreenDetails", "accelerometer", "gyroscope", "opt-in"],
    summary: "Reads full multi-monitor topology (desktop) or requests iOS/mobile motion sensor permission.",
    explanation:
      "On desktop Chromium, calls window.getScreenDetails() to reveal every connected monitor's resolution, refresh/scale, and label. On mobile devices with DeviceOrientationEvent.requestPermission, tests motion sensor access.",
    standard: "experimental",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Inspect Screens / Motion",
    code: `const details = await window.getScreenDetails();
console.log(details.screens.map(s => ({ label: s.label, w: s.width, h: s.height })));`,
    detect: async () => {
      const getScreens = (window as unknown as {
        getScreenDetails?: () => Promise<{
          screens: Array<{ label: string; width: number; height: number; devicePixelRatio: number; isPrimary: boolean }>;
        }>;
      }).getScreenDetails;

      if (getScreens) {
        const res = await getScreens();
        const details: Record<string, string> = { "Screen Count": String(res.screens.length) };
        res.screens.forEach((s, i) => {
          details[`Monitor #${i + 1}${s.isPrimary ? " (Primary)" : ""}`] = `${s.label || "Display"} — ${s.width}×${s.height} @${s.devicePixelRatio}x`;
        });
        return {
          display: `${res.screens.length} monitor(s) detected`,
          details,
        };
      }

      const DOE = window.DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<"granted" | "denied">;
      };
      if (DOE?.requestPermission) {
        const state = await DOE.requestPermission();
        return {
          display: `iOS Motion Sensors: ${state}`,
          details: { "DeviceOrientation Permission": state },
        };
      }

      throw new UnsupportedError("Window Management API (getScreenDetails) unsupported in this browser");
    },
  },
  {
    id: "l4-optin-notification",
    name: "Test System Notification",
    layer: "l4",
    category: "Opt-In Interactive Probes",
    tags: ["notification", "push", "alert", "opt-in"],
    summary: "Requests notification permission and sends a harmless local WhoAmI? test notification.",
    explanation:
      "Verifies whether OS notifications are permitted and delivered cleanly in this browser/WebView.",
    standard: "standard",
    updateMode: "opt-in",
    optIn: true,
    optInLabel: "Send Test Notification",
    code: `const perm = await Notification.requestPermission();
if (perm === "granted") new Notification("WhoAmI?", { body: "Notifications work!" });`,
    detect: async () => {
      if (typeof Notification === "undefined") {
        throw new UnsupportedError("Notification API unsupported");
      }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        throw new BlockedError(`Notification permission: ${perm}`);
      }
      new Notification("WhoAmI?", {
        body: "Local notification test succeeded.",
      });
      return {
        display: "Granted — test notification dispatched",
        details: { Permission: perm, Dispatched: "Yes" },
      };
    },
  },
];

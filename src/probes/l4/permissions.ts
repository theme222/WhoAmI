import { safeTry } from "@/core/runner";
import { UnsupportedError, type ProbeDefinition, type ProbeValue } from "@/core/types";

async function queryPermissionGroup(names: string[]): Promise<ProbeValue> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    throw new UnsupportedError("navigator.permissions API unsupported");
  }
  const details: Record<string, string> = {};
  const parts: string[] = [];

  await Promise.all(
    names.map(async (name) => {
      try {
        const st = await navigator.permissions.query({
          name: name as PermissionName,
        });
        details[name] = st.state;
        parts.push(`${name}: ${st.state}`);
      } catch {
        details[name] = "N/A (unsupported)";
      }
    })
  );

  const summary = parts.length
    ? parts.slice(0, 3).join(" · ") + (parts.length > 3 ? ` (+${parts.length - 3})` : "")
    : "None supported in this browser";

  return {
    display: summary,
    details,
  };
}

function subscribePermissionGroup(
  names: string[],
  emit: (v: ProbeValue) => void
): () => void {
  const cleanups: (() => void)[] = [];
  if (typeof navigator === "undefined" || !navigator.permissions?.query) {
    return () => {};
  }

  names.forEach((name) => {
    navigator.permissions
      .query({ name: name as PermissionName })
      .then((st) => {
        const onChange = () => {
          queryPermissionGroup(names)
            .then(emit)
            .catch(() => {});
        };
        if (st.addEventListener) {
          st.addEventListener("change", onChange);
          cleanups.push(() => st.removeEventListener("change", onChange));
        }
      })
      .catch(() => {});
  });

  return () => cleanups.forEach((fn) => fn());
}

function makePermProbe(
  id: string,
  name: string,
  permNames: string[],
  summary: string
): ProbeDefinition {
  return {
    id,
    name,
    layer: "l4",
    category: "Passive Permissions Audit",
    tags: ["permissions", "prompt", "granted", "denied", ...permNames],
    summary,
    explanation:
      "Passively queries navigator.permissions.query() without triggering any browser prompt, and attaches live PermissionStatus.onchange listeners so toggling a permission in browser settings updates immediately.",
    standard: "standard",
    updateMode: "hook",
    code: `const status = await navigator.permissions.query({ name: "${permNames[0]}" });
console.log(status.state); // "granted" | "denied" | "prompt"
status.addEventListener("change", () => console.log(status.state));`,
    detect: () => queryPermissionGroup(permNames),
    subscribe: (emit) => subscribePermissionGroup(permNames, emit),
  };
}

export const l4PermissionProbes: ProbeDefinition[] = [
  makePermProbe(
    "l4-perm-media",
    "Media & Capture Permissions",
    ["camera", "microphone", "midi", "captured-surface-control"],
    "Passive state of camera, microphone, MIDI, and surface-capture permissions."
  ),
  makePermProbe(
    "l4-perm-sensors",
    "Location & Motion Sensors",
    ["geolocation", "accelerometer", "gyroscope", "magnetometer", "ambient-light-sensor"],
    "Passive state of GPS geolocation and motion/ambient light sensor permissions."
  ),
  makePermProbe(
    "l4-perm-storage",
    "Storage, Clipboard & Local Fonts",
    [
      "clipboard-read",
      "clipboard-write",
      "persistent-storage",
      "storage-access",
      "top-level-storage-access",
      "local-fonts",
    ],
    "Passive state of clipboard access, persistent storage, third-party storage, and local fonts."
  ),
  makePermProbe(
    "l4-perm-system",
    "Notifications, Sync & Windows",
    [
      "notifications",
      "push",
      "background-sync",
      "screen-wake-lock",
      "window-management",
      "payment-handler",
      "accessibility-events",
    ],
    "Passive state of notifications, push, wake lock, multi-window, and background sync."
  ),
  {
    id: "l4-media-devices-passive",
    name: "Media Devices Count (Passive)",
    layer: "l4",
    category: "Passive Hardware & Bus APIs",
    tags: ["camera", "microphone", "speaker", "audio", "enumerateDevices"],
    summary: "Counts attached cameras, microphones, and audio outputs without prompting.",
    explanation:
      "navigator.mediaDevices.enumerateDevices() passively reveals device counts (and hardware names only if camera/mic permission has already been granted).",
    standard: "standard",
    updateMode: "static",
    code: `const devices = await navigator.mediaDevices.enumerateDevices();
console.log(devices.map(d => ({ kind: d.kind, label: d.label })));`,
    detect: async () => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) {
        throw new UnsupportedError("MediaDevices API unsupported (requires HTTPS)");
      }
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams = list.filter((d) => d.kind === "videoinput").length;
      const mics = list.filter((d) => d.kind === "audioinput").length;
      const outs = list.filter((d) => d.kind === "audiooutput").length;
      const labelsVisible = list.some((d) => !!d.label);
      return {
        display: `${cams} cam · ${mics} mic · ${outs} output${labelsVisible ? " (labels unlocked)" : ""}`,
        details: {
          "Video Inputs (Cameras)": cams,
          "Audio Inputs (Microphones)": mics,
          "Audio Outputs (Speakers)": outs,
          "Device Labels Exposed": labelsVisible ? "Yes (permission granted)" : "Hidden until granted",
        },
      };
    },
  },
  {
    id: "l4-physical-bus-apis",
    name: "Physical Bus APIs (WebHID / USB / Serial / BLE)",
    layer: "l4",
    category: "Passive Hardware & Bus APIs",
    tags: ["webhid", "webusb", "serial", "bluetooth", "nfc", "via", "atkhub", "keyboard", "mouse"],
    summary: "Checks availability and already-paired devices for WebHID, WebUSB, Serial, and Bluetooth.",
    explanation:
      "Peripheral configurators like VIA, QMK, Wooting, and ATKHub rely on WebHID/WebUSB (Chromium-only). Calling getDevices() passively lists any previously authorized devices without opening a picker.",
    standard: "experimental",
    updateMode: "static",
    code: `const hidPaired = await navigator.hid?.getDevices();
const usbPaired = await navigator.usb?.getDevices();
const serialPorts = await navigator.serial?.getPorts();`,
    detect: async () => {
      const nav = navigator as unknown as {
        hid?: { getDevices?: () => Promise<unknown[]> };
        usb?: { getDevices?: () => Promise<unknown[]> };
        serial?: { getPorts?: () => Promise<unknown[]> };
        bluetooth?: unknown;
      };
      const hasHid = !!nav.hid;
      const hasUsb = !!nav.usb;
      const hasSerial = !!nav.serial;
      const hasBle = !!nav.bluetooth;
      const hasNfc = typeof (window as unknown as { NDEFReader?: unknown }).NDEFReader !== "undefined";

      const hidCount = hasHid && nav.hid?.getDevices ? (await nav.hid.getDevices().catch(() => [])).length : 0;
      const usbCount = hasUsb && nav.usb?.getDevices ? (await nav.usb.getDevices().catch(() => [])).length : 0;
      const serialCount =
        hasSerial && nav.serial?.getPorts ? (await nav.serial.getPorts().catch(() => [])).length : 0;

      const items: [string, boolean][] = [
        ["WebHID", hasHid],
        ["WebUSB", hasUsb],
        ["Serial", hasSerial],
        ["BLE", hasBle],
        ["NFC", hasNfc],
      ];

      return {
        display: items.map(([k, v]) => `${v ? "✓" : "✕"} ${k}`).join("  "),
        details: {
          "WebHID (VIA/ATKHub)": hasHid ? `Supported (${hidCount} paired)` : "Unsupported",
          "WebUSB": hasUsb ? `Supported (${usbCount} paired)` : "Unsupported",
          "Web Serial": hasSerial ? `Supported (${serialCount} paired)` : "Unsupported",
          "Web Bluetooth": hasBle ? "Supported" : "Unsupported",
          "Web NFC": hasNfc ? "Supported" : "Unsupported",
        },
      };
    },
  },
  {
    id: "l4-ux-device-apis",
    name: "System & WebAuthn Capability Matrix",
    layer: "l4",
    category: "Passive Hardware & Bus APIs",
    tags: ["webauthn", "passkey", "webxr", "share", "vibration", "wakelock", "clipboard", "eyedropper"],
    summary: "Checks WebAuthn/Passkeys, WebXR, Wake Lock, File System Access, Share, and Clipboard APIs.",
    explanation:
      "Audits which hardware-adjacent and OS-integrated Web APIs are exposed in this browsing environment—all completely passively with zero prompts.",
    standard: "standard",
    updateMode: "static",
    code: `await PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable();
Boolean(navigator.wakeLock && navigator.clipboard && window.showOpenFilePicker);`,
    detect: async () => {
      const hasWebAuthn = typeof PublicKeyCredential !== "undefined";
      const platformAuth =
        hasWebAuthn && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable
          ? await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false)
          : false;

      const checks: [string, boolean][] = [
        ["Passkeys / WebAuthn", hasWebAuthn],
        ["Platform Biometric Auth", platformAuth],
        ["Clipboard API", safeTry(() => !!navigator.clipboard, false)],
        ["Screen Wake Lock", safeTry(() => "wakeLock" in navigator, false)],
        ["Web Share", safeTry(() => typeof navigator.share === "function", false)],
        ["Vibration", safeTry(() => typeof navigator.vibrate === "function", false)],
        ["WebXR (VR/AR)", safeTry(() => "xr" in navigator, false)],
        ["File System Access", safeTry(() => "showOpenFilePicker" in window, false)],
        ["EyeDropper", safeTry(() => "EyeDropper" in window, false)],
        ["Local Font Access", safeTry(() => "queryLocalFonts" in window, false)],
        ["Picture-in-Picture", safeTry(() => "pictureInPictureEnabled" in document, false)],
      ];

      const passed = checks.filter((c) => c[1]).length;
      const details: Record<string, string> = {};
      checks.forEach(([k, v]) => {
        details[k] = v ? "Supported" : "Unsupported";
      });
      return {
        display: `${passed}/${checks.length} OS & device APIs available`,
        details,
      };
    },
  },
];

import type { LayerMetadata, OnionLayer } from "./types";

export const LAYER_ORDER: OnionLayer[] = ["l0", "l1", "l2", "l3", "l4", "l5"];

export const LAYERS: LayerMetadata[] = [
  {
    id: "l0",
    num: "L0",
    shortName: "HTTP & CSS",
    name: "HTTP & CSS",
    permShort: "Zero JS",
    colorVar: "var(--l0)",
    description:
      "Observable with JavaScript completely disabled via CSS @media, @supports, and raw HTTP.",
  },
  {
    id: "l1",
    num: "L1",
    shortName: "Core JS",
    name: "Core JavaScript",
    permShort: "Baseline DOM",
    colorVar: "var(--l1)",
    description:
      "Standard window, navigator, screen, storage, locale, and passive DOM extension signals with zero external calls.",
  },
  {
    id: "l2",
    num: "L2",
    shortName: "Engines & Media",
    name: "Engines & Media",
    permShort: "WASM · GPU",
    colorVar: "var(--l2)",
    description:
      "Client subsystems selectively blocked or randomized by NoScript, Tor Browser, LibreWolf, or Brave Shields.",
  },
  {
    id: "l3",
    num: "L3",
    shortName: "Network",
    name: "Network & Edge",
    permShort: "Outbound Net",
    colorVar: "var(--l3)",
    description:
      "Outbound requests inspecting public IP, Geo/ASN, TLS/HTTP, headers, latency, speed, WebRTC leaks, and VPN consistency.",
  },
  {
    id: "l4",
    num: "L4",
    shortName: "Permissions",
    name: "Permissions & Hardware",
    permShort: "OS Prompts",
    colorVar: "var(--l4)",
    description:
      "Passive Permissions API audit with live onchange hooks plus explicit opt-in pickers for WebHID, WebUSB, GPS, and sensors.",
  },
  {
    id: "l5",
    num: "L5",
    shortName: "OAuth",
    name: "Identity & OAuth",
    permShort: "Account Login",
    colorVar: "var(--l5)",
    description:
      "User-initiated OAuth sign-in buttons showing exact profile metadata exposed by third-party identity providers.",
  },
];

export function getLayerMeta(id: OnionLayer): LayerMetadata {
  for (let i = 0; i < LAYERS.length; i++) {
    if (LAYERS[i].id === id) return LAYERS[i];
  }
  return LAYERS[0];
}

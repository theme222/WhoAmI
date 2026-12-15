import type { ProbeDefinition } from "@/core/types";
import { l0Probes } from "./l0";
import { l1BrowserProbes } from "./l1/browser";
import { l1DeviceAndHardwareProbes } from "./l1/deviceAndHardware";
import { l1ScreenAndLocaleProbes } from "./l1/screenAndLocale";
import { l1StorageAndRuntimeProbes } from "./l1/storageAndRuntime";
import { l1ExtensionProbes } from "./l1/extensions";
import { l1InputProbes } from "./l1/input";
import { l2WasmProbes } from "./l2/wasm";
import { l2GraphicsProbes } from "./l2/graphics";
import { l2AudioAndMediaProbes } from "./l2/audioAndMedia";
import { l2FontsAndBenchProbes } from "./l2/fontsAndBench";
import { l3NetworkProbes } from "./l3";
import { l4PermissionProbes } from "./l4/permissions";
import { l4OptInHardwareProbes } from "./l4/hardware";

export const ALL_PROBES: ProbeDefinition[] = [
  ...l0Probes,
  ...l1BrowserProbes,
  ...l1DeviceAndHardwareProbes,
  ...l1ScreenAndLocaleProbes,
  ...l1StorageAndRuntimeProbes,
  ...l1ExtensionProbes,
  ...l1InputProbes,
  ...l2WasmProbes,
  ...l2GraphicsProbes,
  ...l2AudioAndMediaProbes,
  ...l2FontsAndBenchProbes,
  ...l3NetworkProbes,
  ...l4PermissionProbes,
  ...l4OptInHardwareProbes,
];

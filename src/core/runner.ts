import {
  BlockedError,
  UnsupportedError,
  type ProbeContext,
  type ProbeDefinition,
  type ProbeRuntimeState,
  type ProbeValue,
} from "./types";

const DEFAULT_TIMEOUT_MS = 6000;

export async function runProbeSafe(
  probe: ProbeDefinition,
  ctx: ProbeContext
): Promise<ProbeRuntimeState> {
  const timeoutMs = probe.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const detectPromise = Promise.resolve().then(() => probe.detect(ctx));
    const timeoutPromise = new Promise<ProbeValue>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`Timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    const value = await Promise.race([detectPromise, timeoutPromise]);
    if (timer !== undefined) clearTimeout(timer);

    return {
      id: probe.id,
      status: "detected",
      value,
      updatedAt: Date.now(),
      liveActive: probe.updateMode === "hook" || probe.updateMode === "poll",
    };
  } catch (err: unknown) {
    if (timer !== undefined) clearTimeout(timer);

    if (err instanceof UnsupportedError) {
      return {
        id: probe.id,
        status: "unsupported",
        value: { display: err.message || "Unsupported in this environment" },
        errorMessage: err.message,
        updatedAt: Date.now(),
        liveActive: false,
      };
    }

    if (
      err instanceof BlockedError ||
      (err instanceof Error &&
        (err.name === "SecurityError" || err.name === "NotAllowedError"))
    ) {
      const msg = err instanceof Error ? err.message : "Blocked by browser policy";
      return {
        id: probe.id,
        status: "blocked",
        value: { display: msg || "Blocked by policy" },
        errorMessage: msg,
        updatedAt: Date.now(),
        liveActive: false,
      };
    }

    const msg = err instanceof Error ? err.message : String(err);
    return {
      id: probe.id,
      status: "error",
      value: { display: `Error: ${msg}` },
      errorMessage: msg,
      updatedAt: Date.now(),
      liveActive: false,
    };
  }
}

export function safeTry<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/** Deterministic fast FNV-1a 32-bit hex hash (zero crypto dependency, IE11 safe) */
export function fnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

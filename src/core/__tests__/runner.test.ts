import { describe, expect, it } from "vitest";
import { fnv1aHash, runProbeSafe } from "../runner";
import {
  BlockedError,
  UnsupportedError,
  type ProbeContext,
  type ProbeDefinition,
} from "../types";

const mockCtx: ProbeContext = {
  getResult: () => undefined,
  trackNetworkRequest: () => {},
  sharedCache: new Map(),
};

function makeProbe(detect: ProbeDefinition["detect"], timeoutMs?: number): ProbeDefinition {
  return {
    id: "test-probe",
    name: "Test Probe",
    layer: "l1",
    category: "Test",
    tags: ["test"],
    summary: "test",
    explanation: "test",
    standard: "standard",
    updateMode: "static",
    code: "1+1",
    timeoutMs,
    detect,
  };
}

describe("ProbeRunner", () => {
  it("resolves detected value cleanly", async () => {
    const res = await runProbeSafe(
      makeProbe(() => ({ display: "OK", details: { a: 1 } })),
      mockCtx
    );
    expect(res.status).toBe("detected");
    expect(res.value?.display).toBe("OK");
    expect(res.updatedAt).toBeTypeOf("number");
  });

  it("classifies UnsupportedError cleanly without throwing", async () => {
    const res = await runProbeSafe(
      makeProbe(() => {
        throw new UnsupportedError("No WebGPU");
      }),
      mockCtx
    );
    expect(res.status).toBe("unsupported");
    expect(res.value?.display).toBe("No WebGPU");
  });

  it("classifies BlockedError and SecurityError cleanly", async () => {
    const res1 = await runProbeSafe(
      makeProbe(() => {
        throw new BlockedError("Blocked by CSP");
      }),
      mockCtx
    );
    expect(res1.status).toBe("blocked");

    const secErr = new Error("Sandboxed iframe");
    secErr.name = "SecurityError";
    const res2 = await runProbeSafe(
      makeProbe(() => {
        throw secErr;
      }),
      mockCtx
    );
    expect(res2.status).toBe("blocked");
  });

  it("enforces probe timeout cleanly", async () => {
    const res = await runProbeSafe(
      makeProbe(
        () => new Promise(() => {}),
        35
      ),
      mockCtx
    );
    expect(res.status).toBe("error");
    expect(res.errorMessage).toContain("Timed out");
  });

  it("produces deterministic 8-char FNV-1a hex hashes", () => {
    const h1 = fnv1aHash("WhoAmI?");
    const h2 = fnv1aHash("WhoAmI?");
    const h3 = fnv1aHash("Different");
    expect(h1).toHaveLength(8);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
  });
});

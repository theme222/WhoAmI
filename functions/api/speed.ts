const MAX_BYTES = 5 * 1024 * 1024; // Hard cap 5 MB to stay fast & abuse-safe
const DEFAULT_BYTES = 2 * 1024 * 1024; // 2 MB default
const CHUNK_SIZE = 64 * 1024;

export const onRequestGet: PagesFunction = async (context) => {
  const url = new URL(context.request.url);
  const raw = parseInt(url.searchParams.get("bytes") || "", 10);
  const totalBytes = Number.isFinite(raw) && raw > 0
    ? Math.min(raw, MAX_BYTES)
    : DEFAULT_BYTES;

  const chunk = new Uint8Array(CHUNK_SIZE);
  // Fill deterministic non-zero pattern so proxies can't trivially compress it down to 10 bytes
  for (let i = 0; i < CHUNK_SIZE; i++) {
    chunk[i] = (i * 31 + 17) & 0xff;
  }

  let sent = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      const remaining = totalBytes - sent;
      if (remaining <= 0) {
        controller.close();
        return;
      }
      const slice = remaining >= CHUNK_SIZE ? chunk : chunk.subarray(0, remaining);
      controller.enqueue(slice);
      sent += slice.byteLength;
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "application/octet-stream",
      "content-length": String(totalBytes),
      "cache-control": "no-store, no-transform",
    },
  });
};

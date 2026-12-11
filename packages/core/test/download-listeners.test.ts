// The worker log's "MaxListenersExceededWarning: 11 error listeners added to [WriteStream]"
// (research/316): every backpressure wait in downloadFile left an "error" listener on the part
// file's stream (only "drain" fired, so the once("error") stayed). A release archive of ~100 MB
// waits hundreds of times. Fakes only: a fetcher that streams many chunks into a real file.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { downloadFile } from "../src/download.ts";
import { tempDir } from "./helpers.ts";

test("a long download leaves no listener behind per backpressure wait, and says no MaxListeners warning", async () => {
  const t = tempDir();
  const file = join(t.dir, "big.bin");
  const chunk = new Uint8Array(256 * 1024).fill(7);
  const n = 40;
  const warned: string[] = [];
  const onWarn = (w: Error) => void warned.push(`${w.name}: ${w.message}`);
  process.on("warning", onWarn);
  const fetcher = (async () =>
    new Response(
      new ReadableStream<Uint8Array>({
        start(c) {
          for (let i = 0; i < n; i++) c.enqueue(chunk);
          c.close();
        },
      }),
      { headers: { "content-length": String(n * chunk.byteLength) } },
    )) as unknown as typeof fetch;
  try {
    const r = await downloadFile("https://example.invalid/big.bin", file, {}, fetcher);
    expect(r).toEqual({ ok: true, size: n * chunk.byteLength });
    expect(readFileSync(file).byteLength).toBe(n * chunk.byteLength);
    await Bun.sleep(10);
    expect(warned.filter((w) => /MaxListeners/.test(w))).toEqual([]);
  } finally {
    process.off("warning", onWarn);
    t.cleanup();
  }
});

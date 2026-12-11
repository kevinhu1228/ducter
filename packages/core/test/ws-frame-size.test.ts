// research/316: a worker's answer bigger than Bun's default 16 MB frame closed its own socket
// (1006 "Received too big message"). The home's sockets take WS_MAX_FRAME; the largest answers fit.
import { expect, test } from "bun:test";
import { MEDIA_LIMITS } from "@ducter/protocol/src/media.ts";
import { WB_FETCH_CAP } from "../../runner/src/workbench.ts";
import { WS_MAX_FRAME } from "../src/workers.ts";

const b64 = (n: number) => Math.ceil(n / 3) * 4;

test("the largest worker answers (a shown file, a workbench fetch) fit in one frame, as base64 in JSON", () => {
  expect(b64(MEDIA_LIMITS.bytes) + 64 * 1024).toBeLessThan(WS_MAX_FRAME);
  expect(b64(WB_FETCH_CAP) + 64 * 1024).toBeLessThan(WS_MAX_FRAME);
});

test("a socket with WS_MAX_FRAME keeps a 34 MB frame that the default limit closed", async () => {
  const frame = JSON.stringify({ t: "res", id: 1, ok: true, result: { name: "deck.pdf", data: "A".repeat(b64(MEDIA_LIMITS.bytes)) } });
  const run = async (limit?: number) => {
    const got: { size?: number; closed?: number } = {};
    const srv = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: (r, s) => (s.upgrade(r) ? undefined : new Response("no")),
      websocket: { ...(limit ? { maxPayloadLength: limit } : {}), message: (_w, m) => void (got.size = String(m).length), close: (_w, c) => void (got.closed = c) },
    });
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}`);
    await new Promise<void>((r) => (ws.onopen = () => r()));
    ws.send(frame);
    for (let i = 0; i < 100 && got.size === undefined && got.closed === undefined; i++) await Bun.sleep(20);
    ws.close();
    srv.stop(true);
    return got;
  };
  expect((await run()).closed).toBe(1006); // the default: the link went
  expect((await run(WS_MAX_FRAME)).size).toBe(frame.length);
});

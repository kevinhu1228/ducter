// D876: a turn said aloud in a hands-free talk is sent marked spoken; the home keeps
// the mark on the user message (any client may say it: it only shapes how the partner answers).
import { afterEach, expect, test } from "bun:test";
import type { Bodies, ServerFrame } from "@ducter/protocol";
import { startCore } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

test("a spoken send is kept spoken on the user message; anything but true is dropped", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5 });
  core.setPartner({ onTrigger: () => {} });
  stops.push(() => core.stop());
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello", client: "web" }));
  const until = async (pred: (f: ServerFrame) => boolean) => {
    for (let i = 0; i < 200; i++) {
      if (frames.some(pred)) return;
      await Bun.sleep(10);
    }
    throw new Error("timeout");
  };
  const echo = (id: string) => (f: ServerFrame) => f.t === "events" && f.events.some((e) => e.kind === "user_msg" && (e.body as Bodies["user_msg"]).clientId === id);
  await until((f) => f.t === "on_hand");
  ws.send(JSON.stringify({ t: "send", text: "我那几个任务怎么样了", clientId: "s1", spoken: true }));
  await until(echo("s1"));
  ws.send(JSON.stringify({ t: "send", text: "typed", clientId: "s2" }));
  await until(echo("s2"));
  ws.send(JSON.stringify({ t: "send", text: "odd", clientId: "s3", spoken: "yes" }));
  await until(echo("s3"));
  // Hold-to-talk dictation: kept as dictated (never both: spoken wins).
  ws.send(JSON.stringify({ t: "send", text: "把 Mem release 发了", clientId: "s4", dictated: true }));
  await until(echo("s4"));
  ws.send(JSON.stringify({ t: "send", text: "both", clientId: "s5", spoken: true, dictated: true }));
  await until(echo("s5"));
  const bodies = core.log.read({ kinds: ["user_msg"] }).map((e) => e.body as Bodies["user_msg"]);
  expect(bodies.map((b) => b.spoken)).toEqual([true, undefined, undefined, undefined, true]);
  expect(bodies.map((b) => b.dictated)).toEqual([undefined, undefined, undefined, true, undefined]);
});

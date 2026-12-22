// D1095: the page's connection says it reads changes, and hands on every one as the whole On hand.
import { afterEach, expect, test } from "bun:test";
import type { ServerFrame } from "@ducter/protocol";
import { Connection } from "../src/conn.ts";

const g = globalThis as Record<string, unknown>;
const had = { window: g.window, document: g.document };
let stop: (() => void)[] = [];
afterEach(() => {
  for (const s of stop.reverse()) s();
  stop = [];
  Object.assign(g, had);
});

test("on_hand_change reaches the page as on_hand, made whole; an unchanged card is still there", async () => {
  g.window ??= { addEventListener() {}, removeEventListener() {} };
  g.document ??= { addEventListener() {}, removeEventListener() {}, visibilityState: "visible" };
  const hellos: Record<string, unknown>[] = [];
  const srv = Bun.serve({
    port: 0,
    fetch: (req, s) => (s.upgrade(req, { data: undefined }) ? undefined : new Response("no")),
    websocket: {
      message(ws, m) {
        const f = JSON.parse(String(m));
        if (f.t !== "hello") return;
        hellos.push(f);
        ws.send(JSON.stringify({ t: "welcome", persona: "p", personaName: "Ducter", headSeq: 0, version: "0" }));
        ws.send(JSON.stringify({ t: "on_hand", onHand: { tasks: [{ taskId: "a", title: "A" }, { taskId: "b", title: "B" }], counts: { working: 2 }, waiters: [] } }));
        // The second one goes as a gzipped message, as a large frame does.
        ws.send(Bun.gzipSync(Buffer.from(JSON.stringify({ t: "on_hand_change", cards: [{ taskId: "b", title: "B2" }] }))));
        ws.send(JSON.stringify({ t: "on_hand_change", set: { counts: { working: 1 } }, order: ["b"] }));
      },
    },
  });
  stop.push(() => void srv.stop(true));
  const got: ServerFrame[] = [];
  const c = new Connection(`ws://127.0.0.1:${srv.port}/ws`, () => undefined, () => ({ t: "hello" }), (f) => void got.push(f), () => {});
  c.start();
  stop.push(() => c.stop());
  const boards = () => got.filter((f) => f.t === "on_hand").map((f) => (f as { onHand: unknown }).onHand);
  for (const end = Date.now() + 3000; boards().length < 3 && Date.now() < end; ) await Bun.sleep(10);
  expect(hellos[0]!.changes).toBe(true);
  expect(got.some((f) => f.t === "on_hand_change")).toBe(false);
  expect(boards()[1]).toEqual({ tasks: [{ taskId: "a", title: "A" }, { taskId: "b", title: "B2" }], counts: { working: 2 }, waiters: [] });
  expect(boards()[2]).toEqual({ tasks: [{ taskId: "b", title: "B2" }], counts: { working: 1 }, waiters: [] });
  // Another hello on the same socket (a partner switch) says it too.
  c.rehello();
  for (const end = Date.now() + 3000; hellos.length < 2 && Date.now() < end; ) await Bun.sleep(10);
  expect(hellos[1]!.changes).toBe(true);
});

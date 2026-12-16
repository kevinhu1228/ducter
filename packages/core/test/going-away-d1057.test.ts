// D1057: before a planned stop (an update, a restart), every greeted client hears the home is
// going away, so the apps say "restarting, back in a moment" and dial again every second.
import { afterEach, expect, test } from "bun:test";
import type { ServerFrame } from "@ducter/protocol";
import { startCore } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

test("goingAway reaches a greeted client before the home stops", async () => {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, platform: "linux", deviceProbes: { cua: async () => undefined, native: async () => undefined, harnesses: async () => [], kind: async () => "server" } });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(`ws://127.0.0.1:${core.port}/ws`);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello" }));
  const until = async (pred: (f: ServerFrame) => boolean) => {
    for (let i = 0; i < 300; i++) {
      if (frames.some(pred)) return;
      await Bun.sleep(10);
    }
    throw new Error(`timeout; got ${frames.map((f) => f.t)}`);
  };
  await until((f) => f.t === "welcome");
  core.goingAway?.();
  await until((f) => f.t === "going_away");
  expect(frames.find((f) => f.t === "going_away")).toEqual({ t: "going_away", why: "restart" });
});

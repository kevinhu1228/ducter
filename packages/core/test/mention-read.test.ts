// D969 (research/299 case 6): a teammate's @ of the partner in Slack, read through the
// decision port in a started core before it costs a partner turn. A fake backend answers the port; the
// fake Slack carries the @. None ends in silence (no chat_other, no partner wake, nothing said); one
// Auto's id becomes the D837 card to the person exactly as the partner's keep_change hand makes it;
// the backend down falls back to the partner's turn as before. Every read is a decide_read line.
import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, LogEvent, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { createSlack } from "../src/channels/index.ts";
import { startCore } from "../src/core.ts";
import type { DecideBackend, DecideQuestion } from "../src/decide.ts";
import { waitFor } from "./channels-rig.ts";
import { fakeSlack } from "./fake-slack.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

async function boot(answer: (q: DecideQuestion) => Promise<{ pick: string; p?: number }>, o: { helper?: boolean } = {}) {
  const t = tempDir();
  stops.push(t.cleanup);
  const sl = fakeSlack();
  stops.push(() => sl.stop());
  const asked: DecideQuestion[] = [];
  const backend: DecideBackend = { id: "model", read: async (q) => (asked.push(q), answer(q)) };
  const core = startCore({
    dataDir: t.dir,
    port: 0,
    batchMs: 5,
    keeps: { endAsk: async () => ({}) },
    decide: { backend: () => backend },
    channels: { gapMs: 0, sleep: async () => {}, make: (_k, rec) => createSlack({ botToken: rec.token, appToken: rec.appToken ?? "", api: sl.api, backoffMs: 20 }) },
  });
  stops.push(() => core.stop());
  core.settings.set({ language: "zh" });
  const woke: LogEvent[] = [];
  core.setPartner({ onTrigger: (e: LogEvent) => void woke.push(e) });
  core.setRunner({ harness: { start: async () => ({}) as never, available: async () => [] }, async openTask(): Promise<TaskCard> { throw new Error("not here"); }, send: async () => ({ delivered: "prompted" as const }), interrupt: async () => {}, drop: async () => {} } as unknown as Runner);
  let keepId: string | undefined;
  if (o.helper !== false) {
    const made = core.helpers.make({ name: "报销核对", about: "报销单：打车、餐费、住宿的票据", brief: "按报销制度核对每一张。" });
    if (!made.ok) throw new Error(made.error);
    core.keeps.sync();
    keepId = core.keeps.all().find((k) => k.from.kind === "helper" && k.from.helperId === made.helper.id)!.keepId;
  }
  expect((await core.channels.connect("slack", { botToken: sl.botToken, appToken: sl.appToken })).ok).toBe(true);
  await waitFor(() => sl.connected());
  const c = core.channels.code("slack");
  if (!c.ok) throw new Error("no code");
  sl.says("UWEY", c.code);
  await waitFor(() => core.channels.view().find((v) => v.kind === "slack")?.state === "linked");
  await core.channels.idle();
  const reads = () => core.log.read({ stream: "looks", kinds: ["decide_read"], limit: 50 }).map((e) => e.body as Bodies["decide_read"]);
  const others = () => core.log.read({ stream: "channel", kinds: ["chat_other"], limit: 50 });
  const cards = () => core.log.read({ stream: "channel", kinds: ["decision"], limit: 50 }).map((e) => e.body as Bodies["decision"]);
  return { core, sl, asked, woke, keepId, reads, others, cards };
}

test("nothing for an Auto: no partner turn, nothing said, one decide_read without the words", async () => {
  const { sl, asked, woke, reads, others, cards } = await boot(async () => ({ pick: "none" }));
  const before = sl.sent("chat.postMessage").length;
  sl.mentions("UKAI", "C0GEN", "早上好，周五聚餐来吗？");
  await waitFor(() => reads().length === 1);
  await Bun.sleep(80);
  expect(asked[0]!.door).toBe("mention");
  expect(asked[0]!.options.map((x) => x.id).slice(-2)).toEqual(["none", "partner"]);
  expect(others()).toEqual([]);
  expect(woke.filter((e) => e.kind === "chat_other")).toEqual([]);
  expect(cards()).toEqual([]);
  expect(sl.sent("chat.postMessage").length).toBe(before);
  expect(reads()[0]).toMatchObject({ door: "mention", backend: "model", pick: "none" });
  expect(JSON.stringify(reads())).not.toContain("聚餐");
});

test("one Auto named: code makes the person's card as keep_change hand would, and the partner isn't woken", async () => {
  const { sl, woke, keepId, reads, others, cards } = await boot(async (q) => ({ pick: q.options[0]!.id }));
  sl.mentions("UKAI", "C0GEN", "上周出差的打车费 86 元，票据在这");
  const card = await waitFor(() => cards()[0]);
  expect(card).toMatchObject({ handFrom: { chat: "slack", keepId, auto: "报销核对" } });
  expect(card.question).toContain("上周出差的打车费 86 元");
  expect(reads()[0]).toMatchObject({ pick: keepId });
  expect(others()).toEqual([]);
  expect(woke.filter((e) => e.kind === "chat_other")).toEqual([]);
});

test("unsure, or the backend down: the partner's turn, as before the port", async () => {
  const a = await boot(async () => ({ pick: "partner" }));
  a.sl.mentions("UKAI", "C0GEN", "能帮我看看这个吗");
  await waitFor(() => a.others().length === 1);
  await waitFor(() => a.woke.some((e) => e.kind === "chat_other"));
  for (const s of stops.splice(0).reverse()) await s();
  const b = await boot(async () => Promise.reject(new Error("no agent")));
  b.sl.mentions("UKAI", "C0GEN", "能帮我看看这个吗");
  await waitFor(() => b.others().length === 1);
  expect(b.reads()[0]).toMatchObject({ pick: "partner", fell: "error" });
});

test("no Auto takes work from others: silence with no read at all (the turn could only have ended so)", async () => {
  const { sl, asked, reads, others } = await boot(async () => ({ pick: "partner" }), { helper: false });
  sl.mentions("UKAI", "C0GEN", "上周出差的打车费");
  await Bun.sleep(200);
  expect(asked).toEqual([]);
  expect(reads()).toEqual([]);
  expect(others()).toEqual([]);
});

test("Settings: the quick-calls row is offered where quick calls are made (or for the E3 test); the key goes to its own file, never settings.json, the Log or the view", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const was = process.env.DUCTER_DECIDE_JEV;
  stops.push(() => void (was === undefined ? delete process.env.DUCTER_DECIDE_JEV : (process.env.DUCTER_DECIDE_JEV = was)));
  delete process.env.DUCTER_DECIDE_JEV;
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5 });
  stops.push(() => core.stop());
  // Not offered: no row, and the port stays on the person's own model.
  expect(core.settings.get().decide).toBeUndefined();
  process.env.DUCTER_DECIDE_JEV = "1";
  expect(core.settings.get().decide).toEqual({ jev: false, key: false, backend: "model", offered: true });
  // The switch needs a key first.
  core.settings.set({ decide: { jev: true } });
  expect(core.settings.get().decide).toEqual({ jev: false, key: false, backend: "model", offered: true });
  const KEY = "ts-test-not-a-real-key-0000";
  core.settings.set({ decide: { key: KEY } });
  core.settings.set({ decide: { jev: true } });
  expect(core.settings.get().decide).toEqual({ jev: true, key: true, backend: "jev", offered: true });
  expect(core.settings.decideJev()).toBe(true);
  expect(core.settings.jevKey()).toBe(KEY);
  expect(JSON.stringify(core.settings.get())).not.toContain(KEY);
  expect(readFileSync(join(t.dir, "settings.json"), "utf8")).not.toContain(KEY);
  expect(JSON.stringify(core.log.read({ limit: 1000 }))).not.toContain(KEY);
  // D1022: once on, the row stays (so it can be turned off) and Jev keeps reading, gate or not.
  delete process.env.DUCTER_DECIDE_JEV;
  expect(core.settings.get().decide).toEqual({ jev: true, key: true, backend: "jev", offered: true });
  expect(core.settings.decideJev()).toBe(true);
  process.env.DUCTER_DECIDE_JEV = "1";
  // An empty paste clears the key and turns Jev off.
  core.settings.set({ decide: { key: "" } });
  expect(core.settings.get().decide).toEqual({ jev: false, key: false, backend: "model", offered: true });
});

test("D1022: the quick-calls row shows wherever quick calls are made, with no gate", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const was = process.env.DUCTER_DECIDE_JEV;
  stops.push(() => void (was === undefined ? delete process.env.DUCTER_DECIDE_JEV : (process.env.DUCTER_DECIDE_JEV = was)));
  delete process.env.DUCTER_DECIDE_JEV;
  const { openSettings } = await import("../src/settings.ts");
  const { openLog } = await import("../src/log.ts");
  const { openPushStore } = await import("../src/push.ts");
  let used = false;
  const log = openLog({ path: join(t.dir, "log.db"), persona: "p" });
  stops.push(() => log.close());
  const s = openSettings({ dataDir: t.dir, log, push: openPushStore(t.dir), persona: { name: "Ducter", identity: "" }, env: {}, decideUsed: () => used });
  expect(s.get().decide).toBeUndefined();
  used = true; // a chat app linked, or a second partner
  expect(s.get().decide).toEqual({ jev: false, key: false, backend: "model", offered: true });
});

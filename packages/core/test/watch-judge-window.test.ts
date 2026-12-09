// D-PENDING-582 (#582): a change watch with a cheap judge over its new items, and the hours it
// looks in. On a fake clock with a fake look and a fake judge: zero tokens while nothing is new,
// one judge call per batch of new items (only those items), a "no" marks them seen and wakes
// nothing, a "yes" fires once, a judge that can't answer never loses an item, and outside its
// hours the watch doesn't look at all.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { compiledWakeOf } from "@ducter/protocol";
import { itemsFor } from "@ducter/protocol/src/watch.ts";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { windowOpensIn } from "../src/schedule.ts";
import { createWaiters, type Judge } from "../src/waiters.ts";
import { tempDir, tick } from "./helpers.ts";

let cleanup = () => {};
afterEach(() => cleanup());

type Comment = { id: number; user: string; body: string };

function setup(o: { judge?: Judge; start?: number } = {}) {
  const t = tempDir();
  const clock = new FakeClock(o.start);
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const comments: Comment[] = [{ id: 1, user: "maintainer", body: "Thanks for the PR!" }];
  let fetches = 0;
  const judged: string[] = [];
  const judge: Judge =
    o.judge ??
    (async (q) => {
      judged.push(q.data);
      const asks = /add a test|please change|can you/i.test(q.data);
      return { met: asks, reason: asks ? "a maintainer asks for a change" : "only thanks or approval" };
    });
  const waiters = createWaiters({
    log,
    clock,
    minEveryMs: 1000,
    judge,
    fetchWatch: async () => {
      fetches++;
      return { ok: true, data: JSON.stringify(comments) };
    },
  });
  cleanup = () => {
    waiters.stop();
    t.cleanup();
  };
  const fired = () => log.read({ kinds: ["waiter"] }).map((e) => e.body as Bodies["waiter"]).filter((w) => w.state === "fired");
  const step = async (ms: number) => {
    clock.advance(ms);
    for (let i = 0; i < 5; i++) await tick();
  };
  return { clock, log, waiters, comments, judged, fired, step, fetches: () => fetches };
}

const WATCH = { argv: ["gh", "api", "repos/wey-gu/ducter/issues/comments"], key: ["id"] };

test("a judged watch: nothing new costs no judge; a 'no' marks the items seen; a 'yes' fires with only the new items judged", async () => {
  const s = setup();
  s.waiters.arm({ reason: "maintainer feedback that needs a change", watch: WATCH, judge: "Does any of these comments ask for a code change, a test or a reply?", everyMs: 1000 });
  await s.step(1000); // the first look learns what is there
  await s.step(1000); // nothing new
  expect(s.judged).toEqual([]);
  s.comments.push({ id: 2, user: "maintainer", body: "LGTM" });
  await s.step(1000);
  expect(s.judged.length).toBe(1);
  expect(s.judged[0]).toContain("LGTM");
  expect(s.judged[0]).not.toContain("Thanks for the PR");
  expect(s.fired()).toEqual([]);
  // Marked seen: the same item is never judged again.
  await s.step(1000);
  await s.step(1000);
  expect(s.judged.length).toBe(1);
  s.comments.push({ id: 3, user: "maintainer", body: "Please add a test for the window." });
  await s.step(1000);
  expect(s.judged.length).toBe(2);
  expect(s.judged[1]).toContain("add a test");
  expect(s.judged[1]).not.toContain("LGTM");
  const f = s.fired();
  expect(f.length).toBe(1);
  expect(f[0]!.observed).toContain("1 new");
  expect(f[0]!.observed).toContain("the judge says a maintainer asks for a change");
  // The no is in the waiter's own looks, with the baseline it moved to (survives a restart).
  const looks = s.log.read({ kinds: ["waiter_look"] }).map((e) => e.body as Bodies["waiter_look"]);
  expect(looks.some((l) => /the judge says no: only thanks or approval/.test(l.summary) && l.checkpoint)).toBe(true);
});

test("a judge that can't answer never loses an item: the round wakes as a watch without one", async () => {
  const s = setup({
    judge: async () => {
      throw new Error("no model");
    },
  });
  s.waiters.arm({ reason: "feedback", watch: WATCH, judge: "Actionable?", everyMs: 1000 });
  await s.step(1000);
  s.comments.push({ id: 2, user: "m", body: "LGTM" });
  await s.step(1000);
  const f = s.fired();
  expect(f.length).toBe(1);
  expect(f[0]!.observed).toContain("not judged: no model");
});

test("outside its hours the watch doesn't look; what came overnight is seen at the first look after they open", async () => {
  // 2026-12-10 21:59:00 UTC; hours 09:00–22:00 UTC.
  const s = setup({ start: Date.parse("2026-12-10T21:58:00Z") });
  s.waiters.arm({ reason: "feedback", watch: WATCH, judge: "Actionable?", window: { from: "09:00", to: "22:00", tz: "UTC" }, everyMs: 60_000 });
  await s.step(60_000); // 21:59: inside, the first look
  expect(s.fetches()).toBe(1);
  s.comments.push({ id: 2, user: "m", body: "Can you rebase this?" });
  // 22:00 → 08:59 the next day: not one look, not one judge.
  for (let i = 0; i < 11; i++) await s.step(3600_000);
  expect(s.fetches()).toBe(1);
  expect(s.judged).toEqual([]);
  expect(s.fired()).toEqual([]);
  await s.step(3600_000); // past 09:00
  expect(s.fetches()).toBe(2);
  expect(s.fired().length).toBe(1);
});

test("the window's own clock: inside is 0, before opens today, after opens tomorrow, in the zone given", () => {
  const w = { from: "09:00", to: "22:00", tz: "Asia/Shanghai" };
  expect(windowOpensIn(w, Date.parse("2026-12-10T04:00:00Z"))).toBe(0); // 12:00 there
  expect(windowOpensIn(w, Date.parse("2026-12-09T23:00:00Z"))).toBe(2 * 3600_000); // 07:00 there
  expect(windowOpensIn(w, Date.parse("2026-12-10T15:00:00Z"))).toBe(10 * 3600_000); // 23:00 there → 09:00
});

test("arming: a watch takes a judge and a window, never a time, a check or an event; a window is for a watch only", () => {
  const s = setup();
  expect(() => s.waiters.arm({ reason: "x", watch: WATCH, at: new Date(s.clock.now() + 1000).toISOString() })).toThrow(/stands alone/);
  expect(() => s.waiters.arm({ reason: "x", watch: WATCH, window: { from: "22:00", to: "09:00", tz: "UTC" } })).toThrow(/starting before it ends/);
  expect(() => s.waiters.arm({ reason: "x", watch: WATCH, window: { from: "09:00", to: "22:00", tz: "Mars/Olympus" } })).toThrow(/time zone/);
  expect(() => s.waiters.arm({ reason: "x", check: { argv: ["gh", "pr", "checks", "1"], succeedWhen: { exitCode: 0 } }, window: { from: "09:00", to: "22:00", tz: "UTC" } })).toThrow(/change watch only/);
  const w = s.waiters.arm({ reason: "x", watch: WATCH, judge: "Actionable?", window: { from: "09:00", to: "22:00", tz: "UTC" } });
  expect(w).toMatchObject({ kind: "change", judge: "Actionable?", window: { from: "09:00", to: "22:00", tz: "UTC" } });
});

test("only the items asked about go to the judge, whole", () => {
  const data = JSON.stringify([
    { id: 1, body: "old" },
    { id: 2, body: "new one" },
    { id: 3, body: "another" },
  ]);
  const got = itemsFor(data, { key: ["id"] }, ["2", "3"]);
  expect(got).toContain('"body":"new one"');
  expect(got).toContain('"body":"another"');
  expect(got).not.toContain("old");
  expect(itemsFor("plain text", { key: ["id"] }, ["2"])).toBe("");
});

test("auto/wakes compiles a watch's judge and hours; a clock beside a watch is still refused", () => {
  const r = compiledWakeOf({ watch: { condition: "maintainer feedback", argv: ["gh", "api", "x"], key: ["id"], everyMinutes: 30, judge: "Does it ask for a change?", window: { from: "09:00", to: "22:00" } }, line: "Every 30 min, 9:00 to 22:00" });
  expect(r).toMatchObject({ wake: { watch: { judge: "Does it ask for a change?", window: { from: "09:00", to: "22:00" } } } });
  expect(compiledWakeOf({ watch: { argv: ["gh"], window: { from: "22:00", to: "09:00" } }, line: "x" })).toMatchObject({ error: expect.stringContaining("window") });
  expect(compiledWakeOf({ watch: { argv: ["gh"] }, clock: { every: "day", time: "09:00" }, line: "x" })).toMatchObject({ error: expect.stringContaining("stands alone") });
});

// D831 brief f: a `task: one` Auto wakes on its full `when`, like any other. On a fake clock and a
// fake GitHub/gh, `ducter auto apply` makes the example `auto/main-ci-watch.md` (every 2h on
// weekdays 09:00-19:00, zone mine) and its loop wakes at 09, 11 … 19 on weekdays only; window edges,
// a `last-fri` month, a zone change, and a restart keeping the next wake; the page edits the `when`
// and the file round-trips.
import { afterEach, describe, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, KeepBody, RoutineTrigger, TaskCard } from "@ducter/protocol";
import { parseKeepSpec, renderKeepSpec } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { startCore } from "../src/core.ts";
import { createAutoGit } from "../src/auto-git.ts";
import { ghSpecReader } from "../src/keep-specs.ts";
import { nextFirings } from "../src/schedule.ts";
import { fakeGitHubWorld } from "./fixtures/fake-github.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const REPO = "acme/autos";
/** The example from packages/protocol/test/fixtures/auto1-files/auto/main-ci-watch.md (an older auto: 1 file, still read), with a pinned zone where the design's `mine` needs one. */
const CI_WATCH = `---
auto: 1
title: Main CI watch
task: one
runs-on: wey-gu
when:
  every: 2h
  on: weekdays
  between: "09:00-19:00"
  zone: mine
tells-you: once per broken commit, and once when main is green again
never:
  - rerun or cancel a CI run
  - comment on a commit, a PR or an issue
  - push, revert or open a PR
accounts: [github-read]
---

Each wake, look at the latest CI runs on main in nowledge-co/mem. When a commit turns main red, tell me
once: the commit, who wrote it, the failing job, and the first error line that explains it. Remember
what you have told me. While main stays red from the same commit, stay quiet; a newer commit that
breaks it another way is a new one. When main is green again, say so in one line.
`;

/** The person's zone in every test: CST, no DST. A Monday 2026-01-05 09:00 is 2026-01-05T01:00:00Z. */
const TZ = "Asia/Shanghai";
const MON_08 = Date.UTC(2026, 0, 5, 0, 0); // Monday 2026-01-05 08:00 CST
const cst = (day: number, hh: number) => Date.UTC(2026, 0, day, hh - 8);

function boot(dir: string, github: ReturnType<typeof fakeGitHubWorld>, clock: FakeClock) {
  writeFileSync(join(dir, "device-name"), "hel");
  const specGit = createAutoGit({ gh: github.gh, clock });
  const core = startCore({
    dataDir: dir,
    port: 0,
    batchMs: 5,
    clock,
    work: { defaultZone: TZ },
    keeps: { endAsk: async () => ({ none: true }), specRead: ghSpecReader(github.gh), specGit, specEveryMs: 3_600_000 },
    deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }], kind: async () => "laptop" },
  });
  core.setPartner({ onTrigger: () => {} });
  // The person's zone (a `zone: mine` schedule follows it): tests default quiet hours to UTC.
  core.settings.set({ quiet: { start: "23:00", end: "08:00", tz: TZ } });
  let n = 0;
  const woke: { taskId: string; text: string }[] = [];
  core.setRunner({
    harness: { start: async () => ({}) as never, available: async () => [] },
    async openTask(input: Parameters<Runner["openTask"]>[0]): Promise<TaskCard> {
      const taskId = `run${++n}`;
      core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: "", place: { kind: "none", device: "local" }, harness: input.harness ?? "claude-code", brief: input.brief } });
      core.tasks.setState(taskId, "working", "hot");
      return core.tasks.get(taskId)!;
    },
    send: async (taskId: string, text: string) => {
      woke.push({ taskId, text });
      core.tasks.setState(taskId, "working", "hot");
      core.log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "user", from: "partner", text } });
      return { delivered: "prompted" as const };
    },
    interrupt: async () => {},
    drop: async () => {},
  } as unknown as Runner);
  return { core, github, clock, woke };
}

type Boot = ReturnType<typeof boot>;
/** Let the core's promises settle. Macrotask yields, never real sleeps: the clock is fake, and the
 * first test runs ~60 flushes, so 60 ms of real sleep each broke its 5 s budget on a loaded machine. */
const flush = async (n = 30) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r));
};
const decisions = (core: Boot["core"]) => core.log.read({ stream: "channel", kinds: ["decision"], limit: 500 }).map((e) => e.body as Bodies["decision"]);
const answer = (core: Boot["core"], decisionId: string, option: "go" | "hold") => core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option, by: "user" } } as never);
const armed = (b: Boot, taskId: string) => b.core.work.waiters.views().filter((v) => v.taskId === taskId && v.state === "armed");
/** The armed rounds' due instants (a timer's `kind` is absent). */
const armedAt = (b: Boot, taskId: string) => armed(b, taskId).map((v) => Date.parse(v.at ?? "")).sort((a, z) => a - z);
const loopTask = (b: Boot, title: string) => b.core.keeps!.all().find((k) => k.title === title) as KeepBody;

/** Write the file, see the plan, Go at a terminal, and answer the one Start ask (the person's tap). */
async function applyNew(b: Boot, path: string, text: string) {
  const github = b.github;
  github.write(path, text);
  const r = await b.core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true });
  expect(r.ok).toBe(true);
  const row = r.ok ? r.result.rows.find((x) => x.path === path) : undefined;
  expect(row).toMatchObject({ whose: "mine", act: "new" });
  const ask = decisions(b.core).at(-1)!;
  expect(ask.question).toContain("Start");
  answer(b.core, ask.decisionId, "go");
  await flush();
}

/** One scheduled round: its wake fires, its turn ends, and the loop re-arms the next firing (past its settle). */
async function roundAt(b: Boot, taskId: string, ms: number) {
  const now = b.clock.now();
  expect(ms).toBeGreaterThan(now);
  b.clock.advance(ms - now);
  await flush();
  b.core.tasks.setState(taskId, "blocked", "parked");
  b.clock.advance(21_000); // the keeper's settle: the next wake is armed
  await flush();
}

test("main-ci-watch applies and wakes at 09, 11 … 19 on weekdays only (item 3)", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const clock = new FakeClock(MON_08);
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  const b = boot(t.dir, github, clock);
  stops.push(() => b.core.stop());
  b.core.standing.tap("auto_write", [REPO], new Date(MON_08).toISOString(), "Allow", { quiet: true });

  const path = "auto/main-ci-watch.md";
  github.write(path, CI_WATCH);
  const plan = await b.core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true });
  expect(plan.ok).toBe(true);
  const row = plan.ok ? plan.result.rows.find((x) => x.path === path) : undefined;
  // D831 brief f (item 2): the file is no longer cantMake.
  expect(row).toMatchObject({ whose: "mine", act: "new" });
  const ask = decisions(b.core).find((d) => d.question.includes("Main CI watch"))!;
  answer(b.core, ask.decisionId, "go");
  await flush();

  const keep = loopTask(b, "Main CI watch");
  const taskId = (keep.from as { taskId: string }).taskId;
  expect(keep.run).toBe("same");
  const lb = b.core.work.loops.get(taskId)!;
  expect(lb.at).toMatchObject({ every: "hours", hours: 2, days: [1, 2, 3, 4, 5], window: { from: "09:00", to: "19:00" }, zone: "personal" });
  expect(keep.spec).toMatchObject({ repo: REPO, path });
  // The first wake is at Monday 09:00 (the window's start), in the person's zone.
  expect(armedAt(b, taskId)).toEqual([cst(5, 9)]);
  // Its page edits the `when`, not a rhythm, and the file round-trips.
  expect(b.core.keeps!.page(keep.keepId)!.editable).toEqual(expect.arrayContaining(["at", "said", "until", "speaks"]));
  expect(b.core.keeps!.page(keep.keepId)!.editable).not.toContain("every");
  const spec = b.core.keeps!.specOf(keep.keepId);
  expect(spec.ok).toBe(true);
  if (spec.ok) expect(parseKeepSpec(renderKeepSpec({ ...spec.spec, keeper: "wey-gu" }))).toEqual({ ok: true, spec: { ...spec.spec, keeper: "wey-gu" } });

  // Week 1: Monday 05 to Friday 09, wakes at 09, 11, 13, 15, 17, 19; Saturday and Sunday: none.
  let wakes = 0;
  for (let d = 5; d <= 9; d++) {
    for (const hh of [9, 11, 13, 15, 17, 19]) {
      const before = b.woke.length;
      await roundAt(b, taskId, cst(d, hh));
      expect(b.woke.length).toBe(before + 1);
      wakes++;
    }
  }
  expect(wakes).toBe(30);
  const firings = nextFirings(lb.at!, clock.now(), 10, TZ);
  expect(firings[0]).toBe(cst(12, 9)); // the next firing is next Monday 09:00, not a weekend time
  // The whole Saturday and Sunday pass without a wake; Monday 09:00 wakes again.
  const sat = b.woke.length;
  b.clock.advance(2 * DAY);
  await flush();
  expect(b.woke).toHaveLength(sat);
  expect(armedAt(b, taskId)).toEqual([cst(12, 9)]);
  const before = b.woke.length;
  await roundAt(b, taskId, cst(12, 9));
  expect(b.woke.length).toBe(before + 1);
});

test("window edges: the first wake is the window's start, the last is at or before its end", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const clock = new FakeClock(Date.UTC(2026, 0, 4, 23, 30)); // Monday 07:30 CST, before the window
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  const b = boot(t.dir, github, clock);
  stops.push(() => b.core.stop());
  b.core.standing.tap("auto_write", [REPO], new Date(clock.now()).toISOString(), "Allow", { quiet: true });

  const path = "auto/edge-watch.md";
  const file = `---
auto: 1
title: Edge watch
task: one
runs-on: wey-gu
when:
  every: 3h
  between: "08:00-19:00"
  zone: ${TZ}
---

Watch the edges.
`;
  await applyNew(b, path, file);
  const keep = loopTask(b, "Edge watch");
  const taskId = (keep.from as { taskId: string }).taskId;
  // The first wake is the window's start: 08:00, then 11, 14, 17; 20:00 is past the end, never a wake.
  expect(armedAt(b, taskId)).toEqual([cst(5, 8)]);
  for (const hh of [8, 11, 14, 17]) {
    await roundAt(b, taskId, cst(5, hh));
  }
  expect(b.woke).toHaveLength(4);
  // 20:00 passes without a wake; the next is tomorrow's window start 08:00.
  b.clock.advance(3 * HOUR);
  await flush();
  expect(b.woke).toHaveLength(4);
  expect(armedAt(b, taskId)).toEqual([cst(6, 8)]);
});

test("last-fri: a monthly `task: one` wakes on the month's last Friday at its time", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const clock = new FakeClock(MON_08);
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  const b = boot(t.dir, github, clock);
  stops.push(() => b.core.stop());
  b.core.standing.tap("auto_write", [REPO], new Date(MON_08).toISOString(), "Allow", { quiet: true });

  const path = "auto/wrap-up.md";
  const file = `---
auto: 1
title: Wrap up
task: one
runs-on: wey-gu
when:
  every: month
  day: last-fri
  time: "09:00"
  zone: ${TZ}
---

Wrap up the month.
`;
  await applyNew(b, path, file);
  const keep = loopTask(b, "Wrap up");
  const taskId = (keep.from as { taskId: string }).taskId;
  const lb = b.core.work.loops.get(taskId)!;
  expect(lb.at).toMatchObject({ every: "month", nth: { n: -1, weekday: 5 }, time: "09:00" });
  // 2026-01-30 is January's last Friday; 2026-02-27 February's.
  expect(armedAt(b, taskId)).toEqual([Date.UTC(2026, 0, 30, 1)]);
  await roundAt(b, taskId, Date.UTC(2026, 0, 30, 1));
  expect(armedAt(b, taskId)).toEqual([Date.UTC(2026, 1, 27, 1)]);
});

test("a zone change moves the next wake; the bound loop accepts `when` changes (item 2)", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const clock = new FakeClock(MON_08);
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  const b = boot(t.dir, github, clock);
  stops.push(() => b.core.stop());
  b.core.standing.tap("auto_write", [REPO], new Date(MON_08).toISOString(), "Allow", { quiet: true });

  const path = "auto/zone-watch.md";
  const file = (zone: string) => `---
auto: 1
title: Zone watch
task: one
runs-on: wey-gu
when:
  every: 2h
  on: weekdays
  between: "09:00-19:00"
  zone: ${zone}
---

Watch.
`;
  await applyNew(b, path, file("America/New_York"));
  const keep = loopTask(b, "Zone watch");
  const taskId = (keep.from as { taskId: string }).taskId;
  // New York (UTC-5): Monday 09:00 EST is 14:00 UTC = 22:00 CST.
  expect(armedAt(b, taskId)).toEqual([Date.UTC(2026, 0, 5, 14)]);

  // The file moves the zone east: it is neither more nor less, so it applies at once (a move).
  github.write(path, file("Asia/Shanghai"));
  expect(await b.core.keepSpecs!.reconcile(keep.keepId)).toBe("applied");
  expect(b.core.work.loops.get(taskId)!.at).toMatchObject({ zone: "world", tz: "Asia/Shanghai" });
  // The old New York timer is gone; the next wake is Monday 09:00 CST (01:00 UTC), earlier now.
  expect(armedAt(b, taskId)).toEqual([Date.UTC(2026, 0, 5, 1)]);
  const before = b.woke.length;
  await roundAt(b, taskId, Date.UTC(2026, 0, 5, 1));
  expect(b.woke.length).toBe(before + 1);
});

test("a restart keeps the next wake: the loop wakes at the schedule, never a catch-up burst", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  // One GitHub world for both boots: the file must still be there after the restart (a deleted
  // file is what pauses an Auto, so a fresh empty world would pause it at its first wake).
  const gh = fakeGitHubWorld({ repo: REPO });
  // Boot 1: apply the file at Monday 08:00 CST, then go down before the first wake.
  {
    const clock = new FakeClock(MON_08);
    const b = boot(t.dir, gh, clock);
    stops.push(() => b.core.stop());
    b.core.standing.tap("auto_write", [REPO], new Date(MON_08).toISOString(), "Allow", { quiet: true });
    const path = "auto/restart-watch.md";
    await applyNew(b, path, CI_WATCH.replace("Main CI watch", "Restart watch"));
    const keep = loopTask(b, "Restart watch");
    const taskId = (keep.from as { taskId: string }).taskId;
    expect(armedAt(b, taskId)).toEqual([cst(5, 9)]);
    await b.core.stop();
  }
  // Boot 2 (an hour and a half later): the missed 09:00 catches up once (never a burst), then the
  // schedule holds: the next wake is 11:00, and the arming rides the restart, not the missed time.
  const clock = new FakeClock(Date.UTC(2026, 0, 5, 2, 30)); // Monday 10:30 CST
  const b = boot(t.dir, gh, clock);
  stops.push(() => b.core.stop());
  const keep = loopTask(b, "Restart watch");
  const taskId = (keep.from as { taskId: string }).taskId;
  expect(b.core.work.loops.get(taskId)!.at).toMatchObject({ every: "hours", hours: 2 });
  b.core.tasks.setState(taskId, "blocked", "parked"); // the round in flight ended while down
  clock.advance(21_000); // the stale wake arrives once; the round it started is still going
  await flush();
  expect(b.woke).toHaveLength(1);
  b.core.tasks.setState(taskId, "blocked", "parked"); // its turn ends
  clock.advance(21_000 + 1000); // the keeper's settle, then a sweep
  await flush();
  expect(armedAt(b, taskId)).toEqual([cst(5, 11)]);
  const before = b.woke.length;
  await roundAt(b, taskId, cst(5, 11));
  expect(b.woke.length).toBe(before + 1);
  // No burst: an hour later there is nothing (13:00 is the next), and it comes on time.
  b.clock.advance(HOUR);
  await flush();
  expect(b.woke.length).toBe(before + 1);
  await roundAt(b, taskId, cst(5, 13));
  expect(b.woke.length).toBe(before + 2);
});

// D892: a file with both `inbox` and `when` applies as one Auto with two wakes.
test("an each-item file with its own when applies as one Auto: its inbox, and its clock under it", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const clock = new FakeClock(MON_08);
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  const b = boot(t.dir, github, clock);
  stops.push(() => b.core.stop());
  b.core.standing.tap("auto_write", [REPO], new Date(MON_08).toISOString(), "Allow", { quiet: true });
  const path = "auto/expense-check.md";
  await applyNew(
    b,
    path,
    `---
auto: 1
title: 报销核对
runs-on: wey-gu
inbox: expense-claims
when:
  every: month
  day: 1
  time: "09:00"
---

每笔交来的报销，核对票据和金额，不对就问提交的人。每月 1 日把上个月的记录导出成 CSV 给我。
`,
  );
  const autos = b.core.keeps!.all().filter((k) => k.title === "报销核对");
  expect(b.core.keeps!.all().map((k) => `${k.title}:${k.from.kind}`)).toEqual(["报销核对:helper"]);
  expect(autos).toHaveLength(1);
  const keep = autos[0]!;
  expect(keep.from.kind).toBe("helper");
  expect(keep.clock?.routineId).toBeTruthy();
  expect(keep.wakes.map((w) => w.kind)).toEqual(["arrives", "changes", "at"]);
  expect(b.core.work.routines.get(keep.clock!.routineId)!.trigger).toMatchObject({ every: "month", dayOfMonth: 1, time: "09:00" });
  // Its file reads back with both.
  const spec = b.core.keeps!.specOf(keep.keepId);
  expect(spec.ok).toBe(true);
  if (spec.ok) expect(spec.spec).toMatchObject({ address: "expense-claims", at: { every: "month", dayOfMonth: 1, time: "09:00" } });
});
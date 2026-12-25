// D1117: hel, 2026-12-24. The bugfix Auto asked, blocking false, whether one of its 25 drafts may be
// marked ready; every later round was held until the person came back. A question that holds one item
// stays open on its card while the rounds go on with the rest; one that holds everything still holds.
// D1118: a Go on "mark it ready" covers the PRs its card named, never every PR the task owns.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, RoutineTrigger, TaskCard } from "@ducter/protocol";
import type { CoreApi, Runner, ToolHandler } from "@ducter/protocol/src/internal.ts";
import { registerTaskTools } from "@ducter/runner/src/tools.ts";
import { FakeClock } from "../src/clock.ts";
import { createDecisions, prNumbersIn, readyOnGo } from "../src/decisions.ts";
import { openLog } from "../src/log.ts";
import { createMcpHub } from "../src/mcp.ts";
import { createRegistry } from "../src/registry.ts";
import { createWork } from "../src/work.ts";
import { openTask, tempDir, tick } from "./helpers.ts";

const MIN = 60_000;
const HOURLY: RoutineTrigger = { kind: "time", every: "hours", hours: 1, time: "10:00", zone: "world", tz: "Asia/Shanghai" };
let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.reverse()) c();
  cleanups = [];
});
const flush = async () => {
  for (let i = 0; i < 20; i++) await tick();
};
const ASK = "#15501 测试全过，转 Ready 吗？";

async function rounds(o: { blocking: boolean; goal?: string; ends?: "progress" }) {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-12-24T00:00:00Z"));
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  const sent: string[] = [];
  let work: ReturnType<typeof createWork>;
  const decisions = createDecisions({ log, tasks, clock, rounds: (id) => Boolean(work.routines.goalOf(id)) });
  let n = 0;
  // D1119: through the tool a task really calls: its own guard once refused every later round's done.
  let tool: ToolHandler | undefined;
  registerTaskTools({ log, tasks, mcp: { register: (_r: string, name: string, _d: string, _s: object, h: ToolHandler) => void (name === "report_to_main" && (tool = h)) }, askedAside: (id: string) => Boolean(work.routines.goalOf(id)) && tasks.asideOnly(id) } as unknown as CoreApi);
  let closed = false;
  const refused: string[] = [];
  let told = 0;
  const report = (taskId: string, body: Record<string, unknown>) =>
    Promise.resolve(tool!({ state: "done", summary: `推进了 ${++told} 项，剩 ${25 - told} 项。`, ...body }, { taskId } as never)).catch((e) => void refused.push((e as Error).message));
  const runner = {
    async openTask(input: { title: string }) {
      const taskId = `as_${++n}`;
      openTask(log, taskId, input.title);
      tasks.setState(taskId, "working", "hot");
      report(taskId, { state: "needs_input", questions: [{ text: ASK, blocking: o.blocking, default: "转 Ready", reversible: false }] });
      return tasks.get(taskId) as TaskCard;
    },
    async send(taskId: string, text: string) {
      sent.push(text);
      tasks.setState(taskId, "working", "hot");
      clock.setTimeout(() => {
        if (o.ends === "progress") {
          void report(taskId, { state: "progress" }).then(flush).then(() => void (closed || tasks.setState(taskId, "needs_you", "warm"))); // its turn ended; the test may have
        } else void report(taskId, {});
      }, 5 * MIN);
      return { delivered: "prompted" as const };
    },
    async interrupt() {},
  } as unknown as Runner;
  work = createWork({ log, tasks, mcp: createMcpHub({ secret: "s" }), runner: () => runner, clock, persona: "default", minEveryMs: 1000, restartLookMs: 10, defaultZone: "Asia/Shanghai" });
  work.setKeepGoal(() => o.goal);
  cleanups.push(() => {
    closed = true;
    work.stop();
    decisions.stop();
    log.close();
    t.cleanup();
  });
  await work.routines.make({ name: "维护", trigger: HOURLY, brief: "Fix the assigned bugs.", reports: "on_change", effect: "local" });
  await flush();
  for (let i = 0; i < 24; i++) {
    clock.advance(10 * MIN);
    await flush();
  }
  clock.advance(10 * MIN); // past the hour: the round that began on it has reported
  await flush();
  const started = log.read({ kinds: ["routine_run"], limit: 100 }).filter((e) => (e.body as Bodies["routine_run"]).state === "started").length;
  return { started, refused, sent, opened: n, open: decisions.pendingOf("as_1"), decisions, tasks, log };
}

test("D1117: a question about one item stays open while the next rounds go on with the rest, in the same task", async () => {
  const r = await rounds({ blocking: false, goal: "every assigned bug fixed and merged" });
  expect(r.started).toBeGreaterThanOrEqual(3);
  expect(r.opened).toBe(1);
  expect(r.refused).toEqual([]);
  // Told what still waits, so it neither does it nor asks again.
  expect(r.sent[0]).toContain("Don't do these steps");
  expect(r.sent[0]).toContain(ASK);
  // The later done rounds never closed it: only the person answers it.
  expect(r.open).toHaveLength(1);
  expect(r.tasks.get("as_1")?.attention).toBe("needs_you");
  expect(r.log.read({ kinds: ["decision_resolved"], limit: 10 })).toHaveLength(0);
  expect(r.log.read({ kinds: ["decision"], limit: 10 })).toHaveLength(1);
});

test("D1119: a later round whose turn ended on a progress report never holds the next ones", async () => {
  const r = await rounds({ blocking: false, goal: "every assigned bug fixed and merged", ends: "progress" });
  expect(r.started).toBeGreaterThanOrEqual(3);
  expect(r.open).toHaveLength(1);
  expect(r.log.read({ kinds: ["decision_resolved"], limit: 10 })).toHaveLength(0);
});

test("D1117: a question everything waits on, or one of a routine without a goal, holds the next rounds", async () => {
  expect((await rounds({ blocking: true, goal: "every assigned bug fixed" })).started).toBe(1);
  expect((await rounds({ blocking: false })).started).toBe(1);
});

test("D1118: a Go to mark ready covers the PRs its card names", () => {
  const owned = ["o/mem#15501", "o/mem#15502", "o/mem#1550"];
  expect(prNumbersIn("https://github.com/o/mem/pull/15501 和 #15502")).toEqual(["15501", "15502"]);
  expect(readyOnGo(owned, "把 #15501 转 Ready？")).toEqual(["o/mem#15501"]);
  expect(readyOnGo(owned, "https://github.com/o/mem/pull/1550 转 Ready？")).toEqual(["o/mem#1550"]);
  expect(readyOnGo(owned, "转 Ready？")).toEqual([]);
  expect(readyOnGo(["o/mem#7"], "转 Ready？")).toEqual(["o/mem#7"]);
});

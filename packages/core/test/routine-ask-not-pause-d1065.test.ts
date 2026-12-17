// D1065: a round that stops for the person's word asks it, and the next rounds wait for the answer.
// hel, 2026-12-17: the Mem Vault Auto's 08:00 round reported done with 「维护已暂停，等你回复“继续”」:
// no card, nothing in Needs you, and a new round every 30 minutes only to say it was still paused.
// Every round's brief now says to ask with needs_input; a round waiting on its question holds the next.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, RoutineTrigger, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { createMcpHub } from "../src/mcp.ts";
import { createRegistry } from "../src/registry.ts";
import { ASK_NOT_PAUSE } from "../src/routines.ts";
import { createWork } from "../src/work.ts";
import { openTask, tempDir, tick } from "./helpers.ts";

const HOUR = 3_600_000;
let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.reverse()) c();
  cleanups = [];
});
const flush = async () => {
  for (let i = 0; i < 20; i++) await tick();
};

const HOURLY: RoutineTrigger = { kind: "time", every: "hours", hours: 1, time: "10:00", zone: "world", tz: "Asia/Shanghai" };

test("every round's brief says to ask, and a round that asked holds the next ones until it is answered", async () => {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-12-17T00:00:00Z"));
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  const briefs: string[] = [];
  let n = 0;
  const runner = {
    async openTask(input: { title: string; brief: string }) {
      const taskId = `ap_${++n}`;
      briefs.push(input.brief);
      openTask(log, taskId, input.title);
      tasks.setState(taskId, "working", "hot");
      // It stops for the person's word, as the brief says: a question, never a done report.
      log.append({ stream: `task:${taskId}`, origin: "task", kind: "report", body: { taskId, state: "needs_input", summary: "20 项已并入清单；继续之前要你一句话。", evidence: [], questions: [{ id: "q", text: "维护先停在这里，继续吗？", blocking: true, default: "继续", reversible: true }] } });
      tasks.setState(taskId, "needs_you", "warm");
      return tasks.get(taskId) as TaskCard;
    },
    async send() {
      return { delivered: "prompted" as const };
    },
    async interrupt() {},
  } as unknown as Runner;
  const work = createWork({ log, tasks, mcp: createMcpHub({ secret: "s" }), runner: () => runner, clock, persona: "default", minEveryMs: 1000, restartLookMs: 10, defaultZone: "Asia/Shanghai" });
  tasks.setDecorator((x) => work.decorate(x));
  cleanups.push(() => {
    work.stop();
    log.close();
    t.cleanup();
  });
  await work.routines.make({ name: "Mem Vault 维护", trigger: HOURLY, brief: "Maintain the vault.", reports: "every", effect: "local" });
  await flush();
  for (let i = 0; i < 4; i++) {
    clock.advance(HOUR);
    await flush();
  }
  const runs = log.read({ kinds: ["routine_run"], limit: 100 }).map((e) => e.body as Bodies["routine_run"]);
  expect(runs.filter((r) => r.state === "started")).toHaveLength(1);
  expect(runs.filter((r) => r.state === "skipped" && r.reason === "previous_running").length).toBeGreaterThanOrEqual(2);
  expect(briefs[0]).toContain(ASK_NOT_PAUSE);
});

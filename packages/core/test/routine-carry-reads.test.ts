// D963: a routine's new round may read what the round before it was let read. The partner shared a
// connection with one round's task (connection_share); the next round's task gets the same share
// as it opens, so an agent without its own connectors (Antigravity, Codex) doesn't stop at its
// start to ask for it again. Nothing is shared that no earlier round had.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, RoutineTrigger, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { createMcpHub } from "../src/mcp.ts";
import { createRegistry } from "../src/registry.ts";
import { createWork } from "../src/work.ts";
import { openTask, report, tempDir, tick } from "./helpers.ts";

const MIN = 60_000;
let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.reverse()) c();
  cleanups = [];
});
const flush = async () => {
  for (let i = 0; i < 20; i++) await tick();
};
const daily9: RoutineTrigger = { kind: "time", every: "day", time: "09:00", zone: "world", tz: "Asia/Shanghai" };

function setup() {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-11-09T02:00:00Z"));
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  let n = 0;
  const runner = {
    async openTask(input: { title: string }) {
      const taskId = `t${++n}`;
      openTask(log, taskId, input.title);
      tasks.setState(taskId, "working", "hot");
      return tasks.get(taskId) as TaskCard;
    },
    async send() {
      return { delivered: "prompted" as const };
    },
    async interrupt() {},
  } as unknown as Runner;
  // The store's grant as the real one records it: one connection_call in the task's stream.
  const grants: [string, string][] = [];
  const connections = {
    grant(taskId: string, key: string) {
      grants.push([taskId, key]);
      log.append({ stream: `task:${taskId}`, origin: "task", kind: "connection_call", body: { connectionId: key, connection: key, action: "grant", op: "read", state: "done", taskId, summary: "the task may read this connection" } as Bodies["connection_call"] });
      return { ok: true as const };
    },
  };
  const work = createWork({ log, tasks, mcp: createMcpHub({ secret: "s" }), runner: () => runner, clock, persona: "default", minEveryMs: 1000, restartLookMs: 10, defaultZone: "Asia/Shanghai", connections: connections as never });
  tasks.setDecorator((x) => work.decorate(x));
  cleanups.push(() => {
    work.stop();
    log.close();
    t.cleanup();
  });
  const go = (decisionId: string) => log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option: "go", by: "user" } });
  const turnEnd = (taskId: string) => log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "system", usage: { inputTokens: 10, outputTokens: 10 }, raw: { turnEnd: true } } });
  return { clock, log, work, go, grants, connections, turnEnd };
}

test("D963: the next round opens with the connections the round before it was shared; a round with none carries none", async () => {
  const s = setup();
  const v = await s.work.routines.propose({ name: "早上看邮件", trigger: daily9, brief: "Read the mail." });
  s.go(v.decisionId!);
  await flush();

  // Round 1: nothing before it, so nothing is carried; the partner shares mail mid-round.
  s.clock.advance(24 * 60 * MIN);
  await flush();
  expect(s.grants).toEqual([]);
  s.connections.grant("t1", "mail");
  report(s.log, "t1", { state: "done", summary: "No change" });
  s.turnEnd("t1");
  await flush();

  // Round 2 opens already able to read it, and only it.
  s.clock.advance(24 * 60 * MIN);
  await flush();
  expect(s.grants).toEqual([["t1", "mail"], ["t2", "mail"]]);
  report(s.log, "t2", { state: "done", summary: "No change" });
  s.turnEnd("t2");
  await flush();

  // Round 3 carries it on from round 2's own (carried) share.
  s.clock.advance(24 * 60 * MIN);
  await flush();
  expect(s.grants.at(-1)).toEqual(["t3", "mail"]);
});

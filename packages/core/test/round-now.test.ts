// D-PENDING-RUNLIVE: what an Auto's round at work says it is doing now, from its Log only.
// hel 2026-12-10, task 732hkw6y: the run's last report 15:18, checkpoints 15:40, 15:50, 15:56, a
// wait of its own at 15:56 (「检查 RC 预检所需的子模块是否下载完成」), the Mac away at 15:51.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { TaskCard } from "@ducter/protocol";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { firstSentence, newestWords, roundNow } from "../src/round-now.ts";
import { tempDir } from "./helpers.ts";

const TASK = "732hkw6y";
let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups) c();
  cleanups = [];
});

function rig() {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-12-10T15:18:12Z"));
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  cleanups.push(() => t.cleanup());
  const at = (iso: string) => clock.advance(Date.parse(iso) - clock.now());
  const report = (summary: string) => log.append({ stream: `task:${TASK}`, origin: "task", kind: "report", body: { taskId: TASK, state: "blocked", summary, questions: [], evidence: [] } } as never);
  const checkpoint = (text: string) => log.append({ stream: `task:${TASK}`, origin: "task", kind: "checkpoint", body: { taskId: TASK, text } } as never);
  const state = (attention: string, residency: string, reason?: string) => log.append({ stream: `task:${TASK}`, origin: "system", kind: "task_state", body: { taskId: TASK, attention, residency, ...(reason ? { reason } : {}) } } as never);
  const card = (attention: TaskCard["attention"], residency: TaskCard["residency"], reason?: string): Pick<TaskCard, "taskId" | "attention" | "residency" | "reason" | "place"> => ({ taskId: TASK, attention, residency, ...(reason ? { reason } : {}), place: { kind: "none", device: "dev_m3" } });
  return { log, at, report, checkpoint, state, card };
}

const REPORT = "0.10.136 的版本升级已合入。#13310 已有合入的替代实现，原草稿 #693 保持打开。";
const CP = "0.10.136 候选 793de010 已冻结成本地 release/0.10.136，正在初始化子模块（94267）。Prow 最新 #13333 Web/Shell 成功记录 d3ddfc4a。";
const WAIT = "检查 RC 预检所需的子模块是否下载完成";

test("a checkpoint newer than the last report is the round's now; the stale report never is", () => {
  const r = rig();
  r.report(REPORT);
  r.state("blocked", "hot", REPORT);
  r.at("2026-12-10T15:37:53Z");
  r.state("working", "hot");
  r.at("2026-12-10T15:40:23Z");
  const cp = r.checkpoint(CP);
  const run = roundNow(r.log, r.card("working", "hot"), () => "Macbook Pro M3");
  expect(run).toEqual({ state: "moving", now: "0.10.136 候选 793de010 已冻结成本地 release/0.10.136，正在初始化子模块（94267）。", at: cp.ts });
});

test("a round resting on its own wait says what it waits on when that is newest; a report's own words as its reason stay the report's", () => {
  const r = rig();
  r.report(REPORT);
  r.state("blocked", "hot", REPORT);
  // Blocked by its own report: the reason is the report's words, said once, as the report.
  expect(roundNow(r.log, r.card("blocked", "hot", REPORT))).toMatchObject({ state: "resting", now: "0.10.136 的版本升级已合入。" });
  r.at("2026-12-10T15:56:30Z");
  r.checkpoint(CP);
  r.at("2026-12-10T15:56:31Z");
  const w = r.state("blocked", "hot", WAIT);
  expect(roundNow(r.log, r.card("blocked", "hot", WAIT))).toEqual({ state: "resting", now: WAIT, at: w.ts });
  // At work again: the wait's words are no longer its now (it isn't waiting): the checkpoint is.
  expect(roundNow(r.log, r.card("working", "hot"))?.now).toStartWith("0.10.136 候选 793de010");
});

test("a computer that isn't answering reads as away, by its name, with the round's last words", () => {
  const r = rig();
  r.checkpoint(CP);
  r.state("blocked", "offline", "device:unreachable:Macbook Pro M3");
  expect(roundNow(r.log, r.card("blocked", "offline", "device:unreachable:Macbook Pro M3"))).toMatchObject({ state: "away", computer: "Macbook Pro M3", now: "0.10.136 候选 793de010 已冻结成本地 release/0.10.136，正在初始化子模块（94267）。" });
  // Offline with no reason yet (inside D293's grace): its computer by the home's name for it.
  expect(roundNow(r.log, r.card("working", "offline"), (d) => (d === "dev_m3" ? "Macbook Pro M3" : undefined))).toMatchObject({ state: "away", computer: "Macbook Pro M3" });
  // Code's reason is never said as the round's words.
  expect(newestWords(r.log, TASK, "device:unreachable:Macbook Pro M3")?.text).not.toContain("device:");
});

test("a round not at work has no live state; a first sentence is cut by structure only", () => {
  const r = rig();
  expect(roundNow(r.log, r.card("needs_you", "warm"))).toBeUndefined();
  expect(roundNow(r.log, r.card("done", "parked"))).toBeUndefined();
  expect(roundNow(r.log, r.card("working", "hot"))).toEqual({ state: "moving" });
  expect(firstSentence("Waiting on CI. Then tag.")).toBe("Waiting on CI.");
  expect(firstSentence("v0.10.136 is cut; tagging next")).toBe("v0.10.136 is cut; tagging next");
  expect([...firstSentence("长".repeat(400))]).toHaveLength(160);
});

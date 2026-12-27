// D1153 (shots): the Auto page as who is on duty. A home with seven made-up Autos: two on a clock,
// one whose rounds bring only a machine's answer (so its row says what it is for), one watching for a
// change, one handed work with a question, one whose newest round failed, one paused; and ten tasks
// each following one thing to its end, which are Tasks, never Autos. DEMO_NONE=1: no Auto yet.
// DEMO_SITE=1: the site's picture (names that fit a phone, no failed round).
//   DUCTER_PORT=7971 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh bun apps/web/demo-auto.ts
// then open /app#auto. Never this machine's gh, oo or Mem; no model.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, RoutineBody, RoutineTrigger, TaskLoopBody } from "@ducter/protocol";
import { openLog, startCore, stubRunner } from "./demo-core.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const none = !!process.env.DEMO_NONE;
const site = !!process.env.DEMO_SITE;
const w = (z: string, e: string) => (zh ? z : e);
const dataDir = process.env.DUCTER_DATA_DIR || mkdtempSync(join(tmpdir(), "ducter-demo-auto-"));
mkdirSync(dataDir, { recursive: true });
writeFileSync(join(dataDir, "settings.json"), JSON.stringify({ language: zh ? "zh" : "en" }, null, 2) + "\n", { mode: 0o600 });

const now = Date.now();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const today = (h: number, m = 0) => new Date(now).setHours(h, m, 0, 0);
/** The last time it was h:m, today or yesterday. */
const last = (h: number, m = 0) => (today(h, m) < now - 5 * MIN ? today(h, m) : today(h, m) - DAY);

let t = now - 12 * DAY;
type Ev = [number, () => void];
const events: Ev[] = [];
const log = openLog({ path: join(dataDir, "ducter.db"), persona: "default", clock: { now: () => t, setTimeout: () => 0, clearTimeout: () => {} } as never });
const add = (at: number, e: object) => events.push([at, () => void log.append(e as never)]);

function task(at: number, id: string, title: string, brief: string, attention: Bodies["task_state"]["attention"], origin = "partner", extra: object = {}) {
  add(at, { stream: `task:${id}`, origin, kind: "task_open", body: { taskId: id, title, brief, project: "", place: { kind: "none" }, harness: "codex", language: zh ? "zh" : "en" } });
  add(at + 1, { stream: `task:${id}`, origin: "system", kind: "task_state", body: { taskId: id, attention, residency: "cold", ...extra } });
}
const report = (at: number, id: string, state: string, summary: string) => add(at, { stream: `task:${id}`, origin: "task", kind: "report", body: { taskId: id, state, summary, questions: [], evidence: [] } });

function routine(id: string, name: string, trigger: RoutineTrigger, triggerWords: string, brief: string, more: Partial<RoutineBody> = {}) {
  const body: RoutineBody = { routineId: id, name, trigger, triggerWords, brief, reports: "on_change", effect: "read_only", budget: { monthTokens: 20_000_000 }, state: "active", createdAt: iso(now - 12 * DAY), reviewAt: iso(now + 18 * DAY), ...more };
  add(now - 12 * DAY, { stream: `routine:${id}`, origin: "partner", kind: "routine", body });
}
function run(id: string, n: number, at: number, name: string, state: "done" | "failed", summary: string) {
  const taskId = `${id}_r${n}`;
  add(at, { stream: `routine:${id}`, origin: "schedule", kind: "routine_run", body: { routineId: id, runId: `run_${taskId}`, scheduledFor: iso(at), state: "started", taskId } });
  task(at + 1000, taskId, name, name, "working", "schedule");
  report(at + 4 * MIN, taskId, state, summary);
  add(at + 4 * MIN + 1, { stream: `task:${taskId}`, origin: "system", kind: "task_state", body: { taskId, attention: state, residency: "archived" } });
  add(at + 4 * MIN + 2, { stream: `routine:${id}`, origin: "schedule", kind: "routine_run", body: { routineId: id, runId: `run_${taskId}`, scheduledFor: iso(at), state, taskId, tokens: 40_000 } });
}

if (!none) {
  const daily = (time: string): RoutineTrigger => ({ kind: "time", every: "day", time, zone: "personal", tz });
  const digest = site ? w("早间摘要", "Morning digest") : w("早间行业摘要", "Morning industry digest");
  routine("rt_digest", digest, daily("09:00"), w("每天 9:00", "Every day at 9:00"), w("每天早上读一遍行业新闻，挑出五条值得看的。", "Read the industry news every morning and pick the five worth reading."));
  for (let i = 5; i >= 1; i--) run("rt_digest", i, last(9) - (i - 1) * DAY, digest, "done", i === 1 ? w("今天挑出五条，最值得看的是电池回收的新规，下个月起执行。", "Five picks today. Start with the new battery recycling rules, in force from next month.") : w("挑出五条，都在摘要里。", "Five picks, all in the digest."));

  const deps = site ? w("依赖升级", "Dependencies") : w("依赖升级检查", "Dependency upgrades");
  routine("rt_deps", deps, { kind: "time", every: "week", days: [1], time: "10:00", zone: "personal", tz }, w("每周一 10:00", "Every Monday at 10:00"), w("每周一看一遍依赖，能放心升的开一个 PR。", "Go through the dependencies every Monday and open a PR for the ones safe to upgrade."));
  run("rt_deps", 1, now - 4 * DAY, deps, "done", "state: OPEN");

  const fare = w("里斯本机票降价", "Lisbon fare drop");
  routine("rt_fare", fare, { kind: "condition", condition: w("四月去里斯本的直飞低于 600 欧", "A direct flight to Lisbon in April under 600 euros"), everyMs: 30 * MIN }, w("低于 600 欧时", "When it drops under 600 euros"), w("盯着四月去里斯本的直飞，低于 600 欧告诉我。", "Watch direct flights to Lisbon in April and tell me when one drops under 600 euros."));
  run("rt_fare", 1, now - 2 * DAY, fare, "done", w("4 月 12 日出发的直飞降到 572 欧，还剩 3 个座位。", "The April 12 direct flight is down to 572 euros, 3 seats left."));

  const backup = w("备份检查", "Backup check");
  routine("rt_backup", backup, daily("07:30"), w("每天 7:30", "Every day at 7:30"), w("每天早上确认昨晚的备份能恢复。", "Check every morning that last night's backup can be restored."));
  for (let i = 4; i >= 2; i--) run("rt_backup", i, last(7, 30) - (i - 1) * DAY, backup, "done", w("昨晚的备份能恢复，用时 6 分钟。", "Last night's backup restores fine, in 6 minutes."));
  if (site) run("rt_backup", 1, last(7, 30), backup, "done", w("昨晚的备份能恢复，用时 6 分钟。", "Last night's backup restores fine, in 6 minutes."));
  else run("rt_backup", 1, last(7, 30), backup, "failed", w("连不上备份盘。", "Couldn't reach the backup disk."));

  const notes = w("会议纪要整理", "Meeting notes");
  routine("rt_notes", notes, daily("18:00"), w("每天 18:00", "Every day at 18:00"), w("每天傍晚把当天的会议记录整理成要点。", "Turn the day's meeting notes into key points every evening."), { state: "paused", pausedBy: "user", pauseReason: "asked" });
  run("rt_notes", 1, now - 6 * DAY, notes, "done", w("周五的三场会整理好了，有两件事要跟进。", "Friday's three meetings are written up, with two follow-ups."));

  // Two that take work handed to them: one has a question, one is at work.
  const helpers = [
    { id: "release", name: w("发版", "Releases"), about: w("交来的版本，检查、发布，再写更新说明。", "Checks and ships each release handed to it, then writes the notes.") },
    { id: "pr-care", name: w("PR 照看", "PR care"), about: w("交来的 PR 修好 CI 和评审意见，一直到能合并。", "Fixes CI and review comments on each PR handed to it, until it can merge.") },
  ];
  writeFileSync(join(dataDir, "helpers.json"), JSON.stringify({ helpers: helpers.map((h) => ({ ...h, brief: h.about, persona: "default", agentId: `helper-${h.id}`, state: "on", createdAt: iso(now - 9 * DAY), mem: "ready" })) }, null, 2) + "\n", { mode: 0o600 });
  const hand = (at: number, id: string, helper: string) => {
    add(at, { stream: "channel", origin: "system", kind: "bridge_msg", body: { direction: "in", messageId: `m_${id}`, from: "Codex", agent: "Codex", text: "Please take this one.", helper } });
    add(at + 1, { stream: "channel", origin: "partner", kind: "bridge_msg", body: { direction: "out", messageId: `m_${id}_ack`, inReplyTo: `m_${id}`, to: "Codex", text: "Taken.", taskId: id, helper, state: "sent" } });
  };
  task(now - 3 * HOUR, "t_rel", w("发布 atlas 2.4.0", "Ship atlas 2.4.0"), "2.4.0", "working");
  hand(now - 3 * HOUR + 10, "t_rel", "release");
  const q = w("atlas 2.4.0 检查都过了，现在发布？", "atlas 2.4.0 passed every check. Ship it now?");
  add(now - 50 * MIN, { stream: "task:t_rel", origin: "system", kind: "task_state", body: { taskId: "t_rel", attention: "needs_you", residency: "warm", waitsFor: q } });
  add(now - 50 * MIN + 1, { stream: "channel", origin: "task", kind: "decision", body: { decisionId: "d_rel", taskId: "t_rel", question: q, goLabel: w("发布", "Ship it"), holdLabel: w("先不发", "Not yet"), defaultOption: "hold", reversible: false } });
  task(now - 5 * HOUR, "t_pr", w("修好 atlas#214 的 CI", "Fix CI on atlas#214"), "atlas#214", "done", "partner");
  hand(now - 5 * HOUR + 10, "t_pr", "pr-care");
  report(now - 2 * HOUR, "t_pr", "done", w("atlas#214 可以合并了：修了两个超时的测试。", "atlas#214 is ready to merge: two tests that timed out are fixed."));
}

// Ten tasks, each following one thing until it is done.
const follow: [string, string][] = [
  ["跟进 atlas#201 到合并", "Follow atlas#201 to merge"], ["跟进 atlas#205 到合并", "Follow atlas#205 to merge"],
  ["复审 atlas#198 的改动", "Review the changes in atlas#198"], ["等设计稿定稿后改首页", "Update the home page once the design is final"],
  ["跟进 kite#77 到合并", "Follow kite#77 to merge"], ["跟进 kite#81 到合并", "Follow kite#81 to merge"],
  ["盯着退款到账", "Watch for the refund to arrive"], ["跟进 atlas#210 到合并", "Follow atlas#210 to merge"],
  ["等域名转移完成", "Wait for the domain transfer"], ["跟进 kite#90 到合并", "Follow kite#90 to merge"],
];
follow.slice(0, none ? 2 : 10).forEach(([z, e], i) => {
  const id = `t_f${i}`;
  const since = now - (8 + i) * HOUR;
  task(since, id, w(z, e), w(`${z}，完成就结束。`, `${e}; it ends there.`), "blocked");
  add(since + 5, { stream: `task:${id}`, origin: "system", kind: "task_loop", body: { taskId: id, state: "on", reason: w(z, e), everyMs: 15 * MIN, rhythmBy: "task", since: iso(since), by: "brief", until: w("完成时结束", "it is done") } as TaskLoopBody });
  for (let n = 3; n >= 1; n--) {
    const at = now - (n * 15 + i) * MIN;
    add(at, { stream: "channel", origin: "waiter", kind: "waiter", body: { waiterId: `w_${id}_${n}`, taskId: id, wakes: "task", reason: w(z, e), state: "fired", at: iso(at) } });
    report(at + 2 * MIN, id, "progress", i % 3 === 0 ? "state: OPEN" : w("还在等评审，CI 是绿的。", "Still waiting for a review; CI is green."));
  }
  add(now - i * MIN, { stream: "channel", origin: "task", kind: "waiter", body: { waiterId: `w_${id}_next`, taskId: id, wakes: "task", reason: w(z, e), state: "armed", at: iso(now + (15 - i) * MIN) } });
});

if (!log.head()) for (const [at, go] of events.sort((a, b) => a[0] - b[0])) { t = at; go(); }
log.close?.();

const core = startCore({
  dataDir,
  port: Number(process.env.DUCTER_PORT ?? 7971),
  batchMs: 5,
  push: false,
  deviceProbes: { cua: async () => ({ missing: "demo" }), kind: async () => "laptop", harnesses: async () => [{ harness: "codex", installed: true, loggedIn: true }, { harness: "claude-code", installed: true, loggedIn: true }] },
} as never);
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
await Bun.sleep(500);
for (const k of core.keeps!.sheets("default")) console.log(`[demo] ${k.duty} ${k.life} asks=${k.asks} ${k.running ? "running " : ""}${k.title} | next=${k.nextAt ?? "-"} | ${k.brought?.text ?? `(for) ${k.purpose ?? "-"}`} | ${k.asking ?? k.failedAt ?? ""}`);
console.log(`[demo] up at http://127.0.0.1:${core.port}/app#auto (data: ${dataDir})`);

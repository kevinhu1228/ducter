// The opened task's bar in a foldable's half (the author's book-open Fold, 2026-12-04): tasks
// whose bars are the most crowded a person meets. A ready PR with another beside it (the chip's
// #n, 可合并 and +1, and 到 GitHub 合并), a failing PR waiting on you, a PR still in its checks
// while the task runs, a finished branch with changes and no PR (开草稿 PR), each with a long
// title in zh or en, one with no spaces at all. Never this machine's gh, oo, Mem or port 7777.
//   DUCTER_PORT=7702 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-fold-bar.ts
// then open http://127.0.0.1:7702/app#task=fbReady (fbFail, fbRun, fbDraft).
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";
import type { Bodies, OwnedSeen, Place } from "@ducter/protocol";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (z: string, e: string) => (zh ? z : e);
const persona = { id: "default", name: zh ? "小鸭" : "Duckie", identity: "" };
let shift = 0;
const clock = { now: () => Date.now() + shift, setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms), clearTimeout: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>) };
const core = startCore({ persona, push: false, ooSource: noOo, clock, hostname: "127.0.0.1", work: { exec: async () => ({ exitCode: 1, stdout: "", stderr: "demo" }) } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const MIN = 60_000;
const at = async (ms: number) => {
  await Bun.sleep(20);
  shift = ms;
};
const REPO = "/Users/lin/code/nowledge-mem";
const ev = (id: string, b: Omit<Bodies["task_event"], "taskId">) => log.append({ stream: `task:${id}`, origin: "task", kind: "task_event", body: { taskId: id, ...b } });
const say = (id: string, text: string) => ev(id, { role: "assistant", text });
const open = (id: string, title: string, harness: string, branch: string) => {
  const place = { kind: "repo", device: "local", repoPath: REPO, worktree: `/Users/lin/ducter/worktrees/nowledge-mem/${branch.split("/").at(-1)}`, branch, baseBranch: "main", hasRemote: true } as Place;
  log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title, project: "nowledge-mem", place, harness, model: harness === "codex" ? "gpt-5.5" : "opus", language: zh ? "zh" : "en", brief: title } as Bodies["task_open"] });
};
const iso = () => new Date(clock.now()).toISOString();
const pr = (id: string, ref: string, seen: OwnedSeen) => log.append({ stream: `task:${id}`, origin: "system", kind: "owned_news", body: { taskId: id, pr: ref, news: [], facts: [], seen } });

await at(-(80 * MIN));
open("fbReady", w("把 Access Anywhere 的三个设置 issue 合成一页并修好隧道状态的文案和关于页的两处错字", "Put the three Access Anywhere settings issues on one page and fix the tunnel state's words and two About typos"), "claude-code", "ducter/11115-11108-11156");
core.tasks.setState("fbReady", "working", "hot");
say("fbReady", w("PR 开了，另一个拆出去的也开了。", "The PR is up, and the split-off one too."));
pr("fbReady", "nowledge-co/mem#11389", { state: "open", at: iso(), standing: { at: iso(), checks: { total: 12, passed: 11, failed: [], pending: ["tide"] } } });
await at(-(70 * MIN));
pr("fbReady", "nowledge-co/mem#11230", { state: "open", at: iso(), standing: { at: iso(), checks: { total: 12, passed: 12, failed: [], pending: [] }, approvedBy: ["hawkingrei"], merge: "clean" } });
log.append({ stream: "task:fbReady", origin: "task", kind: "report", body: { taskId: "fbReady", state: "done", summary: w("#11230 可以合并了。", "#11230 is ready to merge."), questions: [], evidence: [] } });

await at(-(50 * MIN));
open("fbFail", w("接手Mem设置页的PR并跟到合并为止Windows那条检查没过还要改两处", "Take-over-the-Mem-settings-pull-request-and-follow-it-to-merge"), "codex", "ducter/11390-settings");
core.tasks.setState("fbFail", "needs_you", "hot");
pr("fbFail", "nowledge-co/mem#11390", { state: "open", at: iso(), standing: { at: iso(), checks: { total: 12, passed: 11, failed: ["Windows"], pending: [] }, awaiting: ["hawkingrei"] } });
pr("fbFail", "nowledge-co/mem#11391", { state: "open", at: iso(), standing: { at: iso(), checks: { total: 12, passed: 12, failed: [], pending: [] }, merge: "dirty" } });
log.append({ stream: "task:fbFail", origin: "task", kind: "task_event", body: { taskId: "fbFail", role: "assistant", text: w("Windows 那条失败，要我直接修吗？", "The Windows check failed. Shall I fix it now?") } });

await at(-(30 * MIN));
open("fbRun", w("修 Mem 首次连接时偶发的 403：设备令牌还没写下就先发了请求", "Fix the occasional 403 on Mem's first connect: a request goes before the device token is written"), "codex", "ducter/11302-403");
core.tasks.setState("fbRun", "working", "hot");
say("fbRun", w("正在跑测试。", "Running the tests."));
pr("fbRun", "nowledge-co/mem#11302", { state: "open", at: iso(), standing: { at: iso(), checks: { total: 14, passed: 9, failed: [], pending: ["tide", "windows", "mac", "lint", "e2e"] } } });

await at(-(10 * MIN));
open("fbDraft", w("整理设置页的保存逻辑，让 Base URL 和模型各自保存", "Tidy the Settings page's saving so the Base URL and the model each stay"), "claude-code", "ducter/settings-base-url");
log.append({ stream: "task:fbDraft", origin: "task", kind: "report", body: { taskId: "fbDraft", state: "done", summary: w("改好了，测试都过。", "Done; the tests pass."), questions: [], evidence: [], branch: { commits: 2, uncommitted: false, files: 3, adds: 41, dels: 12 } } });
core.tasks.setState("fbDraft", "done", "cold");

console.log(`[demo-fold-bar] ${core.url.replace("ws://", "http://").replace("/ws", "/app")} · ${zh ? "zh" : "en"}`);

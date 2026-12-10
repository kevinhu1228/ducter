// D965: 按你说过的答 / Answered as you said, on the real core with a fake model turn.
// The person said in the morning not to wait for Windows on this rc; the release task asks exactly
// that; the stand-in answers in their words (the core's own path: guards, Log, forward).
// DEMO_STANDIN_STAGE=answered: the card answered for them, its quote and 撤回 / Take back.
// DEMO_STANDIN_STAGE=back: taken back: the same question waits for them, the old answer says so.
//
//	DUCTER_PORT=7962 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_STANDIN_STAGE=answered bun apps/web/demo-stand-in.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const stage = process.env.DEMO_STANDIN_STAGE === "back" ? "back" : "answered";
const w = (z: string, e: string) => (zh ? z : e);
const said = w("这个 rc 别再等 Windows 了，macOS 验过就继续", "Don't wait for Windows on this rc; once macOS checks out, carry on");
const answer = w("macOS 验过就继续，不等 Windows。", "Carry on once macOS checks out; don't wait for Windows.");
const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: w("小鸭", "Duckie"), identity: "" },
  partners: false,
  bridgeLink: { run: async () => undefined, env: {} },
  standInAsk: async () => JSON.stringify({ outcome: "already_answered", touches: [], answer, quote: said, source: "said", recommend: "", confidence: "high" }),
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const question = w("rc2 的 Windows 安装包还在排队。要等 Windows 验证完再继续，还是 macOS 验过就继续？", "The Windows installer for rc2 is still queued. Wait for Windows to be checked, or carry on once macOS checks out?");

const u = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: said } });
log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: w("发 Mem 0.10.134 rc2", "Release Mem 0.10.134 rc2"), brief: "", place: { kind: "repo", device: "local", repoPath: "/r/mem", clone: "nowledge-co/mem" }, harness: "codex" } });
core.tasks.setState("t1", "working", "hot");
log.append({ stream: "task:t1", origin: "task", kind: "report", body: { taskId: "t1", state: "needs_input", summary: w("rc2 在 macOS 上验过了。", "rc2 checks out on macOS."), questions: [{ id: "q", text: question, blocking: true }], evidence: [] } });
const d = log.read({ stream: "channel", kinds: ["decision"], limit: 10 }).map((e) => e.body as { decisionId: string }).at(-1)!;
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: question, decisionId: d.decisionId, replyTo: u.seq } });
await core.standIn!.idle();
if (stage === "back") {
  const r = core.standIn!.undo(d.decisionId);
  // The partner relays the question again, now the person's (as it relays every task question).
  if (r.ok) log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: question, decisionId: r.again } });
}
console.log(`[demo] up at http://127.0.0.1:${core.port}/app (stage: ${stage}, data: ${core.dataDir})`);

// D1077: a task asks a few settings at once, as a form on its question card.
// DEMO_STAGE=open: the card as it arrives. DEMO_STAGE=sent: answered with its Send, the values locked.
// No model, no network.
//
//	DUCTER_PORT=7963 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_STAGE=open bun apps/web/demo-task-form.ts
import { validateForm } from "@ducter/protocol/src/form.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const sent = process.env.DEMO_STAGE === "sent";
const w = (z: string, e: string) => (zh ? z : e);
const core = startCore({ ooSource: noOo, persona: { id: "default", name: w("小鸭", "Duckie"), identity: "" }, partners: false, bridgeLink: { run: async () => undefined, env: {} } });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const question = w("这次 issue 清理开始前，有几件事要你定。", "Before this issue sweep starts, a few things are yours to set.");
const form = validateForm({
  fields: [
    { id: "scope", kind: "one", label: w("查哪些仓库", "Which repositories"), options: w("只查 mem|mem 和 ducter|全部 4 个", "Only mem|mem and ducter|All 4").split("|") },
    { id: "kinds", kind: "many", label: w("要哪些", "Which kinds"), options: w("bug|功能请求|使用问题|文档", "Bugs|Feature requests|Questions|Docs").split("|") },
    { id: "close", kind: "switch", label: w("重复的直接关掉，留一句指向原 issue", "Close duplicates, with a line pointing to the original") },
    { id: "note", kind: "text", label: w("还有什么要注意", "Anything to watch for") },
  ],
  submit: w("开始清理", "Start the sweep"),
});

const u = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: w("把这周积下来的 issue 清一遍", "Sweep this week's backlog of issues") } });
log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: w("清理本周积压的 issue", "Sweep this week's issue backlog"), project: "", brief: "", place: { kind: "none" }, harness: "claude-code" } });
core.tasks.setState("t1", "working", "hot");
log.append({ stream: "task:t1", origin: "task", kind: "report", body: { taskId: "t1", state: "needs_input", summary: question, questions: [{ id: "q", text: question, blocking: true, reversible: true, form }], evidence: [] } });
const d = log.read({ stream: "channel", kinds: ["decision"], limit: 10 }).map((e) => e.body as { decisionId: string }).at(-1)!;
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: question, decisionId: d.decisionId, replyTo: u.seq } });
core.tasks.setState("t1", "needs_you", "parked");
if (sent) core.decisions.decide(d.decisionId, "reply", "", { form: { scope: w("mem 和 ducter", "mem and ducter"), kinds: w("bug|使用问题", "Bugs|Questions").split("|"), close: true, note: w("带 P0 标签的先别动", "Leave anything labelled P0 alone") } });
console.log(`[demo] up at http://127.0.0.1:${core.port}/app (sent: ${sent}, data: ${core.dataDir})`);

// D-PENDING-RUNLIVE: an Auto's round at work on Tasks, as hel's release run stood on 2026-12-10
// (mem-release, 732hkw6y): its last report 15:18, a checkpoint at 15:56, its Mac back or away.
// DEMO_RUN: moving (default), resting, away. The same seed on main shows the card before the change.
//   DUCTER_PORT=7631 DEMO_LANG=zh DEMO_RUN=moving bun apps/web/demo-run-liveness.ts
// then open /app#onhand/full.
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const run = process.env.DEMO_RUN ?? "moving";
const scratch = mkdtempSync(join(tmpdir(), "ducter-demo-run-liveness-"));
const dataDir = process.env.DUCTER_DATA_DIR || join(scratch, "data");
mkdirSync(dataDir, { recursive: true });
const persona = { id: "default", name: "Ducter", identity: "" };
const core = startCore({ dataDir, port: Number(process.env.DUCTER_PORT ?? 7631), push: false, persona, ooSource: noOo });
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const w = (z: string, e: string) => (zh ? z : e);

const made = core.helpers.make({
  name: "mem-release",
  about: w("发 Nowledge Mem：计划、批准人的 OK、RC、验收、GA。", "Cut a Nowledge Mem release: plan, an approver's OK, rc, verify, GA."),
  brief: w("#release 里的每一条请求是一次发版。", "Each request in #release is one release."),
});
if (!made.ok) throw new Error(`helper: ${made.error}`);

const id = "t_rel136";
const stream = `task:${id}`;
const title = w("Siwei（wey-gu 本人） 在 #release：发一个 rc 然后 尽快 promote 到 GA 请你先把 13309", "Siwei (wey-gu) in #release: cut an rc, then promote to GA as soon as you can; first fix 13309");
core.log.append({ stream, origin: "partner", kind: "task_open", body: { taskId: id, title, project: "", place: { kind: "none", device: "Macbook Pro M3" }, harness: "codex", brief: title } } as never);
// The Auto's claim of the thread's post: how a task is known to be its work.
core.log.append({ stream: "channel", origin: "partner", kind: "bridge_msg", body: { direction: "out", messageId: "bound-out-1", opId: "bo_1", helper: made.helper.id, taskId: id, inReplyTo: "bound-slack-1", text: w("我是 wey-gu 的 mem-release，这件我接了", "mem-release (wey-gu's Auto) here. I've taken this"), sentAt: new Date().toISOString(), state: "sent" } } as never);
core.log.append({ stream, origin: "task", kind: "report", body: { taskId: id, state: "progress", summary: w("0.10.136 的版本升级已合入。等待确认 Prow 配置已部署，再触发候选提交的 Web/Shell E2E。", "0.10.136's version bump is merged. Waiting for the Prow config to deploy before the candidate's Web/Shell E2E."), questions: [], evidence: [] } } as never);
core.log.append({ stream, origin: "task", kind: "task_event", body: { taskId: id, role: "tool", tool: { name: "exec_command", input: { cmd: "git submodule update --init" }, output: "", ok: true } } } as never);
core.log.append({ stream, origin: "task", kind: "checkpoint", body: { taskId: id, text: w("M3 恢复后继续；未推 release branch/tag，仍准备 RC。Ledger 现为 preparing，已持久化 793de010。", "Back on the M3 and carrying on; no release branch or tag pushed yet, still preparing the RC. The ledger says preparing.") } } as never);
// The stub runner picks the round up as it starts; the state this shot shows comes after it.
await new Promise((r) => setTimeout(r, 1500));
if (run === "resting") core.tasks.setState(id, "blocked", "hot", w("检查 RC 预检所需的子模块是否下载完成", "Check whether the submodules the RC preflight needs have downloaded"));
else if (run === "away") core.tasks.setState(id, "blocked", "offline", "device:unreachable:Macbook Pro M3");
else core.tasks.setState(id, "working", "hot");
core.keeps.sync();
const keep = core.keeps.all().find((k) => k.from.kind === "helper" && k.from.helperId === made.helper.id);
console.log(`[demo] keep=${keep?.keepId} port=${core.port} open=http://127.0.0.1:${core.port}/app#onhand/full`);

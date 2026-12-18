// D984: a task's card whose Go pushes its branch and opens a PR (the #669 card). DEMO_CASE=left:
// another AI's look still has a finding on it; DEMO_CASE=unread: no look read it. Before D984 the
// card counted down ten minutes and opened the PR by itself; now it waits for the person. A stub
// runner: no git, no GitHub, no model.
//   DUCTER_PORT=7996 DEMO_LANG=zh DEMO_CASE=left bun apps/web/demo-outward-go.ts
// then open http://127.0.0.1:7996/app.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const left = (process.env.DEMO_CASE ?? "left") === "left";
const scratch = mkdtempSync(join(tmpdir(), "ducter-demo-outward-"));
const dataDir = process.env.DUCTER_DATA_DIR ?? join(scratch, "data");
const core = startCore({ ooSource: noOo, dataDir, persona: { id: "default", name: zh ? "小鸭" : "Duckie", identity: "" }, hostname: process.env.DUCTER_HOST || "127.0.0.1" });
core.setRunner(stubRunner(core) as never);
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });

const log = core.log;
const id = "t669";
log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title: zh ? "修 Windows 下跑不起来的问题" : "Fix Ducter not starting on Windows", project: "ducter", place: { kind: "repo", device: "local", repoPath: "/Users/demo/dev/ducter", clone: "wey-gu/ducter", branch: "ducter/windows-start", baseBranch: "main" }, harness: "codex", brief: zh ? "修掉 Windows 下跑不起来的问题" : "Fix Ducter not starting on Windows", language: zh ? "zh" : "en" } } as never);
core.tasks.setState(id, "working", "hot");
log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: zh ? "看看 Windows 上为什么起不来，修好开个 PR" : "Find out why it won't start on Windows, fix it and open a PR" } } as never);
log.append({
  stream: `task:${id}`,
  origin: "task",
  kind: "report",
  body: {
    taskId: id,
    state: "needs_input",
    summary: zh ? "改好了路径处理，测试都过了。" : "Path handling fixed; the tests pass.",
    evidence: [],
    questions: [{ id: "q", text: zh ? "现在把分支推上去并开 PR 吗？" : "Push the branch and open the PR now?", blocking: true, default: zh ? "推上去并开 PR" : "Push and open PR", reversible: true, step: "pr_open" }],
    ...(left ? { look: { by: "claude-code", left: [zh ? "packages/core：Windows 下起不来的根因还没修，只绕过了一处路径拼接" : "packages/core: the root cause on Windows isn't fixed; one path join is only worked around"] } } : {}),
  },
} as never);
await Bun.sleep(30);
const d = log.read({ stream: "channel", kinds: ["decision"], limit: 50 }).map((e) => e.body as Bodies["decision"]).at(-1)!;
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: zh ? "Windows 那边改好了，测试都过了。要把分支推上去并开 PR 吗？" : "The Windows fix is in and the tests pass. Shall I push the branch and open the PR?", decisionId: d.decisionId } } as never);
console.log(`[demo] card: ${JSON.stringify({ defaultOption: d.defaultOption, defaultAt: d.defaultAt, look: d.look })}`);
console.log(`[demo] up at http://127.0.0.1:${core.port}/app (data: ${core.dataDir}; scratch: ${scratch})`);

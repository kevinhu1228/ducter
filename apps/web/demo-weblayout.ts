// D929 on the web: DEMO_LAYOUT=1 adds two opened tasks whose composer row carries everything it
// can: one at work on Antigravity with a long model id, its effort and a context reading (attach,
// the chip, the meter, Stop and Send), and one resting on Codex (the hints show while its box is
// empty). Their composers are what .shots/weblayout/ shows at 320 to 1400.
import type { Bodies } from "@ducter/protocol";
import type { CoreApi } from "@ducter/protocol/src/internal.ts";

export async function seedLayout(core: CoreApi, zh: boolean, tick: () => Promise<void>) {
  const log = core.log;
  const w = (z: string, e: string) => (zh ? z : e);
  const open = (id: string, title: string, harness: string, model: string, effort: string, tokens: number, window: number) => {
    const stream = `task:${id}`;
    const ev = (b: Omit<Bodies["task_event"], "taskId">) => log.append({ stream, origin: "task", kind: "task_event", body: { taskId: id, ...b } });
    log.append({ stream, origin: "partner", kind: "task_open", body: { taskId: id, title, project: "ducter", place: { kind: "repo", device: "MacBook", repoPath: "~/dev/ducter", branch: `ducter/${id}`, baseBranch: "main" }, harness, model, effort, brief: title } });
    ev({ role: "assistant", text: w("先读一下现在的版式和它的测试。", "Reading the current layout and its tests first.") });
    ev({ role: "tool", tool: { name: "Read", input: { file_path: "apps/web/src/composer.tsx" }, output: "export function ComposerBox(…)", ok: true } });
    ev({ role: "system", from: "runner", raw: { kind: "context", contextTokens: tokens, contextWindow: window } });
    return ev;
  };
  open("t_wl_work", w("网页任务输入框一行对齐", "Line up the web task composer row"), "antigravity", "gemini-3.8-pro-preview", "high", 124_000, 200_000);
  core.tasks.setState("t_wl_work", "working", "hot");
  const idle = open("t_wl_idle", w("自动化卡片只留一行事实", "Keep an Auto's card to one line of facts"), "codex", "gpt-6.2-sol", "medium", 92_000, 272_000);
  idle({ role: "assistant", text: w("改好了，测试都过了。", "Done; the tests pass.") });
  core.tasks.setState("t_wl_idle", "done", "cold");
  await tick();
}

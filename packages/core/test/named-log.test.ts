// D1197: the whole way: what the Log keeps, and so every client and chat app shows, has the title.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore } from "../src/index.ts";

let end = () => {};
afterEach(() => end());
test("a message, a report and a question that name a task by its id are kept with its title; its brief isn't touched", () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-named-"));
  const core = startCore({ dataDir: dir, port: 0, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [], kind: async () => "laptop" } });
  end = () => (core.stop(), rmSync(dir, { recursive: true, force: true }));
  const open = (taskId: string, title: string, brief: string) => core.log.append({ persona: "default", stream: `task:${taskId}`, origin: "partner", kind: "task_open", body: { taskId, title, brief, place: { kind: "none" }, harness: "codex" } as never });
  open("calm-otter-lamp", "修登录页", "b");
  open("b2jgsyau", "写更新说明", "after calm-otter-lamp");
  core.log.append({ persona: "default", stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "calm-otter-lamp 好了。" } });
  core.log.append({ persona: "default", stream: "task:b2jgsyau", origin: "task", kind: "report", body: { taskId: "b2jgsyau", state: "progress", summary: "请转给 calm-otter-lamp。", questions: [], evidence: [] } });
  const all = core.log.read({ fromSeq: 0, limit: 500 });
  const body = (k: string) => all.filter((e) => e.kind === k).at(-1)!.body as Record<string, unknown>;
  expect(body("ai_msg").text).toBe("「修登录页」好了。");
  expect(body("report")).toMatchObject({ taskId: "b2jgsyau", summary: "请转给「修登录页」。" });
  expect(body("task_open").brief).toBe("after calm-otter-lamp");
});

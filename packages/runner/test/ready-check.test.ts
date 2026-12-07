// D-PENDING-READY (design/auto-ready.md): an Auto's Ready check opens so it changes nothing outside
// its scratch folder: Codex's workspace sandbox (confineWrites, network on) and, for Claude Code,
// no file-writing tools (its shell stays, to try each need). A plain task keeps every tool.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRunner, registerTaskTools } from "../src/index.ts";
import { READY_CHECK_DENY } from "../src/runner.ts";
import { createFakeCore, type FakeCore } from "./fake-core.ts";

let dir = "";
let core: FakeCore;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-ready-check-"));
  core = createFakeCore(join(dir, "main"));
  registerTaskTools(core);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function port(specs: any[]) {
  return {
    async start(spec: any) {
      specs.push(spec);
      return { id: `s${specs.length}`, canSteer: false, busy: () => false, send: async () => {}, interrupt: async () => {}, close: async () => {}, events: () => ({ [Symbol.asyncIterator]: () => ({ next: () => new Promise<any>(() => {}) }) }) };
    },
  } as any;
}

test("a Ready check opens confined and, on Claude Code, without its write tools; the flag is kept on the task", async () => {
  const specs: any[] = [];
  const ids = ["tskready1", "tskready2", "tskready3"];
  const runner = createRunner(core, { harness: port(specs), newId: () => ids.shift()! });
  const a = await runner.openTask({ persona: "p1", title: "Is it ready", brief: "check", harness: "claude-code", readyCheck: true });
  await runner.whenStarted(a.taskId);
  expect(specs[0].confineWrites).toBe(true);
  for (const t of READY_CHECK_DENY["claude-code"]) expect(specs[0].disallowedTools).toContain(t);
  expect(specs[0].disallowedTools ?? []).not.toContain("Bash");
  const open = core.log.read({ stream: `task:${a.taskId}`, kinds: ["task_open"], limit: 5 })[0]!.body as { readyCheck?: true };
  expect(open.readyCheck).toBe(true);

  const b = await runner.openTask({ persona: "p1", title: "Is it ready", brief: "check", harness: "codex", readyCheck: true });
  await runner.whenStarted(b.taskId);
  expect(specs[1].confineWrites).toBe(true);
  expect(specs[1].disallowedTools ?? []).toEqual([]);

  const c = await runner.openTask({ persona: "p1", title: "Plain", brief: "work", harness: "claude-code" });
  await runner.whenStarted(c.taskId);
  expect(specs[2].confineWrites).toBeUndefined();
  expect(specs[2].disallowedTools ?? []).not.toContain("Write");
  await runner.dispose();
});

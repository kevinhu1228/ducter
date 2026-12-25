// research/304's run edges, through the real runner with a fake harness and a fake core:
//   - D939 (row 16): work for an Auto never runs in the person's own copy of a repository: a repo
//     place becomes the task's scratch folder and the brief's first line says what to clone there;
//   - D944 (row 10): every task's brief says Ducter's own folder is not its to read or change, and
//     a Claude Code task's file tools are denied Ducter's private files (rules checked here, not
//     against a live Claude Code).
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HarnessEvent, HarnessPort, HarnessSession, SessionSpec } from "@ducter/protocol/src/internal.ts";
import { createRunner, registerTaskTools } from "../src/index.ts";
import { autoFreshClone } from "../src/places.ts";
import { DUCTER_PRIVATE, ducterDenyRules } from "../src/ducter-boundary.ts";
import { ducterDirLine } from "../src/brief.ts";
import { createFakeCore, type FakeCore } from "./fake-core.ts";

class IdleSession implements HarnessSession {
  canSteer = false;
  private done = false;
  private wake?: () => void;
  constructor(readonly id: string) {}
  busy() {
    return false;
  }
  async send() {}
  async interrupt() {}
  async close() {
    this.done = true;
    this.wake?.();
  }
  events(): AsyncIterable<HarnessEvent> {
    const self = this;
    return {
      async *[Symbol.asyncIterator]() {
        while (!self.done) await new Promise<void>((r) => (self.wake = r));
      },
    };
  }
}

let dir: string;
let core: FakeCore;
let specs: SessionSpec[];
const port = (): HarnessPort => ({
  async start(spec: SessionSpec) {
    specs.push(spec);
    return new IdleSession(`s${specs.length}`);
  },
  async available() {
    return [];
  },
});
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-run-edges-"));
  core = createFakeCore(join(dir, "data"));
  registerTaskTools(core);
  specs = [];
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("D939 (row 16): an Auto's task never gets the person's own copy: a fresh clone in its scratch folder, said first in its brief", async () => {
  const runner = createRunner(core, { harness: port(), newId: () => "tskauto1" });
  const mine = join(dir, "dev", "nowledge-mem"); // the person's own copy (no folder needed: the address is given)
  const card = await runner.openTask({ persona: "p1", title: "发个 rc", brief: "按 mem-release 发 rc", harness: "codex", place: { kind: "repo", device: "local", repoPath: mine, clone: "nowledge-co/mem" }, forAuto: "h_rel", unattended: true, untrusted: { from: ["chat"] } });
  expect(card.place).toEqual({ kind: "none" });
  await runner.whenStarted(card.taskId);
  const brief = specs[0]!.appendSystemPrompt!;
  expect(brief).toContain(`This is an Auto's work, so its repository work happens in a fresh clone, never in the person's own copy: make \`git clone https://github.com/nowledge-co/mem.git\` inside your working folder and work, commit and push only there. Never work in, commit to or push from ${mine}.\n\n按 mem-release 发 rc`);
  expect(specs[0]!.cwd).toBe(join(dir, "data", "scratch", "tskauto1"));
});

test("D939 (row 16): a task that isn't an Auto's keeps its repository place", async () => {
  const p = await autoFreshClone({ kind: "folder", device: "local", path: "/x" } as never);
  expect(p.place).toEqual({ kind: "folder", device: "local", path: "/x" });
  // A worker's copy stays on that worker, and a token in a clone address never reaches the brief.
  const w = await autoFreshClone({ kind: "repo", device: "hel", repoPath: "~/dev/mem", clone: "https://x-access-token:fake-0001@github.com/nowledge-co/mem.git" });
  expect(w.place).toEqual({ kind: "none", device: "hel" });
  expect(w.line).toContain("`git clone https://github.com/nowledge-co/mem.git`");
  expect(w.line).not.toContain("fake-0001");
  // No address known: the task reads the copy's origin itself (read only).
  const u = await autoFreshClone({ kind: "repo", device: "hel", repoPath: "~/dev/mem" });
  expect(u.line).toContain("`git -C ~/dev/mem remote get-url origin`");
});

test("D944 (row 10): every task's brief names Ducter's own folder as not its own; Claude Code's file tools are denied its private files", async () => {
  const ids = ["tskcc001", "tskcx001"];
  const runner = createRunner(core, { harness: port(), newId: () => ids.shift()! });
  const data = join(dir, "data");
  const cc = await runner.openTask({ persona: "p1", title: "t", brief: "b", harness: "claude-code" });
  await runner.whenStarted(cc.taskId);
  const cx = await runner.openTask({ persona: "p1", title: "t", brief: "b", harness: "codex" });
  await runner.whenStarted(cx.taskId);
  for (const s of specs) expect(s.appendSystemPrompt).toContain(ducterDirLine(data));
  expect(ducterDirLine(data)).toBe(`- Ducter's own folder (${data}) is Ducter's data, not yours: never read or change it (its databases, settings, logs and keys included), except your own folders named above and a file Ducter hands you by its path. Use Ducter's tools for what you need of it: log_search and log_read for what was said and sent.`);
  const deny = specs[0]!.disallowedTools ?? [];
  expect(deny).toContain(`Read(/${data}/*.db)`);
  expect(deny).toContain(`Edit(/${data}/*.env)`);
  expect(deny.filter((r) => r.startsWith("Read(")).length).toBe(DUCTER_PRIVATE.length);
  // Never the task's own folders: its scratch, evidence, worktrees, pictures and key file.
  for (const own of ["scratch", "evidence", "worktrees", "media", "task-keys"]) expect(deny.some((r) => r.includes(`/${own}`))).toBe(false);
  // Codex holds no per-path read deny: its brief line only.
  expect((specs[1]!.disallowedTools ?? []).some((r) => r.startsWith("Read("))).toBe(false);
});

test("D944: deny rules only for a POSIX absolute data folder", () => {
  expect(ducterDenyRules(undefined)).toEqual([]);
  expect(ducterDenyRules("C:\\Users\\p\\.ducter")).toEqual([]);
  expect(ducterDenyRules("/home/p/.ducter/")[0]).toBe("Read(//home/p/.ducter/*.db)");
});

test("D1135: the goal code read for a task is on its record, and the task is told nothing of it", async () => {
  const seen: unknown[] = [];
  Object.assign(core, { goalFor: (id: string, input: { goalFrom?: unknown }) => (seen.push([id, input.goalFrom]), "g_abc") });
  const runner = createRunner(core, { harness: port(), newId: () => "tskgoal1" });
  const card = await runner.openTask({ persona: "p1", title: "t", brief: "b", harness: "codex", goalFrom: { turn: [7] } });
  await runner.whenStarted(card.taskId);
  expect(seen).toEqual([["tskgoal1", { turn: [7] }]]);
  expect(core.log.read({ stream: "task:tskgoal1", kinds: ["task_open"], limit: 5 }).map((e) => (e.body as { goal?: string }).goal)).toEqual(["g_abc"]);
  expect(JSON.stringify(specs[0])).not.toContain("g_abc");
  expect(JSON.stringify(card)).not.toContain("g_abc");
});

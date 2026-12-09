// D939 (A): an Auto's file may name the pushes its own tasks make by themselves (`ducter: push`).
// The runner hands a marked Auto task its applied list (DUCTER_PUSH_ALLOW); the pre-push hook lets
// exactly those refs through and refuses everything else as before. The hook is run here with
// /bin/sh against crafted stdin, arguments and environment in a temp folder: nothing is pushed.
import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRunner, registerTaskTools } from "../src/index.ts";
import { ensureGate } from "../src/push-gate.ts";
import { createFakeCore, type FakeCore } from "./fake-core.ts";

const root = mkdtempSync(join(tmpdir(), "ducter-push-allow-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

// ---------- the runner's env ----------

let dir = "";
let core: FakeCore;
beforeEach(() => {
  dir = mkdtempSync(join(root, "runner-"));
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

const ALLOW = ["nowledge-co/mem refs/heads/release/*", "nowledge-co/mem refs/tags/v*-rc*"];

test("DUCTER_PUSH_ALLOW is set only for a marked task whose Auto names pushes", async () => {
  const specs: any[] = [];
  const ids = ["tskauto1", "tskauto2", "tskplain", "tsknone1"];
  // The Auto's own tasks are tskauto1 (marked) and tskauto2 (not marked); tsknone1 is another Auto's with no list.
  (core as any).pushAllowFor = (taskId: string) => (taskId === "tskauto1" || taskId === "tskauto2" ? [...ALLOW] : taskId === "tsknone1" ? [] : undefined);
  const runner = createRunner(core, { harness: port(specs), newId: () => ids.shift()! });
  const chat = { from: ["chat" as const] };
  const a = await runner.openTask({ persona: "p1", title: "Mem rc", brief: "cut an rc", harness: "codex", untrusted: chat });
  await runner.whenStarted(a.taskId);
  expect(specs[0].env.DUCTER_UNTRUSTED).toBe("chat");
  expect(specs[0].env.DUCTER_PUSH_ALLOW).toBe(ALLOW.join("\n"));
  // Its brief says the exception, with the refs; a marked task without a list doesn't.
  expect(JSON.stringify(specs[0])).toContain("One exception: the Auto this task works for names pushes it may make by itself");
  expect(JSON.stringify(specs[0])).toContain("`nowledge-co/mem refs/tags/v*-rc*`");

  // Not marked: not gated at all, so nothing to allow.
  const b = await runner.openTask({ persona: "p1", title: "Mem rc", brief: "cut an rc", harness: "codex" });
  await runner.whenStarted(b.taskId);
  expect(specs[1].env?.DUCTER_UNTRUSTED).toBeUndefined();
  expect(specs[1].env?.DUCTER_PUSH_ALLOW).toBeUndefined();

  // Marked, but no Auto's list: refused as before.
  const c = await runner.openTask({ persona: "p1", title: "From a mail", brief: "fix", harness: "codex", untrusted: { from: ["account"] } });
  await runner.whenStarted(c.taskId);
  expect(specs[2].env.DUCTER_UNTRUSTED).toBe("account");
  expect(specs[2].env.DUCTER_PUSH_ALLOW).toBeUndefined();
  expect(JSON.stringify(specs[2])).toContain("Started from untrusted content");
  expect(JSON.stringify(specs[2])).not.toContain("One exception");

  // Marked, an Auto with an empty list: nothing set.
  const d = await runner.openTask({ persona: "p1", title: "Other Auto", brief: "x", harness: "codex", untrusted: chat });
  await runner.whenStarted(d.taskId);
  expect(specs[3].env.DUCTER_PUSH_ALLOW).toBeUndefined();
  await runner.dispose();
});

// ---------- the hook itself ----------

const gate = ensureGate(join(root, "data"));
const hook = join(gate.hooks, "pre-push");
// The chain passes to the repository's own hook; outside a repository there is none, so it exits 0.
// A stand-in records that the chain ran and what it read on stdin.
const chainLog = join(root, "chain.log");
writeFileSync(join(gate.hooks, "_chain"), `#!/bin/sh\necho "chain $*" > "${chainLog}"\ncat >> "${chainLog}"\nexit 0\n`);
chmodSync(join(gate.hooks, "_chain"), 0o755);
const cwd = mkdtempSync(join(root, "cwd-"));

const SHA = "1".repeat(40);
const OLD = "2".repeat(40);
const ZERO = "0".repeat(40);
const URL = "git@github.com:nowledge-co/mem.git";

function pre(lines: string[], o: { url?: string; allow?: string } = {}) {
  rmSync(chainLog, { force: true });
  const env: Record<string, string> = { PATH: "/usr/bin:/bin", DUCTER_UNTRUSTED: "chat" };
  if (o.allow !== "") env.DUCTER_PUSH_ALLOW = o.allow ?? ALLOW.join("\n");
  const p = Bun.spawnSync(["/bin/sh", hook, "origin", o.url ?? URL], { cwd, env, stdin: new TextEncoder().encode(lines.map((l) => `${l}\n`).join("")), stdout: "pipe", stderr: "pipe" });
  let chain = "";
  try {
    chain = readFileSync(chainLog, "utf8");
  } catch {}
  return { code: p.exitCode, err: p.stderr.toString(), chain };
}

const line = (ref: string, local = SHA, remote = ZERO) => `refs/heads/x ${local} ${ref} ${remote}`;

test("an allowed branch goes through, and the repository's own hook still runs with the same input", () => {
  const r = pre([line("refs/heads/release/0.7", SHA, OLD)]);
  expect(r.code).toBe(0);
  expect(r.chain).toContain(`chain pre-push origin ${URL}`);
  expect(r.chain).toContain(`refs/heads/release/0.7 ${OLD}`);
});

test("an allowed new tag goes through, on each GitHub URL form and in any case", () => {
  for (const url of [URL, "https://github.com/nowledge-co/mem.git", "https://github.com/Nowledge-Co/Mem", "ssh://git@github.com/nowledge-co/mem.git"]) {
    const r = pre([`refs/tags/v0.7.0-rc1 ${SHA} refs/tags/v0.7.0-rc1 ${ZERO}`], { url });
    expect({ url, code: r.code, err: r.err }).toEqual({ url, code: 0, err: "" });
  }
});

test("a tag that already exists on the remote is never rewritten", () => {
  const r = pre([`refs/tags/v0.7.0-rc1 ${SHA} refs/tags/v0.7.0-rc1 ${OLD}`]);
  expect(r.code).toBe(1);
  expect(r.err).toContain("refs/tags/v0.7.0-rc1");
  expect(r.err).toContain("rewrite a tag");
  expect(r.err).toContain("step branch_push");
  expect(r.chain).toBe("");
});

test("a deletion is refused, even of an allowed ref", () => {
  const r = pre([`(delete) ${ZERO} refs/heads/release/0.7 ${OLD}`]);
  expect(r.code).toBe(1);
  expect(r.err).toContain("refs/heads/release/0.7");
  expect(r.err).toContain("delete");
});

test("another repository is refused", () => {
  const r = pre([line("refs/heads/release/0.7")], { url: "git@github.com:nowledge-co/other.git" });
  expect(r.code).toBe(1);
  expect(r.err).toContain("refs/heads/release/0.7 on nowledge-co/other isn't among the pushes this Auto's file allows");
});

test("a ref no entry matches is refused, and one bad ref refuses the whole push", () => {
  const r = pre([line("refs/heads/release/0.7"), line("refs/heads/main", SHA, OLD)]);
  expect(r.code).toBe(1);
  expect(r.err).toContain("refs/heads/main on nowledge-co/mem isn't among");
  expect(r.chain).toBe("");
  expect(pre([line("refs/heads/feature/x")]).code).toBe(1);
  expect(pre([line("refs/tags/v0.7.0")]).code).toBe(1);
});

test("* never crosses a /: release/a/b is refused against release/*", () => {
  const r = pre([line("refs/heads/release/a/b")]);
  expect(r.code).toBe(1);
  expect(r.err).toContain("refs/heads/release/a/b");
});

test("with no list the push is refused exactly as before", () => {
  const r = pre([line("refs/heads/release/0.7")], { allow: "" });
  expect(r.code).toBe(1);
  expect(r.err).toContain("doesn't push by itself");
  expect(r.err).not.toContain("isn't among");
});

test("a remote that isn't GitHub, or can't be read, is refused", () => {
  for (const url of ["git@gitlab.com:nowledge-co/mem.git", "https://example.com/nowledge-co/mem.git", "/tmp/mem.git", "https://github.com/nowledge-co/mem/extra", "https://token@github.com/nowledge-co/mem.git", ""]) {
    const r = pre([line("refs/heads/release/0.7")], { url });
    expect({ url, code: r.code }).toEqual({ url, code: 1 });
    expect(r.err).toContain("isn't a GitHub repository");
  }
});

// A list set by hand in the shell (not from the Auto's file) still can't reach main or a bare `*`.
test("the hook holds the file's bans even for a list set by hand", () => {
  const cases: [string, string][] = [
    ["nowledge-co/mem refs/heads/main", "refs/heads/main"],
    ["nowledge-co/mem refs/heads/ma*", "refs/heads/main"],
    ["nowledge-co/mem refs/heads/*", "refs/heads/x"],
    ["nowledge-co/mem refs/tags/*", "refs/tags/x"],
  ];
  for (const [allow, ref] of cases) expect(pre([line(ref)], { allow }).code).toBe(1);
  // An ordinary allowed one still goes.
  expect(pre([line("refs/heads/release/0.7")], { allow: "nowledge-co/mem refs/heads/release/*" }).code).toBe(0);
});

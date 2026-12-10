// D950: the pin line Ducter writes equals `neo-corp-gate print --ref <commit>` on the same commit,
// computed from the tree as GitHub lists it, and the gate's own `check` passes with the line
// `writeGatePin` wrote. `test/gate/neo-corp-gate` is the gate as the flow repository runs it (the copy
// D909 took out of design/flow-repo, unchanged). Scratch repositories and a scratch NEO_CORP_HOME only.
import { afterAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { chmodSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gateOwner, gatePinLine, gatePinsPath, pinsWith, writeGatePin, type GateTreeEntry } from "../src/gate-pin.ts";

const GATE = join(import.meta.dir, "gate", "neo-corp-gate");
const roots: string[] = [];
afterAll(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

const scratch = () => {
  const d = mkdtempSync(join(tmpdir(), "gate-pin-"));
  roots.push(d);
  return d;
};

const env = (home: string) => ({ ...process.env, HOME: home, NEO_CORP_HOME: join(home, "neo-corp"), GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" });

function git(repo: string, home: string, ...args: string[]): string {
  const r = spawnSync("git", args, { cwd: repo, env: env(home), encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
}

function repoWith(files: Record<string, string>, links: Record<string, string> = {}, exec: string[] = []) {
  const home = scratch();
  const repo = join(home, "repo");
  mkdirSync(repo);
  git(repo, home, "init", "-q", "-b", "main");
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, p)), { recursive: true });
    writeFileSync(join(repo, p), text);
  }
  for (const p of exec) chmodSync(join(repo, p), 0o755);
  for (const [p, to] of Object.entries(links)) {
    mkdirSync(dirname(join(repo, p)), { recursive: true });
    symlinkSync(to, join(repo, p));
  }
  git(repo, home, "add", "-A");
  git(repo, home, "commit", "-q", "-m", "one");
  return { home, repo, commit: git(repo, home, "rev-parse", "HEAD").trim() };
}

/** The tree as GitHub's recursive tree lists it (trees included), in a shuffled order. */
function treeOf(repo: string, home: string, commit: string): GateTreeEntry[] {
  const out = git(repo, home, "-c", "core.quotepath=off", "ls-tree", "-r", "-t", "-z", "--full-tree", commit);
  const es = out
    .split("\0")
    .filter(Boolean)
    .map((l) => {
      const tab = l.indexOf("\t");
      const [mode, type, sha] = l.slice(0, tab).split(" ") as [string, GateTreeEntry["type"], string];
      return { mode, type, sha, path: l.slice(tab + 1) };
    });
  return es.map((e, i) => ({ e, k: (i * 7919) % 101 })).sort((a, b) => a.k - b.k).map((x) => x.e);
}

function gate(repo: string, home: string, ...args: string[]) {
  const r = spawnSync("sh", [GATE, ...args], { cwd: repo, env: env(home), encoding: "utf8" });
  return { code: r.status, out: r.stdout.trim(), err: r.stderr.trim() };
}

const MEM_RELEASE = `---
auto: 1
title: Mem release
owner: wey-gu
task: each-item
runs-on: wey-gu
inbox: mem-release
max-per-day: 5
policy: release/policy.md
# flow/release in the Space dev team
records: mem:e4565ef2-36f9-4548-9be3-407ee1b02699
tells-you: when a release waits on a review
never:
  - publish, promote, deploy or tag a GA without a second OK
accounts: [github, mem, agy]
ducter:
  agent: codex
  computer: Macbook Pro M3
# Tier 2: gated. Start each item only through \`neo-corp-gate run auto/mem-release.md -- <agent>\`.
---

Only wey-gu's yes makes this do more.
`;

const FILES: Record<string, string> = {
  "auto/mem-release.md": MEM_RELEASE,
  "auto/access-requests.md": "---\nauto: 1\nowner: \"wey-gu\"\nwhen:\n  every: 1h\n  check: ./auto/checks/new.sh # only new ones\n---\nHi\n",
  "auto/checks/new.sh": "#!/bin/sh\necho new\n",
  "auto/tables/releases.md": "| v |\n",
  "release/policy.md": "# policy\n",
  "release/other.md": "not read\n",
  "CLAUDE.md": "be kind\n",
  "Docs/AGENTS.md": "nested, upper-case folder\n",
  "pkg/sub/Claude.MD": "any case\n",
  ".claude/settings.json": "{}\n",
  ".github/copilot-instructions.md": "x\n",
  ".github/workflows/ci.yml": "not read\n",
  "a-b": "ordering\n",
  "a/b": "ordering\n",
  "a.txt": "ordering\n",
  "auto-notes/x.md": "not the auto folder\n",
  "src/index.ts": "export {};\n",
  "名前/AGENTS.md": "a non-ASCII folder\n",
};

test("the line equals the gate's own print, for a one-file Auto with a policy, a check and instructions everywhere", () => {
  const { home, repo, commit } = repoWith(FILES, {}, ["auto/checks/new.sh"]);
  const tree = treeOf(repo, home, commit);
  for (const auto of ["auto/mem-release.md", "auto/access-requests.md"]) {
    const want = gate(repo, home, "print", "--ref", commit, auto);
    expect(want.code).toBe(0);
    const got = gatePinLine({ auto, commit, text: FILES[auto]!, tree });
    expect(got).toEqual({ ok: true, auto, owner: "wey-gu", line: want.out });
  }
});

test("a pin Ducter wrote passes the gate's own check; a later change to what agents read fails it", () => {
  const { home, repo, commit } = repoWith(FILES, {}, ["auto/checks/new.sh"]);
  const got = gatePinLine({ auto: "auto/mem-release.md", commit, text: MEM_RELEASE, tree: treeOf(repo, home, commit) });
  if (!got.ok) throw new Error(got.why);
  expect(gate(repo, home, "check", "auto/mem-release.md").err).toContain("no pin");
  const w = writeGatePin(got.line, { env: { NEO_CORP_HOME: join(home, "neo-corp") } });
  expect(w.ok).toBe(true);
  const ok = gate(repo, home, "check", "auto/mem-release.md");
  expect(ok.err).toBe("");
  expect(ok.code).toBe(0);
  writeFileSync(join(repo, "CLAUDE.md"), "be quick\n");
  git(repo, home, "commit", "-qam", "two");
  expect(gate(repo, home, "check", "auto/mem-release.md").err).toContain("changed since the owner's yes: CLAUDE.md");
});

test("where the gate refuses, no line: a symlink in what agents read, a missing policy, a folder Auto, no owner", () => {
  const linked = repoWith({ "auto/x.md": "---\nowner: a\n---\n" }, { ".claude/link": "/etc/hosts" });
  expect(gate(linked.repo, linked.home, "print", "auto/x.md").code).not.toBe(0);
  const l = gatePinLine({ auto: "auto/x.md", commit: linked.commit, text: "---\nowner: a\n---\n", tree: treeOf(linked.repo, linked.home, linked.commit) });
  expect(l).toMatchObject({ ok: false, owner: "a" });

  const noPolicy = repoWith({ "auto/x.md": "---\nowner: a\npolicy: gone.md\n---\n" });
  expect(gate(noPolicy.repo, noPolicy.home, "print", "auto/x.md").code).not.toBe(0);
  expect(gatePinLine({ auto: "auto/x.md", commit: noPolicy.commit, text: "---\nowner: a\npolicy: gone.md\n---\n", tree: treeOf(noPolicy.repo, noPolicy.home, noPolicy.commit) }).ok).toBe(false);

  const twice = "---\nowner: a\nOwner: b\n---\n";
  expect(gatePinLine({ auto: "auto/x.md", commit: noPolicy.commit, text: twice, tree: [{ path: "auto/x.md", mode: "100644", type: "blob", sha: "0".repeat(40) }] }).ok).toBe(false);
  expect(gatePinLine({ auto: "auto/x/AUTO.md", commit: noPolicy.commit, text: "---\nowner: a\n---\n", tree: [] }).ok).toBe(false);
  expect(gatePinLine({ auto: "auto/x.md", commit: noPolicy.commit, text: "---\ntitle: t\n---\n", tree: [{ path: "auto/x.md", mode: "100644", type: "blob", sha: "0".repeat(40) }] })).toEqual({ ok: false, why: "auto/x.md has no owner" });
  expect(gateOwner(MEM_RELEASE)).toBe("wey-gu");
  expect(gateOwner("no front matter")).toBeUndefined();
});

test("the pins file: the same Auto's older line goes, every other line stays; the folder 700 and the file 600", () => {
  expect(pinsWith("", "auto/a.md owner=x commit=1 surface=2")).toBe("auto/a.md owner=x commit=1 surface=2\n");
  expect(pinsWith("# mine\nauto/a.md owner=x commit=0 surface=0\n  auto/b.md owner=y commit=3 surface=4\n\nauto/a.md.bak keep\nauto/a.md owner=x commit=9 surface=9", "auto/a.md owner=x commit=1 surface=2")).toBe(
    "# mine\n  auto/b.md owner=y commit=3 surface=4\n\nauto/a.md.bak keep\nauto/a.md owner=x commit=1 surface=2\n",
  );
  const home = scratch();
  const line = `auto/a.md owner=wey-gu commit=${"a".repeat(40)} surface=${"b".repeat(40)}`;
  expect(gatePinsPath({ env: {}, home })).toBe(join(home, ".config", "neo-corp", "pins"));
  const pins = join(home, ".config", "neo-corp", "pins");
  mkdirSync(dirname(pins), { recursive: true });
  writeFileSync(pins, "auto/other.md owner=z commit=1 surface=1\n", { mode: 0o644 });
  expect(writeGatePin(line, { env: {}, home })).toEqual({ ok: true, path: pins });
  expect(readFileSync(pins, "utf8")).toBe(`auto/other.md owner=z commit=1 surface=1\n${line}\n`);
  expect(statSync(pins).mode & 0o777).toBe(0o600);
  expect(statSync(dirname(pins)).mode & 0o777).toBe(0o700);
  // Anything else is refused before the disk is touched.
  for (const bad of ["auto/a.md owner=x", `auto/a.md owner=x commit=${"a".repeat(40)} surface=${"b".repeat(40)}\nauto/b.md owner=evil`, `../x owner=a commit=${"a".repeat(40)} surface=${"b".repeat(40)}`, 42]) {
    expect(writeGatePin(bad, { env: {}, home }).ok).toBe(false);
  }
  const linkHome = scratch();
  mkdirSync(join(linkHome, "nc"));
  symlinkSync(join(linkHome, "elsewhere"), join(linkHome, "nc", "pins"));
  expect(writeGatePin(line, { env: { NEO_CORP_HOME: join(linkHome, "nc") } }).ok).toBe(false);
  expect(lstatSync(join(linkHome, "nc", "pins")).isSymbolicLink()).toBe(true);
});

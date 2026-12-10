// D950: one yes, not two. The owner's yes to an Auto file in Ducter (the Start, a Go on a change
// that does more, a change that applies by itself) is written as the file's neo-corp-gate pin line
// on the computer the Auto runs on; the card's after-line says so. A fake GitHub and a fake writer:
// no real pins file is ever touched.
import { afterEach, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, KeepBody, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { gatePinLine, type GateTreeEntry } from "@ducter/protocol/src/gate-pin.ts";
import { FakeClock } from "../src/clock.ts";
import { startCore } from "../src/core.ts";
import { createAutoGit } from "../src/auto-git.ts";
import { ghSpecReader } from "../src/keep-specs.ts";
import { fakeGitHubWorld } from "./fixtures/fake-github.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const REPO = "acme/flow";
const PATH = "auto/mem-release.md";
const START = Date.parse("2026-12-09T09:00:00Z");
const RECORDED = "Your yes is recorded for the gate.";

const FILE = (owner: string, cap = 5, computer = "") => `---
auto: 1
title: Mem release
owner: ${owner}
task: each-item
runs-on: wey-gu
inbox: mem-release
max-per-day: ${cap}
policy: release/policy.md
records: mem:e4565ef2-36f9-4548-9be3-407ee1b02699
never:
  - publish a GA without a second OK
ducter:
  agent: codex${computer ? `\n  computer: ${computer}` : ""}
# Tier 2: gated. Start each item only through \`neo-corp-gate run auto/mem-release.md -- <agent>\`.
---

Only ${owner}'s yes makes this do more.

Each request mailed to this inbox is one release. Reply with the plan release/policy.md describes.
`;

function boot(dir: string, github: ReturnType<typeof fakeGitHubWorld>, clock: FakeClock, pinWrite: (line: string) => { ok: true } | { ok: false; error: string }) {
  writeFileSync(join(dir, "device-name"), "hel");
  const specGit = createAutoGit({ gh: github.gh, clock });
  const core = startCore({
    dataDir: dir,
    port: 0,
    batchMs: 5,
    clock,
    keeps: { endAsk: async () => ({ none: true }), specRead: ghSpecReader(github.gh), specGit, specEveryMs: 3_600_000, pinWrite },
    deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "codex", installed: true, loggedIn: true }], kind: async () => "laptop" },
  });
  core.setPartner({ onTrigger: () => {} });
  let n = 0;
  core.setRunner({
    harness: { start: async () => ({}) as never, available: async () => [] },
    async openTask(input: Parameters<Runner["openTask"]>[0]): Promise<TaskCard> {
      const taskId = `run${++n}`;
      core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: "", place: { kind: "none", device: "local" }, harness: input.harness ?? "codex", brief: input.brief } });
      core.tasks.setState(taskId, "working", "hot");
      return core.tasks.get(taskId)!;
    },
    send: async () => ({ delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
  } as unknown as Runner);
  return core;
}

type C = ReturnType<typeof boot>;
const flush = async (n = 40) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r));
};
const decisions = (core: C) => core.log.read({ stream: "channel", kinds: ["decision"], limit: 500 }).map((e) => e.body as Bodies["decision"]);
const answer = (core: C, decisionId: string, option: "go" | "hold") => core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option, by: "user" } } as never);
const fileNotes = (core: C, id: string) => core.log.read({ stream: `keep:${id}`, kinds: ["keep_edit"], limit: 500 }).map((e) => (e.body as { file?: { note?: string } }).file?.note).filter((x): x is string => !!x);

/** The pin `neo-corp-gate print --ref <commit>` gives for the fake repository at that commit. */
async function expected(github: ReturnType<typeof fakeGitHubWorld>, commit: string, text: string) {
  const r = await github.gh(["api", `repos/${REPO}/git/trees/${commit}?recursive=1`]);
  const tree = (JSON.parse(r.output) as { e: [string, string, GateTreeEntry["type"], string][] }).e.map(([path, mode, type, sha]) => ({ path, mode, type, sha }));
  const p = gatePinLine({ auto: PATH, commit, text, tree });
  if (!p.ok) throw new Error(p.why);
  return p.line;
}

async function started(owner = "wey-gu", o: { fail?: string; computer?: string } = {}) {
  const t = tempDir();
  stops.push(t.cleanup);
  const clock = new FakeClock(START);
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  const pins: string[] = [];
  const core = boot(t.dir, github, clock, (line) => (o.fail ? { ok: false, error: o.fail } : (pins.push(line), { ok: true })));
  stops.push(() => core.stop());
  core.standing.tap("auto_write", [REPO], new Date(START).toISOString(), "Allow", { quiet: true });
  github.write("release/policy.md", "# How a release goes\n", "wey-gu");
  github.write("CLAUDE.md", "Be careful.\n", "wey-gu");
  github.write("src/index.ts", "export {};\n", "wey-gu");
  const text = FILE(owner, 5, o.computer);
  const commit = github.write(PATH, text, "wey-gu");
  const r = await core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true });
  expect(r.ok).toBe(true);
  const start = decisions(core).find((d) => d.question.startsWith("Start"))!;
  answer(core, start.decisionId, "go");
  await flush();
  const k = core.keeps!.all().find((x) => x.title === "Mem release") as KeepBody;
  expect(k.spec).toMatchObject({ repo: REPO, path: PATH });
  return { core, github, k, pins, start, commit, text };
}

test("the Start is the owner's yes: the pin line, as the gate prints it, is written, and the card says so", async () => {
  const { github, pins, start, commit, text } = await started();
  expect(start.afterGo).toBe(RECORDED);
  expect(pins).toEqual([await expected(github, commit, text)]);
  expect(pins[0]).toStartWith(`auto/mem-release.md owner=wey-gu commit=${commit} surface=`);
});

test("a change that does more: no pin before the Go; the owner's Go writes the new commit's pin", async () => {
  const { core, github, k, pins } = await started();
  const text = FILE("wey-gu", 25);
  const commit = github.write(PATH, text, "wey-gu");
  expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
  expect(pins.length).toBe(1);
  const ask = decisions(core).filter((d) => d.keep?.id === k.keepId).at(-1)!;
  expect(ask.question).toContain("lets it do more");
  expect(ask.afterGo).toBe(RECORDED);
  answer(core, ask.decisionId, "go");
  await flush();
  expect(pins).toEqual([pins[0]!, await expected(github, commit, text)]);
});

test("Not now records nothing; a change that does less applies by itself and is pinned too", async () => {
  const { core, github, k, pins } = await started();
  github.write(PATH, FILE("wey-gu", 25), "wey-gu");
  expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
  answer(core, decisions(core).filter((d) => d.keep?.id === k.keepId).at(-1)!.decisionId, "hold");
  await flush();
  expect(pins.length).toBe(1);
  const text = FILE("wey-gu", 3);
  const commit = github.write(PATH, text, "wey-gu");
  expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("applied");
  expect(pins.at(-1)).toBe(await expected(github, commit, text));
});

test("a file whose owner isn't this Ducter's person: no pin and no word on the card", async () => {
  const { core, github, k, pins, start } = await started("alice");
  expect(start.afterGo).toBeUndefined();
  github.write(PATH, FILE("alice", 3), "wey-gu");
  await core.keepSpecs!.reconcile(k.keepId);
  expect(pins).toEqual([]);
  expect(fileNotes(core, k.keepId)).toEqual([]);
});

test("a pin that can't be written is one line among its rounds; a computer that isn't Ducter's too", async () => {
  const failed = await started("wey-gu", { fail: "EACCES: permission denied" });
  expect(failed.pins).toEqual([]);
  expect(fileNotes(failed.core, failed.k.keepId)).toEqual(["Your yes couldn't be recorded on hel, so the gate will stop it: EACCES: permission denied"]);
  const away = await started("wey-gu", { computer: "Macbook Pro M3" });
  expect(away.pins).toEqual([]);
  expect(fileNotes(away.core, away.k.keepId)).toEqual(["Your yes couldn't be recorded on Macbook Pro M3, so the gate will stop it: it isn't one of Ducter's computers"]);
});

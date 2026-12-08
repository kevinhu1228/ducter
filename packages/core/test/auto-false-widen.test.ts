// D-PENDING-FALSEWIDEN: a new file asks the keeper only for what it widens against the file this
// home applied last, field by field. The live case (2026-12-08, nowledge-co/flow 63775db): a commit
// that only deleted one YAML comment line in auto/access-requests.md was asked about as widening
// max-per-day and policy, because the running Auto (started by an older Ducter) never held either,
// and the look compared the new file with the running Auto instead of with the file it came from.
import { afterEach, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, KeepBody, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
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
const PATH = "auto/access-requests.md";
const START = Date.parse("2026-12-06T09:00:00Z");

/** nowledge-co/flow's auto/access-requests.md at 63775db's parent (frontmatter verbatim, the body's first lines). */
const BEFORE = `---
auto: 1
title: Access requests
owner: wey-gu
task: each-item
runs-on: wey-gu
inbox: access-requests
max-per-day: 20
policy: access/policy.md
# flow/access in the Space dev team
records: mem:c562374c-16b3-470a-9702-9ba27a223e12
tells-you: when a grant fails, and when a request can't be mapped to the allowlist
never:
  - remove, revoke or delete anything
  - give admin, owner, maintain or any role access/policy.md doesn't name
  - touch billing, or create, show or send a key, token or password
  - run a command that isn't in access/policy.md, or change its flags
accounts: [github, gcloud-iam, mem]
ducter:
  agent: codex
# Tier 2: gated. Start each item only through \`neo-corp-gate run auto/access-requests.md -- <agent>\`.
---

Only wey-gu's yes makes this do more.
Kept with the neo-corp-auto skill: read it before you run, schedule, copy or change this file.

Each request mailed to this inbox (from a bound channel or any agent) is one request. Add it to the table and reply on its conversation with a plan: each grant as one line and the exact command from access/policy.md you would run.
`;
/** 63775db: the one comment line inside the frontmatter deleted, nothing else. */
const AFTER = BEFORE.replace("# Tier 2: gated. Start each item only through `neo-corp-gate run auto/access-requests.md -- <agent>`.\n", "");

function boot(dir: string, github: ReturnType<typeof fakeGitHubWorld>, clock: FakeClock) {
  writeFileSync(join(dir, "device-name"), "hel");
  const specGit = createAutoGit({ gh: github.gh, clock });
  const core = startCore({
    dataDir: dir,
    port: 0,
    batchMs: 5,
    clock,
    keeps: { endAsk: async () => ({ none: true }), specRead: ghSpecReader(github.gh), specGit, specEveryMs: 3_600_000 },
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
const flush = async (n = 30) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r));
};
const decisions = (core: C) => core.log.read({ stream: "channel", kinds: ["decision"], limit: 500 }).map((e) => e.body as Bodies["decision"]);
const asksOf = (core: C, id: string) => decisions(core).filter((d) => d.keep?.id === id);
const answer = (core: C, decisionId: string, option: "go" | "hold") => core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option, by: "user" } } as never);

/**
 * Start Access requests from BEFORE (the person's Start), then leave it as hel's was: an older Ducter
 * started it without taking the file's cap or its policy (the running Auto: 10 a day, no policy),
 * while its binding names BEFORE's blob as applied.
 */
async function startedLikeHel() {
  const t = tempDir();
  stops.push(t.cleanup);
  const clock = new FakeClock(START);
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  const core = boot(t.dir, github, clock);
  stops.push(() => core.stop());
  core.standing.tap("auto_write", [REPO], new Date(START).toISOString(), "Allow", { quiet: true });
  github.write(PATH, BEFORE, "wey-gu");
  const r = await core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true });
  expect(r.ok).toBe(true);
  const start = decisions(core).find((d) => d.question.startsWith("Start"))!;
  answer(core, start.decisionId, "go");
  await flush();
  const k = core.keeps!.all().find((x) => x.title === "Access requests") as KeepBody;
  expect(k.spec).toMatchObject({ repo: REPO, path: PATH });
  const ch = await core.keeps!.change(k.keepId, { cap: 10 }, { by: "file" });
  expect(ch.ok).toBe(true);
  core.keeps!.bind(k.keepId, { ...core.keeps!.get(k.keepId)!.spec!, neo: { owner: "wey-gu", records: "mem:c562374c-16b3-470a-9702-9ba27a223e12" } });
  const now = core.keeps!.specOf(k.keepId);
  expect(now.ok && now.spec.aDay).toBe(10);
  expect(now.ok && now.spec.policy).toBeUndefined();
  return { core, github, k };
}

test("63775db: a commit that only deletes a frontmatter comment never asks, and what runs stays as it was", async () => {
  const { core, github, k } = await startedLikeHel();
  const asks = asksOf(core, k.keepId).length;
  const commit = github.write(PATH, AFTER, "wey-gu");
  const r = await core.keepSpecs!.reconcile(k.keepId);
  expect(r).not.toBe("asked");
  expect(asksOf(core, k.keepId).length).toBe(asks);
  const b = core.keeps!.get(k.keepId)!.spec!;
  expect(b.wait).toBeUndefined();
  expect(b.commit).toBe(commit);
  const now = core.keeps!.specOf(k.keepId);
  expect(now.ok && now.spec.aDay).toBe(10);
  expect(now.ok && now.spec.policy).toBeUndefined();
});

test("a real max-per-day increase asks, naming only max-per-day; its Go applies just that", async () => {
  const { core, github, k } = await startedLikeHel();
  github.write(PATH, AFTER.replace("max-per-day: 20", "max-per-day: 30"), "wey-gu");
  expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
  const ask = asksOf(core, k.keepId).at(-1)!;
  expect(ask.question).toContain("max-per-day");
  expect(ask.question).not.toContain("policy");
  answer(core, ask.decisionId, "go");
  await flush();
  const now = core.keeps!.specOf(k.keepId);
  expect(now.ok && now.spec.aDay).toBe(30);
  expect(now.ok && now.spec.policy).toBeUndefined();
});

test("a policy document added in the file asks for policy alone", async () => {
  const { core, github, k } = await startedLikeHel();
  github.write(PATH, AFTER.replace("policy: access/policy.md", "policy: [access/policy.md, access/more.md]"), "wey-gu");
  expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
  const ask = asksOf(core, k.keepId).at(-1)!;
  expect(ask.question).toContain("policy");
  expect(ask.question).not.toContain("max-per-day");
});

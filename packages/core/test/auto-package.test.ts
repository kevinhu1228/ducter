// D864 (design/neo-corp-package-migration.md §4 step 2): the keeper's home reads an Auto that is a
// folder, `auto/<name>/AUTO.md` with the team's `binding.md`, beside the one-file form. The running
// one-file Auto moves onto its folder by the keeper's own apply; anything wider waits for the
// keeper's Go; a change to the folder's other files (its tools, its policy, the people file) waits
// too; a change made in Ducter goes back into the file each field lives in; `inbox-from` feeds the
// channel binding. GitHub is the fake behind a fake `gh`; the clock a FakeClock. Never a real gh.
import { afterEach, describe, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, KeepBody, TaskCard } from "@ducter/protocol";
import { autoContext, parseAutoPackage } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { startCore } from "../src/core.ts";
import { createAutoGit } from "../src/auto-git.ts";
import { parseInboxFrom } from "../src/channel-bind.ts";
import { AUTO_PR_WINDOW_MS, ghSpecReader } from "../src/keep-specs.ts";
import { fakeGitHubWorld } from "./fixtures/fake-github.ts";
import { tempDir } from "./helpers.ts";
import { seedOld } from "./fixtures/keeps-old.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const REPO = "acme/autos";
const OLD = "auto/pr-babysitter.md";
const AUTO = "auto/pr-babysitter/AUTO.md";
const BINDING = "auto/pr-babysitter/binding.md";
const START = Date.parse("2026-12-06T09:00:00Z");

const autoText = (words = "Look after each pull request handed over until it can merge; never merge it yourself.") => `---
auto: 1
title: Nowledge Mem PR Babysitter
inbox: nowledge-mem-pr-babysitter
never:
  - merge a PR, or approve one in place of its reviewers
needs:
  repos: the repositories whose pull requests it looks after
---

Only the owner named in binding.md can make this do more.
To use it yourself: copy this folder to auto/<name>/ without its binding.md, then write your own binding.md as front matter: owner (your login), records (where records go, never inside this folder), each of \`needs\`. Nothing runs before your own yes.
Kept with the neo-corp-auto skill: read it before you run, schedule, install, copy or change this folder.

${words}
`;
const bindingText = (o: { repos?: string; extra?: string } = {}) => `---
owner: wey-gu
records: mem:c7921aad-2f2f-4879-9cee-875a33dc6d9d
people: /people.md
repos: [${o.repos ?? "nowledge-co/mem"}]
inbox-from: "slack #release (C0BQZJ7HU87)"
per-day: 10
${o.extra ?? ""}ducter: {agent: codex}
---
`;

function boot(dir: string, github: ReturnType<typeof fakeGitHubWorld>, clock: FakeClock) {
  writeFileSync(join(dir, "device-name"), "hel");
  const gh = github.gh;
  const core = startCore({ dataDir: dir, port: 0, batchMs: 5, clock, keeps: { endAsk: async () => ({ none: true }), specRead: ghSpecReader(gh), specGit: createAutoGit({ gh, clock }), specEveryMs: 3_600_000 }, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }], kind: async () => "laptop" } });
  core.setPartner({ onTrigger: () => {} });
  let n = 0;
  core.setRunner({
    harness: { start: async () => ({}) as never, available: async () => [] },
    async openTask(input: Parameters<Runner["openTask"]>[0]): Promise<TaskCard> {
      const taskId = `run${++n}`;
      core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: "", place: { kind: "none" }, harness: input.harness ?? "claude-code", brief: input.brief } });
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
const tick = async (n = 3) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 15));
};
const babysitter = (core: C) => core.keeps!.all().find((k) => k.from.kind === "helper" && k.life === "on") as KeepBody;
const decisions = (core: C) => core.log.read({ stream: "channel", kinds: ["decision"], limit: 500 }).map((e) => e.body as Bodies["decision"]);
const answer = (core: C, decisionId: string, option: "go" | "hold") => core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option, by: "user" } } as never);

/** hel runs the babysitter from its one file; then the folder lands and the file goes, as the flow migration does. */
async function migrated() {
  const t = tempDir();
  stops.push(t.cleanup);
  seedOld(t.dir);
  const clock = new FakeClock(START);
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  const core = boot(t.dir, github, clock);
  stops.push(() => core.stop());
  const k = babysitter(core);
  const ex = await core.keepSpecs!.exportText(k.keepId);
  if (!ex.ok) throw new Error(ex.error);
  github.write(OLD, ex.text);
  const plan = await core.keepSpecs!.plan(REPO, OLD);
  if (!plan.ok) throw new Error(plan.error);
  expect((await core.keepSpecs!.adopt(REPO, OLD, undefined, plan.plan.sha)).ok).toBe(true);
  github.write("people.md", "| login | slack_user_id |\n|---|---|\n| wey-gu | U0WEYGU01 |\n");
  github.write(AUTO, autoText());
  github.write(BINDING, bindingText());
  github.write("auto/pr-babysitter/tools/ledger.py", "print('ledger')\n");
  github.remove(OLD);
  // The ten-minute look: its file is gone, so it pauses.
  expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("paused");
  return { core, github, clock, k };
}

describe("an Auto that is a folder (D864)", () => {
  test("the keeper's apply moves the running Auto onto its folder; what the folder adds waits for the Go, then runs", async () => {
    const { core, github, k } = await migrated();
    const plan = await core.keepSpecs!.apply(REPO, {});
    if (!plan.ok) throw new Error(plan.error);
    const row = plan.result.rows.find((r) => r.path === AUTO)!;
    // Its old file is gone from this repository: binding the folder is the keeper's own apply, not a new Auto.
    expect(row).toMatchObject({ whose: "mine", act: "bind", keepId: k.keepId, keeper: "wey-gu" });
    expect(row.fields.map((f) => f.field)).toEqual(expect.arrayContaining(["said", "binding", "files"]));
    expect(row.fields.find((f) => f.field === "binding" && f.to?.startsWith("repos:"))).toMatchObject({ move: "widens", to: "repos: nowledge-co/mem" });
    expect(row.fields.find((f) => f.field === "files")).toMatchObject({ to: "tools/ledger.py, people.md" });
    expect(plan.result.rows.some((r) => r.path.startsWith("auto/tables"))).toBe(false);

    const done = await core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true });
    if (!done.ok) throw new Error(done.error);
    expect(done.result.done).toMatchObject({ bound: 1 });
    const b = core.keeps!.get(k.keepId)!.spec!;
    expect(b).toMatchObject({ path: AUTO, pausedBy: undefined });
    expect(core.keeps!.get(k.keepId)!.life).toBe("on");
    // The widening (the new words, the binding's values, the folder's files) is one ask, held by default.
    expect(b.wait).toBeDefined();
    const ask = decisions(core).find((d) => d.decisionId === b.wait!.decisionId)!;
    expect(ask.question).toContain("binding.md");
    answer(core, ask.decisionId, "go");
    await tick();
    const after = core.keeps!.get(k.keepId)!;
    expect(after.spec!.wait).toBeUndefined();
    expect(after.said).toContain("This team's values, from binding.md:");
    expect(after.said).toContain("- {repos}: nowledge-co/mem");
    expect(after.spec!.neo).toMatchObject({ owner: "wey-gu", records: "mem:c7921aad-2f2f-4879-9cee-875a33dc6d9d", package: { dir: "auto/pr-babysitter", people: "people.md" } });
    // Bound and applied: the next look finds nothing new.
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("same");
    expect(core.keepSpecs!.planFiles).toBeDefined();
  });

  test("a change to the folder's tools or to the people file waits for the keeper's Go; another Auto's folder doesn't touch it", async () => {
    const { core, github, k } = await migrated();
    await core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true });
    answer(core, core.keeps!.get(k.keepId)!.spec!.wait!.decisionId, "go");
    await tick();
    github.write("auto/other/AUTO.md", "---\nauto: 1\n---\n");
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("same");
    github.write("auto/pr-babysitter/tools/ledger.py", "print('ledger 2')\n");
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
    const wait = core.keeps!.get(k.keepId)!.spec!.wait!;
    expect(decisions(core).find((d) => d.decisionId === wait.decisionId)!.question).toContain("the folder's files");
    answer(core, wait.decisionId, "go");
    await tick();
    github.write("people.md", "| login | slack_user_id |\n|---|---|\n| wey-gu | U0WEYGU01 |\n| kai | U0KAIKAI01 |\n");
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
    // A binding that only narrows (a lower per-day) applies at once.
    answer(core, core.keeps!.get(k.keepId)!.spec!.wait!.decisionId, "go");
    await tick();
    github.write(BINDING, bindingText().replace("per-day: 10", "per-day: 4"));
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("applied");
    expect(core.helpers!.get("nowledge-mem-pr-babysitter")!.daily).toBe(4);
  });

  test("a change made in Ducter goes into binding.md, never into AUTO.md; the branch and the check are named by the folder", async () => {
    const { core, github, clock, k } = await migrated();
    await core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true });
    answer(core, core.keeps!.get(k.keepId)!.spec!.wait!.decisionId, "go");
    await tick();
    core.standing.tap("auto_write", [REPO], new Date(START).toISOString(), "Allow", { quiet: true });
    expect((await core.keeps!.change(k.keepId, { cap: 6 }, { by: "you" })).ok).toBe(true);
    const autoBefore = github.fileAt(AUTO)!;
    clock.advance(AUTO_PR_WINDOW_MS + 1);
    await tick();
    const pr = [...github.pulls.values()].at(-1)!;
    expect(pr.branch).toBe("auto/pr-babysitter");
    expect(github.fileAt(AUTO, pr.branch)).toBe(autoBefore);
    expect(github.fileAt(BINDING, pr.branch)).toBe(bindingText().replace("per-day: 10", "per-day: 6"));
    const contexts = [...github.statuses.values()].flat().map((s) => s.context);
    expect(contexts).toContain(autoContext("pr-babysitter"));
    expect(contexts).not.toContain("auto/AUTO");
    // The branch reads back as the same Auto with the new cap.
    const back = parseAutoPackage(AUTO, github.fileAt(AUTO, pr.branch)!, github.fileAt(BINDING, pr.branch)!);
    expect(back.ok && back.spec.aDay).toBe(6);
  });

  test("a folder without a binding is not installed here; one whose binding has no ducter: map isn't Ducter's", async () => {
    const { core, github } = await migrated();
    github.write("auto/expense-check/AUTO.md", autoText().replace("title: Nowledge Mem PR Babysitter", "title: Expense check").replace("inbox: nowledge-mem-pr-babysitter", "inbox: expenses"));
    github.write("auto/release/AUTO.md", autoText().replace("title: Nowledge Mem PR Babysitter", "title: Release").replace("inbox: nowledge-mem-pr-babysitter", "inbox: mem-release"));
    github.write("auto/release/binding.md", bindingText().replace("ducter: {agent: codex}\n", ""));
    const plan = await core.keepSpecs!.apply(REPO, {});
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.result.rows.find((r) => r.path === "auto/expense-check/AUTO.md")).toMatchObject({ act: "unreadable", error: { message: expect.stringContaining("not installed here") } });
    expect(plan.result.rows.find((r) => r.path === "auto/release/AUTO.md")).toMatchObject({ whose: "other", act: "other", runtime: "none" });
  });

  test("inbox-from feeds the channel binding in place of a channels.md row", () => {
    expect(parseInboxFrom("slack #release (C0BQZJ7HU87)", "mem-release")).toMatchObject({ channel: "#release", channelId: "C0BQZJ7HU87", inbox: "mem-release" });
    expect(parseInboxFrom("slack #claim", "expenses")).toMatchObject({ channel: "#claim", inbox: "expenses" });
    expect(parseInboxFrom("mail claims@example.com", "expenses")).toBeUndefined();
  });
});

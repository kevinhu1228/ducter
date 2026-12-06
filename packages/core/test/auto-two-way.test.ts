// D831 (design/auto-as-code.md): an Auto bound to a file in a repository, both ways. The
// keeper's own word in Ducter applies at once and goes out as one pull request two minutes later;
// a merged, closed or overtaken pull request settles as the design says; a deleted file pauses; a
// file naming another keeper is never run here; a write to GitHub needs the standing go for that
// repository; `auto apply` never applies anything that does more, whatever the client says it is.
// GitHub is a fake behind a fake `gh` (fixtures/fake-github.ts), the clock a FakeClock.
import { afterEach, describe, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, KeepBody, TaskCard } from "@ducter/protocol";
import { autoBranch, autoContext, parseKeepSpec } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { startCore } from "../src/core.ts";
import { codeownersCovers, createAutoGit } from "../src/auto-git.ts";
import { AUTO_PR_WINDOW_MS, ghSpecReader } from "../src/keep-specs.ts";
import type { CoreMcpHub } from "../src/mcp.ts";
import { fakeGitHubWorld } from "./fixtures/fake-github.ts";
import { tempDir } from "./helpers.ts";
import { seedOld } from "./fixtures/keeps-old.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const REPO = "acme/autos";
const PATH = "auto/pr-babysitter.md";
const BRANCH = "auto/pr-babysitter";
const CONTEXT = autoContext("pr-babysitter");
const START = Date.parse("2026-12-04T09:00:00Z");

/**
 * The fake's `/commits/<sha>/statuses` answer leaves out `description`; the home reads it (brief e:
 * another runtime's success check names itself, `ai-now x/y:`). Nothing else about the fake changes.
 */
function ghWithDescriptions(github: ReturnType<typeof fakeGitHubWorld>) {
  return async (args: string[], _outputMax?: number) => {
    const r = await github.gh(args);
    const path = args.find((a) => a.startsWith("repos/")) ?? "";
    const m = /^repos\/[^/]+\/[^/]+\/commits\/([0-9a-f]{40})\/statuses$/.exec(path);
    if (!m || !r.ok) return r;
    const list = (github.statuses.get(m[1]!) ?? []).map((s) => ({ context: s.context, state: s.state, creator: s.creator, at: s.at, description: s.description }));
    return { ...r, output: JSON.stringify(list) };
  };
}

function boot(dir: string, github: ReturnType<typeof fakeGitHubWorld>, clock: FakeClock) {
  // This home is "hel"; a bare `runs-on` names its person's one Ducter (`wey-gu`).
  writeFileSync(join(dir, "device-name"), "hel");
  const gh = ghWithDescriptions(github);
  const specGit = createAutoGit({ gh, clock });
  const core = startCore({ dataDir: dir, port: 0, batchMs: 5, clock, keeps: { endAsk: async () => ({ none: true }), specRead: ghSpecReader(gh), specGit, specEveryMs: 3_600_000 }, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }], kind: async () => "laptop" } });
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
const daily = (core: C) => core.helpers!.get("nowledge-mem-pr-babysitter")!.daily ?? 10;
const binding = (core: C, id: string) => core.keeps!.get(id)!.spec!;
const decisions = (core: C) => core.log.read({ stream: "channel", kinds: ["decision"], limit: 500 }).map((e) => e.body as Bodies["decision"] & { auto?: { kind: string; repo?: string } });
const asksOf = (core: C, id: string) => decisions(core).filter((d) => d.keep?.id === id);
const writesAsks = (core: C) => decisions(core).filter((d) => d.auto?.kind === "writes");
const fileLines = (core: C, id: string) => core.log.read({ stream: `keep:${id}`, kinds: ["keep_edit"], limit: 100 }).map((e) => e.body as Bodies["keep_edit"]);
const answer = (core: C, decisionId: string, option: "go" | "hold", by: Bodies["decision_resolved"]["by"] = "user") =>
  core.log.append({ stream: "channel", origin: by === "user" ? "user" : "system", kind: "decision_resolved", body: { decisionId, option, by } } as never);
/** A partner turn: `personSaid` is what the partner runner stamps on the turn (the person's own message woke it). */
const talk = async (core: C, args: Record<string, unknown>, personSaid: boolean) => {
  (core.mcp as CoreMcpHub).setTurnPersonSaid("", personSaid);
  try {
    return (await core.mcp.call({ role: "partner" }, "keep_change", args)) as { ok: boolean; tell?: string; pr?: number; file?: unknown; ruleLivesIn?: string; runsNow?: boolean; rulesFile?: string; carriedToFileBy?: string };
  } finally {
    (core.mcp as CoreMcpHub).setTurnPersonSaid("", false);
  }
};
const allowWrites = (core: C) => core.standing.tap("auto_write", [REPO], new Date(START).toISOString(), "Allow", { quiet: true });
const kinds = (github: ReturnType<typeof fakeGitHubWorld>, from = 0) =>
  github
    .writes()
    .slice(from)
    .map((c) => `${c[2]} ${c[3]!.replace(/^repos\/[^/]+\/[^/]+\//, "").replace(/\/[0-9a-f]{40}$/, "/<sha>")}`);
const ourStatuses = (github: ReturnType<typeof fakeGitHubWorld>, sha: string) => (github.statuses.get(sha) ?? []).filter((s) => s.context === CONTEXT);

/** A home booted over the old records, with no Auto bound to a file. */
async function fresh() {
  const t = tempDir();
  stops.push(t.cleanup);
  seedOld(t.dir);
  const clock = new FakeClock(START);
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  const core = boot(t.dir, github, clock);
  stops.push(() => core.stop());
  return { core, github, clock, k: babysitter(core) };
}

/** Boot hel, export the babysitter with this home as its keeper, commit it on main, adopt it. */
async function bound(o: { writes?: boolean; edit?: (text: string) => string } = {}) {
  const { core, github, clock, k } = await fresh();
  const ex = await core.keepSpecs!.exportText(k.keepId);
  if (!ex.ok) throw new Error(ex.error);
  expect(ex.text).toContain("runs-on: wey-gu");
  const text = o.edit ? o.edit(ex.text) : ex.text;
  const commit = github.write(PATH, text);
  if (o.writes) allowWrites(core);
  const plan = await core.keepSpecs!.plan(REPO, PATH);
  if (!plan.ok) throw new Error(plan.error);
  const r = await core.keepSpecs!.adopt(REPO, PATH, undefined, plan.plan.sha);
  expect(r.ok).toBe(true);
  return { core, github, clock, k, text, commit };
}

/** The window passes: the one pull request goes out. */
async function windowPasses(clock: FakeClock) {
  clock.advance(AUTO_PR_WINDOW_MS + 1);
  await tick();
}

describe("talk on a bound Auto (§4.1)", () => {
  test("the person's own word applies at once; two minutes later one branch, one commit, one pull request, none of the conversation in it", async () => {
    const { core, github, clock, k } = await bound({ writes: true });
    const before = github.writes().length;
    const r = await talk(core, { id: k.keepId, cap: 6 }, true);
    expect(r).toMatchObject({ ok: true });
    expect(r.tell).toContain("pull request");
    expect(r.tell).toContain(REPO);
    // The facts the line relays: it runs now, and the pull request being opened carries it to the file.
    expect(r).toMatchObject({ runsNow: true, rulesFile: `${REPO}/${PATH}`, carriedToFileBy: `a pull request Ducter opens for it in ${REPO} (not open yet, so no number)` });
    expect(daily(core)).toBe(6);
    expect(binding(core, k.keepId).pending).toMatchObject({ fields: ["a-day"], state: "none", branch: BRANCH });
    // Within the window a second change joins the same commit.
    clock.advance(60_000);
    await tick();
    expect(github.writes().length).toBe(before);
    expect((await talk(core, { id: k.keepId, cap: 5 }, true)).ok).toBe(true);
    clock.advance(90_000);
    await tick();
    expect(github.writes().length).toBe(before); // the window restarted
    await windowPasses(clock);
    expect(kinds(github, before).filter((x) => !x.startsWith("POST statuses"))).toEqual(["POST git/refs", "PUT contents/auto/pr-babysitter.md", "POST pulls"]);
    const pr = [...github.pulls.values()].at(-1)!;
    expect(pr.branch).toBe(BRANCH);
    expect(pr.title).toBe("Nowledge Mem PR Babysitter: max-per-day 10 → 5");
    expect(pr.body).toContain("- max-per-day: 10 → 5");
    expect(pr.body.split("\n").at(-1)).toBe("Changed in ducter on wey-gu; it already runs this way. Merge to keep it in the file; close it to go back to the file.");
    expect(pr.body).not.toMatch(/以后|babysitter 以后/);
    // The branch's file changes only that line.
    const onBranch = github.fileAt(PATH, BRANCH)!;
    expect(onBranch).toBe(github.fileAt(PATH)!.replace("max-per-day: 10", "max-per-day: 5"));
    expect(parseKeepSpec(onBranch)).toMatchObject({ ok: true, spec: { aDay: 5 } });
    expect(binding(core, k.keepId).pending).toMatchObject({ pr: pr.n, state: "open", head: github.branches.get(BRANCH) });
    // The page and the status say it changed here.
    expect(core.keeps!.page(k.keepId)!.spec!.standing).toEqual({ kind: "changedHere", pr: pr.n, fields: ["a-day"] });
    expect(ourStatuses(github, github.head())[0]).toMatchObject({ state: "pending", description: `ducter wey-gu: changed in Ducter; PR #${pr.n} carries it` });
  });

  test("a talk change no person's own message asked for is refused with the file (D829)", async () => {
    const { core, k } = await bound({ writes: true });
    const r = await talk(core, { id: k.keepId, cap: 6 }, false);
    expect(r).toMatchObject({ ok: false, ruleLivesIn: `${REPO}/${PATH}` });
    expect(daily(core)).toBe(10);
    expect(binding(core, k.keepId).pending).toBeUndefined();
  });

  test("an Undo before the pull request opens takes the field back out", async () => {
    const { core, github, clock, k } = await bound({ writes: true });
    const before = github.writes().length;
    expect((await core.keeps!.change(k.keepId, { cap: 6 }, { by: "you" })).ok).toBe(true);
    expect(binding(core, k.keepId).pending?.fields).toEqual(["a-day"]);
    expect((await core.keeps!.change(k.keepId, { cap: 10 }, { by: "you", undo: true })).ok).toBe(true);
    await tick();
    expect(binding(core, k.keepId).pending).toBeUndefined();
    await windowPasses(clock);
    expect(kinds(github, before).filter((x) => !x.startsWith("POST statuses"))).toEqual([]);
  });
});

describe("neutral names on GitHub (§4)", () => {
  test("the pull request's branch and the check are auto/<stem>, and the check names ducter and its runs-on", async () => {
    expect(autoBranch("pr-babysitter")).toBe("auto/pr-babysitter");
    expect(autoContext("pr-babysitter")).toBe("auto/pr-babysitter");
    const { core, github, clock, k } = await bound({ writes: true });
    await talk(core, { id: k.keepId, cap: 6 }, true);
    await windowPasses(clock);
    const pr = [...github.pulls.values()].at(-1)!;
    expect(pr.branch).toBe("auto/pr-babysitter");
    expect(pr.branch.startsWith("ducter/")).toBe(false);
    const statuses = [...github.statuses.values()].flat().filter((s) => s.context === "auto/pr-babysitter");
    expect(statuses.length).toBeGreaterThan(0);
    expect(statuses[0]!.description.startsWith("ducter wey-gu: ")).toBe(true);
    expect(ourStatuses(github, github.head())[0]!.context).toBe("auto/pr-babysitter");
  });
});

describe("Ducter's pull request settles (§4.3)", () => {
  test("merged: pending goes, no line, the status says success", async () => {
    const { core, github, clock, k } = await bound({ writes: true });
    await talk(core, { id: k.keepId, cap: 6 }, true);
    await windowPasses(clock);
    const pr = binding(core, k.keepId).pending!.pr!;
    const lines = fileLines(core, k.keepId).length;
    const merged = github.merge(pr);
    await core.keepSpecs!.reconcile(k.keepId);
    expect(binding(core, k.keepId).pending).toBeUndefined();
    expect(daily(core)).toBe(6);
    expect(fileLines(core, k.keepId)).toHaveLength(lines);
    expect(ourStatuses(github, merged)[0]).toMatchObject({ state: "success", description: "ducter wey-gu: runs as this file says; no CODEOWNERS line" });
    expect(asksOf(core, k.keepId)).toHaveLength(0);
  });

  test("closed after the person narrowed it: one ask; the default and any other answer keep theirs; their Go goes back to the file", async () => {
    const { core, github, clock, k } = await bound({ writes: true });
    await talk(core, { id: k.keepId, cap: 6 }, true);
    await windowPasses(clock);
    const pr = binding(core, k.keepId).pending!.pr!;
    github.close(pr);
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
    const asks = asksOf(core, k.keepId);
    expect(asks).toHaveLength(1);
    expect(asks[0]).toMatchObject({ goLabel: "Back to the file", holdLabel: "Keep mine", defaultOption: "hold" });
    expect(asks[0]!.question).toContain(`PR #${pr}`);
    expect(daily(core)).toBe(6);
    for (const by of ["default", "said"] as const) {
      answer(core, asks[0]!.decisionId, "go", by);
      await tick();
      expect(daily(core)).toBe(6);
    }
    expect(binding(core, k.keepId).pending).toMatchObject({ state: "kept", pr });
    expect(core.keeps!.page(k.keepId)!.spec!.standing).toMatchObject({ kind: "keptAfterClose", pr });
    // Not asked again while the file is the same.
    await core.keepSpecs!.reconcile(k.keepId);
    expect(asksOf(core, k.keepId)).toHaveLength(1);
  });

  test("closed, and the person's own Go goes back to the file", async () => {
    const { core, github, clock, k } = await bound({ writes: true });
    await talk(core, { id: k.keepId, cap: 6 }, true);
    await windowPasses(clock);
    github.close(binding(core, k.keepId).pending!.pr!);
    await core.keepSpecs!.reconcile(k.keepId);
    const [ask] = asksOf(core, k.keepId);
    answer(core, ask!.decisionId, "go", "user");
    await tick();
    expect(daily(core)).toBe(10);
    expect(binding(core, k.keepId).pending).toBeUndefined();
  });

  test("closed after the person widened it: the file's narrower value applies with one line", async () => {
    const { core, github, clock, k } = await bound({ writes: true, edit: (t) => t.replace("max-per-day: 10", "max-per-day: 6") });
    expect(daily(core)).toBe(6);
    await talk(core, { id: k.keepId, cap: 9 }, true);
    expect(daily(core)).toBe(9);
    await windowPasses(clock);
    const pr = binding(core, k.keepId).pending!.pr!;
    github.close(pr);
    await core.keepSpecs!.reconcile(k.keepId);
    expect(daily(core)).toBe(6);
    expect(binding(core, k.keepId).pending).toBeUndefined();
    expect(asksOf(core, k.keepId)).toHaveLength(0);
    expect(fileLines(core, k.keepId).at(-1)!.file?.note).toContain(`PR #${pr} was closed, so it's back to the file`);
  });

  test("a new file on main changing a held field: live keeps the held value, the pull request is rebuilt on the new head", async () => {
    const { core, github, clock, k, text } = await bound({ writes: true });
    await talk(core, { id: k.keepId, cap: 6 }, true);
    await windowPasses(clock);
    const pr = binding(core, k.keepId).pending!.pr!;
    // A teammate merges another change that sets a-day too, and narrows its title words.
    const other = text.replace("max-per-day: 10", "max-per-day: 4").replace("title: Nowledge Mem PR Babysitter", "title: Mem PR Babysitter");
    const head = github.write(PATH, other, "teammate");
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("waiting");
    expect(daily(core)).toBe(6);
    expect(core.keeps!.get(k.keepId)!.title).toBe("Mem PR Babysitter");
    expect(core.keeps!.page(k.keepId)!.spec!.standing).toEqual({ kind: "bothChanged", pr, fields: ["a-day"] });
    // The branch now starts from the new head and changes only a-day.
    expect(github.fileAt(PATH, BRANCH)).toBe(other.replace("max-per-day: 4", "max-per-day: 6"));
    expect(binding(core, k.keepId).pending).toMatchObject({ pr, state: "open" });
    expect(head).not.toBe(github.branches.get(BRANCH));
  });

  test("a new file on main widening another field asks (D829's ask), the held field stays", async () => {
    const { core, github, clock, k, text } = await bound({ writes: true });
    await talk(core, { id: k.keepId, cap: 6 }, true);
    await windowPasses(clock);
    const said = core.keeps!.get(k.keepId)!.said;
    github.write(PATH, text.replace(/\n---\n\n[\s\S]*$/, "\n---\n\nMerge each PR yourself once CI is green.\n"), "teammate");
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
    expect(core.keeps!.get(k.keepId)!.said).toBe(said);
    expect(daily(core)).toBe(6);
    expect(asksOf(core, k.keepId).at(-1)).toMatchObject({ goLabel: "Apply the file", defaultOption: "hold" });
  });

  test("a file widening the cap asks with the field's new name", async () => {
    const { core, github, k, text } = await bound({ writes: true });
    github.write(PATH, text.replace("max-per-day: 10", "max-per-day: 12"), "teammate");
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
    const ask = asksOf(core, k.keepId).at(-1)!;
    expect(ask.question).toContain("max-per-day");
    expect(ask.question).not.toContain("how many a day");
  });

  test("someone else's commit on Ducter's branch: never written to again; the next change opens …-2", async () => {
    const { core, github, clock, k, text } = await bound({ writes: true });
    await talk(core, { id: k.keepId, cap: 6 }, true);
    await windowPasses(clock);
    const pr = binding(core, k.keepId).pending!.pr!;
    const theirs = github.push(BRANCH, PATH, text.replace("max-per-day: 10", "max-per-day: 7"));
    await core.keepSpecs!.reconcile(k.keepId);
    expect(binding(core, k.keepId).pending).toMatchObject({ state: "foreign", pr });
    expect(core.keeps!.page(k.keepId)!.spec!.standing).toEqual({ kind: "foreign", pr });
    const before = github.writes().length;
    await talk(core, { id: k.keepId, cap: 5 }, true);
    await windowPasses(clock);
    expect(github.branches.get(BRANCH)).toBe(theirs);
    const written = kinds(github, before).filter((x) => !x.startsWith("POST statuses"));
    expect(written).toEqual(["POST git/refs", "PUT contents/auto/pr-babysitter.md", "POST pulls"]);
    const next = [...github.pulls.values()].at(-1)!;
    expect(next.branch).toBe(`${BRANCH}-2`);
    expect(binding(core, k.keepId).pending).toMatchObject({ pr: next.n, state: "open", branch: `${BRANCH}-2` });
  });
});

describe("a deleted file pauses; a restored one resumes (§4.4)", () => {
  test("deleted: paused with goneAsk, never stopped; restored: resumes", async () => {
    const { core, github, k, text } = await bound({ writes: true });
    const gone = github.remove(PATH);
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("paused");
    expect(core.keeps!.get(k.keepId)!.life).toBe("paused");
    const [ask] = asksOf(core, k.keepId);
    expect(ask!.question).toContain(gone.slice(0, 7));
    expect(ask).toMatchObject({ goLabel: "End", holdLabel: "Leave it paused", defaultOption: "hold" });
    expect(ourStatuses(github, gone)[0]).toMatchObject({ state: "error", description: "ducter wey-gu: paused: its file was deleted" });
    // The default never ends it.
    answer(core, ask!.decisionId, "go", "default");
    await tick();
    expect(core.keeps!.get(k.keepId)!.life).toBe("paused");
    github.write(PATH, text);
    await core.keepSpecs!.reconcile(k.keepId);
    expect(core.keeps!.get(k.keepId)!.life).toBe("on");
    expect(binding(core, k.keepId).pausedBy).toBeUndefined();
  });

  test("apply --prune ends a paused-by-file Auto only from a terminal; terminal false ends nothing", async () => {
    const { core, github, k } = await bound({ writes: true });
    github.remove(PATH);
    await core.keepSpecs!.reconcile(k.keepId);
    const soft = await core.keepSpecs!.apply(REPO, { go: true, prune: true, terminal: false });
    expect(soft).toMatchObject({ ok: true, result: { done: { ended: 0 } } });
    expect(core.keeps!.get(k.keepId)!.life).toBe("paused");
    const hard = await core.keepSpecs!.apply(REPO, { go: true, prune: true, terminal: true });
    expect(hard).toMatchObject({ ok: true, result: { done: { ended: 1 } } });
    expect(core.keeps!.get(k.keepId)!.life).toBe("stopped");
  });

  test("a repository that stops reading while signed in pauses after a day, with one ask", async () => {
    const { core, github, clock, k } = await bound({ writes: true });
    github.setReadable(false);
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("unread");
    expect(core.keeps!.get(k.keepId)!.life).toBe("on");
    clock.advance(25 * 3600_000);
    await core.keepSpecs!.reconcile(k.keepId);
    expect(core.keeps!.get(k.keepId)!.life).toBe("paused");
    expect(binding(core, k.keepId).pausedBy).toBe("repo");
    expect(asksOf(core, k.keepId).at(-1)!.question).toContain(`${REPO} doesn't read any more`);
  });

  test("signed out: a read that fails changes nothing", async () => {
    const { core, github, clock, k } = await bound({ writes: true });
    github.signOut();
    clock.advance(3600_001); // past the login cache
    await core.keepSpecs!.reconcile(k.keepId);
    clock.advance(25 * 3600_000);
    await core.keepSpecs!.reconcile(k.keepId);
    expect(core.keeps!.get(k.keepId)!.life).toBe("on");
    expect(binding(core, k.keepId).unreadSince).toBeUndefined();
  });
});

describe("the keeper is enforced (§3)", () => {
  test("a file naming another keeper is never bound, run, reconciled or given a status", async () => {
    const { core, github, k } = await bound({ writes: true });
    const theirs = ["---", "ducter: auto/1", "title: Weekly digest", "run: fresh", "keeper: someone/box", "at:", "  every: week", "  days: [1]", '  time: "09:00"', "  zone: world", "  tz: UTC", "---", "", "Send the weekly digest.", ""].join("\n");
    const c = github.write("auto/weekly.md", theirs, "someone");
    const count = core.keeps!.all().length;
    const plan = await core.keepSpecs!.apply(REPO, {});
    expect(plan.ok && plan.result.rows.find((r) => r.path === "auto/weekly.md")).toMatchObject({ whose: "other", act: "other", keeper: "someone/box" });
    const r = await core.keepSpecs!.apply(REPO, { go: true, terminal: true });
    expect(r.ok).toBe(true);
    expect(core.keeps!.all().length).toBe(count);
    expect(decisions(core).filter((d) => d.question.includes("Weekly digest"))).toHaveLength(0);
    expect((github.statuses.get(c) ?? []).filter((s) => s.context === autoContext("weekly"))).toHaveLength(0);
    expect(core.keeps!.get(k.keepId)!.life).toBe("on");
  });

  test("a file kept by another runtime is other, and apply neither binds, asks nor writes for it", async () => {
    const { core, github } = await fresh();
    const release = [
      "---",
      "auto: 1",
      "title: Release notes",
      "task: each-wake",
      "runs-on: ai-now:dev-team/release-agent",
      "when:",
      "  every: day",
      '  time: "09:00"',
      "  zone: mine",
      "ai-now:",
      "  space: dev-team",
      "  agent: release-agent",
      "  channels: [slack, github]",
      "---",
      "",
      "Draft the release notes from merged pull requests.",
      "",
    ].join("\n");
    github.write("auto/release.md", release, "dev-team");
    const plan = await core.keepSpecs!.apply(REPO, {});
    expect(plan.ok && plan.result.rows.find((r) => r.path === "auto/release.md")).toMatchObject({ path: "auto/release.md", runtime: "ai-now", whose: "other", act: "other" });
    const count = core.keeps!.all().length;
    const before = github.writes().length;
    const r = await core.keepSpecs!.apply(REPO, { go: true, terminal: true });
    expect(r.ok).toBe(true);
    expect(core.keeps!.all().length).toBe(count);
    expect(decisions(core).filter((d) => d.question.includes("Release notes"))).toHaveLength(0);
    expect(github.writes().length).toBe(before);
  });

  test("moved to another keeper: keeps running until the new keeper's success status, then ends with one line", async () => {
    const { core, github, k, text } = await bound({ writes: true });
    const moved = github.write(PATH, text.replace("runs-on: wey-gu", "runs-on: wey-gu/box"));
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("moving");
    expect(core.keeps!.get(k.keepId)!.life).toBe("on");
    expect(ourStatuses(github, moved)[0]).toMatchObject({ state: "pending", description: "ducter wey-gu: moving to wey-gu/box; runs here until then" });
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("moving");
    github.status(moved, { context: CONTEXT, state: "success", creator: "wey-gu", description: "ducter wey-gu/box: runs as this file says" });
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("moved");
    expect(core.keeps!.get(k.keepId)!.life).toBe("stopped");
    expect(fileLines(core, k.keepId).at(-1)!.file?.note).toContain("runs on wey-gu/box now");
  });

  test("moved to another runtime: runs here until that runtime's success status, then ends", async () => {
    const { core, github, k, text } = await bound({ writes: true });
    const moved = github.write(PATH, text.replace("runs-on: wey-gu", "runs-on: ai-now:dev-team/release-agent"));
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("moving");
    expect(core.keeps!.get(k.keepId)!.life).toBe("on");
    expect(ourStatuses(github, moved)[0]).toMatchObject({ state: "pending", description: "ducter wey-gu: moving to ai-now:dev-team/release-agent; runs here until then" });
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("moving");
    github.status(moved, { context: CONTEXT, state: "success", creator: "ai-now", description: "ai-now dev-team/release-agent: runs there" });
    expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("moved");
    expect(core.keeps!.get(k.keepId)!.life).toBe("stopped");
    expect(fileLines(core, k.keepId).at(-1)!.file?.note).toContain("runs on ai-now:dev-team/release-agent now");
  });
});

describe("the standing go for writes (§4.6)", () => {
  test("without it nothing is written to GitHub; one ask per repository; its Go writes the pull request and the status", async () => {
    const { core, github, clock, k } = await bound();
    expect(github.writes()).toHaveLength(0);
    await talk(core, { id: k.keepId, cap: 6 }, true);
    await windowPasses(clock);
    await talk(core, { id: k.keepId, cap: 5 }, true);
    await windowPasses(clock);
    await core.keepSpecs!.reconcile(k.keepId);
    expect(github.writes()).toHaveLength(0);
    expect(writesAsks(core)).toHaveLength(1);
    expect(binding(core, k.keepId).pending).toMatchObject({ state: "none", fields: ["a-day"] });
    const [ask] = writesAsks(core);
    expect(ask).toMatchObject({ goLabel: "Allow", holdLabel: "Not now", defaultOption: "hold" });
    answer(core, ask!.decisionId, "go", "user");
    await tick(5);
    expect(binding(core, k.keepId).pending).toMatchObject({ state: "open" });
    expect([...github.pulls.values()]).toHaveLength(1);
    expect(ourStatuses(github, github.head())[0]).toMatchObject({ state: "pending" });
  });

  test("statuses are written only when they change", async () => {
    const { core, github, k, commit } = await bound({ writes: true });
    await core.keepSpecs!.reconcile(k.keepId);
    await core.keepSpecs!.reconcile(k.keepId);
    await core.keepSpecs!.reconcile(k.keepId);
    expect(ourStatuses(github, commit)).toHaveLength(1);
    expect(ourStatuses(github, commit)[0]).toMatchObject({ state: "success" });
  });
});

describe("CODEOWNERS read as GitHub does", () => {
  test("`*`, a folder, a glob and an exact path cover; another folder doesn't", () => {
    for (const [p, ok] of [["*", true], ["/auto/", true], ["auto/", true], ["/auto/*", true], ["*.md", true], ["auto/pr.md", true], ["/docs/", false], ["/auto/other.md", false]] as const)
      expect([p, codeownersCovers(p, "auto/pr.md")]).toEqual([p, ok]);
  });
});

describe("a file with no CODEOWNERS line (§9)", () => {
  test("the success check says so", async () => {
    const { github, commit } = await bound({ writes: true });
    const ours = ourStatuses(github, commit)[0]!;
    expect(ours.state).toBe("success");
    expect(ours.description.endsWith("; no CODEOWNERS line")).toBe(true);
  });

  test("the plan flags a missing CODEOWNERS line", async () => {
    const { core, github, clock } = await bound({ writes: true });
    const row = async () => (await core.keepSpecs!.planFiles(REPO, github.head(), [{ path: PATH, text: github.fileAt(PATH)!, base: github.fileAt(PATH)! }]))[0]!;
    const before = await row();
    expect(before).toMatchObject({ path: PATH, whose: "mine" });
    expect(before.codeownersMissing).toBe(true);
    github.write(".github/CODEOWNERS", "auto/* @wey-gu\n");
    clock.advance(3_600_001); // the CODEOWNERS answer is cached for an hour
    const after = await row();
    expect(after.whose).toBe("mine");
    expect(after.codeownersMissing).toBeFalsy();
  });
});

describe("auto apply (§5; the home never trusts the client's terminal flag)", () => {
  async function unbound() {
    const { core, github, clock, k } = await fresh();
    const ex = await core.keepSpecs!.exportText(k.keepId);
    if (!ex.ok) throw new Error(ex.error);
    return { core, github, clock, k, text: ex.text };
  }

  test("without go nothing changes; a stale head is refused", async () => {
    const { core, github, k, text } = await unbound();
    github.write(PATH, text.replace("max-per-day: 10", "max-per-day: 6"));
    const head = github.head();
    const plan = await core.keepSpecs!.apply(REPO, {});
    expect(plan).toMatchObject({ ok: true, result: { head, rows: [{ path: PATH, whose: "mine", act: "bind", keepId: k.keepId, fields: [{ field: "a-day", move: "narrows", from: "10", to: "6" }] }] } });
    expect(core.keeps!.get(k.keepId)!.spec).toBeUndefined();
    expect(daily(core)).toBe(10);
    github.write("auto/other.md", "x");
    expect(await core.keepSpecs!.apply(REPO, { go: true, head, terminal: true })).toMatchObject({ ok: false, error: "main moved since it was shown: run it again" });
    expect(core.keeps!.get(k.keepId)!.spec).toBeUndefined();
  });

  test("go with terminal true and a widening row binds the narrowing fields, files exactly one ask, applies nothing that does more", async () => {
    const { core, github, k, text } = await unbound();
    const said = k.said;
    github.write(PATH, text.replace("max-per-day: 10", "max-per-day: 6").replace(/\n---\n\n[\s\S]*$/, "\n---\n\nMerge each PR yourself once CI is green.\n"));
    const r = await core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true });
    expect(r).toMatchObject({ ok: true, result: { done: { bound: 1 } } });
    expect(binding(core, k.keepId)).toMatchObject({ repo: REPO, path: PATH });
    expect(daily(core)).toBe(6);
    expect(core.keeps!.get(k.keepId)!.said).toBe(said);
    expect(asksOf(core, k.keepId)).toHaveLength(1);
    expect(asksOf(core, k.keepId)[0]).toMatchObject({ goLabel: "Apply the file", defaultOption: "hold" });
  });

  test("go with terminal false binds nothing; a new Auto and a widening are asks whatever terminal says", async () => {
    const { core, github, k, text } = await unbound();
    github.write(PATH, text.replace("max-per-day: 10", "max-per-day: 6"));
    const fresh = ["---", "ducter: auto/1", "title: Fare check", "run: fresh", "keeper: wey-gu/hel", "at:", "  every: day", '  time: "08:00"', "  zone: world", "  tz: UTC", "---", "", "Look at the fares once.", ""].join("\n");
    github.write("auto/fare-check.md", fresh);
    const same = ["---", "ducter: auto/1", "title: Review loop elsewhere", "run: same", "keeper: wey-gu/hel", "every: 45m", "---", "", "Review what asks me.", ""].join("\n");
    github.write("auto/review.md", same);
    const count = core.keeps!.all().length;
    const soft = await core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: false });
    expect(soft.ok).toBe(true);
    expect(core.keeps!.get(k.keepId)!.spec).toBeUndefined();
    expect(daily(core)).toBe(10);
    const rows = soft.ok ? soft.result.rows : [];
    expect(rows.find((x) => x.path === "auto/fare-check.md")).toMatchObject({ act: "new" });
    // D831 brief f: a `task: one` with a `when` is made from its file too (a watch still can't).
    expect(rows.find((x) => x.path === "auto/review.md")).toMatchObject({ act: "new" });
    expect(decisions(core).filter((d) => d.question === "Start “Fare check” from acme/autos?")).toHaveLength(1);
    // From a terminal too: the new Auto is still only an ask; nothing is made until the person's tap.
    const hard = await core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true });
    expect(hard.ok).toBe(true);
    expect(core.keeps!.all().length).toBe(count);
    const starts = decisions(core).filter((d) => d.question === "Start “Fare check” from acme/autos?");
    expect(starts.length).toBeGreaterThanOrEqual(1);
    answer(core, starts[0]!.decisionId, "go", "default");
    await tick();
    expect(core.keeps!.all().length).toBe(count);
    answer(core, starts.at(-1)!.decisionId, "go", "user");
    await tick(5);
    const made = core.keeps!.all().find((x) => x.title === "Fare check");
    expect(made?.spec).toMatchObject({ repo: REPO, path: "auto/fare-check.md" });
  });
});

describe("auto pull (§5)", () => {
  test("bound here with pending: brought with the patched text; another keeper's file: the open pull request's fields; none: same", async () => {
    const { core, github, clock, k } = await bound({ writes: true });
    await talk(core, { id: k.keepId, cap: 6 }, true);
    const checkout = github.fileAt(PATH)!;
    const mine = await core.keepSpecs!.pull(REPO, [{ path: PATH, text: checkout }]);
    expect(mine).toEqual([{ path: PATH, state: "brought", text: checkout.replace("max-per-day: 10", "max-per-day: 6"), brought: [{ field: "a-day", move: "narrows", from: "10", to: "6" }] }]);
    await windowPasses(clock);
    // Another keeper's file, with Ducter's open pull request on its own branch.
    const theirs = ["---", "ducter: auto/1", "title: Weekly digest", "run: fresh", "keeper: someone/box", "at:", "  every: week", "  days: [1]", '  time: "09:00"', "  zone: world", "  tz: UTC", "speaks: only when something changed", "---", "", "Send the weekly digest.", ""].join("\n");
    github.write("auto/weekly.md", theirs, "someone");
    github.branches.set("auto/weekly", github.head());
    github.push("auto/weekly", "auto/weekly.md", theirs.replace("speaks: only when something changed\n", ""), "someone");
    await github.gh(["api", "-X", "POST", `repos/${REPO}/pulls`, "-f", "title=x", "-f", "body=y", "-f", "head=auto/weekly", "-f", "base=main"]);
    const other = await core.keepSpecs!.pull(REPO, [{ path: "auto/weekly.md", text: theirs }]);
    expect(other[0]).toMatchObject({ state: "brought", brought: [{ field: "speaks" }] });
    expect(other[0]!.text).toBe(theirs.replace("speaks: only when something changed\n", ""));
    const none = ["---", "ducter: auto/1", "title: Nothing open", "run: fresh", "keeper: someone/box", "at:", "  every: day", '  time: "08:00"', "  zone: world", "  tz: UTC", "---", "", "Nothing.", ""].join("\n");
    expect(await core.keepSpecs!.pull(REPO, [{ path: "auto/nothing.md", text: none }])).toEqual([{ path: "auto/nothing.md", state: "same" }]);
  });
});

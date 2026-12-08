// D-PENDING-MERGEDBASE: more words to a finished task whose work is already in its base carry on
// from the base as it is now, never from the old code: real git in a scratch folder (a bare origin,
// a second clone standing in for GitHub's merge), a fake agent that records its turns, and a fake
// PR look (an owned_news line, as Ducter's own watch writes it; no gh anywhere).
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies, Place } from "@ducter/protocol";
import type { HarnessEvent, HarnessPort, HarnessSession } from "@ducter/protocol/src/internal.ts";
import { startCore, type Core } from "../../core/src/core.ts";
import { createRunner, registerTaskTools } from "../src/index.ts";
import { freshBase, nextBranch } from "../src/fresh-base.ts";
import { git } from "../src/places.ts";
import { freshBaseNote } from "../src/brief.ts";

const DAY = 24 * 3600_000;
let dir: string;
let stops: (() => unknown)[] = [];
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), "ducter-freshbase-")))));
afterEach(async () => {
  for (const s of stops.splice(0)) await s();
  rmSync(dir, { recursive: true, force: true });
});

const sh = (cwd: string, ...args: string[]) => Bun.spawnSync(["git", "-C", cwd, "-c", "user.email=t@t", "-c", "user.name=t", ...args], { stdin: "ignore" });
const out = async (cwd: string, ...args: string[]) => (await git(cwd, args)).out;

/** A repository with a bare origin, its main pushed; and a second clone: the rest of the team (and GitHub's merge button). */
function repoWithOrigin(): { repo: string; team: string } {
  const repo = join(dir, "repo");
  Bun.spawnSync(["git", "init", "-q", "-b", "main", repo]);
  writeFileSync(join(repo, "a.txt"), "a\n");
  sh(repo, "add", ".");
  sh(repo, "commit", "-qm", "init");
  Bun.spawnSync(["git", "init", "-q", "--bare", "-b", "main", join(dir, "origin.git")]);
  sh(repo, "remote", "add", "origin", join(dir, "origin.git"));
  sh(repo, "push", "-q", "-u", "origin", "main");
  const team = join(dir, "team");
  Bun.spawnSync(["git", "clone", "-q", join(dir, "origin.git"), team]);
  return { repo, team };
}

/** GitHub squash-merges the task's PR (one new commit on main with its files), deletes its branch, and someone lands another change after it. */
function squashMergeOnGitHub(team: string, branch: string) {
  sh(team, "fetch", "-q", "origin");
  sh(team, "checkout", "-q", "main");
  sh(team, "reset", "-q", "--hard", "origin/main");
  sh(team, "merge", "-q", "--squash", `origin/${branch}`);
  sh(team, "commit", "-qm", "the task's PR (#7), squashed");
  writeFileSync(join(team, "c.txt"), "a later change by a teammate\n");
  sh(team, "add", ".");
  sh(team, "commit", "-qm", "later");
  sh(team, "push", "-q", "origin", "main");
  sh(team, "push", "-q", "origin", "--delete", branch);
}

/** The agent: every turn it is sent is kept, so a test reads what it heard; each turn ends at once. */
function recordingPort(turns: string[]): HarnessPort {
  return {
    async start(): Promise<HarnessSession> {
      const queue: HarnessEvent[] = [];
      let wake: (() => void) | undefined;
      let done = false;
      return {
        id: "s1",
        canSteer: true,
        busy: () => false,
        send: async (text: string) => {
          turns.push(text);
          queue.push({ role: "system", text: "turn completed", turnEnd: true, raw: { kind: "turn_ended", outcome: "completed" } } as HarnessEvent);
          wake?.();
        },
        interrupt: async () => {},
        close: async () => void ((done = true), wake?.()),
        events: () => ({
          async *[Symbol.asyncIterator](): AsyncGenerator<HarnessEvent> {
            while (!done) {
              while (queue.length) yield queue.shift()!;
              if (!done) await new Promise<void>((r) => (wake = r));
            }
          },
        }),
      };
    },
    available: async () => [],
  };
}

async function boot(o: { now?: () => Date } = {}) {
  const turns: string[] = [];
  const core: Core = startCore({
    dataDir: join(dir, "data"),
    port: 0,
    deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true, canBePartner: true }], kind: async () => "laptop" },
  });
  core.setPartner({ onTrigger: () => {} });
  registerTaskTools(core, {});
  const ids = ["t1", "t2", "t3"];
  const runner = createRunner(core, { harness: recordingPort(turns), newId: () => ids.shift()!, archiveSweepMs: 0, parkIdleMs: 30, ...(o.now ? { now: o.now } : {}) });
  core.setRunner(runner);
  stops.push(() => runner.dispose(), () => core.stop());
  const open = async (title: string, repo: string) => {
    const card = await runner.openTask({ persona: "default", title, brief: "b", place: { kind: "repo", device: "local", repoPath: repo } });
    await runner.whenStarted(card.taskId);
    return { taskId: card.taskId, place: core.tasks.get(card.taskId)!.place as Extract<Place, { kind: "repo" }> };
  };
  /** The task commits b.txt, pushes its branch, opens its PR, and reports done; its session parked. */
  const finish = async (taskId: string, place: Extract<Place, { kind: "repo" }>) => {
    writeFileSync(join(place.worktree!, "b.txt"), "the task's work\n");
    sh(place.worktree!, "add", ".");
    sh(place.worktree!, "commit", "-qm", "b");
    sh(place.worktree!, "push", "-q", "-u", "origin", place.branch!);
    await core.mcp.call({ role: "task", taskId }, "report_to_main", { state: "done", summary: "Added b; PR #7." });
    // The session parks (as it does after 15 idle minutes): days later, nothing of it is running.
    for (let i = 0; i < 200 && core.tasks.get(taskId)!.residency !== "parked"; i++) await Bun.sleep(10);
    expect(core.tasks.get(taskId)!.residency).toBe("parked");
  };
  /** Ducter's PR watch saw it merged (as owned.ts writes it), with no gh. */
  const sawMerged = (taskId: string) => core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "owned_news", body: { taskId, pr: "acme/repo#7", news: ["- the PR was merged."], seen: { state: "merged" } } as unknown as Bodies["owned_news"] });
  const events = (taskId: string) => core.log.read({ stream: `task:${taskId}`, kinds: ["task_event"] }).map((e) => e.body as Bodies["task_event"]);
  return { core, runner, turns, open, finish, sawMerged, events };
}

test("its PR squash-merged on GitHub, days later 'also add X': same folder, a new branch from today's main, the old branch kept, one line, the agent told", async () => {
  const { repo, team } = repoWithOrigin();
  const { core, runner, turns, open, finish, sawMerged, events } = await boot();
  const { taskId, place } = await open("fix the login", repo);
  await finish(taskId, place);
  squashMergeOnGitHub(team, place.branch!);
  sawMerged(taskId);
  expect(core.tasks.get(taskId)!.prs?.[0]?.state).toBe("merged");
  const oldTip = await out(repo, "rev-parse", place.branch!);
  turns.length = 0;

  await runner.send(taskId, "Also add a logout button.", undefined, "user");

  const wt = place.worktree!;
  const now = core.tasks.get(taskId)!.place as Extract<Place, { kind: "repo" }>;
  expect(now.worktree).toBe(wt); // the same working copy: the agent's own session resumes in it
  expect(now.branch).toBe(`${place.branch}-2`);
  expect(now.baseBranch).toBe("main");
  expect(await out(wt, "rev-parse", "--abbrev-ref", "HEAD")).toBe(`${place.branch}-2`);
  expect(await out(wt, "rev-parse", "HEAD")).toBe(await out(repo, "rev-parse", "origin/main")); // today's main, fetched
  expect(readFileSync(join(wt, "c.txt"), "utf8")).toContain("teammate"); // what landed after the merge is there
  expect(await out(repo, "rev-parse", place.branch!)).toBe(oldTip); // the old branch is untouched
  // One plain line on the task.
  const line = events(taskId).find((e) => (e.raw as { freshBase?: unknown })?.freshBase);
  expect((line!.raw as { freshBase: Record<string, unknown> }).freshBase).toMatchObject({ branch: `${place.branch}-2`, was: place.branch, base: "main", merged: true });
  // The agent hears where it works now before the person's words, and the words themselves.
  const turn = turns.at(-1)!;
  expect(turn).toContain(`new branch, ${place.branch}-2, made from origin/main`);
  expect(turn).toContain("open a new one");
  expect(turn.indexOf("Also add a logout button.")).toBeGreaterThan(turn.indexOf("was merged"));
}, 90_000);

test("uncommitted changes in the old copy: kept exactly as they are, nothing reset, said on the task and to the agent", async () => {
  const { repo, team } = repoWithOrigin();
  const { core, runner, turns, open, finish, sawMerged, events } = await boot();
  const { taskId, place } = await open("fix the login", repo);
  await finish(taskId, place);
  squashMergeOnGitHub(team, place.branch!);
  sawMerged(taskId);
  writeFileSync(join(place.worktree!, "notes.txt"), "half a thought\n");
  writeFileSync(join(place.worktree!, "b.txt"), "the task's work, edited after\n");
  turns.length = 0;

  await runner.send(taskId, "Also add a logout button.", undefined, "user");

  expect(await out(place.worktree!, "rev-parse", "--abbrev-ref", "HEAD")).toBe(place.branch!);
  expect(readFileSync(join(place.worktree!, "notes.txt"), "utf8")).toBe("half a thought\n");
  expect(readFileSync(join(place.worktree!, "b.txt"), "utf8")).toBe("the task's work, edited after\n");
  expect(core.tasks.get(taskId)!.place).toMatchObject({ branch: place.branch });
  const line = events(taskId).find((e) => (e.raw as { freshBase?: unknown })?.freshBase);
  expect((line!.raw as { freshBase: Record<string, unknown> }).freshBase).toMatchObject({ kept: "uncommitted", branch: place.branch, merged: true });
  expect(turns.at(-1)).toContain("nothing was reset");
  expect(turns.at(-1)).toContain("never discard");
}, 90_000);

test("tidied after 3 days (D514), merged on GitHub with a merge commit Ducter never saw: the copy comes back where it was, on a new branch from today's main", async () => {
  const { repo, team } = repoWithOrigin();
  let clock = Date.now();
  const { core, runner, open, finish, events } = await boot({ now: () => new Date(clock) });
  const { taskId, place } = await open("fix the login", repo);
  await finish(taskId, place);
  clock += 4 * DAY;
  expect(await runner.sweepArchive()).toEqual([taskId]);
  expect(existsSync(place.worktree!)).toBe(false);
  // Merged with a merge commit (the branch inside main), then a teammate's change; nothing told Ducter.
  sh(team, "fetch", "-q", "origin");
  sh(team, "merge", "-q", "--no-ff", "-m", "Merge #7", `origin/${place.branch}`);
  writeFileSync(join(team, "c.txt"), "later\n");
  sh(team, "add", ".");
  sh(team, "commit", "-qm", "later");
  sh(team, "push", "-q", "origin", "main");

  await runner.send(taskId, "Also add a logout button.", undefined, "user");

  expect(existsSync(join(place.worktree!, "c.txt"))).toBe(true);
  expect(existsSync(join(place.worktree!, "b.txt"))).toBe(true);
  expect(await out(place.worktree!, "rev-parse", "--abbrev-ref", "HEAD")).toBe(`${place.branch}-2`);
  const line = events(taskId).find((e) => (e.raw as { freshBase?: unknown })?.freshBase);
  expect((line!.raw as { freshBase: Record<string, unknown> }).freshBase).toMatchObject({ merged: false, base: "main" });
}, 90_000);

test("work not in main yet: the follow-up carries on on its own branch as before, nothing fetched into it", async () => {
  const { repo, team } = repoWithOrigin();
  const { core, runner, open, finish, events } = await boot();
  const { taskId, place } = await open("fix the login", repo);
  await finish(taskId, place);
  writeFileSync(join(team, "c.txt"), "later\n");
  sh(team, "add", ".");
  sh(team, "commit", "-qm", "later");
  sh(team, "push", "-q", "origin", "main");
  const tip = await out(place.worktree!, "rev-parse", "HEAD");

  await runner.send(taskId, "One more thing.", undefined, "user");

  expect(await out(place.worktree!, "rev-parse", "HEAD")).toBe(tip);
  expect(core.tasks.get(taskId)!.place).toMatchObject({ branch: place.branch });
  expect(events(taskId).some((e) => (e.raw as { freshBase?: unknown })?.freshBase)).toBe(false);
}, 90_000);

test("freshBase on its own: unpushed commits after the merge keep the copy; a branch nobody saw moves up under its own name; next names skip taken ones", async () => {
  const { repo } = repoWithOrigin();
  // A branch with no origin copy, inside main (merged locally by hand): moved up, same name.
  sh(repo, "checkout", "-q", "-b", "ducter/local");
  writeFileSync(join(repo, "l.txt"), "l\n");
  sh(repo, "add", ".");
  sh(repo, "commit", "-qm", "l");
  sh(repo, "checkout", "-q", "main");
  sh(repo, "merge", "-q", "--no-ff", "-m", "m", "ducter/local");
  const dataDir = join(dir, "data");
  const wt = join(dataDir, "worktrees", "repo", "local"); // a copy Ducter made (the older layout under the data folder)
  sh(repo, "worktree", "add", "-q", wt, "ducter/local");
  const place = { kind: "repo" as const, device: "local", repoPath: repo, worktree: wt, branch: "ducter/local", baseBranch: "main" };
  const f = await freshBase({ place, cwd: wt, dataDir });
  expect(f?.started).toMatchObject({ branch: "ducter/local", was: "ducter/local", base: "main", merged: false });
  expect(await out(wt, "rev-parse", "HEAD")).toBe(await out(repo, "rev-parse", "main"));

  // Pushed, merged by record, then a commit here nobody has: kept.
  sh(wt, "push", "-q", "-u", "origin", "ducter/local");
  writeFileSync(join(wt, "m.txt"), "after\n");
  sh(wt, "add", ".");
  sh(wt, "commit", "-qm", "after the merge");
  const k = await freshBase({ place, cwd: wt, dataDir }, { merged: true });
  expect(k?.kept).toMatchObject({ why: "unpushed", branch: "ducter/local" });
  expect(freshBaseNote(k!)).toContain("nothing was reset");

  // The person's own checkout, or a folder outside Ducter's copies: never touched.
  expect(await freshBase({ place: { ...place, worktree: repo }, cwd: repo, dataDir }, { merged: true })).toBeUndefined();
  expect(await freshBase({ place, cwd: wt }, { merged: true })).toBeUndefined();

  sh(repo, "branch", "-q", "ducter/x-2");
  expect(await nextBranch(repo, "ducter/x")).toBe("ducter/x-3");
  expect(await nextBranch(repo, "ducter/y-2")).toBe("ducter/y-3");
}, 90_000);

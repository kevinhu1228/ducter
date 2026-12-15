// D939 (A): an Auto's `ducter: push` is what its own tasks may push by themselves. What is
// live is the applied file's list: an entry added waits for the owner's Go (the rest of a file that
// only narrows applies at once, with the old list kept), a removal applies at once, and only the
// Auto's own tasks get the list.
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
const PATH = "auto/mem-release.md";
const START = Date.parse("2026-12-09T09:00:00Z");
const BRANCH = "nowledge-co/mem refs/heads/release/*";
const TAGS = "nowledge-co/mem refs/tags/v*-rc*";

const fileWith = (title: string, push: string[]) => `---
auto: 1
title: ${title}
owner: wey-gu
task: each-item
runs-on: wey-gu
inbox: mem-release
ducter:
  agent: codex
  push:
${push.map((p) => `    - ${p}`).join("\n")}
---

Each request in #release is one release: plan it in the thread, and cut it once an approver says ok.
`;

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
const answer = (core: C, decisionId: string, option: "go" | "hold") => core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option, by: "user" } } as never);

async function started() {
  const t = tempDir();
  stops.push(t.cleanup);
  const clock = new FakeClock(START);
  const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now() });
  const core = boot(t.dir, github, clock);
  stops.push(() => core.stop());
  core.standing.tap("auto_write", [REPO], new Date(START).toISOString(), "Allow", { quiet: true });
  github.write(PATH, fileWith("Mem release", [BRANCH]), "wey-gu");
  const r = await core.keepSpecs!.apply(REPO, { go: true, head: github.head(), terminal: true });
  expect(r.ok).toBe(true);
  answer(core, decisions(core).find((d) => d.question.startsWith("Start"))!.decisionId, "go");
  await flush();
  const k = core.keeps!.all().find((x) => x.title === "Mem release") as KeepBody;
  // The Auto's own task (an item of its inbox) is "item1"; every other task is not its.
  const keeps = core.keeps!;
  const ofTask = keeps.ofTask.bind(keeps);
  keeps.ofTask = (taskId: string) => (taskId === "item1" ? { id: k.keepId, name: k.title } : ofTask(taskId));
  return { core, github, k };
}

const live = (core: C, keepId: string) => core.keeps!.get(keepId)!.spec!.push;

test("the applied list is the live one, and only the Auto's own tasks get it", async () => {
  const { core, k } = await started();
  expect(live(core, k.keepId)).toEqual([BRANCH]);
  const now = core.keeps!.specOf(k.keepId);
  expect(now.ok && now.spec.push).toEqual([BRANCH]);
  expect(core.pushAllowFor?.("item1")).toEqual([BRANCH]);
  expect(core.pushAllowFor?.("someone-elses")).toBeUndefined();
});

test("an entry added waits for the owner's Go: the old list stays live until it", async () => {
  const { core, github, k } = await started();
  github.write(PATH, fileWith("Mem release", [BRANCH, TAGS]), "wey-gu");
  expect(await core.keepSpecs!.reconcile(k.keepId)).toBe("asked");
  const ask = decisions(core).filter((d) => d.keep?.id === k.keepId).at(-1)!;
  expect(ask.question).toContain("ducter: push");
  expect(live(core, k.keepId)).toEqual([BRANCH]);
  expect(core.pushAllowFor?.("item1")).toEqual([BRANCH]);
  answer(core, ask.decisionId, "go");
  await flush();
  expect(live(core, k.keepId)).toEqual([BRANCH, TAGS]);
  expect(core.pushAllowFor?.("item1")).toEqual([BRANCH, TAGS]);
});

test("applying a file that widens push and narrows the rest (onlyNarrowing): the rest applies, the old list stays", async () => {
  const { core, github, k } = await started();
  github.write(PATH, fileWith("Mem releases", [BRANCH, TAGS]), "wey-gu");
  const plan = await core.keepSpecs!.plan(REPO, PATH, k.keepId);
  expect(plan.ok).toBe(true);
  const r = await core.keepSpecs!.adopt(REPO, PATH, k.keepId, (plan as { plan: { sha: string } }).plan.sha);
  expect(r).toMatchObject({ ok: true, waitsForGo: true });
  expect(core.keeps!.get(k.keepId)!.title).toBe("Mem releases");
  expect(live(core, k.keepId)).toEqual([BRANCH]);
  expect(core.pushAllowFor?.("item1")).toEqual([BRANCH]);
});

test("an entry removed applies at once, without an ask", async () => {
  const { core, github, k } = await started();
  const asks = decisions(core).length;
  github.write(PATH, fileWith("Mem release", [BRANCH]).replace(/  push:\n.*\n/, ""), "wey-gu");
  expect(await core.keepSpecs!.reconcile(k.keepId)).not.toBe("asked");
  expect(decisions(core).length).toBe(asks);
  expect(live(core, k.keepId)).toBeUndefined();
  expect(core.pushAllowFor?.("item1")).toBeUndefined();
});

// D1045 (hel, 2026-12-15): the mem-release piece was answered in Ducter, so it became the person's
// (D1028), and its wait in rounds gave it a loop Keep of its own: ofTask then named that Keep, its
// fresh session's brief carried no push list, and it waited two hours for tags it was let make.
test("an Auto's piece the person took, waiting in rounds, keeps the Auto's push list", async () => {
  const { core, k } = await started();
  const helperId = (k.from as { helperId: string }).helperId;
  core.log.append({ stream: "task:t_piece", origin: "partner", kind: "task_open", body: { taskId: "t_piece", title: "rc .139 then GA", project: "", place: { kind: "none" }, harness: "codex", brief: "x" } } as never);
  core.log.append({ stream: "channel", origin: "task", kind: "bridge_msg", body: { direction: "out", messageId: "m-piece", helper: helperId, taskId: "t_piece", text: "Taken", state: "sent" } } as never);
  core.log.append({ stream: "task:t_piece", origin: "user", kind: "task_owner", body: { taskId: "t_piece", owner: "person" } } as never);
  core.log.append({ stream: "task:t_piece", origin: "task", kind: "task_loop", body: { taskId: "t_piece", state: "on", reason: "wait for the tags", since: new Date(START).toISOString(), by: "rounds", rhythmBy: "task", everyMs: 600_000 } } as never);
  await flush();
  expect(core.keeps!.ofTask("t_piece")?.id).not.toBe(k.keepId);
  expect(core.pushAllowFor?.("t_piece")).toEqual([BRANCH]);
  // A task that never came in by an Auto still has none.
  expect(core.pushAllowFor?.("someone-elses")).toBeUndefined();
});

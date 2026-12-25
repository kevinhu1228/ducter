// D1137: hel, 2026-12-25. The task the person was talking to was at work, and On hand neither listed nor
// counted it: its reviewer held the same PR. Its pin had become a group with nothing in it, which
// opened nothing. A live task always stands on its own, and a pin always opens what it names.
import { afterEach, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { startCore, type Core } from "../src/core.ts";
import { foldedUnder, holderIndexOf } from "../src/holdings.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const card = (taskId: string, attention: TaskCard["attention"], prs: string[], extra: Partial<TaskCard> = {}) =>
  ({ taskId, attention, title: taskId, persona: "default", project: "", harness: "codex", residency: "hot", place: { kind: "none" }, openedAt: "2026-12-06T00:00:00Z", updatedAt: "2026-12-25T00:00:00Z", prs: prs.map((pr) => ({ pr, url: "", state: "open" })), ...extra }) as unknown as TaskCard;
const PR = "acme/app#1";
/** The reviewer opened first here, so it holds the PR's row. */
const folds = (c: TaskCard, reviewer: TaskCard["attention"] = "blocked", mine = false) => {
  const all = [card("review", reviewer, [PR], { openedAt: "2026-12-01T00:00:00Z" }), c];
  return foldedUnder(all, holderIndexOf(all), () => mine).has(c.taskId);
};

test("a PR's second row folds only while it is at rest", () => {
  for (const a of ["working", "queued", "needs_you", "failed"] as const) expect([a, folds(card("w", a, [PR]))]).toEqual([a, false]);
  expect(folds(card("w", "done", [PR]))).toBe(true);
  expect(folds(card("w", "blocked", [PR]))).toBe(true);
  expect(folds(card("w", "blocked", [PR]), "done")).toBe(false); // nobody on the board says it waits
  expect(folds(card("w", "done", [PR], { going: true }))).toBe(false); // the person is still in it
  expect(folds(card("w", "done", [PR]), "blocked", true)).toBe(false); // pinned
  expect(folds(card("w", "blocked", [PR, "acme/app#2"]))).toBe(false); // it holds another PR itself
});

function boot(dir?: string) {
  const t = dir ? undefined : tempDir();
  const core = startCore({ dataDir: dir ?? t!.dir, port: 0, batchMs: 5, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [], kind: async () => "laptop" as const } });
  if (t) stops.push(t.cleanup);
  core.setPartner({ onTrigger: () => {} });
  core.setRunner({ harness: { start: async () => ({}), available: async () => [] }, openTask: async () => { throw new Error("none"); } } as unknown as Runner);
  return { core, dir: dir ?? t!.dir };
}
async function opened(core: Core, id: string, title: string, extra: Record<string, unknown> = {}) {
  core.log.append({ persona: "default", stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title, project: "", place: { kind: "none" }, harness: "claude-code", brief: title, ...extra } });
  await Bun.sleep(20);
}
async function connect(core: Core) {
  const ws = new WebSocket(core.url);
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  ws.send(JSON.stringify({ t: "hello" }));
  return { send: (f: object) => ws.send(JSON.stringify(f)), close: () => ws.close() };
}
const kept = (dir: string) => JSON.parse(readFileSync(join(dir, "sidebar.json"), "utf8")) as { pins: { kind: string; id: string }[]; layouts?: Record<string, string[][]> };

/** Focus's ＋ beside a pinned task: the two become a pinned group named by the first. */
async function pair(name = "Redo the yearly letter") {
  const { core, dir } = boot();
  await opened(core, "a", "Redo the yearly letter and its pictures");
  await opened(core, "b", "Look at the phone app again");
  const c = await connect(core);
  stops.push(() => core.stop());
  stops.push(() => c.close());
  const say = async (f: Record<string, unknown>) => (c.send(f), await Bun.sleep(40));
  await say({ t: "sidebar", op: "pin", ref: { kind: "task", id: "a" } });
  await say({ t: "task_group", op: "make", taskIds: ["a", "b"], name });
  const g = core.taskGroups.of("a")!.id;
  await say({ t: "sidebar", op: "pin", ref: { kind: "group", id: g }, before: { kind: "task", id: "a" } });
  await say({ t: "sidebar", op: "unpin", ref: { kind: "task", id: "a" } });
  await say({ t: "sidebar", op: "layout", groupId: g, cols: [["a"], ["b"]] });
  return { core, dir, g, say };
}

test("a pair left with one task is that task's pin again", async () => {
  const { core, dir, g, say } = await pair();
  expect(kept(dir).pins).toEqual([{ kind: "group", id: g }]);
  await say({ t: "task_group", op: "remove", groupId: g, member: "b" });
  expect(kept(dir).pins).toEqual([{ kind: "task", id: "a" }]);
  expect(core.taskGroups.get(g)).toBeUndefined();
  expect(kept(dir).layouts?.[g]).toBeUndefined();
});

test("a group the person named stays, with one task or none", async () => {
  const { core, dir, g, say } = await pair();
  await say({ t: "task_group", op: "rename", groupId: g, name: "Launch" });
  await say({ t: "task_group", op: "remove", groupId: g, member: "b" });
  await say({ t: "task_group", op: "remove", groupId: g, member: "a" });
  expect(kept(dir).pins).toEqual([{ kind: "group", id: g }]);
  expect(core.taskGroups.get(g)?.name).toBe("Launch");
});

test("a pinned group already left empty gives its task's pin back at the next start", async () => {
  const { core, dir, g } = await pair();
  await stops.pop()!();
  await stops.pop()!();
  void core;
  const file = join(dir, "task-groups.json");
  const j = JSON.parse(readFileSync(file, "utf8"));
  j.groups = j.groups.map((x: { titled?: true }) => ({ ...x, titled: undefined, members: [] }));
  writeFileSync(file, JSON.stringify(j));
  const again = boot(dir).core;
  stops.push(() => again.stop());
  await Bun.sleep(60);
  expect(kept(dir).pins).toEqual([{ kind: "task", id: "a" }, { kind: "task", id: "b" }]);
  expect(again.taskGroups.get(g)).toBeUndefined();
});

test("a task opened again as another keeps its pin and its place in the group", async () => {
  const { core, dir, g, say } = await pair();
  await say({ t: "sidebar", op: "pin", ref: { kind: "task", id: "b" } });
  core.tasks.setState("b", "failed", "archived", "x");
  await opened(core, "b2", "Look at the phone app again", { replaces: "b" });
  expect(core.taskGroups.get(g)!.members).toEqual([{ taskId: "a" }, { taskId: "b2" }]);
  expect(kept(dir).pins).toEqual([{ kind: "group", id: g }, { kind: "task", id: "b2" }]);
  expect(kept(dir).layouts?.[g]).toEqual([["a"], ["b2"]]);
});

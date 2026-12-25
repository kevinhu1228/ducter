// D966 (d), D1154: the web's sidebar parts, as the Mac's TestSidebarParts reads them: 置顶 (a group with its
// tasks under it), 进行中, 最近, the person's group, the project; the Autos are a place, never a part; an
// Auto's rounds are no rows; open rows first. D1122: what is on its way stands in 进行中 and nowhere else.
import { expect, test } from "bun:test";
import type { KeepSheet, SidebarView, TaskGroupView } from "@ducter/protocol";
import { sbMoved, sbOrder, sbRaised, sbShown, sidebarParts, SB_DONE_MAX, type SbInput, type SbItem } from "../src/sidebar-model.ts";
import type { Task } from "../src/store.ts";

const now = Date.parse("2026-12-10T12:00:00Z");
const today = Date.parse("2026-12-10T00:00:00Z");
const task = (id: string, attention: string, agoMin: number, project = ""): Task =>
  ({ id, card: { taskId: id, persona: "default", title: id, attention, project, projectKey: project ? `github.com/nowledge-co/${project}` : "", updatedAt: new Date(now - agoMin * 60_000).toISOString() } }) as unknown as Task;

function input(over: Partial<SbInput> = {}, sv: Partial<SidebarView> = {}): SbInput {
  const rounds = Array.from({ length: 22 }, (_, i) => task(`r${String(i).padStart(2, "0")}`, "done", i * 60 + 20));
  const tasks = [...rounds, task("s1", "done", 180), task("s2", "done", 240), task("s3", "done", 300), task("s7", "done", 420), task("m1", "working", 2, "mem"), task("m2", "blocked", 10, "mem"), task("m4", "done", 480, "mem"), task("m3", "needs_you", 30, "mem")];
  const groups = [{ id: "g1", name: "Mem 发版", by: "you", persona: "default", order: "side_by_side", members: [{ taskId: "s2" }, { taskId: "s3" }] }] as unknown as TaskGroupView[];
  const keeps = [{ id: "k1", title: "nowledge-co 自动 PR 评审", run: "fresh", taskIds: rounds.map((r) => r.id) }, { id: "k5", title: "Mem release", run: "perItem", taskIds: [] }] as unknown as KeepSheet[];
  const mem = tasks.filter((x) => x.card?.project === "mem");
  return {
    tasks,
    task: () => undefined,
    groups,
    away: new Set(),
    projects: [{ key: "github.com/nowledge-co/mem", name: "mem", tasks: mem }],
    projectOf: (x) => x.card?.projectKey ?? "",
    keeps,
    sv: { pins: [{ kind: "task", id: "s1" }, { kind: "keep", id: "k5" }], order: {}, folded: [], todos: [{ id: "td1", text: "回 Dylan 关于 Bridge 命名的邮件", at: new Date(now - 3600_000).toISOString() }], ...sv },
    hidden: new Set(rounds.map((r) => r.id)),
    finished: (x) => x.card?.attention === "done",
    at: (x) => Date.parse(x.card!.updatedAt),
    today,
    onWay: (x) => x.card?.attention === "working" || x.card?.attention === "blocked",
    going: () => false,
    began: (x) => Date.parse(x.card!.updatedAt),
    orderOf: (g) => g.members.flatMap((m) => ("taskId" in m ? [m.taskId] : [])),
    folded: () => false,
    names: { inprogress: "进行中", pinned: "置顶", recent: "最近" },
    ...over,
  };
}

test("the parts are the person's, in order, and every row stands where it belongs", () => {
  const parts = sidebarParts(input());
  expect(parts.map((p) => p.key)).toEqual(["pinned", "inprogress", "recent", "group:g1", "project:github.com/nowledge-co/mem"]);
  const where = new Map(parts.flatMap((p) => p.rows.map((r) => [r.id, p.key] as const)));
  for (const [id, want] of Object.entries({ s1: "pinned", k5: "pinned", s2: "group:g1", s3: "group:g1", td1: "recent", s7: "recent", m1: "inprogress", m2: "inprogress", m3: "project:github.com/nowledge-co/mem" })) expect([id, where.get(id)]).toEqual([id, want]);
  expect([...where.keys()].some((id) => /^r\d\d$/.test(id))).toBe(false);
});

test("open rows come before finished ones; a task that is done goes back to its project (D1122)", () => {
  const parts = sidebarParts(input());
  for (const p of parts.filter((x) => x.key !== "pinned")) {
    const firstDone = p.rows.findIndex((r) => r.done);
    if (firstDone >= 0) expect(p.rows.slice(firstDone).every((r) => r.done)).toBe(true);
  }
  const i = input();
  (i.tasks.find((x) => x.id === "m1")!.card as { attention: string }).attention = "done";
  expect(sidebarParts(i).find((p) => p.rows.some((r) => r.id === "m1"))?.key).toBe("project:github.com/nowledge-co/mem");
});

test("a pinned group stands for its tasks; a group the person made stays with nothing in it", () => {
  const pinned = sidebarParts(input({}, { pins: [{ kind: "group", id: "g1" }] }));
  expect(pinned.find((p) => p.key === "group:g1")).toBeUndefined();
  expect(pinned.find((p) => p.key === "pinned")!.rows.map((r) => [r.id, !!r.sub])).toEqual([["g1", false], ["s2", true], ["s3", true]]);
  const folded = sidebarParts(input({ folded: (k) => k === "group:g1" }, { pins: [{ kind: "group", id: "g1" }] }));
  expect(folded.find((p) => p.key === "pinned")!.rows.map((r) => r.id)).toEqual(["g1"]);
  const i = input();
  i.groups = [...i.groups, { id: "g2", name: "Wrapped", by: "you", persona: "default", members: [] } as unknown as TaskGroupView];
  expect(sidebarParts(i).some((p) => p.key === "group:g2")).toBe(true);
});

test("yesterday's finished tasks stay (D1082), older ones leave for Past tasks; a part shows five finished, then folds", () => {
  const i = input();
  i.tasks.push(task("yday", "done", 24 * 60), task("old", "done", 3 * 24 * 60));
  expect(sidebarParts(i).some((p) => p.rows.some((r) => r.id === "yday"))).toBe(true);
  expect(sidebarParts(i).some((p) => p.rows.some((r) => r.id === "old"))).toBe(false);
  const many = input();
  for (let n = 0; n < 8; n++) many.tasks.push(task(`d${n}`, "done", 30 + n));
  const recent = sidebarParts(many).find((p) => p.key === "recent")!;
  const s = sbShown(recent, false);
  expect(s.rows.filter((r) => r.done).length).toBe(SB_DONE_MAX);
  expect(s.folded).toBe(recent.rows.filter((r) => r.done).length - SB_DONE_MAX);
  expect(sbShown(recent, true).folded).toBe(0);
});

test("a dragged order is kept, and a move says the part's new order", () => {
  const i = input();
  i.tasks.push(task("w1", "needs_you", 5), task("w2", "needs_you", 6));
  const recent = sidebarParts(i).find((p) => p.key === "recent")!;
  const ids = recent.rows.filter((r) => !r.done).map((r) => r.id);
  const moved = sbMoved(recent.rows, ids[ids.length - 1]!, 0);
  expect(moved[0]).toBe(ids[ids.length - 1]);
  expect(sbOrder(recent.rows, moved).filter((r) => !r.done).map((r) => r.id)).toEqual(moved);
});

// ---------- D1137: what is open on the right is the one row raised on the left ----------

test("a task open that has no row gets one in 最近; one with a row, under its pinned group, gets no second", () => {
  const old = task("old", "done", 5 * 24 * 60);
  const at = (i: SbInput) => sidebarParts(i).flatMap((p) => p.rows.filter((r) => r.id === i.opened!.id).map(() => p.key));
  expect(at(input({ opened: old }))).toEqual(["recent"]);
  const i = input();
  expect(at({ ...i, opened: i.tasks.find((x) => x.id === "m1")! })).toEqual(["inprogress"]);
  const g = input({}, { pins: [{ kind: "group", id: "g1" }] });
  g.opened = g.tasks.find((x) => x.id === "s2")!;
  const parts = sidebarParts(g);
  expect(at(g)).toEqual(["pinned"]);
  expect(sbRaised(parts, { task: "s2" })).toBe("sub:task:s2");
  // Its group folded, the group's row is the one raised.
  g.folded = (k) => k === "group:g1";
  expect(sbRaised(sidebarParts(g), { task: "s2" })).toBe("group:g1");
});

test("one row is raised: the task's own, its pinned group's first; an Auto's place; else All tasks (D1154)", () => {
  const parts = sidebarParts(input());
  expect(sbRaised(parts, { task: "m1" })).toBe("task:m1");
  expect(sbRaised(parts, { task: "m1", keep: "k5" })).toBe("keep:k5"); // pinned, it has a row
  expect(sbRaised(parts, { keep: "k1" })).toBe("place:auto");
  expect(sbRaised(parts, { all: true })).toBe("place:all");
  expect(sbRaised(parts, {})).toBe("");
  const own: SbItem = { kind: "task", id: "s2", task: task("s2", "done", 1), part: "pinned", done: false, at: 0 };
  expect(sbRaised([{ key: "pinned", name: "", rows: [own, { ...own, sub: true }] }], { task: "s2" })).toBe("sub:task:s2");
});

test("the open one is never folded away among the finished", () => {
  const i = input();
  for (let n = 0; n < 8; n++) i.tasks.push(task(`d${n}`, "done", 200 + n));
  const p = sidebarParts(i).find((x) => x.key === "recent")!;
  const last = p.rows.at(-1)!;
  expect(sbShown(p, false).rows).not.toContain(last);
  expect(sbShown(p, false, (r) => r === last).rows).toContain(last);
});

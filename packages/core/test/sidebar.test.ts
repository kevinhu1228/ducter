// D966: the person's sidebar of Tasks, kept on the home: a pin reaches every window and survives a
// restart, a pinned task is Past's star and a star in Past shows as a pin, drag orders and folds are
// kept, and a to-do is jotted, checked off, or handed over (交给{name}去做) as a task in its place.
import { afterEach, expect, test } from "bun:test";
import { focusCols, foldCols, pinHolds, type ServerFrame, type TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { startCore, type Core } from "../src/core.ts";
import { createSidebar } from "../src/sidebar.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const probes = { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }], kind: async () => "laptop" as const };

function boot(dir?: string) {
  const t = dir ? undefined : tempDir();
  const dataDir = dir ?? t!.dir;
  const core = startCore({ dataDir, port: 0, batchMs: 5, deviceProbes: probes });
  if (t) stops.push(t.cleanup);
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  let n = 0;
  const r = {
    harness: { start: async () => ({}) as any, available: async () => [] },
    async openTask(o: { title?: string; brief?: string }): Promise<TaskCard> {
      const id = `t_new${++n}`;
      const title = o.title ?? o.brief ?? "task";
      core.log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title, project: "", place: { kind: "none" }, harness: "claude-code", brief: o.brief ?? title } });
      await Bun.sleep(10);
      return core.tasks.get(id)!;
    },
    send: async () => ({ delivered: "prompted" as const }),
    reopen: async () => ({ delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
    branchChanges: async () => undefined,
  };
  core.setRunner(r as unknown as Runner);
  return { core, dir: dataDir };
}

async function opened(core: Core, id: string, title: string) {
  core.log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title, project: "", place: { kind: "none" }, harness: "claude-code", brief: title } });
  await Bun.sleep(20);
  core.tasks.setState(id, "working", "hot");
}

async function client(core: Core) {
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello" }));
  const until = async <T extends ServerFrame>(pred: (f: ServerFrame) => boolean, ms = 4000): Promise<T> => {
    for (let i = 0; i < ms / 10; i++) {
      const hit = frames.findLast(pred);
      if (hit) return hit as T;
      await Bun.sleep(10);
    }
    throw new Error(`timeout; got ${frames.map((f) => f.t)}`);
  };
  await until((f) => f.t === "on_hand");
  return { send: (f: object) => ws.send(JSON.stringify(f)), until, frames };
}

type OnHandFrame = Extract<ServerFrame, { t: "on_hand" }>;
const side = (f: ServerFrame) => (f as OnHandFrame).onHand.sidebar ?? { pins: [], order: {}, folded: [], todos: [] }; // absent: nothing yet

test("a pin reaches every window, is Past's star, and survives a restart; a star in Past shows as a pin", async () => {
  const { core, dir } = boot();
  await opened(core, "rel", "发 Mem 0.10.134：rc 过了就 GA");
  await opened(core, "conn", "Connect every local AI tool");
  const a = await client(core);
  const b = await client(core);
  a.send({ t: "sidebar", op: "pin", ref: { kind: "task", id: "rel" } });
  a.send({ t: "sidebar", op: "pin", ref: { kind: "keep", id: "kp_babysit" } });
  const seen = await b.until((f) => f.t === "on_hand" && side(f).pins.length === 2);
  expect(side(seen).pins).toEqual([{ kind: "task", id: "rel" }, { kind: "keep", id: "kp_babysit" }]);
  // One fact: a star in Past pins; unstarring unpins.
  a.send({ t: "past_mark", taskId: "conn", patch: { starred: true } });
  const starred = await b.until((f) => f.t === "on_hand" && side(f).pins.some((p) => p.id === "conn"));
  expect(side(starred).pins.map((p) => p.id)).toEqual(["rel", "kp_babysit", "conn"]);
  a.send({ t: "past_mark", taskId: "conn", patch: { starred: false } });
  await b.until((f) => f.t === "on_hand" && !side(f).pins.some((p) => p.id === "conn"));
  // Reorder keeps the set; a reorder never pins.
  a.send({ t: "sidebar", op: "pins", refs: [{ kind: "keep", id: "kp_babysit" }, { kind: "task", id: "conn" }, { kind: "task", id: "rel" }] });
  const re = await b.until((f) => f.t === "on_hand" && side(f).pins[0]?.kind === "keep");
  expect(side(re).pins.map((p) => p.id)).toEqual(["kp_babysit", "rel"]);
  // Folds and a part's drag order are kept too.
  a.send({ t: "sidebar", op: "fold", section: "auto" });
  a.send({ t: "sidebar", op: "order", section: "recent", ids: ["conn", "rel", "conn"] });
  const kept = await b.until((f) => f.t === "on_hand" && side(f).folded.includes("auto") && !!side(f).order.recent);
  expect(side(kept).order.recent).toEqual(["conn", "rel"]);
  await core.stop();
  const again = boot(dir);
  const c = await client(again.core);
  const back = await c.until((f) => f.t === "on_hand");
  expect(side(back).pins.map((p) => p.id)).toEqual(["kp_babysit", "rel"]);
  expect(side(back).folded).toEqual(["auto"]);
  // Unpinning clears the star, so Past no longer shows it as pinned.
  c.send({ t: "sidebar", op: "unpin", ref: { kind: "task", id: "rel" } });
  const un = await c.until((f) => f.t === "on_hand" && side(f).pins.length === 1);
  expect(side(un).pins).toEqual([{ kind: "keep", id: "kp_babysit" }]);
});

test("a to-do: jotted in a part, checked off, and handed over becomes a task in the same place", async () => {
  const { core } = boot();
  await opened(core, "w1", "设计 2026 Wrapped 年度洞察页");
  await opened(core, "w2", "核算 Wrapped 的落地成本");
  const a = await client(core);
  a.send({ t: "task_group", op: "make", taskIds: ["w1", "w2"], name: "Wrapped 年度回顾", clientId: "g-c1" });
  // D1036: a change that carried its id is answered with it, so the Mac that showed it at once settles it.
  const made = await a.until<Extract<ServerFrame, { t: "task_group_result" }>>((f) => f.t === "task_group_result" && f.clientId === "g-c1");
  expect(made.ok).toBe(true);
  a.send({ t: "task_group", op: "rename", groupId: "no-such-group", name: "x", clientId: "g-c2" });
  const refused = await a.until<Extract<ServerFrame, { t: "task_group_result" }>>((f) => f.t === "task_group_result" && f.clientId === "g-c2");
  expect(refused.ok).toBe(false);
  const g = await a.until((f) => f.t === "on_hand" && !!(f as OnHandFrame).onHand.groups?.length);
  const groupId = (g as OnHandFrame).onHand.groups![0]!.id;
  a.send({ t: "sidebar", op: "todo_add", text: "  给 Wrapped   写发布文案 ", groupId, clientId: "c1" });
  const added = await a.until<Extract<ServerFrame, { t: "sidebar_result" }>>((f) => f.t === "sidebar_result" && f.clientId === "c1");
  expect(added.ok).toBe(true);
  const todoId = added.todoId!;
  const withTodo = await a.until((f) => f.t === "on_hand" && side(f).todos.length === 1);
  expect(side(withTodo).todos[0]).toMatchObject({ text: "给 Wrapped 写发布文案", groupId });
  a.send({ t: "sidebar", op: "todo_add", text: "   ", clientId: "c2" });
  expect((await a.until<Extract<ServerFrame, { t: "sidebar_result" }>>((f) => f.t === "sidebar_result" && f.clientId === "c2")).ok).toBe(false);
  a.send({ t: "sidebar", op: "order", section: `group:${groupId}`, ids: ["w1", todoId, "w2"] });
  a.send({ t: "sidebar", op: "todo_hand", todoId, clientId: "c3" });
  const handed = await a.until<Extract<ServerFrame, { t: "sidebar_result" }>>((f) => f.t === "sidebar_result" && f.clientId === "c3", 8000);
  expect(handed.ok).toBe(true);
  const taskId = handed.taskId!;
  const after = await a.until((f) => f.t === "on_hand" && side(f).todos.length === 0 && !!(f as OnHandFrame).onHand.tasks.some((t) => t.taskId === taskId));
  // The task stands where the line stood: in its group, at its place in the order.
  expect(side(after).order[`group:${groupId}`]).toEqual(["w1", taskId, "w2"]);
  expect((after as OnHandFrame).onHand.groups!.find((x) => x.id === groupId)!.members.some((m) => "taskId" in m && m.taskId === taskId)).toBe(true);
});

test("the store: check off, a gone group's to-dos go back to 最近, unreadable file starts empty", () => {
  const t = tempDir();
  stops.push(t.cleanup);
  let now = Date.parse("2026-12-10T10:00:00Z");
  const s = createSidebar({ dataDir: t.dir, now: () => now });
  const r = s.change({ t: "sidebar", op: "todo_add", text: "问 Dylan：mem#12399 修好没", groupId: "g1" });
  expect(r.ok).toBe(true);
  const id = (r as { todoId: string }).todoId;
  s.change({ t: "sidebar", op: "todo_check", todoId: id });
  expect(s.view().todos[0]!.doneAt).toBeTruthy();
  expect(s.todo(id)).toBeUndefined(); // a checked line is not handed over
  s.change({ t: "sidebar", op: "todo_uncheck", todoId: id });
  s.forget({ kind: "group", id: "g1" });
  expect(s.view().todos[0]!.groupId).toBeUndefined();
  s.change({ t: "sidebar", op: "todo_check", todoId: id });
  now += 25 * 3600_000; // checked yesterday: gone today
  expect(s.view().todos).toEqual([]);
  expect(s.change({ t: "sidebar", op: "order", section: "nowhere", ids: [] }).ok).toBe(false);
});

test("D1092: a group's columns in Focus are kept on the home, whole, and go with the group", () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const s = createSidebar({ dataDir: t.dir });
  expect(s.change({ t: "sidebar", op: "layout", groupId: "talk", cols: [["a", "b"], [], ["b", "c"], ["d"], ["e"]] })).toEqual({ ok: true });
  // A task stands once, no empty column, three at most.
  expect(s.view().layouts).toEqual({ talk: [["a", "b"], ["c"], ["d", "e"]] });
  expect(createSidebar({ dataDir: t.dir }).view().layouts).toEqual({ talk: [["a", "b"], ["c"], ["d", "e"]] });
  expect(s.change({ t: "sidebar", op: "layout", groupId: "talk", cols: [] }).ok).toBe(false);
  s.forget({ kind: "group", id: "talk" });
  expect(s.view().layouts).toEqual({});
});

test("D1092: a group's first layout, who joined and left, and a narrow window's fold", () => {
  expect(focusCols(undefined, ["a", "b", "c", "d"])).toEqual([["a"], ["b"], ["c", "d"]]);
  expect(focusCols([["a", "x"], ["b"]], ["a", "b", "new"])).toEqual([["a"], ["b", "new"]]);
  expect(focusCols([["x"]], ["a"])).toEqual([["a"]]);
  expect(focusCols(undefined, [])).toEqual([]);
  const cols = [["a"], ["b"], ["c", "d"]];
  expect(foldCols(cols, 3)).toEqual(cols);
  expect(foldCols(cols, 2)).toEqual([["a"], ["b", "c", "d"]]);
  expect(foldCols(cols, 1)).toEqual([["a", "b", "c", "d"]]);
});

test("D1092: a pinned group holds each of its tasks, as a pinned task holds itself", () => {
  const pins = [{ kind: "group" as const, id: "talk" }, { kind: "task" as const, id: "solo" }];
  expect(pinHolds(pins, "slides", "talk")).toBe(true);
  expect(pinHolds(pins, "solo", undefined)).toBe(true);
  expect(pinHolds(pins, "other", "post")).toBe(false);
  expect(pinHolds(pins, "talk", undefined)).toBe(false);
});

test("D1092: pinning a group keeps its tasks' working copies until it is unpinned", async () => {
  const { core } = boot();
  await opened(core, "slides", "讲稿和幻灯片");
  await opened(core, "demo", "现场演示");
  const a = await client(core);
  a.send({ t: "task_group", op: "make", taskIds: ["slides", "demo"], name: "12 月大会分享", clientId: "g-f1" });
  const made = await a.until<Extract<ServerFrame, { t: "task_group_result" }>>((f) => f.t === "task_group_result" && f.clientId === "g-f1");
  const id = made.groupId!;
  expect(core.tidyHold?.("slides")).toBeUndefined();
  a.send({ t: "sidebar", op: "pin", ref: { kind: "group", id }, clientId: "p1" });
  await a.until((f) => f.t === "sidebar_result" && f.clientId === "p1");
  expect([core.tidyHold?.("slides"), core.tidyHold?.("demo")]).toEqual(["pinned", "pinned"]);
  a.send({ t: "sidebar", op: "layout", groupId: id, cols: [["slides"], ["demo"]], clientId: "l1" });
  await a.until((f) => f.t === "sidebar_result" && f.clientId === "l1" && f.ok);
  await a.until((f) => f.t === "on_hand" && !!side(f).layouts?.[id]);
  a.send({ t: "sidebar", op: "unpin", ref: { kind: "group", id }, clientId: "p2" });
  await a.until((f) => f.t === "sidebar_result" && f.clientId === "p2");
  expect(core.tidyHold?.("slides")).toBeUndefined();
});

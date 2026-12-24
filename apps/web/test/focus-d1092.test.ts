// D1092: 专注 / Focus: the desks from the pins, the tab in front, a tab moved, and the views' keys.
import { expect, test } from "bun:test";
import type { TaskGroupView } from "@ducter/protocol";
import { readMode, writeMode } from "../src/onhand-list.tsx";
import { deskOf, desksOf, looksOf, moveTab, neighbour, phoneRow, shownCols, stepLook } from "../src/focus-model.ts";

const g = (id: string, tasks: string[]) => ({ id, name: id, by: "you", persona: "default", order: "side_by_side", members: tasks.map((taskId) => ({ taskId })), createdAt: "" }) as unknown as TaskGroupView;
const pins = [{ kind: "keep", id: "k" }, { kind: "group", id: "talk" }, { kind: "task", id: "solo" }, { kind: "group", id: "empty" }] as const;

test("a pinned group is its columns, a pinned task one column; an Auto and an empty group are no desk", () => {
  const ds = desksOf({ pins: [...pins], layouts: { talk: [["a", "d"], ["b"]] } }, [g("talk", ["a", "b", "c", "d"]), g("empty", [])]);
  expect(ds.map((d) => [d.key, d.cols])).toEqual([
    ["group:talk", [["a", "d"], ["b", "c"]]],
    ["task:solo", [["solo"]]],
  ]);
  expect(deskOf(ds, "c")?.key).toBe("group:talk");
  expect(deskOf(ds, "elsewhere")).toBeUndefined();
});

test("a task just opened in a group stands there before the home says so", () => {
  const ds = desksOf({ pins: [...pins] }, [g("talk", ["a"])], { id: "new", groupId: "talk" });
  expect(ds[0]!.cols).toEqual([["a"], ["new"]]);
});

test("a new task beside one pinned alone stands beside it at once, before a group of the two has come", () => {
  const ds = desksOf({ pins: [...pins] }, [g("talk", ["a"])], undefined, { ids: ["solo", "new"] });
  expect(deskOf(ds, "new")).toEqual({ key: "task:solo", cols: [["solo"], ["new"]] });
});

test("a task pinned alone and in a pinned group stays on the desk in front", () => {
  const ds = desksOf({ pins: [{ kind: "task", id: "a" }, { kind: "group", id: "talk" }] }, [g("talk", ["a", "b"])]);
  expect(deskOf(ds, "a")?.key).toBe("group:talk");
  expect(deskOf(ds, "a", "task:a")?.key).toBe("task:a");
});

test("columns past the width fold into the last one's tabs; the opened task is in front of its own", () => {
  const cols = [["a", "d"], ["b"], ["c"]];
  expect(shownCols(cols, 3, "d", ["a"]).map((c) => c.front)).toEqual(["d", "b", "c"]);
  expect(shownCols(cols, 2, "a", ["b", "c"])).toEqual([{ tabs: ["a", "d"], front: "a" }, { tabs: ["b", "c"], front: "c" }]);
  expect(shownCols(cols, 1, "b", [])).toEqual([{ tabs: ["a", "d", "b", "c"], front: "b" }]);
});

test("a tab moves within a column, to another, and out to a new one, never past three", () => {
  const cols = [["a", "d"], ["b"]];
  expect(moveTab(cols, "a", { after: "d" })).toEqual([["d", "a"], ["b"]]);
  expect(moveTab(cols, "d", { before: "b" })).toEqual([["a"], ["d", "b"]]);
  expect(moveTab(cols, "b", { after: "a" })).toEqual([["a", "b", "d"]]);
  expect(moveTab(cols, "d", "new")).toEqual([["a"], ["b"], ["d"]]);
  const full = [["a", "d"], ["b"], ["c"]];
  expect(moveTab(full, "d", "new")).toEqual(full);
  expect(moveTab(full, "b", "new")).toEqual([["a", "d"], ["c"], ["b"]]);
  expect(moveTab(cols, "a", { before: "a" })).toEqual(cols);
});

test("when a tab leaves, its neighbour takes the front", () => {
  const cols = [["a", "d"], ["b"]];
  expect(neighbour(cols, "a")).toBe("d");
  expect(neighbour(cols, "d")).toBe("a");
  expect(neighbour(cols, "b")).toBe("a");
  expect(neighbour([["x"]], "x")).toBeUndefined();
});

test("⌘2 goes on and ⌘1 comes back through the views offered", () => {
  const all = looksOf(true, true);
  expect(all).toEqual(["overview", "list", "focus"]);
  expect(stepLook(all, "overview", 1)).toBe("list");
  expect(stepLook(looksOf(false, true), "overview", 1)).toBe("focus");
  expect(stepLook(all, "focus", 1)).toBeUndefined();
  expect(stepLook(all, "focus", -1)).toBe("list");
  expect(stepLook(all, "overview", -1)).toBeUndefined();
});

test("this device keeps the way it looks at Tasks, 专注 too", () => {
  const was = globalThis.localStorage;
  const m = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } });
  try {
    for (const v of ["focus", "list", "overview"] as const) writeMode(v), expect(readMode()).toBe(v);
  } finally {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: was });
  }
});

test("D1132: a phone's one row holds everything pinned, in the person's order, each once", () => {
  const ds = desksOf({ pins: [{ kind: "task", id: "x" }, { kind: "task", id: "a" }, { kind: "group", id: "talk" }, { kind: "task", id: "y" }], layouts: { talk: [["b"], ["a", "c"]] } }, [g("talk", ["a", "b", "c"])]);
  const row = phoneRow(ds);
  expect(row.tabs).toEqual(["x", "a", "b", "c", "y"]);
  expect([...row.starts]).toEqual(["b", "y"]);
  expect(phoneRow(ds.slice(0, 2)).starts.size).toBe(0);
});

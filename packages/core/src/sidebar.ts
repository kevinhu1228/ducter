// D966: the person's sidebar of 任务 / Tasks, kept on the home in <dataDir>/sidebar.json so every
// device and every partner draws the same one: 置顶 / Pinned in the person's order, each part's drag
// order, the parts folded, and 待办 / To-dos. Nothing here is a task: a to-do handed over becomes a
// task through the New task path (ws), and the line lets go. A pinned task is also Past's star, one
// fact kept in both places by core (pin sets the star; a star set in Past shows as a pin).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { SIDEBAR_ORDER_MAX, SIDEBAR_PINS_MAX, SIDEBAR_TODO_LEN, SIDEBAR_TODOS_MAX, cleanCols, sameRef, type SidebarFrame, type SidebarRef, type SidebarTodo, type SidebarView } from "@ducter/protocol";

export const SIDEBAR_FILE = "sidebar.json";
const KINDS = new Set(["task", "group", "keep", "project"]);
/** A checked to-do stays while the day it was checked lasts (a day by the clock is enough here). */
const CHECKED_MS = 24 * 3600_000;

export interface Sidebar {
  view(): SidebarView;
  /** One change from a client (todo_hand is split: `hand` gives the line, `handed` lets it go). */
  change(f: SidebarFrame): { ok: true; todoId?: string } | { ok: false; error: string };
  /** The to-do to hand over, if it is still there and open. */
  todo(todoId: string): SidebarTodo | undefined;
  /** The to-do became this task: the task takes the line's place in its part's order. */
  handed(todoId: string, taskId: string): void;
  /** A task, group, Auto or project that is gone lets go of its pin and its place. */
  forget(ref: SidebarRef): void;
  /** D1137: what stands in a pin's place now (a group's last task, a task opened again as another); its columns too. */
  become(ref: SidebarRef, taskIds: string[]): void;
}

export interface SidebarDeps {
  dataDir: string;
  now?: () => number;
  newId?: () => string;
  /** A task was pinned or unpinned: Past's star follows (core writes the mark). */
  starred?: (taskId: string, on: boolean) => void;
  changed?: () => void;
}

interface Saved {
  pins: SidebarRef[];
  order: Record<string, string[]>;
  folded: string[];
  todos: SidebarTodo[];
  /** D1092: each group's columns in Focus, by group id. */
  layouts?: Record<string, string[][]>;
}

const cleanText = (s: unknown) => [...String(s ?? "").replace(/\s+/g, " ").trim()].slice(0, SIDEBAR_TODO_LEN).join("");
const isRef = (r: unknown): r is SidebarRef => !!r && typeof r === "object" && KINDS.has((r as SidebarRef).kind) && typeof (r as SidebarRef).id === "string" && !!(r as SidebarRef).id;
const isSection = (s: unknown): s is string => typeof s === "string" && /^(inprogress|pinned|recent|auto|group:.+|project:.+)$/.test(s);

export function createSidebar(d: SidebarDeps): Sidebar {
  const file = join(d.dataDir, SIDEBAR_FILE);
  const now = d.now ?? Date.now;
  const newId = d.newId ?? (() => `td_${now().toString(36)}${Math.random().toString(36).slice(2, 7)}`);
  let s: Saved = { pins: [], order: {}, folded: [], todos: [] };
  if (existsSync(file))
    try {
      const j = JSON.parse(readFileSync(file, "utf8")) as Partial<Saved>;
      s = {
        pins: Array.isArray(j.pins) ? j.pins.filter(isRef).slice(0, SIDEBAR_PINS_MAX) : [],
        order: j.order && typeof j.order === "object" ? Object.fromEntries(Object.entries(j.order).filter(([k, v]) => isSection(k) && Array.isArray(v)).map(([k, v]) => [k, (v as unknown[]).filter((x): x is string => typeof x === "string")])) : {},
        folded: Array.isArray(j.folded) ? j.folded.filter(isSection) : [],
        todos: Array.isArray(j.todos) ? j.todos.filter((t): t is SidebarTodo => !!t && typeof t.id === "string" && typeof t.text === "string" && typeof t.at === "string") : [],
      };
      if (j.layouts && typeof j.layouts === "object") {
        const kept = Object.entries(j.layouts).map(([k, v]) => [k, cleanCols(v)] as const).filter(([, v]) => v.length);
        if (kept.length) s.layouts = Object.fromEntries(kept);
      }
    } catch (err) {
      console.warn(`[sidebar] ${file} is unreadable; starting empty:`, (err as Error).message);
    }
  const prune = () => {
    s.todos = s.todos.filter((t) => !t.doneAt || now() - Date.parse(t.doneAt) < CHECKED_MS);
  };
  const save = () => {
    prune();
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify({ version: 1, ...s }) + "\n", { mode: 0o600 });
    renameSync(tmp, file);
    d.changed?.();
  };
  const where = (t: SidebarTodo) => (t.groupId ? `group:${t.groupId}` : t.projectKey ? `project:${t.projectKey}` : "recent");
  const dropFromOrders = (id: string) => {
    for (const k of Object.keys(s.order)) s.order[k] = s.order[k]!.filter((x) => x !== id);
  };
  const find = (id: string | undefined) => (id ? s.todos.find((t) => t.id === id) : undefined);

  return {
    view() {
      prune();
      return structuredClone(s);
    },
    todo(id) {
      const t = find(id);
      return t && !t.doneAt ? structuredClone(t) : undefined;
    },
    handed(todoId, taskId) {
      const t = find(todoId);
      if (!t) return;
      const k = where(t);
      const o = s.order[k];
      if (o) s.order[k] = o.map((x) => (x === todoId ? taskId : x));
      s.todos = s.todos.filter((x) => x !== t);
      save();
    },
    forget(ref) {
      const had = s.pins.length;
      s.pins = s.pins.filter((p) => !sameRef(p, ref));
      dropFromOrders(ref.id);
      if (ref.kind === "group" || ref.kind === "project") {
        const k = `${ref.kind}:${ref.id}`;
        delete s.order[k];
        if (ref.kind === "group" && s.layouts) delete s.layouts[ref.id];
        s.folded = s.folded.filter((x) => x !== k);
        // A to-do in a part that is gone goes back to 最近, never away.
        for (const t of s.todos) if ((ref.kind === "group" && t.groupId === ref.id) || (ref.kind === "project" && t.projectKey === ref.id)) delete t.groupId, delete t.projectKey;
      }
      if (had !== s.pins.length || ref.kind !== "task") save();
    },
    become(ref, taskIds) {
      const at = s.pins.findIndex((p) => sameRef(p, ref));
      const [first] = taskIds;
      if (ref.kind === "task" && first && s.layouts) s.layouts = Object.fromEntries(Object.entries(s.layouts).map(([k, cols]) => [k, cleanCols(cols.map((c) => c.map((id) => (id === ref.id ? first : id))))]));
      if (ref.kind === "group" && s.layouts) delete s.layouts[ref.id];
      if (at >= 0) {
        const next = taskIds.map((id): SidebarRef => ({ kind: "task", id })).filter((r) => !s.pins.some((p) => sameRef(p, r)));
        s.pins.splice(at, 1, ...next);
        for (const r of next) d.starred?.(r.id, true);
      }
      save();
    },
    change(f) {
      switch (f.op) {
        case "pin": {
          if (!isRef(f.ref)) return { ok: false, error: "Nothing to pin." };
          const r = { kind: f.ref.kind, id: f.ref.id };
          s.pins = s.pins.filter((p) => !sameRef(p, r));
          const at = isRef(f.before) ? s.pins.findIndex((p) => sameRef(p, f.before!)) : -1;
          if (at < 0) s.pins.push(r);
          else s.pins.splice(at, 0, r);
          s.pins = s.pins.slice(-SIDEBAR_PINS_MAX);
          if (r.kind === "task") d.starred?.(r.id, true);
          save();
          return { ok: true };
        }
        case "unpin": {
          if (!isRef(f.ref)) return { ok: false, error: "Nothing to unpin." };
          s.pins = s.pins.filter((p) => !sameRef(p, f.ref!));
          if (f.ref.kind === "task") d.starred?.(f.ref.id, false);
          save();
          return { ok: true };
        }
        case "pins": {
          const refs = (f.refs ?? []).filter(isRef);
          // A reorder never pins or unpins: only the ones already pinned, in the new order, the rest after.
          const kept = refs.filter((r) => s.pins.some((p) => sameRef(p, r)));
          s.pins = [...kept, ...s.pins.filter((p) => !kept.some((r) => sameRef(p, r)))];
          save();
          return { ok: true };
        }
        case "order": {
          if (!isSection(f.section)) return { ok: false, error: "That part isn't in the sidebar." };
          s.order[f.section] = [...new Set((f.ids ?? []).filter((x): x is string => typeof x === "string" && !!x))].slice(0, SIDEBAR_ORDER_MAX);
          save();
          return { ok: true };
        }
        case "layout": {
          const cols = cleanCols(f.cols);
          if (!f.groupId || !cols.length) return { ok: false, error: "Nothing to lay out." };
          s.layouts = { ...s.layouts, [f.groupId]: cols };
          save();
          return { ok: true };
        }
        case "fold":
        case "unfold": {
          if (!isSection(f.section)) return { ok: false, error: "That part isn't in the sidebar." };
          s.folded = s.folded.filter((x) => x !== f.section);
          if (f.op === "fold") s.folded.push(f.section);
          save();
          return { ok: true };
        }
        case "todo_add": {
          const text = cleanText(f.text);
          if (!text) return { ok: false, error: "A to-do needs a few words." };
          if (s.todos.filter((t) => !t.doneAt).length >= SIDEBAR_TODOS_MAX) return { ok: false, error: "That's a lot of to-dos; check some off first." };
          const t: SidebarTodo = { id: newId(), text, at: new Date(now()).toISOString(), ...(f.groupId ? { groupId: f.groupId } : f.projectKey ? { projectKey: f.projectKey } : {}) };
          s.todos.push(t);
          save();
          return { ok: true, todoId: t.id };
        }
        case "todo_edit": {
          const t = find(f.todoId);
          const text = cleanText(f.text);
          if (!t) return { ok: false, error: "That to-do isn't there any more." };
          if (!text) return { ok: false, error: "A to-do needs a few words." };
          t.text = text;
          save();
          return { ok: true };
        }
        case "todo_move": {
          const t = find(f.todoId);
          if (!t) return { ok: false, error: "That to-do isn't there any more." };
          dropFromOrders(t.id);
          delete t.groupId;
          delete t.projectKey;
          if (f.groupId) t.groupId = f.groupId;
          else if (f.projectKey) t.projectKey = f.projectKey;
          save();
          return { ok: true };
        }
        case "todo_check":
        case "todo_uncheck": {
          const t = find(f.todoId);
          if (!t) return { ok: false, error: "That to-do isn't there any more." };
          if (f.op === "todo_check") t.doneAt = new Date(now()).toISOString();
          else delete t.doneAt;
          save();
          return { ok: true };
        }
        case "todo_remove": {
          const t = find(f.todoId);
          if (!t) return { ok: true };
          s.todos = s.todos.filter((x) => x !== t);
          dropFromOrders(t.id);
          save();
          return { ok: true };
        }
        case "todo_hand":
          return { ok: false, error: "A to-do is handed over by the home's New task path." };
      }
      return { ok: false, error: "That isn't something the sidebar does." };
    },
  };
}

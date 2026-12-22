// D966 (d): the sidebar of 任务 / Tasks as parts and rows, from what the home sent: 置顶 / Pinned in
// the person's order, 最近 / Recent (loose tasks and to-dos), each group, each project as an
// automatic group, then Auto with one row per Auto. State is a row's mark and right-hand words, never
// a part, so a row never moves when its task changes state. Pure: sidebar.tsx draws it, the tests
// read it. The Mac's sidebarParts (apps/desktop/internal/views/sidebar.go) lays the same parts.
import type { KeepSheet, SidebarRef, SidebarTodo, SidebarView, TaskGroupView } from "@ducter/protocol";
import type { Task } from "./store.ts";

/** A part shows the finished (today and yesterday) up to five, then 还有 n 个做完的. */
export const SB_DONE_MAX = 5;
/** The sidebar stands beside the board from here; narrower, the board's row of names. */
export const SB_FROM = 960;

/** What a row names: a task, an Auto, a to-do, or a pinned group or project. */
export type SbKind = SidebarRef["kind"] | "todo";
export type SbProject = { key: string; name: string; tasks: Task[] };
export interface SbItem {
  kind: SbKind;
  id: string;
  task?: Task;
  keep?: KeepSheet;
  todo?: SidebarTodo;
  group?: TaskGroupView;
  proj?: SbProject;
  /** The part it stands in. */
  part: string;
  /** D1092: a pinned group's own task under its row in 专注 / Focus, … */
  sub?: boolean;
  /** … and whether that group's desk is the one in front (its tasks listed). */
  open?: boolean;
  /** Finished: it recedes after the open rows (a pinned one stays where it is). */
  done: boolean;
  /** When it last came back to the person (ms). */
  at: number;
}
export interface SbPart {
  /** "pinned", "recent", "group:<id>", "project:<key>", "auto". */
  key: string;
  name: string;
  group?: TaskGroupView;
  proj?: SbProject;
  rows: SbItem[];
}

export interface SbInput {
  /** On hand's tasks (every lane but the hidden one), each once. */
  tasks: Task[];
  /** A task not on the board (a pinned one long finished), by id. */
  task: (id: string) => Task | undefined;
  groups: TaskGroupView[];
  /** Groups put away (D454): not parts. */
  away: Set<string>;
  /** The board's projects, in core's order (no 不在项目里, no 电脑上的事). */
  projects: SbProject[];
  /** The project a task stands in ("" none). */
  projectOf: (t: Task) => string;
  keeps: KeepSheet[];
  sv: SidebarView;
  /** An Auto's own rounds, never rows (D966 (1)); the opened one and one that waits stay. */
  hidden: Set<string>;
  finished: (t: Task) => boolean;
  at: (t: Task) => number;
  /** Midnight today (ms): what finished before is in 做过的事. */
  today: number;
  names: { pinned: string; recent: string };
}

export const sbKey = (it: Pick<SbItem, "kind" | "id">) => `${it.kind}:${it.id}`;

/** The board laid into the person's parts; a part with no rows is left out (a group the person made stays). */
export function sidebarParts(i: SbInput): SbPart[] {
  const sv = i.sv;
  const byId = new Map<string, Task>();
  for (const x of i.tasks) if (!byId.has(x.id) && !i.hidden.has(x.id)) byId.set(x.id, x);
  const groups = i.groups.filter((g) => !i.away.has(g.id));
  const memberOf = new Map<string, string>();
  for (const g of groups) for (const m of g.members) if ("taskId" in m) memberOf.set(m.taskId, g.id);
  const parts = new Map<string, SbPart>();
  const order = ["pinned", "recent"];
  parts.set("pinned", { key: "pinned", name: i.names.pinned, rows: [] });
  parts.set("recent", { key: "recent", name: i.names.recent, rows: [] });
  for (const g of groups) {
    const k = `group:${g.id}`;
    parts.set(k, { key: k, name: g.name, group: g, rows: [] });
    order.push(k);
  }
  for (const p of i.projects) {
    const k = `project:${p.key}`;
    if (parts.has(k)) continue;
    parts.set(k, { key: k, name: p.name, proj: p, rows: [] });
    order.push(k);
  }
  parts.set("auto", { key: "auto", name: "Auto", rows: [] });
  order.push("auto");

  const used = new Set<string>();
  // 置顶 / Pinned, in the person's order; a pinned task stays after it finishes.
  for (const p of sv.pins) {
    const it: SbItem = { kind: p.kind, id: p.id, part: "pinned", done: false, at: 0 };
    if (p.kind === "task") {
      const x = byId.get(p.id) ?? i.task(p.id);
      if (!x) continue;
      it.task = x;
      it.done = i.finished(x);
      it.at = i.at(x);
    } else if (p.kind === "group") {
      const g = parts.get(`group:${p.id}`)?.group;
      if (!g) continue;
      it.group = g;
    } else if (p.kind === "project") {
      const pr = parts.get(`project:${p.id}`)?.proj;
      if (!pr) continue;
      it.proj = pr;
    } else if (p.kind === "keep") {
      const k = i.keeps.find((x) => x.id === p.id);
      if (!k) continue;
      it.keep = k;
    } else continue;
    used.add(sbKey(it));
    parts.get("pinned")!.rows.push(it);
  }
  for (const x of byId.values()) {
    if (used.has(`task:${x.id}`)) continue;
    const done = i.finished(x);
    const at = i.at(x);
    // D1082: yesterday's finished stay too; before that it is in 做过的事, found by ⌘K.
    if (done && at < i.today - 24 * 3_600_000) continue;
    let part = "recent";
    const g = memberOf.get(x.id);
    const pk = i.projectOf(x);
    if (g && parts.has(`group:${g}`)) part = `group:${g}`;
    else if (pk && parts.has(`project:${pk}`)) part = `project:${pk}`;
    // A pinned group or project: its one row in 置顶 stands for its tasks.
    if (part.startsWith("group:") && used.has(`group:${part.slice(6)}`)) continue;
    if (part.startsWith("project:") && used.has(`project:${part.slice(8)}`)) continue;
    parts.get(part)!.rows.push({ kind: "task", id: x.id, task: x, part, done, at });
  }
  for (const td of sv.todos) {
    let part = "recent";
    if (td.groupId && parts.has(`group:${td.groupId}`)) part = `group:${td.groupId}`;
    else if (td.projectKey && parts.has(`project:${td.projectKey}`)) part = `project:${td.projectKey}`;
    parts.get(part)!.rows.push({ kind: "todo", id: td.id, todo: td, part, done: !!td.doneAt, at: Date.parse(td.at) || 0 });
  }
  for (const k of i.keeps) {
    if (used.has(`keep:${k.id}`)) continue;
    parts.get("auto")!.rows.push({ kind: "keep", id: k.id, keep: k, part: "auto", done: false, at: Date.parse(k.line?.at ?? "") || 0 });
  }
  const out: SbPart[] = [];
  for (const k of order) {
    const p = parts.get(k)!;
    if (k !== "pinned") p.rows = sbOrder(p.rows, sv.order[k] ?? []);
    // A group the person made stays with nothing in it, unless its row in 置顶 stands for it.
    const mine = p.group?.by === "you" && !used.has(`group:${p.group.id}`);
    if (!p.rows.length && !mine) continue;
    out.push(p);
  }
  return out;
}

/** Open rows first, then today's finished. Among the open, what the person never dragged comes first,
 *  newest come-back first, then the person's order; the finished newest first. */
export function sbOrder(rows: SbItem[], kept: string[]): SbItem[] {
  const pos = new Map(kept.map((id, n) => [id, n + 1]));
  return [...rows].sort((x, y) => {
    if (x.done !== y.done) return x.done ? 1 : -1;
    if (x.done) return y.at - x.at;
    const px = pos.get(x.id) ?? 0;
    const py = pos.get(y.id) ?? 0;
    if (!px && !py) return y.at - x.at;
    if (!px || !py) return px ? 1 : -1;
    return px - py;
  });
}

/** No heads at all while there is one kind of thing (D966). */
export const sbHeads = (parts: SbPart[]) => !(parts.length === 1 && parts[0]!.key === "recent");

/** A part's rows as drawn: the open ones, then today's finished up to five unless opened. */
export function sbShown(p: SbPart, more: boolean): { rows: SbItem[]; folded: number } {
  if (p.key === "pinned") return { rows: p.rows, folded: 0 };
  const open = p.rows.filter((r) => !r.done);
  const done = p.rows.filter((r) => r.done);
  const shown = more || done.length <= SB_DONE_MAX ? done : done.slice(0, SB_DONE_MAX);
  return { rows: [...open, ...shown], folded: done.length - shown.length };
}

/** The ids of a part in their order after `id` moved by `by` (⌥↑ ⌥↓) or onto `to`'s place. */
export function sbMoved(rows: SbItem[], id: string, to: number): string[] {
  const ids = rows.filter((r) => !r.done).map((r) => r.id);
  const from = ids.indexOf(id);
  if (from < 0) return ids;
  ids.splice(from, 1);
  ids.splice(Math.max(0, Math.min(ids.length, to)), 0, id);
  return ids;
}

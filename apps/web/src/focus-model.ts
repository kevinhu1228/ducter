// D1092: 专注 / Focus as data: the desks (each pinned task, and each pinned group with its columns of
// tabs), which desk a task stands on, which tab is in front, and a tab moved. Pure: focus.tsx draws it
// and the tests read it. The Mac lays the same (apps/desktop/internal/views/focus.go).
import { cleanCols, FOCUS_COLS, focusCols, foldCols, type SidebarView, type TaskGroupView } from "@ducter/protocol";

/** One pinned thing opened in Focus. */
export interface Desk {
  /** "task:<id>" or "group:<id>". */
  key: string;
  group?: TaskGroupView;
  /** Its columns, whole, whatever the window's width. */
  cols: string[][];
}

/** A task on its way into a group (just opened there): it stands on the desk before the home says so. */
export interface Joining {
  id: string;
  groupId: string;
}

export const groupTasks = (g: TaskGroupView): string[] => g.members.flatMap((m) => ("taskId" in m ? [m.taskId] : []));

/** Two tasks on their way to a group of their own (a new one beside a task pinned alone); group: it has come. */
export type Pair = { ids: [string, string]; group?: string };

/** The pinned tasks and groups as desks, in the person's order; an empty group is none yet. */
export function desksOf(sv: Pick<SidebarView, "pins" | "layouts">, groups: TaskGroupView[], joining?: Joining, pair?: Pair): Desk[] {
  const out: Desk[] = [];
  for (const p of sv.pins) {
    if (p.kind === "task") out.push({ key: `task:${p.id}`, cols: pair?.ids[0] === p.id ? [[p.id], [pair.ids[1]]] : [[p.id]] });
    if (p.kind !== "group") continue;
    const g = groups.find((x) => x.id === p.id);
    if (!g) continue;
    const ids = groupTasks(g);
    if (joining?.groupId === g.id && !ids.includes(joining.id)) ids.push(joining.id);
    if (ids.length) out.push({ key: `group:${g.id}`, group: g, cols: focusCols(sv.layouts?.[g.id], ids) });
  }
  return out;
}

/** The desk a task stands on: the one in front when it is there too, else its group's, else its own. */
export function deskOf(desks: Desk[], id: string, last = ""): Desk | undefined {
  const has = desks.filter((d) => d.cols.some((c) => c.includes(id)));
  return has.find((d) => d.key === last) ?? has.find((d) => d.group) ?? has[0];
}

/** A phone's one row (D1132): every pinned task and every group's, in the person's order, each once.
 *  starts: the tabs a group begins at, or that stand first after one, where a hairline parts them. */
export function phoneRow(desks: Desk[]): { tabs: string[]; starts: Set<string> } {
  const tabs: string[] = [], starts = new Set<string>();
  let before: Desk | undefined;
  for (const d of desks) {
    const mine = d.cols.flat().filter((id) => !tabs.includes(id));
    if (!mine.length) continue;
    if (before && (before.group || d.group)) starts.add(mine[0]!);
    tabs.push(...mine);
    before = d;
  }
  return { tabs, starts };
}

/** The tab in front of a column: the one this device looked at last, else the first. recent: newest last. */
export function frontOf(col: string[], recent: string[]): string {
  for (let i = recent.length - 1; i >= 0; i--) if (col.includes(recent[i]!)) return recent[i]!;
  return col[0]!;
}

/** The columns a width shows, each with its tab in front; the opened task is always in front of its own. */
export function shownCols(cols: string[][], room: number, open: string, recent: string[]): { tabs: string[]; front: string }[] {
  return foldCols(cols, room).map((tabs) => ({ tabs, front: tabs.includes(open) ? open : frontOf(tabs, recent) }));
}

/** Where a tab goes: before or after another tab (in that one's own column), or a new column at the end. */
export type TabTo = { before: string } | { after: string } | "new";

/** The columns after a tab moved; the same columns when nothing would change. */
export function moveTab(cols: string[][], id: string, to: TabTo): string[][] {
  const rest = cols.map((c) => c.filter((x) => x !== id));
  if (to === "new") {
    if (cols.filter((c) => c.length).length >= FOCUS_COLS && !cols.some((c) => c.length === 1 && c[0] === id)) return cols;
    return cleanCols([...rest, [id]]);
  }
  const next = "before" in to ? to.before : to.after;
  if (next === id) return cols;
  const col = rest.find((c) => c.includes(next));
  if (!col) return cols;
  col.splice(col.indexOf(next) + ("after" in to ? 1 : 0), 0, id);
  return cleanCols(rest);
}

/** The tab that takes the front when one leaves: its neighbour in the column, else the nearest column's. */
export function neighbour(cols: string[][], id: string): string | undefined {
  const at = cols.findIndex((c) => c.includes(id));
  if (at < 0) return cols[0]?.[0];
  const c = cols[at]!;
  const i = c.indexOf(id);
  return c[i + 1] ?? c[i - 1] ?? cols[at - 1]?.[0] ?? cols[at + 1]?.[0];
}

/** Every way of looking offered now, in ⌘2's order: 列表 from its count, 专注 from the first pin. */
export type BoardLook = "overview" | "list" | "focus";
export const looksOf = (list: boolean, focus: boolean): BoardLook[] => ["overview", ...(list ? (["list"] as const) : []), ...(focus ? (["focus"] as const) : [])];
/** ⌘2 one on, ⌘1 one back; undefined past an end (the key is the app's own there). */
export function stepLook(looks: BoardLook[], cur: BoardLook, by: 1 | -1): BoardLook | undefined {
  return looks[Math.max(0, looks.indexOf(cur)) + by];
}

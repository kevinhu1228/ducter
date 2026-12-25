// D1092: 专注 / Focus, the third way of looking at Tasks beside 概览 / Overview and 列表 / List: only what
// the person pinned, laid out as they left it. A pinned group is up to three columns, each a row of
// tabs over one task (its transcript and its own composer); a pinned task is one column. The columns
// are the group's and live on the home; which tab is in front is this device's own. The opened task
// stays the route, so the composer, the workbench, links and Back work as on any opened task. A phone
// has the tabs as one scrolling row. design/on-hand.md "专注 / Focus"; the Mac draws the same.
import { type ComponentChildren, Fragment } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { cutAtWord, FOCUS_COLS, type SidebarFrame, type SidebarView } from "@ducter/protocol";
import { A } from "./app.ts";
import { FullTop } from "./board.tsx";
import { columnsAt } from "./beside.ts";
import { Btn, ChipButton, IconBtn, NavBtn, PlusMark, Seg, TaskLink } from "./controls.tsx";
import { isGoing, pinTask } from "./going.tsx";
import { deskOf, desksOf, looksOf, moveTab, neighbour, phoneRow, shownCols, type BoardLook, type Desk, type Joining, type Pair, type TabTo } from "./focus-model.ts";
import { K } from "./keep.tsx";
import { keyHint } from "./keys-label.ts";
import { Menu, MenuHead, MenuItem, MenuSep } from "./menu.tsx";
import { L, projectStart } from "./onhand.tsx";
import { LIST_FROM, writeMode } from "./onhand-list.tsx";
import { SB, Sidebar } from "./sidebar.tsx";
import { TaskMark } from "./row.tsx";
import { attention, title, type Task } from "./store.ts";
import { PrChip, TaskVerb } from "./task-head.tsx";
import { TaskMenu } from "./task-menu.tsx";
import { shortTitle } from "./transcript.tsx";
import { TaskView } from "./views.tsx";
import { canFillNow, currentSplit, wideNow } from "./fold.ts";
import { Workbench } from "./workbench.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

// ---------- what this device keeps ----------

const KEY = "ducter.focus.v1";
const TIP = "ducter.focus.tip";
const RECENT = 60;
/** last: the desk in front. recent: the tasks looked at in Focus, newest last (each column's front tab). */
const F: { last: string; recent: string[]; joining?: Joining; pair?: Pair } = { last: "", recent: [] };
try {
  const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { last?: unknown; recent?: unknown };
  if (typeof v.last === "string") F.last = v.last;
  if (Array.isArray(v.recent)) F.recent = v.recent.filter((x): x is string => typeof x === "string").slice(-RECENT);
} catch {}

const view = (): Pick<SidebarView, "pins" | "layouts"> => A.S.onHand?.sidebar ?? { pins: [] };
const sidebar = (f: Omit<SidebarFrame, "t">) => A.send({ t: "sidebar", ...f } as SidebarFrame);
/** A layout just asked for, shown at once until the home's own says the same (or says no). */
const asked = new Map<string, string[][]>();

export function desks(): Desk[] {
  const sv = view();
  for (const [g, cols] of asked) if (JSON.stringify(sv.layouts?.[g]) === JSON.stringify(cols)) asked.delete(g);
  const groups = A.S.onHand?.groups ?? [];
  if (F.joining && groups.find((g) => g.id === F.joining!.groupId)?.members.some((m) => "taskId" in m && m.taskId === F.joining!.id)) F.joining = undefined;
  if (F.pair?.group && sv.pins.some((p) => p.kind === "group" && p.id === F.pair!.group)) F.pair = undefined;
  return desksOf(asked.size ? { ...sv, layouts: { ...sv.layouts, ...Object.fromEntries(asked) } } : sv, groups, F.joining, F.pair);
}
const atHand = () => A.S.board().lanes.slice(0, 4).flat().length;
/** 专注 is offered from the first task (D1121: it waited for a pin, then for eight tasks, so someone with
 *  a few running tasks never saw it), and while anything is pinned. */
export const focusOffered = () => desks().length > 0 || atHand() > 0;

/** The desk drawn now: the opened task's, while this device looks at Tasks in 专注: at the whole screen,
 *  or on a phone; never in the pane beside the conversation, nor across a standing fold. */
export function deskNow(): Desk | undefined {
  if (L.mode !== "focus" || A.route.name !== "task") return undefined;
  const s = currentSplit();
  if (A.route.full && canFillNow("task") ? s && !(s.kind === "book" && s.flat && s.gap === 0) : wideNow()) return undefined;
  return deskOf(desks(), A.route.id, F.last);
}

/** The opened task is looked at: its tab is in front of its column from now on, on this device. */
function noteFront(desk: Desk, id: string) {
  if (F.last === desk.key && F.recent.at(-1) === id) return;
  F.last = desk.key;
  F.recent = [...F.recent.filter((x) => x !== id), id].slice(-RECENT);
  try {
    localStorage.setItem(KEY, JSON.stringify({ last: F.last, recent: F.recent }));
  } catch {}
}

/** The task a desk opens on: the one looked at last there. */
function opensOn(d: Desk): string {
  const all = d.cols.flat();
  return [...F.recent].reverse().find((x) => all.includes(x)) ?? all[0]!;
}

// ---------- the ways of looking ----------

/** The task this device came to 专注 from (D1106): the first one it offers to pin. */
let from = "";

/** 概览, 列表 or 专注, kept on this device. 专注 opens the desk last in front. */
export function setLook(m: BoardLook) {
  const over = lookToLook();
  L.mode = m;
  L.picking = false;
  writeMode(m);
  if (m === "focus") {
    const ds = desks();
    const d = ds.find((x) => x.key === F.last) ?? ds[0];
    if (d) return openDesk(d.key, over);
  }
  // D1106: from an opened task or an Auto's page too (the sidebar's choice stands beside both).
  if (A.route.name === "task") from = A.route.id;
  if (A.route.name === "task") return void A.go({ name: "onhand", ...(canFillNow("onhand") ? { full: true } : {}) }, over);
  if (!A.upInPlace?.()) A.changed();
}

/** One way of looking to another is one place: it takes the place's own entry in the history (D1121).
 *  Back from 专注 used to land on the board, which this device draws as 专注, so it went nowhere. */
const lookToLook = () => A.route.name === "onhand" || !!deskNow();

/** Opens a pinned thing in 专注, on the tab looked at last. */
export function openDesk(key: string, over = lookToLook()) {
  const d = desks().find((x) => x.key === key);
  if (!d) return;
  if (L.mode !== "focus") (L.mode = "focus"), writeMode("focus");
  F.last = key;
  A.go({ name: "task", id: opensOn(d), ...(canFillNow("onhand") ? { full: true } : {}) }, over);
}

// 任务 / Tasks opens the way this device looks at it (⌘2, the bar's places): 专注 goes straight to its desk.
A.focusHome = () => {
  if (L.mode !== "focus" || !canFillNow("onhand")) return undefined;
  const ds = desks();
  const d = ds.find((x) => x.key === F.last) ?? ds[0];
  return d && opensOn(d);
};
A.inFocus = () => !!deskNow();

/** 列表 from eight tasks on, whatever project the board is narrowed to. */
export const listOffered = () => atHand() >= LIST_FROM;

/** The way of looking drawn now; undefined beside a task or an Auto's page, which are none of them. */
function lookNow(): BoardLook | undefined {
  if (deskNow()) return "focus";
  if (A.route.name !== "onhand" || K.open) return undefined;
  if (L.mode === "list") return listOffered() ? "list" : "overview";
  return L.mode === "focus" && focusOffered() ? "focus" : "overview";
}

/** Whether there is more than one way to look: from the first task (D1121), or anything pinned. */
export const looksShown = () => looksOf(listOffered(), focusOffered()).length > 1;

/** 概览 列表 专注 (D662, D1092), the one control for the way of looking. D1121: it stands in one place in
 *  every view: at the whole screen in the bar's trail, where 任务 was, beside an opened task too; on a
 *  phone and beside the conversation, in a row of its own under the bar. It stood on the board alone and
 *  then in the sidebar, so 专注 on a phone had no way back, and a folded sidebar hid all three. */
export function Looks() {
  const now = lookNow();
  // Tasks opened while this device looks at them in 专注 goes to its desk (after the first pin too).
  useLayoutEffect(() => {
    if (now === "focus" && A.route.name === "onhand" && !L.find.trim() && desks().length) setLook("focus");
  });
  return <Seg label={t("onhand.view.label")} value={now} options={looksOf(listOffered(), focusOffered()).map((v) => ({ v, label: t(`onhand.${v}`) }))} onPick={setLook} />;
}

/** The row under the bar, outside what scrolls. */
export function LooksRow({ inTask }: { inTask?: boolean }) {
  if (!looksShown()) return null;
  return (
    <div class={`looks-row${inTask ? " in-task" : ""}`}>
      <Looks />
    </div>
  );
}

let tipNow = false;
/** The one line of the first pin, once on this device: under 置顶 until the page is left. */
export function FocusTip() {
  if (!tipNow) {
    try {
      if (localStorage.getItem(TIP) || !desks().length) return null;
      localStorage.setItem(TIP, "1");
    } catch {
      return null;
    }
    tipNow = true;
  }
  return <p class="sb-focus-tip">{t("focus.first")}</p>;
}

/** 专注 with nothing pinned yet (D1099): what it is for, and the tasks at hand, each one press from it. */
export function FocusEmpty() {
  if (desks().length) return null; // the first pin: its desk opens now (Looks)
  const tasks = A.S.board().lanes.slice(0, 4).flat();
  const at = (x: Task) => Date.parse(x.card?.updatedAt ?? "") || 0;
  const rank = (x: Task) => (x.id === from ? -1 : isGoing(x) ? 0 : attention(x) === "working" ? 1 : 2);
  const near = [...new Set(tasks)].sort((a, b) => rank(a) - rank(b) || at(b) - at(a)).slice(0, 5);
  return (
    <div class="focus-empty">
      <h2>{t("focus.empty")}</h2>
      <p>{t("focus.empty.how")}</p>
      <div class="ocards">
        {near.map((x) => (
          <div key={x.id} class="ocard hitem">
            <TaskLink class="omain" id={x.id} full={canFillNow("task")} title={title(x)} onOpen={() => A.go({ name: "task", id: x.id, ...(canFillNow("task") ? { full: true } : {}) })}>
              <TaskMark x={x} />
              <span class="otx">
                <span class="o1">
                  <span class="t">{shortTitle(title(x)) || t("task.unknown")}</span>
                </span>
              </span>
            </TaskLink>
            <Btn kind="secondary" size="sm" label={t("sidebar.pin")} about={title(x)} onClick={() => pinTask(x.id, true)} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- changing a desk ----------

function layout(groupId: string, cols: string[][]) {
  asked.set(groupId, cols);
  sidebar({ op: "layout", groupId, cols });
  A.changed();
}
/** The home said no to a sidebar change: the desk goes back to how the home has it. */
A.focusRefused = () => (asked.clear(), (F.pair = undefined));

function place(desk: Desk, id: string, to: TabTo) {
  if (!desk.group) return;
  const next = moveTab(desk.cols, id, to);
  if (JSON.stringify(next) !== JSON.stringify(desk.cols)) layout(desk.group.id, next);
}

/** 移出分组 / Remove from group: the tab goes, the task stays; Undo puts it back where it stood. */
function takeOut(desk: Desk, id: string) {
  const g = desk.group;
  if (!g) return;
  const was = desk.cols;
  const next = neighbour(was, id);
  A.send({ t: "task_group", op: "remove", groupId: g.id, member: id });
  // Gone from this device's desk at once, never waiting for the home's word.
  for (const m of [...g.members]) if ("taskId" in m && m.taskId === id) g.members.splice(g.members.indexOf(m), 1);
  if (A.route.name === "task" && A.route.id === id) next ? A.showTab(next) : setLook("overview");
  const x = A.S.tasks.get(id);
  A.toast(t("focus.out.done", x ? tabName(x) : t("task.unknown")), { label: t("sidebar.undo"), run: () => {
    const left = was.flat().find((x) => x !== id);
    // D1137: it was a pair: the one left is a pin of its own again, and the two make one anew.
    if (left && !(A.S.onHand?.groups ?? []).some((x) => x.id === g.id)) return void A.focusJoin!(id, `task:${left}`, left);
    A.send({ t: "task_group", op: "add", groupId: g.id, taskIds: [id] });
    layout(g.id, was);
  } }, 8000);
}

/** A task joins the desk: a group's, right after a tab; beside a pinned task, the two make a group. */
A.focusJoin = (id, key, after) => {
  const d = desks().find((x) => x.key === key);
  if (!d || d.cols.some((c) => c.includes(id))) return;
  if (d.group) {
    F.joining = { id, groupId: d.group.id };
    A.send({ t: "task_group", op: "add", groupId: d.group.id, taskIds: [id] });
    layout(d.group.id, moveTab(d.cols, id, after ? { after } : "new"));
    return;
  }
  const first = d.cols[0]![0]!;
  const x = A.S.tasks.get(first);
  const name = cutAtWord(shortTitle(x ? title(x) : ""), 40) || t("onhand.focus");
  const pair: Pair = (F.pair = { ids: [first, id] });
  // The two stand side by side at once; if no group comes of it, the pinned one stands alone again.
  setTimeout(() => F.pair === pair && !pair.group && ((F.pair = undefined), A.changed()), 15_000);
  A.send({ t: "task_group", op: "make", taskIds: [first, id], name });
};

/** ⌘-click, 旁边打开 / Open beside, ⌘\: in 专注 the task joins the desk as a column of its own. */
A.focusBeside = (id) => {
  const d = deskNow();
  if (!d) return false;
  if (!d.cols.some((c) => c.includes(id))) {
    const full = d.cols.length >= FOCUS_COLS;
    A.focusJoin!(id, d.key, full ? d.cols.at(-1)!.at(-1) : undefined);
  }
  if (d.group) A.showTab(id);
  return true;
};

/** The group two tasks just made has arrived: it takes the pinned task's place, each a column. */
function settlePair() {
  const p = F.pair;
  if (!p || p.group) return;
  const g = (A.S.onHand?.groups ?? []).find((x) => p.ids.every((id) => x.members.some((m) => "taskId" in m && m.taskId === id)));
  if (!g) return;
  p.group = g.id; // drawn as the two until the home has pinned the group
  const [first, second] = p.ids;
  const at = { kind: "task" as const, id: first };
  sidebar({ op: "pin", ref: { kind: "group", id: g.id }, before: at });
  sidebar({ op: "unpin", ref: at });
  layout(g.id, [[first], [second]]);
  F.last = `group:${g.id}`;
  A.toast(t("focus.grouped", g.name), { label: t("sidebar.undo"), run: () => (sidebar({ op: "pin", ref: at }), A.send({ t: "task_group", op: "dissolve", groupId: g.id })) }, 8000);
}

/** ＋: a new task here, with the desk's last place and agent (D679), a tab after the one in front. */
function newHere(desk: Desk, after: string) {
  const tasks = desk.cols.flat().map((id) => A.S.tasks.get(id)).filter((x): x is Task => !!x);
  const s = projectStart({ place: undefined, tasks });
  A.openNewTask(s.place, s.harness);
  A.nt.focus = { desk: desk.key, after };
}

// ---------- the tabs ----------

const tabName = (x: Task) => cutAtWord(shortTitle(title(x)), 26) || t("task.unknown");

/** A tab being dragged (a mouse or a pen; a finger scrolls the row). */
type TabDrag = { id: string; x0: number; y0: number; dx: number; dy: number; on: boolean; to?: TabTo };
let drag: TabDrag | null = null;
let droppedAt = 0;

function startTabDrag(e: PointerEvent, desk: Desk, id: string, room: number) {
  if (e.button !== 0 || e.pointerType === "touch" || !desk.group || desk.cols.flat().length < 2) return;
  if ((e.target as Element).closest(".more-menu")) return;
  const d: TabDrag = { id, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, on: false };
  drag = d;
  const move = (ev: PointerEvent) => {
    d.dx = ev.clientX - d.x0;
    d.dy = ev.clientY - d.y0;
    if (!d.on && Math.abs(d.dx) + Math.abs(d.dy) < 5) return;
    d.on = true;
    d.to = tabTarget(desk, id, ev.clientX, ev.clientY, room);
    A.changed();
  };
  const end = (drop: boolean) => {
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
    removeEventListener("pointercancel", off);
    removeEventListener("keydown", esc, true);
    if (drag !== d) return;
    drag = null;
    if (d.on) droppedAt = Date.now();
    if (d.on && drop && d.to) place(desk, id, d.to), A.showTab(id);
    A.changed();
  };
  const up = () => end(true);
  const off = () => end(false);
  const esc = (ev: KeyboardEvent) => ev.key === "Escape" && (ev.preventDefault(), ev.stopPropagation(), end(false));
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", off);
  addEventListener("keydown", esc, true);
}

/** Where a tab let go here goes: beside the tab under it, the end of the column under it, or (at the
 *  row's right edge, while there is room for one more) a new column. */
function tabTarget(desk: Desk, id: string, x: number, y: number, room: number): TabTo | undefined {
  const row = document.querySelector<HTMLElement>(".fcol-row")?.getBoundingClientRect();
  if (!row || x < row.left || x > row.right || y < row.top || y > row.bottom) return undefined;
  const alone = desk.cols.some((c) => c.length === 1 && c[0] === id);
  if (!alone && desk.cols.length < Math.min(FOCUS_COLS, room) && x > row.right - 96) return "new";
  const col = [...document.querySelectorAll<HTMLElement>(".fcol")].find((c) => ((r) => x >= r.left && x < r.right)(c.getBoundingClientRect()));
  const tabs = [...(col?.querySelectorAll<HTMLElement>(".ftab") ?? [])].filter((el) => el.dataset.tab !== id);
  if (!tabs.length) return undefined;
  const next = tabs.find((el) => ((r) => x < r.left + r.width / 2)(el.getBoundingClientRect()));
  return next ? { before: next.dataset.tab! } : { after: tabs.at(-1)!.dataset.tab! };
}

function Tab({ id, start, desk, front, focused, room, more }: { id: string; start?: boolean; desk: Desk; front: boolean; focused: boolean; room: number; more?: ComponentChildren }) {
  const x = A.S.tasks.get(id);
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!front) return;
    const box = el.current?.parentElement;
    if (!box || !el.current) return;
    const a = el.current.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) box.scrollLeft += a.left - b.left - 24;
  }, [front]);
  const d = drag?.on ? drag : null;
  const to = d && d.to && d.to !== "new" ? d.to : undefined;
  const mark = to && "before" in to && to.before === id ? " drop-before" : to && "after" in to && to.after === id ? " drop-after" : "";
  const name = x ? tabName(x) : t("task.unknown");
  const needs = !!x && attention(x) === "needs_you";
  return (
    <div
      ref={el}
      class={`ftab${start ? " start" : ""}${front ? " on" : ""}${focused ? " focus" : ""}${needs ? " needs" : ""}${d?.id === id ? " dragging" : ""}${mark}`}
      data-tab={id}
      style={d?.id === id ? { transform: `translate(${d.dx}px, ${d.dy}px)` } : undefined}
      onPointerDown={(e) => startTabDrag(e, desk, id, room)}
    >
      <button
        type="button"
        class="ftab-b"
        role="tab"
        aria-selected={front}
        tabIndex={front ? 0 : -1}
        title={x ? title(x) : undefined}
        onClick={() => Date.now() - droppedAt > 300 && A.showTab(id)}
      >
        {x && (
          <span class="ftab-m">
            <TaskMark x={x} />
          </span>
        )}
        <span class="ftab-t">{name}</span>
      </button>
      {front && more}
    </div>
  );
}

/** A column's tabs, then ＋. */
function Tabs({ desk, tabs, starts, front, focused, room, menu, trail }: { desk: Desk; tabs: string[]; starts?: Set<string>; front: string; focused: boolean; room: number; menu?: (x: Task) => ComponentChildren; /** In ＋'s place. */ trail?: ComponentChildren }) {
  const x = A.S.tasks.get(front);
  const label = t(desk.group ? "focus.new" : "focus.new.beside");
  return (
    <div class="ftabs">
      <div
        class="ftabs-in"
        role="tablist"
        aria-label={t("focus.tabs")}
        onKeyDown={(e) => {
          const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          const next = by && (e.target as Element).getAttribute("role") === "tab" ? tabs[tabs.indexOf(front) + by] : undefined;
          if (!next) return;
          e.preventDefault();
          const row = e.currentTarget as HTMLElement;
          A.showTab(next);
          requestAnimationFrame(() => row.querySelector<HTMLElement>(".ftab.on .ftab-b")?.focus());
        }}
      >
        {tabs.map((id) => (
          <Tab key={id} id={id} start={starts?.has(id)} desk={desk} front={id === front} focused={focused} room={room} more={x ? menu?.(x) : undefined} />
        ))}
      </div>
      {trail ?? (
        <IconBtn cls="ftab-plus" label={label} tip={label} onClick={() => newHere(desk, front)}>
          <PlusMark />
        </IconBtn>
      )}
    </div>
  );
}

/** What a tab's ⋯ takes it out with: its group, or (a pinned task) its pin. */
const outOf = (desk: Desk, id: string, next?: string) =>
  desk.group ? { label: t("focus.out"), run: () => takeOut(desk, id) } : { label: t("sidebar.unpin"), run: () => (sidebar({ op: "unpin", ref: { kind: "task", id } }), next ? A.showTab(next) : setLook("overview")) };

// ---------- the whole screen ----------

function Column({ desk, tabs, front, open, room, bench }: { desk: Desk; tabs: string[]; front: string; open: string; room: number; bench: boolean }) {
  const task = A.S.tasks.get(front);
  const focused = front === open;
  return (
    <section class={`task-col fcol${focused ? " focus" : ""}`} data-col={front} aria-label={task ? tabName(task) : t("task.unknown")} onFocusIn={() => !focused && !drag && A.showTab(front)}>
      <Tabs desk={desk} tabs={tabs} front={front} focused={focused} room={room} menu={(x) => <TaskMenu task={x} state={tabName(x)} out={outOf(desk, x.id)} />} />
      {task && (
        <div class="ch-acts fcol-acts">
          {/* The workbench's mark is in the tab's ⋯: alone it took a row of its own in every column. */}
          <PrChip task={task} />
          <TaskVerb task={task} />
        </div>
      )}
      <TaskView key={front} id={front} column />
      {focused && bench && task && <Workbench key={front} task={task} sheet over />}
    </section>
  );
}

/** 专注 at the whole screen: the crumbs and the three ways of looking, 置顶 at the left, the desk. */
export function FocusView({ desk, width, bench }: { desk: Desk; width: number; bench: boolean }) {
  const open = A.route.name === "task" ? A.route.id : "";
  const room = columnsAt(width);
  const cols = shownCols(desk.cols, room, open, F.recent);
  noteFront(desk, open);
  L.order = desk.cols.flat(); // ⌘⇧] ⌘⇧[ walk the desk
  useEffect(settlePair);
  // ⌃Tab goes from column to column; ⌘1 is one way of looking back, ⌘2 past the last is the conversation.
  A.focusStep = (by) => {
    const next = cols[cols.findIndex((c) => c.front === open) + by];
    if (next) A.showTab(next.front);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (A.sheet || A.live || e.defaultPrevented || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      if (e.code !== "Digit1" && e.code !== "Digit2") return;
      e.preventDefault();
      if (e.code === "Digit1") setLook(listOffered() ? "list" : "overview");
      else A.go({ name: "conv" });
    };
    addEventListener("keydown", k, true);
    return () => removeEventListener("keydown", k, true);
  }, []);
  const x = A.S.tasks.get(open);
  const name = desk.group?.name ?? (x ? shortTitle(title(x)) : t("onhand.focus"));
  const adding = drag?.on && drag.to === "new";
  return (
    <div class="full focus-full">
      <FullTop desk={{ name, up: () => setLook("overview") }}>
        <NavBtn label={t("newtask.button")} about={`${t("newtask.button")} (${keyHint("⌘N")})`} glyph={<PlusMark />} onClick={() => A.openNewTask()} />
      </FullTop>
      <div class={`sb-board${SB.hidden ? " folded" : ""}`}>
        {!SB.hidden && <Sidebar focus />}
        <div class={`task-cols-row fcol-row${drag?.on ? " dragging" : ""}`} data-cols={cols.length}>
          {cols.map((c, i) => (
            <Column key={i} desk={desk} tabs={c.tabs} front={c.front} open={open} room={room} bench={bench} />
          ))}
          {adding && <div class="fcol-new" role="status" aria-label={t("focus.column")} />}
        </div>
      </div>
    </div>
  );
}

// ---------- the phone ----------

/** 全部 {n} / All {n} (D1132): everything pinned as one list, a group's tasks under its name, each with
 *  its state; then a new task and taking the one in front out. It stays at the row's end as the tabs
 *  scroll under it, so no pinned task is ever out of reach. */
function AllPins({ desk, open, count }: { desk: Desk; open: string; count: number }) {
  const [on, setOn] = useState(false);
  const at = useRef<HTMLSpanElement>(null);
  const seen = new Set<string>();
  const x = A.S.tasks.get(open);
  const out = outOf(desk, open, neighbour([phoneRow(desks()).tabs], open));
  const pick = (run: () => void) => () => (setOn(false), run());
  return (
    <span class="more-menu ftab-all" ref={at}>
      <ChipButton label={t("focus.all", count)} about={t("sidebar.pinned")} menu on={on} onClick={() => setOn(!on)} />
      {on && (
        <Menu class="menu ftab-menu" anchor={at} label={t("sidebar.pinned")} onClose={() => setOn(false)}>
          {desks().map((d) => {
            const mine = d.cols.flat().filter((id) => !seen.has(id) && !!seen.add(id));
            return (
              <Fragment key={d.key}>
                {d.group && mine.length > 0 && <MenuHead>{d.group.name}</MenuHead>}
                {mine.map((id) => {
                  const y = A.S.tasks.get(id);
                  return (
                    <MenuItem key={id} checked={id === open} glyph={y && <span class="ftab-m"><TaskMark x={y} /></span>} onClick={pick(() => A.showTab(id))}>
                      {(y && shortTitle(title(y))) || t("task.unknown")}
                    </MenuItem>
                  );
                })}
              </Fragment>
            );
          })}
          <MenuSep />
          <MenuItem onClick={pick(() => newHere(desk, open))}>{t(desk.group ? "focus.new" : "focus.new.beside")}</MenuItem>
          <MenuItem onClick={pick(out.run)}>{x ? t("focus.of", out.label, tabName(x)) : out.label}</MenuItem>
        </Menu>
      )}
    </span>
  );
}

/** One column: everything pinned as one scrolling row under the task's bar (D1132). A phone has no
 *  sidebar beside the desk, so the row is where the other pinned tasks are; it held the desk's alone. */
export function PhoneTabs({ desk }: { desk: Desk }) {
  const open = A.route.name === "task" ? A.route.id : "";
  noteFront(desk, open);
  useEffect(settlePair);
  const row = phoneRow(desks());
  return <Tabs desk={desk} tabs={row.tabs} starts={row.starts} front={open} focused room={1} trail={<AllPins desk={desk} open={open} count={row.tabs.length} />} />;
}

/** What scrolls sideways by itself keeps the finger (a table, code, a row of chips). */
function sideways(el: Element | null, stop: Element): boolean {
  for (let e = el; e && e !== stop; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true;
  return false;
}

/** A swipe on the transcript steps to the next or the previous tab; the screen's edges stay the system's Back. */
export function useTabSwipe(desk: Desk | undefined, box: { current: HTMLElement | null }) {
  const now = useRef(desk);
  now.current = desk;
  useEffect(() => {
    const el = box.current;
    if (!el || !desk) return;
    let from: { x: number; y: number } | null = null;
    const start = (e: TouchEvent) => {
      const p = e.touches[0]!;
      from = e.touches.length === 1 && p.clientX > 32 && p.clientX < innerWidth - 32 && !sideways(e.target as Element, el) ? { x: p.clientX, y: p.clientY } : null;
    };
    const end = (e: TouchEvent) => {
      const p = e.changedTouches[0]!;
      const f = from;
      from = null;
      if (!f || !now.current || A.route.name !== "task") return;
      const dx = p.clientX - f.x;
      if (Math.abs(dx) < 64 || Math.abs(dx) < 2 * Math.abs(p.clientY - f.y) || !getSelection()?.isCollapsed) return;
      const all = phoneRow(desks()).tabs;
      const next = all[all.indexOf(A.route.id) + (dx < 0 ? 1 : -1)];
      if (next) A.showTab(next);
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchend", end, { passive: true });
    return () => (el.removeEventListener("touchstart", start), el.removeEventListener("touchend", end));
  }, [!!desk, desk && A.route.name === "task" ? A.route.id : ""]);
}

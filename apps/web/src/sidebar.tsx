// D966 (d): the sidebar of 任务 / Tasks on the web and the phone, the person's own and the same on
// every device: 置顶 / Pinned, 最近 / Recent, the groups, each project as an automatic group, then
// Auto with one row per Auto. It stands beside the board and beside an opened task at the whole
// screen; on a phone (and in the pane beside the conversation) the same tree follows 待你处理's cards,
// each item said once. The parts come from sidebar-model.ts; the Mac draws the same
// (apps/desktop/internal/views/sidebar.go). design/on-hand.md "One sidebar the person owns".
import { Fragment, type ComponentChildren } from "preact";
import { createPortal } from "preact/compat";
import { useEffect, useRef } from "preact/hooks";
import { cutAtWord, type SidebarFrame, type SidebarRef, type SidebarView, type TaskGroupView } from "@ducter/protocol";
import { A, routeHash } from "./app.ts";
import { isGoing, StandItems } from "./going.tsx";
import { Btn, Chev, CrossMark, Field, FindOpener, IconBtn, MoreButton, OnHandMark, PlusMark, SidebarHead, SidebarRow, SidebarSub } from "./controls.tsx";
import { Menu, MenuHead, MenuItem, MenuSep } from "./menu.tsx";
import { ago, clock } from "./format.ts";
import { attention, finished, title, type Task } from "./store.ts";
import { shortTitle } from "./transcript.tsx";
import { K, KeepMark, keepBeatWords, openKeep, prefetchKeep, runOf, runWords } from "./keep.tsx";
import { COMPUTERS, doorItems, L, lensGroups, lensName, lensOf, mendingOf, ongoingCount, onTheWay, OTHER, projectStart, prTrouble, readLens, setLens, storyOf, waitNext, waitsForYou, wayCount, wayWords } from "./onhand.tsx";
import { useDwell } from "./alive.tsx";
import { SPLIT_FROM } from "./beside.ts";
import { prRowOf } from "./onhand-pr.tsx";
import { ensureSteps, lastStepAt, QUIET_STEP_MS, turnStart } from "./onhand-brief.tsx";
import { statusOf } from "./seen.ts";
import { openPast } from "./past.tsx";
import { openDid } from "./did.tsx";
import { PartnerMark } from "./partners.tsx";
import { deskNow, desks, FocusTip, openDesk } from "./focus.tsx";
import { SidebarApps } from "./apps-shelf.tsx";
import { keyHint } from "./keys-label.ts";
import { roundIds, SB_FROM, sbHeads, sbKey, sbRaised, sbRowKey, sbShown, sidebarParts, type SbItem, type SbPart } from "./sidebar-model.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** What this device holds while the sidebar is drawn. */
export const SB = {
  /** Parts whose finished rows beyond five are open. */
  more: new Set<string>(),
  /** The part a new to-do is being written in ("" none), and its words. */
  todoAdd: "",
  todoDraft: "",
  /** The to-do edited in place, and its words. */
  todoEdit: "",
  editDraft: "",
  /** A group named in place (just made, or 重命名), and its words. */
  rename: "",
  renameDraft: "",
  /** D1023: the task renamed in place, and its new name. */
  taskName: "",
  taskNameDraft: "",
  /** A task just put in a new group: that group opens its name once it arrives. */
  nameNext: "",
  /** ⌃⌘S: folded beside an opened task (this device), or shown where it folds by width. */
  hidden: false,
  shown: false,
  /** The menu open: its row or head, where the pointer was (or its ⋯). */
  menu: null as null | { key: string; x: number; y: number },
  /** The row being dragged. */
  drag: null as null | Drag,
  /** A drag just ended: the click that follows it opens nothing. */
  dropped: 0,
};
type Drag = { key: string; it: SbItem; x0: number; y0: number; dy: number; on: boolean; slots: Slot[]; from: DOMRect };
type Slot = { key: string; part: string; head: boolean; it?: SbItem; r: DOMRect };

const TIP = "ducter.sidebar.tip";
/** A partner's filing says its one line for this long (D966 (3)). */
const FILED_MS = 12 * 3600_000;

export const sidebarView = (): SidebarView => A.S.onHand?.sidebar ?? { pins: [], order: {}, folded: [], todos: [] };
/** Whether a part is folded: as the person just asked, until the home's sidebar says the same. */
const foldedOf = (key: string) => {
  const home = sidebarView().folded.includes(key);
  const want = A.sbFold.get(key);
  if (want === undefined) return home;
  if (want === home) A.sbFold.delete(key);
  return want;
};
const send = (f: Omit<SidebarFrame, "t">) => A.send({ t: "sidebar", ...f } as SidebarFrame);
const pinned = (kind: string, id: string) => sidebarView().pins.some((p) => p.kind === kind && p.id === id);
const todayStart = () => new Date(new Date().setHours(0, 0, 0, 0)).getTime();
const atOf = (x: Task) => Date.parse(x.card?.updatedAt ?? "") || 0;

/** The board laid into the sidebar's parts, as this device has it now. */
export function currentParts(): SbPart[] {
  const b = A.S.board();
  const tasks = b.lanes.slice(0, 4).flat();
  const keeps = A.S.onHand?.keeps ?? [];
  const opened = A.route.name === "task" ? A.route.id : "";
  // D966 (1): an Auto's rounds are never rows; one that waits for the person, or the round opened now, stays.
  const rounds = roundIds(keeps);
  const hidden = new Set(tasks.filter((x) => x.id !== opened && rounds.has(x.id) && !waitsForYou(x)).map((x) => x.id));
  const projects = lensGroups()
    .filter((g) => g.key !== OTHER && g.key !== COMPUTERS)
    .map((g) => ({ key: g.key, name: g.name, tasks: g.tasks }));
  return sidebarParts({
    tasks,
    task: (id) => A.S.tasks.get(id),
    groups: A.S.onHand?.groups ?? [],
    away: new Set([...(A.S.onHand?.away ?? []), ...A.S.awayNow]),
    projects,
    projectOf: (x) => {
      const k = lensOf(x);
      return k === OTHER || k === COMPUTERS ? "" : k;
    },
    keeps,
    sv: sidebarView(),
    hidden,
    finished: (x) => finished(x) && !waitsForYou(x) && !onTheWay(x), // D1099
    onWay: onTheWay,
    wayCount: wayCount(""),
    going: isGoing,
    began: (x) => Date.parse(x.card?.openedAt ?? "") || 0,
    at: atOf,
    today: todayStart(),
    ...((x) => (x && (x.card || x.open) ? { opened: x } : {}))(A.S.tasks.get(opened)),
    names: { inprogress: t("sidebar.way"), pinned: t("sidebar.pinned"), recent: t("sidebar.recent") },
  });
}

/** D1092: 置顶 / Pinned alone, as 专注 / Focus's sidebar: the desk in front is open to its tasks, in the
 *  order they stand on it, so the row and the tab are found the same way. */
export function focusParts(): SbPart[] {
  const p = currentParts().find((x) => x.key === "pinned");
  if (!p) return [];
  const now = deskNow()?.key;
  const all = desks();
  const rows = p.rows.flatMap((it): SbItem[] => {
    const d = it.group && all.find((x) => x.key === `group:${it.group!.id}`);
    // D1137: only what opens here stands here: a project, or a group with no task in it, would leave Focus.
    if (!d) return it.group || it.proj ? [] : [it];
    const open = d.key === now;
    if (!open) return [{ ...it, open }];
    const subs = d.cols.flat().flatMap((id) => ((x) => (x ? [{ kind: "task" as const, id, task: x, part: "pinned", done: false, at: atOf(x), sub: true }] : []))(A.S.tasks.get(id)));
    return [{ ...it, open }, ...subs];
  });
  return [{ ...p, rows }];
}

/** The tasks in the sidebar's order, for ⌘⇧] ⌘⇧[ beside an opened task. */
export function sidebarOrder(parts = currentParts()): string[] {
  const out: string[] = [];
  for (const p of parts) for (const r of p.rows) if (r.task && !out.includes(r.task.id)) out.push(r.task.id);
  return out;
}

A.taskOrder = () => sidebarOrder();

// ---------- what a row says ----------

/** A task row's right-hand words: how long at it, whom it waits on, else when it changed. */
function rowTime(x: Task, now = Date.now()): string {
  const a = attention(x);
  if (a === "working" || a === "queued") {
    const at = turnStart(x);
    if (!Number.isFinite(at)) return "";
    const m = Math.max(0, Math.floor((now - at) / 60_000));
    return m < 1 ? t("time.now") : m < 60 ? t("time.min", m) : t("time.hour", Math.floor(m / 60));
  }
  const bw = a === "blocked" ? A.S.bridgeWaitFor(x.id) : undefined;
  if (bw && (bw.to || bw.agent)) return t("onhand.wait.agent", bw.to || bw.agent || "");
  const at = atOf(x);
  if (!at) return "";
  return at >= todayStart() ? clock(x.card!.updatedAt) : ago(A.L, x.card?.updatedAt, now);
}

/** A row's title, right-hand words and second line: what asks or why it stopped, and (D1122) where a task
 *  on its way stands. */
export function rowWords(it: SbItem): { title: string; full: string; right: string; second: string; tone?: "needs" | "failed" } {
  if (it.task) {
    const x = it.task;
    const full = title(x);
    const out = { title: shortTitle(full) || t("task.unknown"), full, right: rowTime(x), second: "", tone: undefined as "needs" | "failed" | undefined };
    if (waitsForYou(x)) {
      const s = storyOf(x);
      out.second = s.words;
      out.tone = s.tone === "failed" || attention(x) === "failed" ? "failed" : "needs";
      // D966 (5): never 它说: the report's own first line, until its gist comes (e).
      if (s.tone === "said") out.second = (x.card?.lastReport?.summary ?? "").trim().split("\n")[0] ?? "";
      // A question asked: the question itself, as the Mac's row says it.
      const q = x.card?.lastReport?.questions?.find((y) => y.blocking) ?? x.card?.lastReport?.questions?.[0];
      if (q?.text && attention(x) === "needs_you") out.second = q.text;
    } else if (onTheWay(x)) {
      const w = wayWords(x);
      out.second = w.words;
      out.tone = w.tone;
    }
    return out;
  }
  if (it.keep) {
    const k = it.keep;
    // D988 (amends D966 (5) for an Auto, as the Mac's row): a round at work says where it stands on
    // the right (正在做, 在等, 这一轮没响应) and what it is doing now on its second line; an ask wins.
    const run = runOf(k)?.run;
    const right = run ? (run.state === "away" ? t("keep.beat.awayShort") : runWords(run).text) : keepBeatWords(k);
    return { title: k.title, full: k.title, right, second: k.asks ? t("keep.asks", k.asks) : (run?.now ?? ""), tone: k.asks ? "needs" : undefined };
  }
  if (it.todo) return { title: it.todo.text, full: it.todo.text, right: "", second: "" };
  if (it.group) {
    const n = it.group.members.filter((m) => "taskId" in m && A.S.tasks.has(m.taskId) && (!finished(A.S.tasks.get(m.taskId)!) || isGoing(A.S.tasks.get(m.taskId)!))).length;
    return { title: it.group.name, full: it.group.name, right: n ? String(n) : "", second: "" };
  }
  if (it.proj) return { title: it.proj.name, full: it.proj.name, right: it.proj.tasks.length ? String(it.proj.tasks.length) : "", second: "" };
  return { title: "", full: "", right: "", second: "" };
}

// ---------- the marks, drawn on the ground ----------

const Glyph = ({ d, fill, ring }: { d?: string; fill?: string; ring?: string }) => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
    <circle cx="10" cy="10" r="8.4" fill={fill ?? "none"} stroke={ring ?? "none"} stroke-width="1.6" />
    {d && <path d={d} fill="none" stroke="var(--surface)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />}
  </svg>
);
const TICK = "M5.6 10.4l3 3L14.4 7.4";
const CROSS = "M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4";
const BANG = "M10 5.6v5.4M10 14.1v.3";

/** A wait's ring, filling toward its next look. */
const WaitRing = ({ frac }: { frac: number }) => {
  const c = 2 * Math.PI * 7;
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" class="sb-ring">
      <circle cx="10" cy="10" r="7" fill="none" stroke="var(--waiting-ink)" stroke-opacity="0.45" stroke-width="1.8" />
      {frac > 0 && <circle cx="10" cy="10" r="7" fill="none" stroke="var(--waiting-ink)" stroke-width="1.8" stroke-dasharray={`${c * Math.min(1, frac)} ${c}`} transform="rotate(-90 10 10)" stroke-linecap="round" />}
    </svg>
  );
};

/** A to-do's mark: a dashed ring, nothing in it yet; checked, the quiet tick. */
const TodoRing = ({ done }: { done: boolean }) =>
  done ? (
    <Glyph fill="var(--ink-muted)" d={TICK} />
  ) : (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <circle cx="10" cy="10" r="6.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.6 1.55" />
    </svg>
  );

/** A project's mark: a drawn repository (a book with its ribbon). */
const RepoMark = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="var(--ink-soft)" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
    <path d="M5 4.5h9.5v11H6.6A1.6 1.6 0 0 1 5 13.9z" />
    <path d="M5 13.9a1.6 1.6 0 0 1 1.6-1.6h7.9M8.5 15.5v2l1.2-.9 1.2.9v-2" />
  </svg>
);

function RowMark({ it }: { it: SbItem }) {
  // D1092: in 专注 / Focus a pinned group opens as its desk, its tasks under it: a chevron says which.
  if (it.group && it.open !== undefined)
    return (
      <span class="sb-glyph sb-desk">
        <Chev open={it.open} />
      </span>
    );
  if (it.keep) return <KeepMark life={it.keep.life} size={20} />;
  if (it.todo) return <TodoRing done={it.done} />;
  if (it.group)
    return (
      <span class="sb-glyph">
        <OnHandMark />
      </span>
    );
  if (it.proj) return <RepoMark />;
  return <TaskMark x={it.task!} />;
}

/** A task's state, drawn on the ground: a row's mark here and a tab's in 专注 / Focus. */
export function TaskMark({ x }: { x: Task }) {
  const a = attention(x);
  if (mendingOf(x)) return <span class="sb-peb" />;
  if (a === "failed") return <Glyph fill="var(--failed-dot)" d={CROSS} />;
  if (a === "needs_you" || waitsForYou(x)) return <Glyph fill="var(--needs-dot)" d={BANG} />;
  if (a === "working" || a === "queued") {
    const last = Math.max(lastStepAt(x) || 0, turnStart(x) || 0);
    const still = !!last && Date.now() - last >= QUIET_STEP_MS;
    return <span class={`sb-peb${still ? " still" : ""}`} />;
  }
  // D1122: a PR in trouble that nothing is working on is red at a glance, never the calm ring of a wait.
  if (onTheWay(x) && prTrouble(x)) return <Glyph fill="var(--failed-dot)" d={CROSS} />;
  if (a === "blocked" || prRowOf(x)) return <WaitRing frac={waitNext(A.S.waiterFor(x.id)).frac} />;
  if (a === "done" || a === "done_claimed") {
    const fresh = statusOf(x.id, a, x.card?.updatedAt) === "new";
    return <Glyph fill={fresh ? "var(--done-dot)" : "color-mix(in srgb, var(--ink-muted) 70%, transparent)"} d={TICK} />;
  }
  return <WaitRing frac={0} />;
}

// ---------- doing things ----------

/** Pin or unpin; the first pin on this device says its one line, once. */
export function pin(ref: SidebarRef, on: boolean) {
  send({ op: on ? "pin" : "unpin", ref });
  if (!on) return;
  try {
    if (localStorage.getItem(TIP)) return;
    localStorage.setItem(TIP, "1");
  } catch {}
  // D1092: a task or a group says it under itself in 置顶, with the view it opens (FocusTip).
  if (ref.kind !== "task" && ref.kind !== "group") A.toast(t("sidebar.pin.first"), undefined, 4000);
}

/** The group a task is in ("" none). */
export function groupOfTask(id: string): string {
  return (A.S.onHand?.groups ?? []).find((g) => g.members.some((m) => "taskId" in m && m.taskId === id))?.id ?? "";
}

/** The person's group from rows; its name opens in place with the guess (⏎ keeps it, Esc too). */
export function newGroup(ids: string[], name: string) {
  A.send({ t: "task_group", op: "make", taskIds: ids, name: cutAtWord(name, 40) });
  if (ids[0]) SB.nameNext = ids[0];
  A.changed();
}

/** 删除分组（任务都留着） / Delete group (D1023): its tasks go back where they were, 撤销 / Undo for 8 s. */
function ungroup(g: TaskGroupView) {
  A.send({ t: "task_group", op: "dissolve", groupId: g.id });
  const ids = g.members.flatMap((m) => ("taskId" in m ? [m.taskId] : []));
  A.toast(t("sidebar.group.deleted", g.name), { label: t("sidebar.undo"), run: () => A.send({ t: "task_group", op: "make", name: g.name, taskIds: ids, persona: g.persona }) }, 8000);
}

const lensOnFor = (p: Pick<SbPart, "group" | "proj">) => A.route.name === "onhand" && !K.open && (p.group ? L.group === p.group.id : !!p.proj && !L.group && readLens() === p.proj.key);

/** A group's or project's head narrows the board (a second press lets go). */
function narrow(p: Pick<SbPart, "group" | "proj">) {
  const on = lensOnFor(p);
  L.group = "";
  setLens("");
  if (!on) {
    if (p.group) L.group = p.group.id;
    else if (p.proj) setLens(p.proj.key);
  }
  if (K.open) K.open = "";
  if (A.route.name !== "onhand") A.go({ name: "onhand", full: true });
  else A.changed();
}

/** What a row's tap opens (D542): its task, its Auto's page, a to-do's words, a group's or project's board. */
function openItem(it: SbItem, beside = false) {
  if (Date.now() - SB.dropped < 300) return;
  // D685 said ⌘-click on the rail's row; D1122: the sidebar that took its place does it too.
  if (it.task && beside && canBeside()) return void A.openBeside(it.task.id);
  if (it.task) return void A.go({ name: "task", id: it.task.id, full: true });
  if (it.keep) {
    if (A.route.name !== "onhand" || !A.route.full) A.go({ name: "onhand", full: true });
    return void openKeep(it.keep.id);
  }
  if (it.todo) return void ((SB.todoEdit = it.todo.id), (SB.editDraft = it.todo.text), A.changed());
  // D1092: a pinned group is a desk: it opens laid out as it was left (an unpinned one's head narrows).
  if (it.group && it.part === "pinned" && desks().some((d) => d.key === `group:${it.group!.id}`)) return openDesk(`group:${it.group.id}`);
  if (it.group || it.proj) narrow(it);
}

/** ⌘J: the next thing that needs the person after the one open. */
export function nextNeeds() {
  const items = doorItems();
  if (!items.length) return;
  const cur = A.route.name === "task" ? A.route.id : "";
  const at = items.findIndex((i) => i.taskId === cur);
  for (let n = 1; n <= items.length; n++) {
    const it = items[(at + n + items.length) % items.length]!;
    if (it.taskId && A.S.tasks.has(it.taskId)) return void A.go({ name: "task", id: it.taskId, full: true });
    const k = it.keepId ?? it.keepOf;
    if (k) {
      A.go({ name: "onhand", full: true });
      return void openKeep(k);
    }
  }
  A.go({ name: "onhand", full: true });
}

function todoMove(id: string, part: string) {
  send({ op: "todo_move", todoId: id, ...(part.startsWith("group:") ? { groupId: part.slice(6) } : part.startsWith("project:") ? { projectKey: part.slice(8) } : {}) });
}

/** ⌥↑ ⌥↓: a row one place up or down in its part. */
function step(parts: SbPart[], it: SbItem, by: number) {
  const p = parts.find((x) => x.key === it.part);
  if (!p) return;
  const rows = p.rows.filter((r) => !r.done || p.key === "pinned");
  const i = rows.findIndex((r) => sbKey(r) === sbKey(it));
  const j = i + by;
  if (i < 0 || j < 0 || j >= rows.length) return;
  [rows[i], rows[j]] = [rows[j]!, rows[i]!];
  if (p.key === "pinned") send({ op: "pins", refs: rows.map((r) => ({ kind: r.kind as SidebarRef["kind"], id: r.id })) });
  else send({ op: "order", section: p.key, ids: rows.map((r) => r.id) });
}

/** The row the keys act on: the focused row's, else the opened task's. */
function current(parts: SbPart[]): SbItem | undefined {
  const el = document.activeElement?.closest?.("[data-sb]") as HTMLElement | null;
  const want = el?.dataset.sb ?? (A.route.name === "task" ? `task:${A.route.id}` : "");
  for (const p of parts) for (const r of p.rows) if (sbKey(r) === want) return r;
  return undefined;
}

const typing = () => {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
};

/** D966 (7): ⌃⌘S shows or hides the sidebar; ⌘J the next that needs you; ⇧P pin, ⇧G group, ⇧T
 *  to-do; in the sidebar ↑↓ / j k walk the rows, → ← fold, ⌥↑ ⌥↓ move. Installed once (main.tsx). */
export function sidebarKey(e: KeyboardEvent) {
  if (e.defaultPrevented || A.sheet) return;
  const r = A.route;
  const there = r.name === "onhand" || r.name === "task";
  if (!there || !r.full) return;
  if (e.ctrlKey && e.metaKey && !e.shiftKey && !e.altKey && e.code === "KeyS") {
    e.preventDefault();
    toggleSidebar();
    return;
  }
  if (SB.drag && e.key === "Escape") {
    e.preventDefault();
    endDrag(false);
    return;
  }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.code === "KeyJ") {
    e.preventDefault();
    nextNeeds();
    return;
  }
  if (typing() || e.metaKey || e.ctrlKey) return;
  const parts = currentParts();
  const cur = current(parts);
  if (e.shiftKey && !e.altKey && e.code === "KeyT") {
    e.preventDefault();
    SB.todoAdd = cur && (cur.part.startsWith("group:") || cur.part.startsWith("project:")) ? cur.part : "recent";
    SB.todoDraft = "";
    A.changed();
    return;
  }
  if (cur && e.shiftKey && !e.altKey && e.code === "KeyP" && !cur.todo) {
    e.preventDefault();
    pin({ kind: cur.kind as SidebarRef["kind"], id: cur.id }, !pinned(cur.kind, cur.id));
    return;
  }
  if (cur?.task && e.shiftKey && !e.altKey && e.code === "KeyG") {
    e.preventDefault();
    if (!groupOfTask(cur.task.id)) newGroup([cur.task.id], shortTitle(title(cur.task)));
    return;
  }
  const inSb = !!(document.activeElement as HTMLElement | null)?.closest?.(".sb");
  if (!inSb) return;
  if (cur && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    e.preventDefault();
    step(parts, cur, e.key === "ArrowUp" ? -1 : 1);
    return;
  }
  const dir = e.key === "ArrowDown" || e.key === "j" ? 1 : e.key === "ArrowUp" || e.key === "k" ? -1 : 0;
  if (dir && !e.altKey) {
    const all = [...document.querySelectorAll<HTMLElement>(".sb .sb-main, .sb .sb-chev")];
    const i = all.indexOf(document.activeElement as HTMLElement);
    const next = all[Math.max(0, Math.min(all.length - 1, i + dir))];
    if (next) (e.preventDefault(), next.focus());
    return;
  }
  const chev = (document.activeElement as HTMLElement | null)?.closest?.(".sb-head")?.querySelector<HTMLElement>(".sb-chev");
  if (chev && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
    const open = chev.getAttribute("aria-expanded") === "true";
    if ((e.key === "ArrowLeft") === open) (e.preventDefault(), chev.click());
  }
}

/** ⌃⌘S: beside an opened task, hide or show the sidebar on this device. */
export function toggleSidebar() {
  if (A.route.name === "task" && !A.inFocus?.()) {
    if (sidebarBesideTask(innerWidth >= 1120)) (SB.hidden = true), (SB.shown = false);
    else (SB.hidden = false), (SB.shown = true);
  } else SB.hidden = !SB.hidden;
  A.changed();
}

/** Beside an opened task at the whole screen: shown where the window has the room, unless folded. */
export const sidebarBesideTask = (roomy: boolean) => (roomy ? !SB.hidden : SB.shown);

// ---------- the drag ----------

function startDrag(e: PointerEvent, it: SbItem) {
  if (e.button !== 0 || e.pointerType === "touch" || it.group || it.proj) return;
  if ((e.target as Element).closest(".sb-more, .sb-check")) return;
  const row = (e.currentTarget as HTMLElement).closest(".sb-row") as HTMLElement | null;
  if (!row) return;
  const d: Drag = { key: sbKey(it), it, x0: e.clientX, y0: e.clientY, dy: 0, on: false, slots: [], from: row.getBoundingClientRect() };
  SB.drag = d;
  const move = (ev: PointerEvent) => {
    if (SB.drag !== d) return done();
    d.dy = ev.clientY - d.y0;
    if (!d.on && Math.abs(d.dy) + Math.abs(ev.clientX - d.x0) < 4) return;
    if (!d.on) {
      d.on = true;
      d.slots = [...document.querySelectorAll<HTMLElement>(".sb [data-sb], .sb [data-sbpart]")].map((el) => {
        const key = el.dataset.sb ?? "";
        const part = el.dataset.sbpart ?? el.closest<HTMLElement>("[data-part]")?.dataset.part ?? "";
        return { key, part, head: !!el.dataset.sbpart, it: key ? findItem(key, part) : undefined, r: el.getBoundingClientRect() };
      });
    }
    // Past the list's edge it scrolls.
    const list = row.closest(".sb-list") as HTMLElement | null;
    if (list) {
      const b = list.getBoundingClientRect();
      if (ev.clientY < b.top + 24) list.scrollTop -= 8;
      else if (ev.clientY > b.bottom - 24) list.scrollTop += 8;
    }
    A.changed();
  };
  const up = () => {
    done();
    endDrag(true);
  };
  const done = () => {
    removeEventListener("pointermove", move);
    removeEventListener("pointerup", up);
  };
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
}

let partsNow: SbPart[] = [];
const findItem = (key: string, part: string) => partsNow.find((p) => p.key === part)?.rows.find((r) => sbKey(r) === key);

/** The slot under the dragged row's middle. */
function target(d: Drag): Slot | undefined {
  const y = d.from.top + d.from.height / 2 + d.dy;
  return d.slots.find((s) => s.key !== d.key && y >= s.r.top && y < s.r.bottom);
}
/** In the middle half of the target row (onto it), not at its edge (between). */
const onto = (d: Drag, s: Slot) => {
  const y = d.from.top + d.from.height / 2 + d.dy;
  const q = s.r.height / 4;
  return y >= s.r.top + q && y < s.r.bottom - q;
};

function endDrag(drop: boolean) {
  const d = SB.drag;
  SB.drag = null;
  if (d?.on) SB.dropped = Date.now();
  if (d?.on && drop) {
    const s = target(d);
    if (s) dropAt(d, s);
  }
  A.changed();
}

function dropAt(d: Drag, s: Slot) {
  const it = d.it;
  const ref = { kind: it.kind as SidebarRef["kind"], id: it.id };
  if (s.part === "pinned" && (s.head || it.part !== "pinned") && !(it.task && s.it?.group && onto(d, s))) {
    if (!it.todo) pin(ref, true);
    return;
  }
  // D1092: onto a pinned group's row: it joins that group.
  if (it.task && s.it?.group && onto(d, s)) return void A.send({ t: "task_group", op: "add", groupId: s.it.group.id, taskIds: [it.task.id] });
  if (s.head && s.part.startsWith("group:") && it.task) return void A.send({ t: "task_group", op: "add", groupId: s.part.slice(6), taskIds: [it.task.id] });
  if (s.head && it.todo) return void todoMove(it.todo.id, s.part);
  if (s.head) return; // a part that takes no row by a drag (a project, Auto): it springs back
  if (s.it?.keep || (it.keep && s.part !== "auto")) return; // an Auto takes no drop
  if (it.task && s.it?.task && onto(d, s) && s.part !== "pinned") {
    const g = groupOfTask(s.it.task.id);
    if (g) {
      if (g !== groupOfTask(it.task.id)) A.send({ t: "task_group", op: "add", groupId: g, taskIds: [it.task.id] });
      return;
    }
    return newGroup([s.it.task.id, it.task.id], shortTitle(title(s.it.task)));
  }
  if (s.part === "inprogress" || s.part === "needs") return; // its order is when each was opened
  if (s.part === it.part) return reorder(d, s);
  if (it.todo) return todoMove(it.todo.id, s.part);
  if (it.task && s.part.startsWith("group:")) return void A.send({ t: "task_group", op: "add", groupId: s.part.slice(6), taskIds: [it.task.id] });
  if (it.task && s.part === "recent" && it.part.startsWith("group:")) A.send({ t: "task_group", op: "remove", groupId: it.part.slice(6), member: it.task.id });
}

/** The part's new order: the dragged row before the target, or after it past its middle. */
function reorder(d: Drag, s: Slot) {
  const y = d.from.top + d.from.height / 2 + d.dy;
  const rows = d.slots.filter((x) => !x.head && x.part === s.part && x.key !== d.key && x.it && !(x.it.done && s.part !== "pinned"));
  const out: SbItem[] = [];
  for (const x of rows) {
    const after = y >= x.r.top + x.r.height / 2;
    if (x.key === s.key && !after) out.push(d.it);
    out.push(x.it!);
    if (x.key === s.key && after) out.push(d.it);
  }
  if (!out.includes(d.it)) out.push(d.it);
  if (s.part === "pinned") send({ op: "pins", refs: out.map((r) => ({ kind: r.kind as SidebarRef["kind"], id: r.id })) });
  else send({ op: "order", section: s.part, ids: out.map((r) => r.id) });
}

// ---------- the menus ----------

function RowMenu({ it, close }: { it: SbItem; close: () => void }) {
  const go = (f: () => void) => () => (close(), f());
  const ref = { kind: it.kind as SidebarRef["kind"], id: it.id };
  const pinOn = pinned(it.kind, it.id);
  const groups = (A.S.onHand?.groups ?? []).filter((g) => !A.S.awayNow.has(g.id) && !(A.S.onHand?.away ?? []).includes(g.id));
  const inG = it.task ? groupOfTask(it.task.id) : "";
  return (
    <>
      {!it.todo && (
        <MenuItem keys="⇧P" onClick={go(() => pin(ref, !pinOn))}>
          {t(pinOn ? "sidebar.unpin" : "sidebar.pin")}
        </MenuItem>
      )}
      {it.task && (
        <>
          {canBeside() && !A.beside.includes(it.task.id) && <MenuItem onClick={go(() => A.openBeside(it.task!.id))}>{t("cols.open")}</MenuItem>}
          <StandItems task={it.task} close={close} pin={false} />
          <MenuSep />
          <MenuHead>{t("sidebar.group.put")}</MenuHead>
          <MenuItem keys="⇧G" onClick={go(() => newGroup([it.task!.id], shortTitle(title(it.task!))))}>
            {t("sidebar.group.new")}
          </MenuItem>
          {groups
            .filter((g) => g.id !== inG)
            .map((g) => (
              <MenuItem key={g.id} onClick={go(() => A.send({ t: "task_group", op: "add", groupId: g.id, taskIds: [it.task!.id] }))}>
                {g.name}
              </MenuItem>
            ))}
          {inG && <MenuItem onClick={go(() => A.send({ t: "task_group", op: "remove", groupId: inG, member: it.task!.id }))}>{t("group.out")}</MenuItem>}
          <MenuSep />
          <MenuItem onClick={go(() => ((SB.taskName = it.task!.id), (SB.taskNameDraft = title(it.task!)), A.changed()))}>{t("sidebar.task.rename")}</MenuItem>
          {/* D966: 放下 / Put down from any state it still runs or waits in; the toast undoes it. */}
          {!finished(it.task) && !["dropped", "superseded", "done"].includes(attention(it.task)) && (
            <>
              <MenuSep />
              <MenuItem danger onClick={go(() => A.drop(it.task!.id))}>
                {t("task.action.drop")}
              </MenuItem>
            </>
          )}
        </>
      )}
      {it.todo && (
        <>
          <MenuItem onClick={go(() => send({ op: "todo_hand", todoId: it.todo!.id }))}>{t("sidebar.todo.hand", A.S.personaName)}</MenuItem>
          <MenuItem onClick={go(() => send({ op: it.todo!.doneAt ? "todo_uncheck" : "todo_check", todoId: it.todo!.id }))}>{t(it.todo.doneAt ? "sidebar.todo.uncheck" : "sidebar.todo.check")}</MenuItem>
          <MenuItem onClick={go(() => ((SB.todoEdit = it.todo!.id), (SB.editDraft = it.todo!.text), A.changed()))}>{t("sidebar.todo.edit")}</MenuItem>
          <MenuSep />
          <MenuItem danger onClick={go(() => send({ op: "todo_remove", todoId: it.todo!.id }))}>
            {t("away.remove")}
          </MenuItem>
        </>
      )}
    </>
  );
}

function HeadMenu({ p, close }: { p: SbPart; close: () => void }) {
  const go = (f: () => void) => () => (close(), f());
  const ref: SidebarRef | undefined = p.group ? { kind: "group", id: p.group.id } : p.proj ? { kind: "project", id: p.proj.key } : undefined;
  const on = ref ? pinned(ref.kind, ref.id) : false;
  return (
    <>
      {ref && <MenuItem onClick={go(() => pin(ref, !on))}>{t(on ? "sidebar.unpin" : "sidebar.pin")}</MenuItem>}
      {p.key !== "auto" && <MenuItem keys="⇧T" onClick={go(() => ((SB.todoAdd = p.key), (SB.todoDraft = ""), A.changed()))}>{t("sidebar.todo.add")}</MenuItem>}
      {p.group && (
        <>
          <MenuItem onClick={go(() => ((SB.rename = p.group!.id), (SB.renameDraft = p.group!.name), A.changed()))}>{t("group.rename")}</MenuItem>
          <MenuSep />
          <MenuItem danger onClick={go(() => ungroup(p.group!))}>
            {t("group.ungroup")}
          </MenuItem>
        </>
      )}
    </>
  );
}

/** The one menu open, where the pointer was or under its ⋯. */
function OpenMenu({ parts }: { parts: SbPart[] }) {
  const m = SB.menu;
  if (!m) return null;
  const close = () => ((SB.menu = null), A.changed());
  let body: ComponentChildren = null;
  if (m.key.startsWith("part:")) {
    const p = parts.find((x) => x.key === m.key.slice(5));
    if (p) body = <HeadMenu p={p} close={close} />;
  } else {
    const it = parts.flatMap((p) => p.rows).find((r) => sbKey(r) === m.key);
    if (it) body = <RowMenu it={it} close={close} />;
  }
  if (!body) return null;
  return createPortal(
    <Menu class="pmenu sb-menu" label={t("sidebar")} onClose={close} style={{ position: "fixed", left: `${Math.min(m.x, innerWidth - 300)}px`, top: `${Math.max(12, Math.min(m.y, innerHeight - 360))}px` }}>
      {body}
    </Menu>,
    document.body,
  );
}

const menuAt = (key: string) => (e: MouseEvent) => {
  const el = e.currentTarget as HTMLElement | null;
  const r = e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : el ? ((b) => ({ x: b.left, y: b.bottom + 4 }))(el.getBoundingClientRect()) : { x: 0, y: 0 };
  SB.menu = { key, ...r };
  A.changed();
};

// ---------- the parts and rows ----------

/** D1023: every field the sidebar opens in place closes the same ways: Enter keeps it, Esc or its ✕
 *  leaves things as they were, and leaving it (a click elsewhere, Tab) keeps what was written; an
 *  empty one just closes. The Mac's `sbInline`. */
function SbInline(p: { label: string; placeholder?: string; value: string; maxLength: number; onInput: (v: string) => void; keep: (text: string) => void; close: () => void; again?: boolean }) {
  let ended = false;
  const end = (save: boolean) => {
    if (ended) return;
    ended = true;
    const s = p.value.trim();
    if (save && s) p.keep(s);
    p.close();
    A.changed();
  };
  return (
    <div class="sb-field sb-inline">
      <Field
        value={p.value}
        label={p.label}
        placeholder={p.placeholder}
        autoFocus
        maxLength={p.maxLength}
        onInput={p.onInput}
        onBlur={() => end(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.isComposing) {
            e.preventDefault();
            // A new to-do stays open for the next one (again); the rest close.
            if (p.again && p.value.trim()) return void (p.keep(p.value.trim()), p.onInput(""), A.changed());
            return void end(true);
          }
          if (e.key === "Escape") return void (e.preventDefault(), e.stopPropagation(), end(false));
        }}
      />
      {/* Pressing the ✕ keeps the focus in the field, so its blur does not keep the words first. */}
      <span onPointerDown={(e) => e.preventDefault()}>
        <IconBtn cls="sb-x" label={t("sidebar.field.cancel")} tip={`${t("sidebar.field.cancel")} (Esc)`} onClick={() => end(false)}>
          <CrossMark />
        </IconBtn>
      </span>
    </div>
  );
}

function TodoField({ part }: { part: string }) {
  return (
    <SbInline
      label={t("sidebar.todo")}
      placeholder={t("sidebar.todo")}
      value={SB.todoDraft}
      maxLength={400}
      again
      onInput={(v) => (SB.todoDraft = v)}
      keep={(s) => send({ op: "todo_add", text: s, ...(part.startsWith("group:") ? { groupId: part.slice(6) } : part.startsWith("project:") ? { projectKey: part.slice(8) } : {}) })}
      close={() => ((SB.todoAdd = ""), (SB.todoDraft = ""))}
    />
  );
}

/** Whether one more task can stand beside the opened one: a task is open at the whole screen, with room for two. */
export const canBeside = () => A.route.name === "task" && !!A.route.full && innerWidth >= SPLIT_FROM;

/** Where a task's work is, for a row outside its project's part ("" none). */
export const wayWhere = (x: Task) => {
  const k = lensOf(x);
  if (k === OTHER || k === COMPUTERS) return "";
  const name = lensName(k);
  return name === k ? x.card?.projectName || k : name;
};

function Row({ it, on }: { it: SbItem; on: boolean }) {
  const w = rowWords(it);
  // D1122: a row at work says its latest step, so its history is asked for once, as the board's card
  // does; the words hold still for a moment before they change (D425).
  const moving = !!it.task && !w.tone && ["working", "queued"].includes(attention(it.task));
  useEffect(() => void (moving && ensureSteps(it.task!)), [it.id, moving, A.S.welcomed]);
  const held = useDwell(w.second);
  if (moving) w.second = held;
  const key = sbKey(it);
  if (it.todo && SB.todoEdit === it.todo.id) {
    const td = it.todo;
    return (
      <SbInline
        label={t("sidebar.todo")}
        value={SB.editDraft}
        maxLength={400}
        onInput={(v) => (SB.editDraft = v)}
        keep={(s) => s !== td.text && send({ op: "todo_edit", todoId: td.id, text: s })}
        close={() => ((SB.todoEdit = ""), (SB.editDraft = ""))}
      />
    );
  }
  if (it.task && SB.taskName === it.task.id) {
    const x = it.task;
    return (
      <SbInline
        label={t("sidebar.task.rename")}
        placeholder={shortTitle(title(x))}
        value={SB.taskNameDraft}
        maxLength={120}
        onInput={(v) => (SB.taskNameDraft = v)}
        keep={(s) => s !== title(x) && A.send({ t: "past_mark", taskId: x.id, patch: { name: s } })}
        close={() => ((SB.taskName = ""), (SB.taskNameDraft = ""))}
      />
    );
  }
  const d = SB.drag;
  const s = d?.on ? target(d) : undefined;
  const drop = d?.on && s && !s.head && s.key === key && d.key !== key ? (s.it?.keep || d.it.keep ? "no" : onto(d, s) && (it.task || it.group) && d.it.task ? "ring" : "") : "";
  const faded = it.done || (!!it.keep && it.keep.life !== "on");
  const href = it.task ? routeHash({ name: "task", id: it.task.id, full: true }) : it.keep ? `#keep=${encodeURIComponent(it.keep.id)}` : undefined;
  const label = [w.title, w.right, w.second].filter(Boolean).join(t("sidebar.join"));
  const style = d?.on && d.key === key ? { transform: `translateY(${d.dy}px)` } : undefined;
  return (
    <div class={`sb-slot${it.sub ? " sub" : ""}`} style={style} onPointerEnter={it.keep ? () => prefetchKeep(it.keep!.id) : undefined}>
      <SidebarRow
        id={key}
        href={href}
        mark={<RowMark it={it} />}
        title={w.title}
        full={w.full}
        right={w.right}
        who={it.task ? <PartnerMark persona={it.task.card?.persona} /> : undefined}
        second={w.second}
        where={it.part === "inprogress" && it.task && wayWhere(it.task) !== w.second ? wayWhere(it.task) : undefined}
        tone={w.tone}
        on={on}
        faded={faded}
        checked={!!it.todo && it.done}
        drop={drop as "ring" | "no" | ""}
        dragging={!!d?.on && d.key === key}
        label={label}
        onOpen={(e) => openItem(it, !!e && (e.metaKey || e.ctrlKey))}
        beside={!!it.task && canBeside()}
        onMenu={menuAt(key)}
        onPointerDown={(e) => startDrag(e, it)}
        markAct={it.todo ? { label: t(it.done ? "sidebar.todo.uncheck" : "sidebar.todo.check"), onClick: () => send({ op: it.done ? "todo_uncheck" : "todo_check", todoId: it.id }) } : undefined}
        more={<MoreButton label={t("sidebar.more.menu", w.title)} open={SB.menu?.key === key} onClick={() => ((SB.menu = SB.menu?.key === key ? null : moreAt(key)), A.changed())} />}
      />
    </div>
  );
}

/** The menu under a head's ⋯ (D1023). */
function headMoreAt(part: string) {
  const el = document.querySelector<HTMLElement>(`.sb [data-sbpart="${CSS.escape(part)}"] .sb-head-more`);
  const b = el?.getBoundingClientRect();
  return { key: `part:${part}`, x: b ? b.left - 160 : 0, y: b ? b.bottom + 4 : 0 };
}

/** The menu under a row's ⋯. */
function moreAt(key: string) {
  const el = document.querySelector<HTMLElement>(`.sb [data-sb="${CSS.escape(key)}"] .sb-more`);
  const b = el?.getBoundingClientRect();
  return { key, x: b ? b.left - 160 : 0, y: b ? b.bottom + 4 : 0 };
}

/** A partner's filing into the person's group: one quiet line, with 撤销 / Undo (D966 (3)). */
function Filed({ g }: { g: TaskGroupView }) {
  const f = g.filed;
  if (!f || Date.now() - Date.parse(f.at) > FILED_MS) return null;
  const x = A.S.tasks.get(f.taskId);
  if (!x || !g.members.some((m) => "taskId" in m && m.taskId === f.taskId)) return null;
  const who = A.nameOf(g.persona);
  return (
    <p class="sb-filed">
      <span>{t("sidebar.filed", who, shortTitle(title(x)))}</span>
      <Btn kind="text" size="sm" label={t("sidebar.undo")} onClick={() => A.send({ t: "task_group", op: "remove", groupId: g.id, member: f.taskId })} />
    </p>
  );
}

function Part({ p, heads, raised, skip }: { p: SbPart; heads: boolean; raised: string; skip?: Set<string> }) {
  const folded = heads && foldedOf(p.key);
  const way = p.key === "inprogress";
  const shown = sbShown(p, SB.more.has(p.key), (r) => sbRowKey(r) === raised || (!!r.task && !!prTrouble(r.task)));
  // D1137: folded, a part still shows what is open on the right.
  const one = folded ? p.rows.find((r) => sbRowKey(r) === raised && !(r.task && skip?.has(r.task.id))) : undefined;
  const rows = skip ? shown.rows.filter((r) => !(r.task && skip.has(r.task.id))) : shown.rows;
  // D1028 (2): who carries it is said only when more than one does.
  const carriers = way && new Set(p.rows.map((r) => r.carrier)).size > 1;
  const naming = p.group && SB.rename === p.group.id;
  const d = SB.drag;
  const s = d?.on ? target(d) : undefined;
  const dropHead = !!s?.head && s.part === p.key && (p.key === "pinned" || p.key.startsWith("group:") || (!way && !!d?.it.todo));
  return (
    <section class="sb-part" data-part={p.key} aria-label={p.name}>
      {heads &&
        (naming ? (
          <SbInline
            label={t("sidebar.group.name")}
            value={SB.renameDraft}
            maxLength={40}
            onInput={(v) => (SB.renameDraft = v)}
            keep={(n) => n !== p.group!.name && A.send({ t: "task_group", op: "rename", groupId: p.group!.id, name: n })}
            close={() => ((SB.rename = ""), (SB.renameDraft = ""))}
          />
        ) : (
          <div data-sbpart={p.key}>
            <SidebarHead
              name={p.name}
              n={p.n}
              folded={folded}
              foldLabel={t(folded ? "onhand.fold.open" : "onhand.fold.close")}
              on={lensOnFor(p)}
              drop={dropHead}
              onFold={() => (A.sbFold.set(p.key, !folded), send({ op: folded ? "unfold" : "fold", section: p.key }), A.changed())}
              onName={p.group || p.proj ? () => narrow(p) : undefined}
              onMenu={p.key === "recent" || p.key === "pinned" || way ? undefined : menuAt(`part:${p.key}`)}
              end={
                p.proj ? (
                  <IconBtn cls="sb-plus" label={t("onhand.project.new", p.name)} tip={`${t("onhand.project.new", p.name)} (${keyHint("⌘N")})`} onClick={() => ((s) => A.openNewTask(s.place, s.harness))(projectStart({ place: undefined, tasks: p.proj!.tasks }))}>
                    <PlusMark />
                  </IconBtn>
                ) : p.group?.by === "you" ? (
                  <IconBtn cls="sb-plus" label={t("sidebar.todo.add")} tip={`${t("sidebar.todo")} (⇧T)`} onClick={() => ((SB.todoAdd = p.key), (SB.todoDraft = ""), A.changed())}>
                    <PlusMark />
                  </IconBtn>
                ) : undefined
              }
              more={
                // D1023: what the right-click holds is also one visible ⋯.
                p.group || p.proj ? (
                  <span class="sb-head-more">
                    <MoreButton label={t("sidebar.more.menu", p.name)} open={SB.menu?.key === `part:${p.key}`} onClick={() => ((SB.menu = SB.menu?.key === `part:${p.key}` ? null : headMoreAt(p.key)), A.changed())} />
                  </span>
                ) : undefined
              }
            />
          </div>
        ))}
      {one && <Row it={one} on />}
      {!folded && (
        <>
          {p.group && <Filed g={p.group} />}
          {rows.map((it, n) => (
            <Fragment key={sbRowKey(it)}>
              {way && carriers && it.carrier !== rows[n - 1]?.carrier && <SidebarSub name={it.carrier ? (A.S.onHand?.keeps?.find((k) => k.id === it.carrier)?.title ?? "") : t("sidebar.way.you")} />}
              <Row it={it} on={sbRowKey(it) === raised || (p.key === "pinned" && (!!it.group || !!it.proj) && lensOnFor(it))} />
            </Fragment>
          ))}
          {p.key === "pinned" && <FocusTip />}
          {shown.folded > 0 && <Btn kind="text" size="sm" class="sb-more-done" label={t(way ? "sidebar.way.more" : "sidebar.more", shown.folded)} onClick={() => (SB.more.add(p.key), A.changed())} />}
          {SB.todoAdd === p.key && <TodoField part={p.key} />}
        </>
      )}
    </section>
  );
}

/** Tasks that wait for the person as the sidebar's rows, after the first one's card (D1122): where the
 *  tree follows, a second and a third card pushed what is on its way off the first screen. */
export function TaskRows({ tasks }: { tasks: Task[] }) {
  return (
    <div class="sb sb-tree sb-asks">
      <section class="sb-part" data-part="needs">
        {tasks.map((x) => (
          <Row key={x.id} it={{ kind: "task", id: x.id, task: x, part: "needs", done: false, at: 0 }} on={A.route.name === "task" && A.route.id === x.id} />
        ))}
      </section>
    </div>
  );
}

/** The parts, as the sidebar and the phone's tree draw them. skip: what is said above already. */
export function SidebarTree({ parts, skip }: { parts: SbPart[]; skip?: Set<string> }) {
  partsNow = parts;
  const heads = sbHeads(parts);
  // A name just guessed for a group made by a drag or ⇧G opens in place once it arrives.
  if (SB.nameNext) {
    const g = (A.S.onHand?.groups ?? []).find((x) => x.by === "you" && x.members.some((m) => "taskId" in m && m.taskId === SB.nameNext));
    if (g) (SB.rename = g.id), (SB.renameDraft = g.name), (SB.nameNext = "");
  }
  const desk = deskNow();
  const raised = sbRaised(parts, { ...(A.route.name === "task" ? { task: A.route.id } : {}), ...(K.open && A.route.name === "onhand" ? { keep: K.open } : {}), ...(desk ? { desk: desk.group ? ("group" as const) : ("task" as const) } : {}) });
  const loose = SB.todoAdd && !parts.some((p) => p.key === SB.todoAdd);
  return (
    <>
      {loose && <TodoField part={SB.todoAdd} />}
      {parts.map((p) => (
        <Part key={p.key} p={p} heads={heads} raised={raised} skip={skip} />
      ))}
      <OpenMenu parts={parts} />
    </>
  );
}

/** The column itself: Find and + 待办, the needs line, the parts, the foot. beside: next to an
 *  opened task (its band holds the way back to the board). */
export function Sidebar({ beside, focus }: { beside?: boolean; /** D1092: in 专注 / Focus: only 置顶, the desk in front opened to its tasks. */ focus?: boolean }) {
  const parts = focus ? focusParts() : currentParts();
  if (beside) L.order = sidebarOrder(parts); // ⌘⇧] ⌘⇧[ walk the sidebar's order
  const needs = doorItems().length;
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => () => void (SB.drag = null), []);
  // The opened row stays in sight: a task opened from anywhere scrolls its row in (never past the fade).
  const onKey = A.route.name === "task" ? A.route.id : K.open;
  useEffect(() => {
    const r = list.current?.querySelector<HTMLElement>(".sb-row.on");
    const box = list.current?.querySelector<HTMLElement>(".sb-in");
    if (!r || !box) return;
    const a = r.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.top < b.top || a.bottom > b.bottom - 48) box.scrollTop += a.top - b.top - (b.height - a.height) / 2;
  }, [onKey]);
  const nothing = !parts.length && !SB.todoAdd;
  return (
    <nav class={`sb${beside ? " beside" : ""}${SB.drag?.on ? " dragging" : ""}`} aria-label={t("sidebar")}>
      <div class="sb-top">
        <div class="sb-find">
          <FindOpener label={t("palette.label")} keys={keyHint("⌘K")} onClick={() => A.command("switch")} />
          {!focus && <Btn kind="text" size="sm" class="sb-todo" label={t("sidebar.todo.add")} about={`${t("sidebar.todo")} (⇧T)`} onClick={() => ((SB.todoAdd = "recent"), (SB.todoDraft = ""), A.changed())} />}
        </div>
        {needs > 0 && (
          <div class="sb-needs">
            <span>{t("sidebar.needs", needs)}</span>
            <Btn kind="text" size="sm" chev label={t("sidebar.next")} about={`${t("sidebar.next")} (${keyHint("⌘J")})`} onClick={nextNeeds} />
          </div>
        )}
        <SidebarApps />
      </div>
      <div class="sb-list" ref={list}>
        <div class="sb-in">
          {nothing ? <p class="sb-empty">{t("sidebar.empty", A.S.personaName)}</p> : <SidebarTree parts={parts} />}
          {/* D455: a folder on any computer of the home, at the end of the parts (the overview only). */}
          {!beside && !focus && A.ntBrowsable().length > 0 && <Btn kind="text" size="sm" class="sb-add-folder" label={`＋ ${t("onhand.addfolder")}`} about={t("addfolder.about")} onClick={() => A.openAddFolder()} />}
        </div>
        <span class="sb-fade" aria-hidden="true" />
      </div>
      <div class="sb-foot">
        {ongoingCount() > 0 && <Btn kind="text" size="sm" chev label={t("og.link", ongoingCount())} onClick={() => openPast("", "ongoing")} />}
        <Btn kind="text" size="sm" chev label={t("past.link")} onClick={() => openPast("")} />
        <Btn kind="text" size="sm" chev label={t("did.link")} onClick={() => openDid()} />
      </div>
    </nav>
  );
}

/** The sidebar stands beside the board from SB_FROM (the board's own width rule). */
export const sidebarOn = (w: number) => w >= SB_FROM;

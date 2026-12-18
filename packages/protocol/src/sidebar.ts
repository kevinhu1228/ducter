// D966: the sidebar of 任务 / Tasks, the person's own: what they pinned and in which order, the
// order they dragged each part into, the parts they folded, and the to-dos they jotted. Kept on the
// home (sidebar.json) so every device and every partner sees the same sidebar; the clients draw it
// from OnHand.sidebar and change it with one frame, `sidebar`.

/** What a row in the sidebar names. */
export type SidebarRefKind = "task" | "group" | "keep" | "project";
export interface SidebarRef {
  kind: SidebarRefKind;
  id: string;
}

/**
 * 待办 / To-do: a line the person jotted. It is theirs until 交给{name}去做 / Have {name} do it, which
 * starts a task with the line as its ask in the same place (its group or project) and lets the line go.
 */
export interface SidebarTodo {
  id: string;
  text: string;
  /** When it was jotted. */
  at: string;
  /** Where it stands: a group's id, or a project's key; neither: 最近 / Recent. */
  groupId?: string;
  projectKey?: string;
  /** 勾掉 / Check off: when; a checked to-do stays checked today, then leaves. */
  doneAt?: string;
}

/** The part of the sidebar a drag order belongs to. */
export type SidebarSection = "pinned" | "recent" | "auto" | `group:${string}` | `project:${string}`;

export interface SidebarView {
  /** 置顶 / Pinned, in the person's order. A pinned task is also Past's star (one fact). */
  pins: SidebarRef[];
  /** The person's drag order per part (ids: task, to-do, group, Auto or project ids); absent: newest come-back first. */
  order: Record<string, string[]>;
  /** The parts the person folded (a SidebarSection each). */
  folded: string[];
  /** The to-dos, open and checked today. */
  todos: SidebarTodo[];
}

export const SIDEBAR_PINS_MAX = 60;
export const SIDEBAR_TODOS_MAX = 300;
export const SIDEBAR_TODO_LEN = 400;
export const SIDEBAR_ORDER_MAX = 500;

/** Client → home: one change to the sidebar; the home answers with the next on_hand. */
export type SidebarFrame = {
  t: "sidebar";
  op:
    | "pin" // ref: pin it (at the end of 置顶, or before `before`)
    | "unpin" // ref
    | "pins" // refs: 置顶's new order
    | "order" // section + ids: a part's new drag order
    | "fold" // section
    | "unfold" // section
    | "todo_add" // text (+ groupId | projectKey)
    | "todo_edit" // todoId + text
    | "todo_move" // todoId + groupId | projectKey | neither (to 最近)
    | "todo_check" // todoId
    | "todo_uncheck" // todoId
    | "todo_remove" // todoId
    | "todo_hand"; // todoId: 交给{name}去做 / Have {name} do it
  ref?: SidebarRef;
  refs?: SidebarRef[];
  before?: SidebarRef;
  section?: string;
  ids?: string[];
  todoId?: string;
  text?: string;
  groupId?: string;
  projectKey?: string;
  clientId?: string;
};

/** Home → client: the answer to one sidebar frame (an added to-do's id; a handed one's task). */
export type SidebarResultFrame = { t: "sidebar_result"; ok: boolean; clientId?: string; todoId?: string; taskId?: string; error?: string };

export const sameRef = (a: SidebarRef, b: SidebarRef) => a.kind === b.kind && a.id === b.id;

/** A section key as the clients and the home write it. */
export const sectionOfGroup = (id: string): SidebarSection => `group:${id}`;
export const sectionOfProject = (key: string): SidebarSection => `project:${key}`;

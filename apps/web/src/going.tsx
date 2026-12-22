// D1099: 还没完的 / Still going, and the two things a person says about any task from wherever its
// menu is: pin it, and whether it is still going. The home decides who is going (core/src/going.ts).
import { A } from "./app.ts";
import { MenuItem } from "./menu.tsx";
import { attention, type Task } from "./store.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** Its last round is done and the person is still in it: it stands with the open work. */
export const isGoing = (x: Task): boolean => !!x.card?.going && ["done", "done_claimed"].includes(attention(x));

export function setGoing(x: Task, on: boolean) {
  if (x.card) on ? (x.card.going = true) : delete x.card.going; // at once; the home's card settles it
  A.send({ t: "past_mark", taskId: x.id, patch: { going: on } });
  A.changed();
}

export const taskPinned = (id: string) => (A.S.onHand?.sidebar?.pins ?? []).some((p) => p.kind === "task" && p.id === id);
export function pinTask(id: string, on: boolean) {
  A.send({ t: "sidebar", op: on ? "pin" : "unpin", ref: { kind: "task", id } });
}

/** 置顶 / Pin and 还没完，留在前面 / Keep it going (or their ways back), the same in every task menu. */
export function StandItems({ task, close, pin = true }: { task: Task; close: () => void; pin?: boolean }) {
  const a = attention(task);
  const on = taskPinned(task.id);
  const over = a === "dropped" || a === "superseded";
  return (
    <>
      {pin && <MenuItem onClick={() => (close(), pinTask(task.id, !on))}>{t(on ? "sidebar.unpin" : "sidebar.pin")}</MenuItem>}
      {!over && <MenuItem onClick={() => (close(), setGoing(task, !task.card?.going))}>{t(task.card?.going ? "going.off" : "going.on")}</MenuItem>}
    </>
  );
}

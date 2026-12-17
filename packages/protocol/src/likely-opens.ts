// D1068: the tasks the person is most likely to open next, whose newest window a client fetches
// ahead (task_history with ahead) so an open paints from the device. Needs you first, then the
// ones that reported or worked lately, newest first; at most LIKELY_OPENS. The Mac mirrors this
// (views/likely.go).
import type { OnHand } from "./index.ts";

export const LIKELY_OPENS = 4;
/** A report or a step newer than this makes a task likely. */
export const LIKELY_WITHIN_MS = 2 * 60 * 60 * 1000;

export function likelyOpens(o: OnHand | undefined, now = Date.now(), n = LIKELY_OPENS): string[] {
  if (!o) return [];
  const away = new Set(o.away ?? []);
  const at = (s: string) => Date.parse(s) || 0;
  const cards = o.tasks.filter((c) => !away.has(c.taskId)).sort((a, b) => at(b.updatedAt) - at(a.updatedAt));
  const need = cards.filter((c) => c.attention === "needs_you");
  const lately = cards.filter((c) => c.attention !== "needs_you" && now - at(c.updatedAt) < LIKELY_WITHIN_MS && (c.attention === "working" || !!c.lastReport));
  return [...need, ...lately].slice(0, n).map((c) => c.taskId);
}

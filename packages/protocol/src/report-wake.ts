// Whether a task's report may wake the partner, before the subject rules decide (subjects.ts).
// One predicate for core and the partner, so the two never drift apart.
import type { Bodies } from "./index.ts";

/**
 * D587: a done made in a turn the person opened in the task (direct) wakes nobody: they read it
 * there. A progress report wakes nobody, unless it shows files: what a task shows reaches the
 * conversation only with a turn (D206, D746).
 */
export function reportMayWake(r: Bodies["report"]): boolean {
  if (r.state === "done" && r.direct) return false;
  // D1134: a task's write asks on its own card, exact words and all: nothing for the partner to reword.
  if (r.questions?.length && r.questions.every((q) => q.write)) return false;
  // D1189: a loan their own words already said yes to: nobody is asked, so there is nothing to say.
  if (r.questions?.length && r.questions.every((q) => q.handset?.said)) return false;
  return r.state !== "progress" || !!r.media?.length;
}

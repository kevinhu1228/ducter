// D1099: 以前的任务 / Past tasks under the board's Find: what matches among the tasks that left the
// board, asked from the home as the words are typed, listed here instead of behind a link.
import type { PastItem, ServerFrame } from "@ducter/protocol";
import { A } from "./app.ts";
import { TaskLink } from "./controls.tsx";
import { ago } from "./format.ts";
import { StateMark } from "./onhand.tsx";
import { openPast } from "./past.tsx";
import { shortTitle } from "./transcript.tsx";
import { canFillNow } from "./fold.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);
const SHOWN = 8;

const F = { q: "", id: "", n: 0, timer: 0 as unknown as ReturnType<typeof setTimeout>, items: [] as PastItem[] };

function ask(q: string) {
  if (F.q === q) return;
  F.q = q;
  clearTimeout(F.timer);
  F.timer = setTimeout(() => A.send({ t: "past", id: (F.id = `find${++F.n}`), query: { q } }), 120);
}

queueMicrotask(() => {
  A.foundPast = (f: Extract<ServerFrame, { t: "past_result" }>) => {
    if (f.id !== F.id) return; // an older question's answer
    F.items = f.items;
    A.changed();
  };
});

/** What the home found that the board doesn't already list. */
export function foundPast(q: string): PastItem[] {
  if (F.q !== q) return [];
  const here = new Set(A.S.board().lanes.slice(0, 4).flat().map((x) => x.id));
  return F.items.filter((i) => !here.has(i.taskId));
}

export function FoundPast({ q }: { q: string }) {
  ask(q);
  const items = foundPast(q);
  return (
    <>
      {items.length > 0 && (
        <section class="tsec found-past" aria-label={t("onhand.find.past")}>
          <h2>
            <span class="nm">{t("onhand.find.past")}</span>
          </h2>
          <div class="ocards">
            {items.slice(0, SHOWN).map((i) => (
              <div key={i.taskId} class="ocard hitem">
                <TaskLink class="omain" id={i.taskId} full={canFillNow("task")} title={i.title} onOpen={() => A.go({ name: "task", id: i.taskId, ...(canFillNow("task") ? { full: true } : {}) })}>
                  <StateMark k={i.attention === "failed" ? "failed" : "seen"} />
                  <span class="otx">
                    <span class="o1">
                      <span class="t">{shortTitle(i.title)}</span>
                    </span>
                    {(i.hit?.text ?? i.outcome) && (
                      <span class="o2">
                        <span class="w">{i.hit?.text ?? i.outcome}</span>
                      </span>
                    )}
                  </span>
                  <span class="obeat still">{ago(A.L, i.updatedAt)}</span>
                </TaskLink>
              </div>
            ))}
          </div>
        </section>
      )}
      <button class="past-link" onClick={() => openPast(q)}>
        <span>{t("past.find.in", q)}</span>
      </button>
    </>
  );
}

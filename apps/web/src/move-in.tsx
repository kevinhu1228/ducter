// D869 phase 2 (design/from-another-ai.md): 从 ChatGPT 带进来 / From ChatGPT, on its one card in
// the conversation. The head, one line per kind with up to three examples under it, the note said
// once, then 带进来 / Bring them in (the person's own Go) and 先不 / Not now as quiet text. On Go the
// card folds to its head and one quiet line: bringing, then what went in (the home's own words).
// Under the message that carried the file: the reading line, and the nothing-found line.
import type { Bodies } from "@ducter/protocol";
import { A } from "./app.ts";
import { Btn, TextLink } from "./controls.tsx";
import type { DecisionState } from "./store.ts";
import { Check } from "./views.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

export function MoveInBody({ d }: { d: DecisionState }) {
  const mi = d.moveIn!;
  const run = A.S.moveIns.get(d.decisionId);
  const open = !d.resolved && !d.pending;
  const went = d.resolved?.option === "go" || d.pending === "go";
  const done = went && run?.decisionId === d.decisionId && run.state === "done";
  return (
    <>
      <div class="q">{mi.head}</div>
      {open && (
        <>
          <div class="mi-kinds">
            {mi.sections.map((s) => (
              <section key={s.kind} class={`mi-kind mi-${s.kind}`}>
                <p class="mi-line">{s.line}</p>
                {s.examples.length > 0 && (
                  <ul class="mi-ex">
                    {s.examples.map((x, i) => (
                      <li key={i} dir="auto">
                        {x}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
          <p class="mi-note">{mi.note}</p>
          {/* D482: the one action first, declining as quiet text after it. */}
          <div class="dk-acts" role="group">
            <Btn kind="primary" label={d.goLabel} about={mi.head} onClick={() => A.decide(d.decisionId, "go")} />
            <span class="dk-quiet">
              <Btn kind="text" label={d.holdLabel ?? t("movein.hold")} about={mi.head} onClick={() => A.decide(d.decisionId, "hold")} />
            </span>
          </div>
        </>
      )}
      {!open && went && !done && (
        <p class="mi-reading" role="status">
          <i class="breath" aria-hidden="true" />
          {t("movein.bringing")}
        </p>
      )}
      {!open && done && run?.noMem && (
        <div class="mi-done mi-nomem" role="status">
          <p>{run.line}</p>
          <TextLink label={t("movein.memory")} onClick={() => A.openSettings("memory")} />
        </div>
      )}
      {!open && done && !run?.noMem && (
        <div class="resolved mi-done" role="status">
          <span class="tick">
            <Check />
          </span>
          <span>{run?.line}</span>
        </div>
      )}
      {!open && !went && (
        <div class="resolved" role="status">
          <span class="tick">
            <Check />
          </span>
          {d.resolved?.by === "ended" ? t("movein.ended") : t("movein.held")}
        </div>
      )}
    </>
  );
}

/** Under the message that carried the export: reading now, nothing to bring, or why it couldn't be read. */
export function MoveInLine({ b }: { b: Bodies["move_in"] }) {
  if (b.state === "reading")
    return (
      <p class="mi-under mi-reading" role="status" data-move-in={b.msgSeq}>
        <i class="breath" aria-hidden="true" />
        {t(b.from === "claude" ? "movein.reading.claude" : "movein.reading")}
      </p>
    );
  if ((b.state === "empty" || b.state === "failed") && b.line)
    return (
      <p class={`mi-under mi-${b.state}`} role="status" data-move-in={b.msgSeq}>
        {b.line}
      </p>
    );
  return null;
}

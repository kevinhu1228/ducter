// D1077 (#675, D1010 part 2): a task's few settings on its question card. Fields of four kinds, all
// from the shared set: one choice (Seg), several (ChipButton), a switch (Toggle), one short line
// (Field). Send waits until every pick-one field is picked; once sent, the card shows the values
// locked, from the Log, on every client.
import { formReady, formStart, FORM_LIMITS, type FormValues, type TaskForm } from "@ducter/protocol/src/form.ts";
import { ChipButton, Field, Seg, Toggle } from "./controls.tsx";
import { A } from "./app.ts";
import type { DecisionState } from "./store.ts";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

export const formValues = (d: DecisionState): FormValues => A.formDraft.get(d.decisionId) ?? formStart(d.form!);
export const formCanSend = (d: DecisionState): boolean => formReady(d.form!, formValues(d));
export function sendForm(d: DecisionState) {
  const v = formValues(d);
  if (!formReady(d.form!, v)) return;
  A.formSent.set(d.decisionId, v);
  A.decide(d.decisionId, "reply", undefined, v);
  A.formDraft.delete(d.decisionId);
}

/** The fields, to fill (open) or as sent (locked: the person's values, or what it started at when it was settled another way). */
export function TaskFormFields({ d, locked }: { d: DecisionState; locked?: boolean }) {
  const form = d.form as TaskForm;
  const sent = d.resolved?.form ?? (d.resolved ? undefined : A.formSent.get(d.decisionId));
  const v = locked ? sent : formValues(d);
  if (locked && !sent) return null; // settled another way (in words, Hold, the task ended): its own line says how
  const set = (id: string, x: FormValues[string]) => (A.formDraft.set(d.decisionId, { ...formValues(d), [id]: x }), A.changed());
  return (
    <div class={`task-form${locked ? " locked" : ""}`}>
      {form.fields.map((f) => {
        const x = v![f.id];
        if (locked)
          return (
            <div key={f.id} class="tf-row sent">
              <span class="tf-label">{f.label}</span>
              <span class="tf-value">{f.kind === "switch" ? t(x ? "form.on" : "form.off") : f.kind === "many" ? ((x as string[]).length ? (x as string[]).join(t("form.sep")) : t("form.none")) : String(x ?? "") || t("form.blank")}</span>
            </div>
          );
        if (f.kind === "switch") return <div key={f.id} class="tf-row"><Toggle label={f.label} checked={x === true} onChange={(on) => set(f.id, on)} /></div>;
        return (
          <div key={f.id} class="tf-row" role="group" aria-label={f.label}>
            <span class="tf-label">{f.label}</span>
            {f.kind === "one" ? (
              <Seg label={f.label} value={x as string} options={f.options!.map((o) => ({ v: o, label: o }))} onPick={(o) => set(f.id, o)} />
            ) : f.kind === "many" ? (
              <div class="tf-chips">
                {f.options!.map((o) => {
                  const on = (x as string[]).includes(o);
                  return <ChipButton key={o} label={o} about={f.label} on={on} onClick={() => set(f.id, on ? (x as string[]).filter((y) => y !== o) : [...(x as string[]), o])} />;
                })}
              </div>
            ) : (
              <Field value={String(x ?? "")} label={f.label} maxLength={FORM_LIMITS.text} onInput={(s) => set(f.id, s)} />
            )}
          </div>
        );
      })}
    </div>
  );
}

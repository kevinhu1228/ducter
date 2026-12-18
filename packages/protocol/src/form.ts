// D1077 (D1010 part 2, issue #675): a form on a task's question card. A task that needs a few
// settings before it goes on asks them as one card: at most 5 fields of four kinds (one choice,
// several choices, a switch, one short line), one button. Submitted once, it is the person's answer
// to the task (option "reply"), in words Ducter writes from the values; every client draws it
// locked from the Log. Chat apps, pushes and older clients get the question and numbered fields,
// answered in words like any reply.

export type FormKind = "one" | "many" | "switch" | "text";
export interface FormField {
  id: string;
  kind: FormKind;
  label: string;
  /** one / many: the choices, 2–6. */
  options?: string[];
  /** What it starts at: one choice, several, a switch's on or off, a line's text. */
  value?: FormValue;
}
export type FormValue = string | string[] | boolean;
export interface TaskForm {
  fields: FormField[];
  /** The button's words; the card's own 提交 / Send when absent. */
  submit?: string;
}
export type FormValues = Record<string, FormValue>;

export const FORM_LIMITS = { fields: [1, 5], id: 24, label: 60, options: [2, 6], option: 40, text: 140, submit: 16 } as const;
export const FORM_KINDS: readonly FormKind[] = ["one", "many", "switch", "text"];
const ID = /^[a-z][a-z0-9_]{0,23}$/;

const len = (s: string) => [...s].length;
const line = (v: unknown, max: number, what: string, need = true): string => {
  if (v === undefined && !need) return "";
  if (typeof v !== "string") throw new Error(`${what} must be text`);
  const s = v.replace(/\s+/g, " ").trim();
  if (need && !s) throw new Error(`${what} is empty`);
  if (len(s) > max) throw new Error(`${what} is longer than ${max} characters`);
  return s;
};

/** A task's form, checked against the kinds and limits; throws with why not. */
export function validateForm(raw: unknown): TaskForm {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("a form is one object with fields");
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.fields)) throw new Error("form.fields must be a list");
  const [lo, hi] = FORM_LIMITS.fields;
  if (o.fields.length < lo || o.fields.length > hi) throw new Error(`a form has ${lo}–${hi} fields, got ${o.fields.length}`);
  const fields = o.fields.map((x, i): FormField => {
    const f = (x ?? {}) as Record<string, unknown>;
    const what = `field ${i + 1}`;
    const id = typeof f.id === "string" && ID.test(f.id) ? f.id : undefined;
    if (!id) throw new Error(`${what} id: lowercase letters, digits and _, starting with a letter`);
    if (!FORM_KINDS.includes(f.kind as FormKind)) throw new Error(`${what} kind is "one", "many", "switch" or "text"`);
    const kind = f.kind as FormKind;
    const label = line(f.label, FORM_LIMITS.label, `${what} label`);
    if (kind === "one" || kind === "many") {
      if (!Array.isArray(f.options)) throw new Error(`${what} (${kind}) needs options`);
      const [a, b] = FORM_LIMITS.options;
      if (f.options.length < a || f.options.length > b) throw new Error(`${what} has ${a}–${b} options, got ${f.options.length}`);
      const options = f.options.map((v, j) => line(v, FORM_LIMITS.option, `${what} option ${j + 1}`));
      if (new Set(options).size !== options.length) throw new Error(`${what} has two options the same`);
      const value = kind === "one" ? (typeof f.value === "string" && options.includes(f.value) ? f.value : undefined) : Array.isArray(f.value) ? options.filter((v) => (f.value as unknown[]).includes(v)) : undefined;
      return { id, kind, label, options, ...(value !== undefined ? { value } : {}) };
    }
    if (f.options !== undefined) throw new Error(`${what} (${kind}) has no options`);
    if (kind === "switch") return { id, kind, label, value: f.value === true };
    const value = typeof f.value === "string" ? line(f.value, FORM_LIMITS.text, `${what} value`, false) : "";
    return { id, kind, label, ...(value ? { value } : {}) };
  });
  if (new Set(fields.map((f) => f.id)).size !== fields.length) throw new Error("two fields have the same id");
  const submit = line(o.submit, FORM_LIMITS.submit, "form.submit", false);
  return { fields, ...(submit ? { submit } : {}) };
}

/** The values the person sent, checked against the form: every field answered, each from its own kind. */
export function checkValues(form: TaskForm, raw: unknown): FormValues {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("the answer is one object of values");
  const r = raw as Record<string, unknown>;
  const out: FormValues = {};
  for (const f of form.fields) {
    const v = r[f.id];
    if (f.kind === "one") {
      if (typeof v !== "string" || !f.options!.includes(v)) throw new Error(`"${f.label}" needs one of its choices`);
      out[f.id] = v;
    } else if (f.kind === "many") {
      if (!Array.isArray(v) || v.some((x) => typeof x !== "string" || !f.options!.includes(x))) throw new Error(`"${f.label}" takes only its own choices`);
      out[f.id] = f.options!.filter((o) => v.includes(o));
    } else if (f.kind === "switch") {
      if (typeof v !== "boolean") throw new Error(`"${f.label}" is on or off`);
      out[f.id] = v;
    } else {
      out[f.id] = line(v ?? "", FORM_LIMITS.text, `"${f.label}"`, false);
    }
  }
  return out;
}

const W = {
  zh: { on: "开", off: "关", none: "都不要", empty: "（空）", pick: "选一个", picks: "可多选", yesno: "开或关", write: "写一句", how: "回复时按编号说就行。", colon: "：", sep: "、", open: "（", close: "）" },
  en: { on: "on", off: "off", none: "none", empty: "(blank)", pick: "pick one", picks: "pick any", yesno: "on or off", write: "a line", how: "Reply with the numbers.", colon: ": ", sep: ", ", open: " (", close: ")" },
} as const;
const wOf = (lang: string) => (lang.startsWith("zh") ? W.zh : W.en);

/** The answer in words: one line per field, as the person's reply to the task (and the line the conversation shows). */
export function formAnswer(form: TaskForm, values: FormValues, lang: string): string {
  const w = wOf(lang);
  return form.fields
    .map((f) => {
      const v = values[f.id];
      const said = f.kind === "switch" ? (v ? w.on : w.off) : f.kind === "many" ? ((v as string[]).length ? (v as string[]).join(w.sep) : w.none) : String(v ?? "") || w.empty;
      return `${f.label}${w.colon}${said}`;
    })
    .join("\n");
}

/** Where no form is drawn (chat apps, pushes, older clients): the fields numbered, answered in words. */
export function formPlain(form: TaskForm, lang: string): string {
  const w = wOf(lang);
  const lines = form.fields.map((f, i) => {
    const how = f.kind === "one" ? `${w.pick}${w.colon}${f.options!.join(" / ")}` : f.kind === "many" ? `${w.picks}${w.colon}${f.options!.join(" / ")}` : f.kind === "switch" ? w.yesno : w.write;
    return `${i + 1}. ${f.label}${w.open}${how}${w.close}`;
  });
  return `${lines.join("\n")}\n${w.how}`;
}

/** The values a form starts at: each field's own value, else none picked, none, off or blank
 *  (a pick-one field is never pre-picked by the client: Send waits until the person picks). */
export function formStart(form: TaskForm): FormValues {
  const out: FormValues = {};
  for (const f of form.fields) out[f.id] = f.value ?? (f.kind === "one" ? "" : f.kind === "many" ? [] : f.kind === "switch" ? false : "");
  return out;
}

/** Whether the values can be sent: every pick-one field has its pick. */
export const formReady = (form: TaskForm, values: FormValues): boolean => form.fields.every((f) => f.kind !== "one" || (typeof values[f.id] === "string" && f.options!.includes(values[f.id] as string)));

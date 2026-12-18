// D1077 (#675, D1010 part 2): a task asks a few settings as one card with a form. Sent once, its
// values are the person's reply, in words Ducter writes; a bare Go, a second Send or values that
// aren't the form's own answer nothing.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, TaskForm } from "@ducter/protocol";
import { formPlain, formReady, formStart, validateForm } from "@ducter/protocol/src/form.ts";
import { FakeClock } from "../src/clock.ts";
import { createDecisions } from "../src/decisions.ts";
import { openLog } from "../src/log.ts";
import { createRegistry } from "../src/registry.ts";
import { openTask, report, tempDir, tick } from "./helpers.ts";

let cleanup = () => {};
afterEach(() => cleanup());

function setup() {
  const t = tempDir();
  cleanup = t.cleanup;
  const clock = new FakeClock();
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  const decisions = createDecisions({ log, tasks, clock });
  return { log, decisions };
}

const FORM: TaskForm = validateForm({
  fields: [
    { id: "scope", kind: "one", label: "查哪些仓库", options: ["只查 mem", "mem 和 ducter"] },
    { id: "kinds", kind: "many", label: "要哪些", options: ["bug", "功能请求", "问题"] },
    { id: "close", kind: "switch", label: "重复的直接关掉" },
    { id: "note", kind: "text", label: "还有什么要注意" },
  ],
  submit: "开始查",
});

test("a question with a form: no default, its Send writes the answer, once", async () => {
  const { log, decisions } = setup();
  openTask(log, "t1");
  report(log, "t1", { state: "needs_input", summary: "开始前要你定几件事。", questions: [{ id: "q", text: "这次 issue 清理怎么做？", blocking: true, reversible: true, default: "开始", form: FORM }] });
  await tick();
  const d = log.read({ kinds: ["decision"] })[0]!.body as Bodies["decision"];
  expect(d.form).toEqual(FORM);
  expect(d.goLabel).toBe("开始查");
  expect(d.defaultOption).toBe("hold");
  expect(d.defaultAt).toBeUndefined();
  // A bare Go sends no values; values the form doesn't have are refused.
  expect(() => decisions.decide(d.decisionId, "go")).toThrow(/Send/);
  expect(() => decisions.decide(d.decisionId, "reply", "", { form: { scope: "全都查", kinds: [], close: false, note: "" } })).toThrow(/查哪些仓库/);
  expect(() => decisions.decide(d.decisionId, "reply", "", { form: { kinds: [], close: false } })).toThrow(/查哪些仓库/);
  const r = decisions.decide(d.decisionId, "reply", "ignored client words", { form: { scope: "mem 和 ducter", kinds: ["问题", "bug"], close: true, note: "先别动带 P0 的" } }).body;
  expect(r.form).toEqual({ scope: "mem 和 ducter", kinds: ["bug", "问题"], close: true, note: "先别动带 P0 的" });
  expect(r.text).toBe("查哪些仓库：mem 和 ducter\n要哪些：bug、问题\n重复的直接关掉：开\n还有什么要注意：先别动带 P0 的");
  // A second Send (a double tap, the outbox, another device) settles nothing twice.
  expect(() => decisions.decide(d.decisionId, "reply", "", { form: { scope: "只查 mem", kinds: [], close: false, note: "" } })).toThrow(/already resolved/);
  // Answered in words instead (a chat app): a plain reply still answers it.
  report(log, "t1", { state: "needs_input", summary: "再定一次。", questions: [{ id: "q2", text: "下一轮呢？", blocking: true, reversible: true, form: FORM }] });
  await tick();
  const d2 = log.read({ kinds: ["decision"] })[1]!.body as Bodies["decision"];
  expect(d2.goLabel).toBe("开始查");
  expect(decisions.decide(d2.decisionId, "reply", "1 只查 mem，2 都要，3 不关").body.form).toBeUndefined();
});

test("a form's limits, its plain form for chat apps, and where it starts", () => {
  expect(() => validateForm({ fields: [] })).toThrow(/1–5 fields/);
  expect(() => validateForm({ fields: Array.from({ length: 6 }, (_, i) => ({ id: `f${i}`, kind: "switch", label: "x" })) })).toThrow(/1–5 fields/);
  expect(() => validateForm({ fields: [{ id: "a", kind: "one", label: "x", options: ["only"] }] })).toThrow(/2–6 options/);
  expect(() => validateForm({ fields: [{ id: "A b", kind: "switch", label: "x" }] })).toThrow(/id/);
  expect(() => validateForm({ fields: [{ id: "a", kind: "date", label: "x" }] })).toThrow(/kind/);
  expect(() => validateForm({ fields: [{ id: "a", kind: "switch", label: "x" }, { id: "a", kind: "text", label: "y" }] })).toThrow(/same id/);
  expect(formPlain(FORM, "zh")).toBe("1. 查哪些仓库（选一个：只查 mem / mem 和 ducter）\n2. 要哪些（可多选：bug / 功能请求 / 问题）\n3. 重复的直接关掉（开或关）\n4. 还有什么要注意（写一句）\n回复时按编号说就行。");
  const start = formStart(FORM);
  expect(start).toEqual({ scope: "", kinds: [], close: false, note: "" });
  // Send waits until every pick-one field is picked: never a choice made for the person.
  expect(formReady(FORM, start)).toBe(false);
  expect(formReady(FORM, { ...start, scope: "只查 mem" })).toBe(true);
});

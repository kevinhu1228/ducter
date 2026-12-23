// D1012: what ducter.open may show, read again by the window around the app.
import { expect, test } from "bun:test";
import { APP_NEWTASK_MAX, appDocument, appShow, appShowPace } from "../src/apps.ts";

test("a draft, a task id or New task's text; anything else is nothing", () => {
  expect(appShow({ draft: "nowledge-co/mem#12" })).toEqual({ draft: "nowledge-co/mem#12" });
  expect(appShow({ taskId: "ytrpkahn" })).toEqual({ taskId: "ytrpkahn" });
  expect(appShow({ taskId: "../bad" })).toBeUndefined();
  expect(appShow({ taskId: "ab" })).toBeUndefined();
  expect(appShow({ taskId: 42 })).toBeUndefined();
  expect(appShow({ newTask: { text: "  Review the Q3 claims  " } })).toEqual({ newTask: { text: "Review the Q3 claims" } });
  expect(appShow({ newTask: { text: "a\u0000b\u0007c\r\nd\te" } })).toEqual({ newTask: { text: "abc\nd\te" } });
  expect(appShow({ newTask: { text: "   " } })).toEqual({ newTask: { text: "" } }); // D1105: a plain New task
  expect(appShow({ newTask: "text" })).toBeUndefined();
  expect(appShow("x")).toBeUndefined();
  expect(appShow(null)).toBeUndefined();
  const long = appShow({ newTask: { text: "x".repeat(APP_NEWTASK_MAX + 50) } });
  expect(long && "newTask" in long ? long.newTask.text.length : 0).toBe(APP_NEWTASK_MAX);
});

test("at most one a second and twenty a minute", () => {
  const t: number[] = [];
  expect(appShowPace(t, 0)).toBe(true);
  expect(appShowPace(t, 500)).toBe(false);
  expect(appShowPace(t, 1500)).toBe(true);
  expect(appShowPace(t, 3000)).toBe(true);
  expect(appShowPace(t, 4500)).toBe(true);
  expect(appShowPace(t, 6000)).toBe(true);
  for (let i = 0; i < 15; i++) expect(appShowPace(t, 7500 + i * 1000)).toBe(true);
  expect(appShowPace(t, 24_000)).toBe(false);
  expect(appShowPace(t, 61_000)).toBe(true);
});

test("the page's own bridge posts only the three shapes", () => {
  const doc = appDocument({ id: "a1", name: "Board", html: "<p>x</p>", data: {} }, { transport: "message" });
  const posted: unknown[] = [];
  const win: Record<string, unknown> = {};
  const open = /open:function\(w\)\{[\s\S]*?\},\nsummary/.exec(doc)?.[0].replace(/,\nsummary$/, "");
  expect(open).toBeDefined();
  const fn = new Function("post", "win", `var o={${open}};return o.open;`)((m: unknown) => posted.push(m), win) as (w: unknown) => void;
  fn({ taskId: "ytrpkahn" });
  fn({ taskId: "../x" });
  fn({ newTask: { text: "hi" } });
  fn({ newTask: { text: 3 } });
  fn({ draft: "o/r#1" });
  fn(undefined);
  expect(posted).toEqual([{ t: "show", taskId: "ytrpkahn" }, { t: "show", newTask: { text: "hi" } }, { t: "show", newTask: { text: "" } }, { t: "show", draft: "o/r#1" }]);
});

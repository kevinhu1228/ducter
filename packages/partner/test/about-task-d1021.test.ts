// D1021 (4): every line leads to its work. A turn woken only by one task's reports says a line
// about that task: it carries the task's action row. Anyone's words, or two tasks: no one task.
import { expect, test } from "bun:test";
import type { LogEvent } from "@ducter/protocol";
import { aboutTaskOf } from "../src/partner.ts";

const ev = (kind: string, body: object): LogEvent => ({ seq: 1, ts: "2026-12-14T03:48:31.000Z", persona: "default", stream: "channel", origin: "task", kind, body }) as unknown as LogEvent;

test("one task's reports: the line is about that task", () => {
  expect(aboutTaskOf([ev("report", { taskId: "p6cx87um", state: "blocked" })])).toBe("p6cx87um");
  expect(aboutTaskOf([ev("report", { taskId: "a", state: "progress" }), ev("report", { taskId: "a", state: "done" })])).toBe("a");
});

test("the person's words, another task or nothing: no one task", () => {
  expect(aboutTaskOf([ev("report", { taskId: "a" }), ev("user_msg", { text: "结果呢？" })])).toBeUndefined();
  expect(aboutTaskOf([ev("report", { taskId: "a" }), ev("report", { taskId: "b" })])).toBeUndefined();
  expect(aboutTaskOf([ev("bridge_msg", { text: "x" })])).toBeUndefined();
  expect(aboutTaskOf([])).toBeUndefined();
});

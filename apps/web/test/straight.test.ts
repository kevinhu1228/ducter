// D1194: a message that went straight to a task: which one, under the words (the Mac: straight_test.go).
import { expect, test } from "bun:test";
import type { AsksBody, LogEvent } from "@ducter/protocol";
import { A, aiTasks } from "../src/app.ts";
import { straightShows } from "../src/asks.tsx";
import { Store } from "../src/store.ts";

let n = 0;
const ev = (kind: string, body: unknown): LogEvent => ({ seq: ++n, ts: new Date(1_798_000_000_000 + n * 1000).toISOString(), persona: "default", stream: "channel", origin: "user", kind, body }) as LogEvent;

test("the line stays while unanswered; answered, only the last to the same task keeps it", () => {
  const s = (A.S = new Store());
  s.apply({ t: "welcome", persona: "default", personaName: "Ducter", headSeq: 0 });
  const said = ["one", "two", "three"].map((text) => ev("user_msg", { text }));
  const line = (i: number, taskId: string, straight: "read" | "answered"): AsksBody => ({ msgSeq: said[i]!.seq, lines: [{ words: "Booking page", taskId, state: "working", straight }] });
  const show = (...ls: AsksBody[]) => (s.apply({ t: "events", events: ls.map((l) => ev("asks", l)) }), ls.map(straightShows));
  s.apply({ t: "events", events: said });
  expect(show(line(0, "t1", "answered"), line(1, "t1", "read"), line(2, "t1", "read"))).toEqual([false, true, true]);
  expect(show(line(0, "t1", "answered"), line(1, "t2", "answered"), line(2, "t2", "answered"))).toEqual([true, false, true]);
  expect(s.channel.filter((e) => e.user)).toHaveLength(3);
});

test("a task's own answer leads to that task", () => {
  expect(aiTasks({ by: { taskId: "t1" } })).toEqual(["t1"]);
});

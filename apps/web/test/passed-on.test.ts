// hel, 2026-12-10: 「小玛看一下？」 in a Slack thread went to 小玛, and the default's conversation
// showed the person's line alone. A passed_on event is a line under it, never an entry of its own;
// the passed words carry the chat app and a link (the Mac draws the same: passed_on_test.go).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { LogEvent } from "@ducter/protocol";
import { Store } from "../src/store.ts";

let n = 0;
const ev = (kind: string, body: unknown, origin = "user"): LogEvent => ({ seq: ++n, ts: new Date(1_796_877_000_000 + n * 1000).toISOString(), persona: "default", stream: "channel", origin, kind, body }) as LogEvent;

test("passed_on: a line under the person's words, not an entry", () => {
  const s = new Store();
  s.apply({ t: "welcome", persona: "default", personaName: "Ducter", headSeq: 0 });
  const said = ev("user_msg", { text: "小玛看一下？", via: "slack" });
  s.apply({ t: "events", events: [said, ev("passed_on", { aboutSeq: said.seq, to: "p4", how: "switch" }, "system")] });
  expect(s.passedOn.get(said.seq)).toEqual({ aboutSeq: said.seq, to: "p4", how: "switch" });
  expect(s.channel.filter((e) => e.user).length).toBe(1);
  expect(s.channel.length).toBe(1);
});

test("the words for both sides, in both languages, and the views use them", () => {
  const src = readFileSync(join(import.meta.dir, "../src/i18n-partners.ts"), "utf8");
  for (const k of ["partners.passed.via", "partners.passed.gone.via", "partners.passed.open", "partners.passed.to"]) expect(src.split(`"${k}"`).length - 1).toBe(2);
  const views = readFileSync(join(import.meta.dir, "../src/views.tsx"), "utf8");
  expect(views).toContain("<PassedTo to={po.to} />");
  expect(views).toContain("via={e.user.passed.via} link={e.user.passed.link}");
});

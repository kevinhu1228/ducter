// D1022: words a DM read sent to this partner say so, and how to pass them when they are plainly another's.
import { expect, test } from "bun:test";
import type { LogEvent } from "../../protocol/src/index.ts";
import { renderTrigger } from "../src/render.ts";

const ctx = { taskTitle: () => "", decision: () => undefined, partnerName: (id: string) => (id === "p4" ? "小玛" : "Ducter") };
const ev = (body: unknown): LogEvent => ({ seq: 0, ts: new Date(0).toISOString(), persona: "p1", stream: "channel", origin: "user", kind: "user_msg", body }) as LogEvent;

test("a read that moved the DM names the partner it was with; one naming an Auto names the Auto", () => {
  const moved = renderTrigger(ev({ text: "mem 那个 PR 怎么样了", via: "slack", routed: { from: "p4" } }), ctx);
  expect(moved).toContain("[user] mem 那个 PR 怎么样了");
  expect(moved).toContain("as for you, not for 小玛, whom they last talked with there");
  expect(moved).toContain("do=pass");
  const auto = renderTrigger(ev({ text: "这个月房租交了吗", via: "slack", routed: { keep: { id: "k1", title: "每月房租" } } }), ctx);
  expect(auto).toContain('about what you look after for them, "每月房租" (keep k1)');
  expect(renderTrigger(ev({ text: "在吗", via: "slack" }), ctx)).not.toContain("Ducter read these words");
});

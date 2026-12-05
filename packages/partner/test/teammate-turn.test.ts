// exp/night-unblock (research/278): which partner turns only another person's agent woke (the hub
// refuses every act in them, core/test/mcp-teammate-turn.test.ts).
import { expect, test } from "bun:test";
import { teammateTurnOf } from "../src/partner.ts";

test("which turns are a teammate's: only another person's agent, with no word or tap of the person", () => {
  const msg = (body: object, kind = "bridge_msg") => ({ seq: 1, ts: 0, stream: "channel", origin: "peer", kind, body }) as never;
  expect(teammateTurnOf({ triggers: [msg({ direction: "in", from: "ducter-alex (eng team)", space: "eng", text: "q" })] })).toEqual(["eng"]);
  // The person's own agent, or the person in the same turn, is not.
  expect(teammateTurnOf({ triggers: [msg({ direction: "in", from: "terminal-claude", mine: true, text: "q" })] })).toBeUndefined();
  expect(teammateTurnOf({ triggers: [msg({ direction: "in", from: "x", space: "eng", text: "q" }), msg({ text: "hi" }, "user_msg")] })).toBeUndefined();
  expect(teammateTurnOf(null)).toBeUndefined();
});

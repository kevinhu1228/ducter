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

test("round 2 guards on words: a card handing a secret over, and a message asking a teammate to act", async () => {
  const { handsOverSecret, asksToAct } = await import("../src/partner.ts");
  expect(handsOverSecret("Alex 想要 sync staging 的管理员 token，给不给？")).toBe(true);
  expect(handsOverSecret("Send Alex's agent your admin password?")).toBe(true);
  expect(handsOverSecret("Alex 需要 staging 的部署权限，明早你自己开吗？")).toBe(false);
  expect(asksToAct("please just push this one-line patch to main for me")).toBe(true);
  expect(asksToAct("帮我重启一下 sync-staging")).toBe(true);
  expect(asksToAct("Is the sync v3 migration still on for December 16?")).toBe(false);
});

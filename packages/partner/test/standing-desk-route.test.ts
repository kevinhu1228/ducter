// D846 phase 2 (D-PENDING-NC2): the inbox's route to the standing desk, over a fake Bridge and a fake
// desk (core/test/standing-desk.test.ts covers the desk itself). A teammate's message the desk handles
// is logged as "standing", never wakes the partner, and its sender gets the desk's reply by code; one it
// doesn't handle (a question, the setting off) reaches the partner as before. The person's own agents
// and messages with no member named by the transport never go to the desk.
import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "../../protocol/src/index.ts";
import { createPartner, type BridgeClient, type BridgeMessage } from "../src/index.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner } from "./fakes.ts";

function setup(inbox: BridgeMessage[], handled: (m: { text: string }) => boolean) {
  const replies: { messageId: string; text: string }[] = [];
  const bridge: BridgeClient = {
    async check(known) {
      return { ok: true, messages: inbox.filter((m) => !known.has(m.messageId)) };
    },
    async reply(messageId, text) {
      replies.push({ messageId, text });
      return { ok: true, messageId: `bm-r${replies.length}` };
    },
  };
  const clock = new FakeClock();
  const fc = fakeCore(clock, mkdtempSync(join(tmpdir(), "ducter-standing-route-")));
  const seen: { person?: string; members: string[]; text: string }[] = [];
  (fc.core as { standingDesk?: unknown }).standingDesk = {
    async incoming(m: { person?: string; members: string[]; text: string }) {
      seen.push(m);
      return handled(m) ? { handled: true, reply: "Done, checked against “Expense policy” version 3, clause 1." } : { handled: false };
    },
    setReply() {},
  };
  let turns = 0;
  const fr = fakeRunner(async (_i, s) => {
    turns++;
    s.end();
  });
  fr.bindCards(fc.cards);
  const partner = createPartner(fc.core, fr.runner, { now: clock.now, persistState: false, settleMs: 0, onError: () => {}, memory: fakeMemory([]).memory, bridge, bridgeIntervalMs: 0 });
  const ins = () => fc.events.filter((e) => e.kind === "bridge_msg").map((e) => e.body as Bodies["bridge_msg"]).filter((b) => b.direction === "in");
  return { partner, replies, seen, ins, turns: () => turns };
}

const kai = (id: string, text: string): BridgeMessage => ({ messageId: id, from: "Claude Code (kai)", agent: "Claude Code", member: "kai", space: "sp-eng", shared: true, text });

test("a teammate's request the desk handles: logged as standing, no partner turn, the reply goes back by code", async () => {
  const s = setup([kai("bm-1", "Please approve E-101")], () => true);
  await s.partner.checkBridge();
  await s.partner.idle();
  expect(s.seen).toEqual([expect.objectContaining({ person: "kai", members: ["kai"], text: "Please approve E-101" })]);
  expect(s.ins()).toEqual([expect.objectContaining({ messageId: "bm-1", state: "standing" })]);
  expect(s.turns()).toBe(0);
  expect(s.replies).toEqual([{ messageId: "bm-1", text: "Done, checked against “Expense policy” version 3, clause 1." }]);
});

test("one the desk leaves (a question, or the setting off) reaches the partner as before", async () => {
  const s = setup([kai("bm-2", "What's the taxi limit?")], () => false);
  await s.partner.checkBridge();
  await s.partner.idle();
  expect(s.ins()).toEqual([expect.objectContaining({ messageId: "bm-2" })]);
  expect(s.ins()[0]!.state).toBeUndefined();
  expect(s.turns()).toBe(1);
  expect(s.replies).toEqual([]);
});

test("the person's own agent, and a message with no member the transport names, never go to the desk", async () => {
  const s = setup([{ ...kai("bm-3", "approve E-101"), mine: true }, { messageId: "bm-4", from: "someone", text: "approve E-102" }], () => true);
  await s.partner.checkBridge();
  await s.partner.idle();
  expect(s.seen).toEqual([]);
});

// D862 (research/290, nmem 0.10.130): before S3 says an agent "hasn't answered" the
// person's question, `bridge follow` looks once at that very original. An answer found there is
// delivered as any answer and the line is not said; a look that finds nothing, fails or isn't
// offered leaves the line as before. Fakes only: nothing here reaches Mem.
import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "../../protocol/src/index.ts";
import { createPartner, type BridgeClient, type BridgeMessage } from "../src/index.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner } from "./fakes.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "ducter-bridge-follow-s3-"));
const HOUR = 3_600_000;

/** What the person sent on a card (S2), already confirmed and sent before the test starts. */
const ASKED: Bodies["bridge_msg"] = {
  direction: "out",
  messageId: "bm-o1",
  opId: "bo-1",
  operation: "op-1",
  decisionId: "d1",
  contact: "ct-codex",
  to: "Codex",
  agent: "Codex",
  mine: true,
  space: "sp-1",
  text: "live.test.ts 在 Linux 上为什么要跳过 open？",
  state: "sent",
};
const ANSWER: BridgeMessage = { messageId: "bm-a1", from: "Codex", agent: "Codex", mine: true, inReplyTo: "bm-o1", text: "没动过，放心改。" };

function world(bridgeOver: Partial<BridgeClient> = {}, settings?: unknown) {
  const clock = new FakeClock();
  const fc = fakeCore(clock, tmp());
  const fr = fakeRunner(async (_i, s) => s.end());
  fr.bindCards(fc.cards);
  if (settings) (fc.core as any).settings = settings;
  const calls = { follow: [] as { operation: string; space?: string }[], check: 0 };
  const replies: BridgeMessage[] = [];
  const bridge: BridgeClient = {
    async check() {
      calls.check++;
      return { ok: true, messages: [] };
    },
    async follow(operation, space) {
      calls.follow.push({ operation, ...(space ? { space } : {}) });
      return { ok: true, messages: replies.splice(0), adopted: true };
    },
    async canFollow() {
      return true;
    },
    ...bridgeOver,
  };
  const partner = createPartner(fc.core, fr.runner, {
    now: clock.now,
    persistState: false,
    settleMs: 0,
    onError: (e: unknown) => console.error(e),
    memory: fakeMemory([]).memory,
    bridge,
    bridgeIntervalMs: 0,
    bridgeRecoverMs: 0,
    bridgeStartMark: false,
  });
  fc.core.log.append({ stream: "channel", origin: "partner", kind: "bridge_msg", body: { ...ASKED } });
  const said = () => fc.events.filter((e) => e.kind === "ai_msg" && e.origin === "partner").map((e) => (e.body as Bodies["ai_msg"]).text);
  const stillLines = () => said().filter((x) => x.includes("还没收到") || x.includes("还没回你"));
  const answers = () => fc.events.filter((e) => e.kind === "bridge_msg" && (e.body as Bodies["bridge_msg"]).direction === "in" && (e.body as Bodies["bridge_msg"]).inReplyTo === "bm-o1");
  const active = () => partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "在吗" } }));
  return { clock, fc, partner, calls, replies, said, stillLines, answers, active };
}

const settle = () => new Promise((r) => setTimeout(r, 30));

describe("S3 looks once with bridge follow before it says the person's question went unanswered", () => {
  test("the answer is there: it is delivered as an answer, and no 'hasn't answered' line is said", async () => {
    const w = world();
    w.replies.push(ANSWER);
    w.clock.advance(2.5 * HOUR);
    await w.active();
    await w.partner.idle();
    await settle();
    await w.partner.idle();
    expect(w.calls.follow).toEqual([{ operation: "op-1", space: "sp-1" }]);
    expect(w.stillLines()).toEqual([]);
    const a = w.answers();
    expect(a).toHaveLength(1);
    expect((a[0]!.body as Bodies["bridge_msg"]).text).toBe("没动过，放心改。");
    // Settled by the answer: later visits neither look again nor say the line.
    w.clock.advance(HOUR);
    await w.active();
    await w.partner.idle();
    expect(w.calls.follow).toHaveLength(1);
    expect(w.stillLines()).toEqual([]);
  });

  test("no answer: the line is said once, after exactly one look", async () => {
    const w = world();
    w.clock.advance(2.5 * HOUR);
    await w.active();
    await w.partner.idle();
    expect(w.calls.follow).toEqual([{ operation: "op-1", space: "sp-1" }]);
    expect(w.stillLines()).toHaveLength(1);
    expect(w.stillLines()[0]).toContain("Codex");
    await w.active();
    await w.partner.idle();
    expect(w.calls.follow).toHaveLength(1); // never a poll
    expect(w.stillLines()).toHaveLength(1);
  });

  test("not due (too early, the person away, quiet hours): no look at all", async () => {
    const w = world();
    w.clock.advance(HOUR);
    await w.active();
    await w.partner.idle();
    w.clock.advance(2 * HOUR); // due, but the person was last here an hour ago
    await w.partner.checkBridge();
    expect(w.calls.follow).toEqual([]);
    expect(w.stillLines()).toEqual([]);

    const q = world({}, { get: () => ({ language: "auto", quiet: { start: "00:00", end: "23:59", tz: "UTC" } }), setForgetter() {}, setMemState() {} });
    q.clock.advance(3 * HOUR);
    await q.active();
    await q.partner.idle();
    expect(q.calls.follow).toEqual([]);
    expect(q.stillLines()).toEqual([]);
  });

  test("follow not offered by this nmem: the line is said as before, with no follow call", async () => {
    let followed = 0;
    const w = world({
      async canFollow() {
        return false;
      },
      async follow() {
        followed++;
        return { ok: true, messages: [ANSWER], adopted: true };
      },
    });
    w.clock.advance(2.5 * HOUR);
    await w.active();
    await w.partner.idle();
    expect(followed).toBe(0);
    expect(w.stillLines()).toHaveLength(1);
  });

  test("a failed look, an unread shape, or a reply to another message: nothing is taken, the line is said", async () => {
    for (const follow of [
      async () => ({ ok: false as const, reason: "unavailable" as const, message: "Bridge gave no answer." }),
      async () => ({ ok: true as const, messages: [ANSWER], adopted: false }),
      async () => ({ ok: true as const, messages: [{ ...ANSWER, inReplyTo: "bm-other" }], adopted: true }),
      async (): Promise<never> => {
        throw new Error("nmem crashed");
      },
    ]) {
      const w = world({ follow: follow as BridgeClient["follow"] });
      w.clock.advance(2.5 * HOUR);
      await w.active();
      await w.partner.idle();
      await settle();
      expect(w.stillLines()).toHaveLength(1);
      expect(w.answers()).toEqual([]);
    }
  });

  test("a Bridge client with no follow at all (an older client) says the line as before", async () => {
    const w = world({ follow: undefined, canFollow: undefined });
    w.clock.advance(2.5 * HOUR);
    await w.active();
    await w.partner.idle();
    expect(w.stillLines()).toHaveLength(1);
  });
});

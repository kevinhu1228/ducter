// D874: Ducter's Bridge paths against Mem Cloud's answers as read on hel with nmem
// 0.10.129/0.10.130 (2026-12-06, research/290 §4, design/todo.md's mem-shapes line):
//   - `bridge follow` on an older original: exit 1, HTTP 410 `cloud_mailbox_send_original_body_unavailable`;
//   - every outbox op (and every outgoing row): `receipt_available: false`, `read_state: "unknown"`;
//   - `bridge contact-status`: exit 1, HTTP 400 `cloud_agent_recipients_request_invalid` (since 2026-11-26).
// Nothing may say read, unread or "it may have stopped" from an unknown; a 410 falls back to the
// inbox before S3's line and never surfaces; a 400 is "can't tell", asked once, never a red state.
// Fakes only: nothing here reaches Mem.
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Bodies } from "../../protocol/src/index.ts";
import { createNmemBridge, createPartner, type BridgeClient } from "../src/index.ts";
import { followGone, mailboxError, outgoingReads, outgoingReceipts, receiptOf, transient } from "../src/bridge.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner } from "./fakes.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "ducter-bridge-honest-"));
const HOUR = 3_600_000;
const GONE = JSON.stringify({ error_code: "cloud_mailbox_send_original_body_unavailable", http_status: 410, retryable: false, message: "The stored send body was removed. Preserve the original send identity; this does not settle its earlier outcome." });

/** The fake nmem CLI (eval/fake-bridge-nmem.ts) as Mem Cloud answered on hel. */
function cli(extra: Record<string, string> = {}) {
  const dir = tmp();
  const bin = join(dir, "nmem");
  writeFileSync(bin, `#!/bin/sh\nexec bun ${resolve(import.meta.dir, "../eval/fake-bridge-nmem.ts")} "$@"\n`);
  chmodSync(bin, 0o755);
  const state = join(dir, "state.json");
  const log = join(dir, "argv.log");
  const ident = (agent: string) => ({ agent, member: "Weyl", member_id: "m-weyl", description: agent });
  writeFileSync(state, JSON.stringify({ seq: 20, identities: { ducter: ident("ducter"), coord: ident("Claude 收尾协调") }, messages: [] }));
  writeFileSync(log, "");
  const env = {
    PATH: process.env.PATH ?? "",
    NMEM_FAKE_BRIDGE_STATE: state,
    NMEM_FAKE_VERSION: "0.10.130",
    NMEM_FAKE_ARGV_LOG: log,
    NMEM_FAKE_FOLLOW: "1",
    NMEM_FAKE_FOLLOW_GONE: "1",
    NMEM_FAKE_RECEIPTS: "unknown",
    NMEM_FAKE_CONTACT_STATUS: "400",
    ...extra,
  } as Record<string, string>;
  const bridge = createNmemBridge({ context: "ducter", bin, env, me: "m-weyl", retryDelaysMs: [0, 0] });
  const calls = () => readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as string[]);
  return { bridge, calls, state };
}

describe("Mem's answers, read as Mem said them", () => {
  test("a 410 on follow is gone for good: never a moment's trouble, never retried", () => {
    const e = mailboxError(GONE);
    expect(e).toEqual({ code: "cloud_mailbox_send_original_body_unavailable", http: 410, retryable: false });
    expect(followGone(e)).toBe(true);
    expect(transient(e)).toBe(false); // `_unavailable` at the end, but not "right now"
    expect(followGone(mailboxError(JSON.stringify({ error_code: "cloud_agent_im_backend_unavailable", http_status: 503 })))).toBe(false);
  });

  test("no receipt is no read state: nothing read, nothing unread", () => {
    const row = { message: "bm-1", receipt_available: false, read_state: "unknown" };
    expect(receiptOf({ operation: "op-1", state: "sent", ...row })).toBeUndefined();
    expect(outgoingReads({ outgoing: [row] })).toEqual({});
    expect(outgoingReceipts({ outgoing: [row] })).toBeUndefined();
    // Even a status word beside it: Mem said it has no receipt, so the word decides nothing.
    expect(outgoingReads({ outgoing: [{ ...row, status: "delivered" }] })).toEqual({});
    expect(outgoingReceipts({ spaces: [{ space_id: "sp", outgoing: [{ ...row, status: "delivered" }] }] })).toBeUndefined();
    // What Mem does say still reads as before.
    expect(outgoingReads({ outgoing: [{ message: "a", status: "delivered", read_recipients: 0, recipients: 1 }, { message: "b", status: "read", read_recipients: 1, recipients: 1 }, { message: "c", state: "sent" }] })).toEqual({ a: false, b: true });
  });
});

describe("the nmem client against Mem Cloud's answers", () => {
  test("follow: the 410 comes back as gone, after one call", async () => {
    const c = cli();
    const sent = await c.bridge.send!("ct-coord", "CI 那个红是不是 flaky？");
    expect(sent.ok).toBe(true);
    const op = (sent as { operation: string }).operation;
    expect(await c.bridge.canFollow!()).toBe(true);
    const got = await c.bridge.follow!(op);
    expect(got).toMatchObject({ ok: false, gone: true, code: "cloud_mailbox_send_original_body_unavailable" });
    expect(c.calls().filter((a) => a.includes("follow") && !a.includes("--help"))).toHaveLength(1);
  }, 30_000);

  test("check: no receipts in the answer means no reads and no receipts handed on", async () => {
    const c = cli();
    const sent = await c.bridge.send!("ct-coord", "CI 那个红是不是 flaky？");
    expect(sent.ok).toBe(true);
    const r = await c.bridge.check(new Set());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.reads ?? {}).toEqual({});
    expect(r.receipts).toBeUndefined();
    const ops = await c.bridge.outbox!();
    expect(ops.ok).toBe(true);
    if (ops.ok) for (const o of ops.ops) expect(o.read).toBeUndefined();
  }, 30_000);

  test("contact-status: Cloud's 400 is 'can't tell', and the next card doesn't ask again", async () => {
    const c = cli();
    expect(await c.bridge.contactStatus!("ct-coord")).toEqual({ receives: undefined });
    expect(await c.bridge.contactStatus!("ct-coord")).toEqual({ receives: undefined });
    expect(c.calls().filter((a) => a.includes("contact-status") && !a.includes("--help"))).toHaveLength(1);
  }, 30_000);
});

/** The partner over the real nmem client and the fake CLI: S3 with a 410 and no receipts. */
async function partnerWorld() {
  const c = cli();
  const sent = await c.bridge.send!("ct-coord", "CI 那个红是不是 flaky？");
  if (!sent.ok) throw new Error("send failed");
  const { messageId, operation } = sent as { messageId: string; operation: string };
  const clock = new FakeClock();
  const fc = fakeCore(clock, tmp());
  const fr = fakeRunner(async (_i, s) => s.end());
  fr.bindCards(fc.cards);
  const counts = { check: 0, follow: 0 };
  let checkFails = false;
  const inner = c.bridge;
  const bridge: BridgeClient = {
    ...inner,
    async check(known) {
      counts.check++;
      if (checkFails) return { ok: false, reason: "unavailable", message: "Bridge gave no answer." };
      return inner.check(known);
    },
    async follow(op, space) {
      counts.follow++;
      return inner.follow!(op, space);
    },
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
  fc.core.log.append({ stream: "channel", origin: "partner", kind: "bridge_msg", body: { direction: "out", messageId, opId: "bo-1", operation, decisionId: "d1", contact: "ct-coord", to: "Claude 收尾协调", agent: "Claude 收尾协调", mine: true, text: "CI 那个红是不是 flaky？", state: "sent" } });
  const said = () => fc.events.filter((e) => e.kind === "ai_msg" && e.origin === "partner").map((e) => (e.body as Bodies["ai_msg"]).text);
  const active = () => partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "在吗" } }));
  return { c, fc, clock, partner, counts, said, active, failChecks: (v: boolean) => (checkFails = v) };
}

describe("S3 against Mem Cloud: a 410 falls back to the inbox, and no read state is invented", () => {
  test("the line is said once, after the inbox was read, with no read claim and no error anywhere", async () => {
    const w = await partnerWorld();
    w.clock.advance(2.5 * HOUR);
    await w.active();
    for (let i = 0; i < 500 && !w.said().some((x) => x.includes("还没收到")); i++) await Bun.sleep(10);
    await w.partner.idle();
    const lines = w.said().filter((x) => x.includes("还没收到"));
    expect(lines).toEqual(["你 2 小时前问 Claude 收尾协调的「CI 那个红是不是 flaky？」，还没收到回话。回了我马上告诉你。"]);
    expect(w.said().some((x) => /可能停了|看过|已读|没读/.test(x))).toBe(false);
    expect(w.counts.follow).toBe(1);
    expect(w.counts.check).toBeGreaterThanOrEqual(1); // the inbox, read after the 410 and before the line
    // Nothing about the 410 reached the person: no card, no Settings trouble, no bridge_read.
    expect(w.fc.events.some((e) => e.kind === "decision" || e.kind === "bridge_read")).toBe(false);
    // Later checks never follow that original again (its body is gone), and the line isn't said twice.
    w.clock.advance(HOUR);
    await w.partner.checkBridge();
    await w.active();
    await w.partner.idle();
    expect(w.counts.follow).toBe(1);
    expect(w.said().filter((x) => x.includes("还没收到"))).toHaveLength(1);
    await w.partner.close();
  }, 40_000);

  test("the inbox can't be read either: nothing is said now; it is said after a read that works", async () => {
    const w = await partnerWorld();
    w.failChecks(true);
    w.clock.advance(2.5 * HOUR);
    await w.active();
    await w.partner.idle();
    expect(w.counts.follow).toBe(1);
    expect(w.said().filter((x) => x.includes("还没收到"))).toEqual([]);
    w.failChecks(false);
    await w.partner.checkBridge();
    await w.partner.idle();
    expect(w.said().filter((x) => x.includes("还没收到"))).toHaveLength(1);
    expect(w.counts.follow).toBe(1);
    await w.partner.close();
  }, 40_000);
});

// D848 (nmem 0.10.129): before the S2 card's Go, Ducter may ask Mem's `contact-status <CONTACT>`
// whether that identity's mailbox can receive now. Only a definite "no" adds one quiet line; an
// unknown answer adds nothing (D619's rule: missing is unknown). One read-only call, no watch and
// no retry; the verb is offered only when its own `--help` exits 0, read once per nmem version.
// Fakes only: nothing here reaches Mem.
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Bodies } from "../../protocol/src/index.ts";
import { createNmemBridge, createPartner } from "../src/index.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner, type Script } from "./fakes.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "ducter-bridge-contact-status-0129-"));

const ZH_LINE = "它现在收不到，开着的时候才会看到";
const EN_LINE = "It can't receive right now; it'll see this when it's back.";

function world(status: string, extra: Record<string, string> = {}) {
  const dir = tmp();
  const bin = join(dir, "nmem");
  writeFileSync(bin, `#!/bin/sh\nexec bun ${resolve(import.meta.dir, "../eval/fake-bridge-nmem.ts")} "$@"\n`);
  chmodSync(bin, 0o755);
  const state = join(dir, "state.json");
  const log = join(dir, "argv.log");
  const ident = (agent: string) => ({ agent, member: "Weyl", member_id: "m-weyl", description: agent });
  writeFileSync(
    state,
    JSON.stringify({
      seq: 20,
      identities: { ducter: ident("ducter"), coord: ident("Claude 收尾协调"), terminal: ident("Bridge agent") },
      messages: [],
    }),
  );
  const env = (more: Record<string, string> = {}) =>
    ({
      PATH: process.env.PATH ?? "",
      NMEM_FAKE_BRIDGE_STATE: state,
      NMEM_FAKE_VERSION: "0.10.129",
      NMEM_FAKE_ARGV_LOG: log,
      NMEM_FAKE_CONTACT_STATUS: status,
      ...extra,
      ...more,
    }) as Record<string, string>;
  const bridge = (more: Record<string, string> = {}) => createNmemBridge({ context: "ducter", bin, env: env(more), me: "m-weyl", retryDelaysMs: [0, 0] });
  const calls = () => (readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as string[]));
  const statusCalls = (onlyCalls = false) => calls().filter((c) => c.includes("contact-status") && (!onlyCalls || !c.includes("--help")));
  return { bin, state, env, bridge, calls, statusCalls };
}

type Turn = { query: string; contact: string; text: string };
async function cards(w: ReturnType<typeof world>, turns: { lang: string; turns: Turn[] }[], start?: number) {
  const clock = new FakeClock();
  const fc = fakeCore(clock, tmp());
  const script: Script = async (_input, s, n) => {
    const t = turns[n];
    if (t) {
      await fc.callTool("bridge_contacts", { query: t.turns[0]!.query });
      await fc.callTool("bridge_send", { contact: t.turns[0]!.contact, text: t.turns[0]!.text });
    }
    s.end();
  };
  const fr = fakeRunner(script);
  fr.bindCards(fc.cards);
  const partner = createPartner(fc.core, fr.runner, {
    now: clock.now,
    persistState: false,
    settleMs: 0,
    onError: (e: unknown) => console.error(e),
    memory: fakeMemory([]).memory,
    bridge: w.bridge(),
    bridgeIntervalMs: 0,
    bridgeStartMark: false,
  });
  const got: (Bodies["decision"] | undefined)[] = [];
  for (const t of turns.slice(start ?? 0)) {
    partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: t.lang } }));
    await partner.idle();
    got.push([...fc.events].reverse().find((e) => e.kind === "decision")?.body as Bodies["decision"] | undefined);
  }
  return { fc, partner, got };
}

describe("D848: contact-status on the S2 card", () => {
  test("unavailable adds the line in zh", async () => {
    const w = world("unavailable");
    const { got, partner } = await cards(w, [{ lang: "问问收尾协调 CI 那个红是不是 flaky", turns: [{ query: "收尾协调", contact: "ct-coord", text: "CI 那个红是不是 flaky？" }] }]);
    expect(got[0]?.question).toContain(ZH_LINE);
    expect(w.statusCalls(true)).toHaveLength(1);
    await partner.close();
  }, 30_000);

  test("unavailable adds the line in en", async () => {
    const w = world("unavailable");
    const { got, partner } = await cards(w, [{ lang: "Ask the coordinator whether the CI red is flaky", turns: [{ query: "coord", contact: "ct-coord", text: "Is the CI red flaky?" }] }]);
    expect(got[0]?.question).toContain(EN_LINE);
    await partner.close();
  }, 30_000);

  test("Mem Cloud's not_registered (hel, 2026-12-08) adds the line", async () => {
    const w = world("not_registered");
    const { got, partner } = await cards(w, [{ lang: "问问收尾协调 CI 那个红是不是 flaky", turns: [{ query: "收尾协调", contact: "ct-coord", text: "CI 那个红是不是 flaky？" }] }]);
    expect(got[0]?.question).toContain(ZH_LINE);
    expect(w.statusCalls(true)).toHaveLength(1);
    await partner.close();
  }, 30_000);

  test("available adds nothing", async () => {
    const w = world("available");
    const { got, partner } = await cards(w, [{ lang: "问问收尾协调 CI 那个红是不是 flaky", turns: [{ query: "收尾协调", contact: "ct-coord", text: "CI 那个红是不是 flaky？" }] }]);
    expect(got[0]?.question).not.toContain(ZH_LINE);
    expect(w.statusCalls(true)).toHaveLength(1);
    await partner.close();
  }, 30_000);

  test("Mem Cloud's 400 adds nothing and is never tried twice", async () => {
    const w = world("400");
    const { got, partner } = await cards(w, [{ lang: "问问收尾协调 CI 那个红是不是 flaky", turns: [{ query: "收尾协调", contact: "ct-coord", text: "CI 那个红是不是 flaky？" }] }]);
    expect(got[0]?.question).not.toContain(ZH_LINE);
    expect(w.statusCalls(true)).toHaveLength(1);
    await partner.close();
  }, 30_000);

  test("an nmem without the verb is never called beyond its one help read", async () => {
    const w = world("absent");
    const { got, partner } = await cards(w, [{ lang: "问问收尾协调 CI 那个红是不是 flaky", turns: [{ query: "收尾协调", contact: "ct-coord", text: "CI 那个红是不是 flaky？" }] }]);
    expect(got[0]?.question).not.toContain(ZH_LINE);
    expect(w.statusCalls(true)).toHaveLength(0);
    expect(w.statusCalls()).toHaveLength(1);
    expect(w.statusCalls()[0]).toContain("--help");
    await partner.close();
  }, 30_000);

  test("a named session asks contact-status nothing, not even its help", async () => {
    const w = world("unavailable", { NMEM_FAKE_NAMED: "review:claude-code:review-session" });
    const { got, partner } = await cards(w, [{ lang: "问问我终端里叫 review 的那个 Claude Code", turns: [{ query: "review", contact: "ss-review-session", text: "今晚能提 PR 吗？" }] }]);
    expect(got[0]?.question).toContain("发给你终端里叫「review」的 Claude Code？");
    expect(w.statusCalls()).toHaveLength(0);
    await partner.close();
  }, 30_000);

  test("the help read is cached per nmem version: two cards, one --help", async () => {
    const w = world("available");
    const turns = [
      { lang: "问问收尾协调 CI 那个红是不是 flaky", turns: [{ query: "收尾协调", contact: "ct-coord", text: "CI 那个红是不是 flaky？" }] },
      { lang: "再问问终端那个 CI 怎么样", turns: [{ query: "terminal", contact: "ct-terminal", text: "CI 怎么样？" }] },
    ];
    const { got, partner } = await cards(w, turns);
    expect(got).toHaveLength(2);
    expect(got[0]?.decisionId).not.toBe(got[1]?.decisionId);
    expect(w.statusCalls(true)).toHaveLength(2);
    expect(w.statusCalls().filter((c) => c.includes("--help"))).toHaveLength(1);
    await partner.close();
  }, 40_000);
});

// D-PENDING-BR (nmem 0.10.129): the person can name a native session in their own terminal
// (`bridge session --host claude-code --session-id <id> prepare --name review`), and a plain
// `bridge contacts --query review` returns it on a page of its own. Ducter reads that page beside
// `contacts[]`, offers it as an S2 recipient by the person's own name, sends only to the returned
// `ss-` handle, and reads the answer back in the persona's inbox. Fakes only: nothing reaches Mem.
import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Bodies } from "../../protocol/src/index.ts";
import { createNmemBridge, createPartner, namedSessionsOf } from "../src/index.ts";
import { FakeClock, fakeCore, fakeMemory, fakeRunner, type Script } from "./fakes.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "ducter-bridge-named-0129-"));

type M = { id: string; from: string; to: string; body: string; in_reply_to?: string; space?: string };
const ident = (agent: string, member_id = "m-weyl") => ({ agent, member: "Weyl", member_id, description: agent });

/** The person's home partner in Only me, a teammate's reviewer, and a named native session `review`. */
function world(extra: Record<string, string> = {}) {
  const dir = tmp();
  const bin = join(dir, "nmem");
  writeFileSync(bin, `#!/bin/sh\nexec bun ${resolve(import.meta.dir, "../eval/fake-bridge-nmem.ts")} "$@"\n`);
  chmodSync(bin, 0o755);
  const state = join(dir, "state.json");
  const log = join(dir, "argv.log");
  const at = new Date().toISOString();
  const write = (s: Record<string, unknown>) => writeFileSync(state, JSON.stringify(s));
  write({
    seq: 10,
    identities: { ducter: ident("ducter"), coord: ident("Claude 收尾协调"), terminal: ident("Bridge agent") },
    messages: [] as M[],
  });
  const env = (more: Record<string, string> = {}) =>
    ({
      PATH: process.env.PATH ?? "",
      NMEM_FAKE_BRIDGE_STATE: state,
      NMEM_FAKE_VERSION: "0.10.129",
      NMEM_FAKE_ARGV_LOG: log,
      NMEM_FAKE_NAMED: "review:claude-code:review-session",
      ...extra,
      ...more,
    }) as Record<string, string>;
  const bridge = (more: Record<string, string> = {}) => createNmemBridge({ context: "ducter", bin, env: env(more), me: "m-weyl", retryDelaysMs: [0, 0] });
  const mailbox = () => JSON.parse(readFileSync(state, "utf8")).messages as M[];
  const calls = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as string[]) : []);
  return { bin, state, env, bridge, mailbox, calls, dir, at };
}

function existsSync(path: string): boolean {
  try {
    readFileSync(path);
    return true;
  } catch {
    return false;
  }
}

/** One partner turn that asks for `review` and sends it one sentence, then ends. */
async function namedCard(w: ReturnType<typeof world>, userText: string) {
  const clock = new FakeClock();
  const fc = fakeCore(clock, tmp());
  const calls: { ok?: boolean; contacts?: { contact: string; who?: string }[] }[] = [];
  const script: Script = async (_input, s, n) => {
    if (n === 0) {
      calls.push(await fc.callTool("bridge_contacts", { query: "review" }));
      calls.push(await fc.callTool("bridge_send", { contact: "ss-review-session", text: "今晚能提 PR 吗？" }));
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
  partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: userText } }));
  await partner.idle();
  const card = [...fc.events].reverse().find((e) => e.kind === "decision")?.body as Bodies["decision"] | undefined;
  return { fc, partner, calls, card };
}

describe("D-PENDING-BR: a named native session comes back from an exact name", () => {
  test("an exact name returns the session as a contact with named, host and the ss- handle", async () => {
    const w = world();
    const r = (await w.bridge().contacts("review")) as { ok: true; contacts: Record<string, unknown>[]; more: boolean };
    expect(r.ok).toBe(true);
    expect(r.contacts).toEqual([
      {
        contact: "ss-review-session",
        label: "review",
        named: "review",
        host: "Claude Code",
        space: "fake-space",
        key: "session|ss-review-session",
      },
    ]);
    expect(r.more).toBe(false);
  }, 20_000);

  test("a partial name returns none, as the help says", async () => {
    const w = world();
    const r = (await w.bridge().contacts("rev")) as { ok: true; contacts: unknown[] };
    expect(r.contacts).toEqual([]);
  }, 20_000);

  test("native_directory reads the same way, including the caller's own member", () => {
    const j = {
      native_directory: [
        { session_contact: "ss-native", name: "review", native_host: "codex", resolved_space_id: "ws-1", member_id: "m-weyl" },
        { name: "no handle here", host: "claude-code" },
      ],
    };
    expect(namedSessionsOf(j, "m-weyl")).toEqual([
      {
        contact: "ss-native",
        label: "review",
        named: "review",
        host: "Codex",
        mine: true,
        space: "ws-1",
        key: "session|ss-native",
      },
    ]);
  });

  test("a match with no handle is dropped, never guessed", () => {
    expect(namedSessionsOf({ session_contacts: [{ display_name: "review", host: "claude-code" }] })).toEqual([]);
    expect(namedSessionsOf({ session_contacts: [{ contact: "ss-1", display_name: "review", host: "claude-code" }] })).toHaveLength(1);
  });
});

describe("D-PENDING-BR: the S2 card, the send, and the answer", () => {
  test("bridge_contacts says the named phrase, send to ss- delivers once, and the reply is linked", async () => {
    const w = world();
    const { fc, partner, calls, card } = await namedCard(w, "问问我终端里叫 review 的那个 Claude Code，今晚能提 PR 吗？");
    expect(calls[0]?.contacts?.[0]).toMatchObject({ contact: "ss-review-session" });
    expect(calls[0]?.contacts?.[0]?.who).toContain('the user\'s own Claude Code session they named "review"');
    expect(card?.question).toStartWith("发给你终端里叫「review」的 Claude Code？");
    expect(card?.question).toContain("今晚能提 PR 吗？");

    partner.onTrigger(fc.core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: card!.decisionId, option: "go", by: "user" } }));
    const outs = () => fc.events.filter((e) => e.kind === "bridge_msg" && (e.body as Bodies["bridge_msg"]).direction === "out").map((e) => (e.body as Bodies["bridge_msg"]).state);
    for (let i = 0; i < 200 && outs().at(-1) !== "sent"; i++) await Bun.sleep(30);
    expect(outs().at(-1)).toBe("sent");
    const sent = w.mailbox().filter((m) => m.to === "review-session" && m.body.includes("今晚能提 PR 吗"));
    expect(sent).toHaveLength(1);

    // The named session answers from its own Context: Mem's D559 shape, with its host.
    const named = createNmemBridge({ context: "review-session", bin: w.bin, env: w.env(), me: "m-weyl", retryDelaysMs: [0, 0] });
    const replied = await named.reply(sent[0]!.id, "能，今晚 10 点。");
    expect(replied).toMatchObject({ ok: true });
    const inbox = await w.bridge().check(new Set());
    expect(inbox.ok).toBe(true);
    const answer = (inbox as { messages: { messageId: string; inReplyTo?: string; host?: string; text: string }[] }).messages.find((m) => m.text === "能，今晚 10 点。");
    expect(answer).toMatchObject({ inReplyTo: sent[0]!.id, host: "Claude Code" });
    await partner.close();
  }, 40_000);

  test("the card names a named Claude Code session in zh and en", async () => {
    const zh = await namedCard(world(), "问问我终端里叫 review 的那个 Claude Code，今晚能提 PR 吗？");
    expect(zh.card?.question).toStartWith("发给你终端里叫「review」的 Claude Code？");
    const en = await namedCard(world(), "Ask the Claude Code session I named review whether the PR can go tonight");
    expect(en.card?.question).toStartWith('Send to the Claude Code you named "review"?');
    await zh.partner.close();
    await en.partner.close();
  }, 40_000);
});

describe("D-PENDING-BR: no named page means today's answer, byte for byte", () => {
  test("contacts() over a plain answer is the same fixture as before", async () => {
    const w = world({ NMEM_FAKE_NAMED: "" });
    const r = await w.bridge().contacts("coord");
    expect(r).toMatchInlineSnapshot(`
      {
        "contacts": [
          {
            "agent": "Claude 收尾协调",
            "contact": "ct-coord",
            "description": "Claude 收尾协调",
            "key": "Claude 收尾协调|m-weyl",
            "label": "Claude 收尾协调",
            "mine": true,
          },
        ],
        "more": false,
        "ok": true,
      }
    `);
  }, 20_000);

  test("a window cursor alone says there is more to show", async () => {
    const { contactsMore } = await import("../src/bridge.ts");
    expect(contactsMore({ contacts: [], window_next_args: ["--window-cursor", "w2"] })).toBe(true);
    expect(contactsMore({ contacts: [], window_cursor: "w2" })).toBe(true);
    expect(contactsMore({ contacts: [] })).toBe(false);
  });
});

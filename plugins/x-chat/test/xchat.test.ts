// X Chat's server, against a stand-in X and a stand-in cipher (no live X credentials exist for
// tests; research/315): the key, the rotating sign-in kept across restarts, the reads, a send only
// where the other side wrote first, the live stream (dedup, other users' events, keep-alives,
// reconnecting with backfill), the events read Ducter's waits use, and the day's spend.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseKey, XApi } from "../src/x-api.ts";
import { canonicalId, restId, xChat } from "../src/xchat.ts";
import { fakeCipher, fakeKey, fakeX, LINA, ME, received, SAM, type FakeX } from "./fakes.ts";

let stops: (() => void)[] = [];
afterEach(() => {
  for (const s of stops.reverse()) s();
  stops = [];
});
const state = () => {
  const d = mkdtempSync(join(tmpdir(), "x-chat-state-"));
  stops.push(() => rmSync(d, { recursive: true, force: true }));
  return d;
};
const x = (): FakeX => {
  const f = fakeX();
  stops.push(() => f.stop());
  return f;
};
const until = async (pred: () => boolean, what: string, ms = 3000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (pred()) return;
    await Bun.sleep(5);
  }
  throw new Error(`timed out waiting for ${what}`);
};
function chat(f: FakeX, dir = state(), o: { notify?: (t: string) => void; now?: () => number } = {}) {
  const key = parseKey(fakeKey(f.url));
  const api = new XApi({ key, stateDir: dir, ...(o.now ? { now: o.now } : {}) });
  const logs: string[] = [];
  const c = xChat({ api, cipher: fakeCipher(), userId: ME, stateDir: dir, notify: o.notify ?? (() => {}), log: (s) => void logs.push(s), reconnectMs: 10, ...(o.now ? { now: o.now } : {}) });
  stops.push(() => c.stop());
  return { c, api, dir, logs };
}
const data = (a: { data: unknown } | { error: string }) => {
  if ("error" in a) throw new Error(a.error);
  return a.data as Record<string, unknown>;
};

test("the key: every part named, https only (http on this computer), a connected app's two ids together", () => {
  expect(parseKey(fakeKey("https://api.x.com"))).toMatchObject({ user_id: ME, api: "https://api.x.com" });
  expect(() => parseKey(undefined)).toThrow(/no key/);
  expect(() => parseKey("not json")).toThrow(/isn't the JSON/);
  expect(() => parseKey(JSON.stringify({ user_id: ME }))).toThrow(/no client_id/);
  expect(() => parseKey(fakeKey("http://x.example"))).toThrow(/https/);
  expect(() => parseKey(fakeKey("https://api.x.com", { client_app_id: "42" }))).toThrow(/both client_app_id and owner_id/);
  expect(parseKey(fakeKey("https://api.x.com", { client_app_id: "42", owner_id: "9" }))).toMatchObject({ client_app_id: "42", owner_id: "9" });
  expect(canonicalId("1001-2002")).toBe("1001:2002");
  expect(restId("1001:2002")).toBe("1001-2002");
  expect(restId("g123")).toBe("g123");
});

test("the sign-in: X rotates the refresh token, and a restart carries on from the latest one kept in its own folder (0600)", async () => {
  const f = x();
  const dir = state();
  let t = Date.parse("2026-12-11T09:00:00Z");
  const now = () => t;
  const a = new XApi({ key: parseKey(fakeKey(f.url)), stateDir: dir, now });
  expect(await a.userToken()).toBe("fake-access-1");
  expect(await a.userToken()).toBe("fake-access-1"); // still fresh: no second refresh
  t += 2 * 3600_000;
  expect(await a.userToken()).toBe("fake-access-2");
  expect(f.refreshes).toEqual(["fake-refresh-0", "fake-refresh-1"]);
  expect(statSync(join(dir, "x-tokens.json")).mode & 0o777).toBe(0o600);
  // The server restarts with the same pasted key: the spent fake-refresh-0 is never sent again.
  t += 2 * 3600_000;
  const b = new XApi({ key: parseKey(fakeKey(f.url)), stateDir: dir, now });
  expect(await b.userToken()).toBe("fake-access-3");
  expect(f.refreshes.at(-1)).toBe("fake-refresh-2");
  // A refused refresh says what to do.
  const c = new XApi({ key: parseKey(fakeKey(f.url, { refresh_token: "fake-refresh-spent" })), stateDir: state(), now });
  await expect(c.userToken()).rejects.toThrow(/run setup.ts again/);
});

test("reads: conversations without their key material, a conversation decrypted oldest first with who wrote, and the day's spend", async () => {
  const f = x();
  f.conversations.set(`${ME}-${LINA}`, [
    { type: "message", id: "m1", senderId: LINA, text: "Saw your launch thread. Can we talk pricing?", createdAt: Date.parse("2026-12-10T08:00:00Z") },
    { type: "keyChange" },
    { type: "message", id: "m2", senderId: ME, text: "Sure, what volume?", createdAt: Date.parse("2026-12-10T08:05:00Z") },
  ]);
  const { c } = chat(f, state(), { now: () => Date.parse("2026-12-11T09:00:00Z") });
  const list = data(await c.call("conversations_list", {}));
  expect(list.conversations).toEqual([{ id: `${ME}-${LINA}`, participant_ids: [ME, LINA] }]);
  const read = data(await c.call("conversation_read", { conversation_id: `${ME}:${LINA}` }));
  expect(read).toEqual({
    conversation_id: `${ME}-${LINA}`,
    messages: [
      { id: "m1", from: "@lina", at: "2026-12-10T08:00:00.000Z", text: "Saw your launch thread. Can we talk pricing?" },
      { id: "m2", from: "you", at: "2026-12-10T08:05:00.000Z", text: "Sure, what volume?" },
    ],
  });
  expect(await c.call("conversation_read", { conversation_id: "../etc" })).toEqual({ error: expect.stringContaining("conversations_list") });
  // Three events read (the key change too): X bills each.
  expect(data(await c.call("spend_today", {}))).toMatchObject({ day: "2026-12-11", reads: 3, received: 0, sends: 0, usd: 0.03 });
});

test("a send: refused where the other side never wrote (X's rule), sent with X's own answer where they did", async () => {
  const f = x();
  f.conversations.set(`${ME}-${SAM}`, [{ type: "message", id: "s1", senderId: ME, text: "Hi Sam, quick question" }]);
  f.conversations.set(`${ME}-${LINA}`, [{ type: "message", id: "m1", senderId: LINA, text: "Can we talk pricing?" }]);
  const { c } = chat(f);
  const cold = await c.call("message_send", { conversation_id: `${ME}-${SAM}`, text: "Following up!" });
  expect(cold).toEqual({ error: expect.stringContaining("only after the other person has written first") });
  expect(f.sent).toEqual([]);
  expect(await c.call("message_send", { conversation_id: `${ME}-${LINA}`, text: "x".repeat(10_001) })).toEqual({ error: expect.stringContaining("10,000") });
  expect(await c.call("message_send", { conversation_id: `${ME}-${LINA}`, text: "  " })).toEqual({ error: "the message is empty" });

  const ok = data(await c.call("message_send", { conversation_id: `${ME}:${LINA}`, text: "Happy to: 20 seats is $400 a month." }));
  expect(ok).toMatchObject({ sent: true, conversation_id: `${ME}-${LINA}`, message_id: expect.any(String) });
  expect(f.sent).toHaveLength(1);
  expect(f.sent[0]!.conversation).toBe(`${ME}-${LINA}`);
  expect(f.sent[0]!.body).toMatchObject({ message_id: ok.message_id, xdk_version: "fake", encoded_message_event_signature: "fake-signature" });
  expect(JSON.stringify(f.sent[0]!.body)).not.toContain("$400"); // only ciphertext leaves this computer
  expect(data(await c.call("spend_today", {}))).toMatchObject({ sends: 1 });
});

test("live: new messages from the stream, deduplicated, other users' and non-messages dropped; events_read from a checkpoint; reconnect with backfill", async () => {
  const f = x();
  const heard: string[] = [];
  const { c } = chat(f, state(), { notify: (t) => void heard.push(t) });
  // A null checkpoint only says where to start.
  const start = data(await c.call("events_read", { trigger: "chat.received", checkpoint: null }));
  expect(start.items).toEqual([]);
  c.start();
  await until(() => f.streams.length === 1, "the stream to open");
  expect(f.subscriptions).toEqual([{ event_type: "chat.received", filter: { user_id: ME }, tag: "ducter" }]);
  expect(f.streams[0]).toBe(""); // a first connection asks for no backfill

  f.push(received({ uuid: "u1", from: LINA, text: "Saw your launch thread. Can we talk pricing?" }));
  f.push(received({ uuid: "u1", from: LINA, text: "Saw your launch thread. Can we talk pricing?" })); // delivered twice
  f.push(received({ uuid: "u2", from: SAM, text: "not for this account", to: "9999" }));
  f.push("not json");
  f.push(received({ uuid: "u3", from: SAM, text: "Is the API open yet?" }));
  await until(() => heard.length === 2, "two notices");
  const got = data(await c.call("events_read", { trigger: "chat.received", checkpoint: start.checkpoint }));
  expect(got.items).toEqual([
    { id: "msg-u1", text: "@lina: Saw your launch thread. Can we talk pricing?" },
    { id: "msg-u3", text: "@sam: Is the API open yet?" },
  ]);
  // From the new checkpoint: nothing new.
  expect(data(await c.call("events_read", { trigger: "chat.received", checkpoint: got.checkpoint })).items).toEqual([]);
  expect(await c.call("events_read", { trigger: "post.create", checkpoint: null })).toEqual({ error: expect.stringContaining("chat.received") });
  expect(data(await c.call("spend_today", {}))).toMatchObject({ received: 2 }); // the two for this account (another account on the same app counts there)

  // X drops the connection: it comes back asking for what it missed.
  f.end();
  await until(() => f.streams.length === 2, "the reconnect");
  expect(f.streams[1]).toBe("?backfill_minutes=1");
  f.push(received({ uuid: "u1", from: LINA, text: "Saw your launch thread. Can we talk pricing?" })); // replayed: still one
  f.push(received({ uuid: "u4", from: LINA, text: "Also: do you have an invoice option?" }));
  await until(() => heard.length === 3, "the next notice");
  expect(data(await c.call("events_read", { checkpoint: got.checkpoint })).items).toEqual([{ id: "msg-u4", text: "@lina: Also: do you have an invoice option?" }]);
  // A checkpoint from before a restart (another boot) reads everything kept since this start.
  expect((data(await c.call("events_read", { checkpoint: { boot: "old", seq: 99 } })).items as unknown[]).length).toBe(3);
});

test("the subscription is made once: its mark in the state folder", async () => {
  const f = x();
  const dir = state();
  const first = chat(f, dir);
  first.c.start();
  await until(() => f.streams.length === 1, "the stream");
  first.c.stop();
  const second = chat(f, dir);
  second.c.start();
  await until(() => f.streams.length >= 2, "the second stream");
  expect(f.subscriptions).toHaveLength(1);
});

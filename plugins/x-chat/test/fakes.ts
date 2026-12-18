// Stand-ins for the tests: an X on loopback that answers the calls the plugin makes (OAuth refresh,
// users, /2/chat/*, subscriptions, the activity stream), and a cipher whose "ciphertext" is base64
// JSON. Neither is ever used outside tests: the real server takes X's Chat SDK (src/xdk.ts).
import type { Cipher, Plain } from "../src/xchat.ts";

export const ME = "1001";
export const LINA = "2002";
export const SAM = "3003";
export const fakeKey = (api: string, over: Record<string, string> = {}) =>
  JSON.stringify({ user_id: ME, client_id: "fake-client-id", refresh_token: "fake-refresh-0", app_bearer: "fake-app-bearer", keys: btoa("fake keys"), key_version: "1", api, ...over });

const enc = (e: Plain) => btoa(unescape(encodeURIComponent(JSON.stringify(e))));
const dec = (s: string): Plain => JSON.parse(decodeURIComponent(escape(atob(s))));
export const sealed = enc;

/** The stand-in cipher: base64 JSON both ways. A string that isn't one fails like an unreadable event. */
export function fakeCipher(): Cipher {
  return {
    async decrypt(events) {
      const out: Plain[] = [];
      let failed = 0;
      for (const e of events) {
        try {
          out.push(dec(e));
        } catch {
          failed++;
        }
      }
      return { events: out, failed };
    },
    async encrypt(conversationId, text) {
      return { restConversationId: conversationId.replace(":", "-"), requestBody: { encoded_message_create_event: enc({ type: "message", text }), encoded_message_event_signature: "fake-signature", xdk_version: "fake" } };
    },
  };
}

export interface FakeX {
  url: string;
  stop(): void;
  /** Messages per conversation (rest id), oldest first. */
  conversations: Map<string, Plain[]>;
  sent: { conversation: string; body: Record<string, unknown> }[];
  refreshes: string[];
  subscriptions: unknown[];
  streams: string[];
  /** Pushes one line to every open stream; `end` closes them (as X dropping the connection). */
  push(line: string): void;
  end(): void;
}

export function fakeX(): FakeX {
  let n = 0;
  const conversations = new Map<string, Plain[]>();
  const sent: FakeX["sent"] = [];
  const refreshes: string[] = [];
  const subscriptions: unknown[] = [];
  const streams: string[] = [];
  const open = new Set<ReadableStreamDefaultController<Uint8Array>>();
  const te = new TextEncoder();
  const json = (v: unknown, status = 200) => Response.json(v, { status });
  const names: Record<string, string> = { [ME]: "me", [LINA]: "lina", [SAM]: "sam" };
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      const u = new URL(req.url);
      const auth = req.headers.get("authorization") ?? "";
      if (u.pathname === "/2/oauth2/token") {
        const f = new URLSearchParams(await req.text());
        const r = f.get("refresh_token") ?? "";
        refreshes.push(r);
        if (r !== `fake-refresh-${n}`) return json({ error: "invalid_request", error_description: "Value passed for the token was invalid." }, 400);
        n++;
        return json({ token_type: "bearer", access_token: `fake-access-${n}`, refresh_token: `fake-refresh-${n}`, expires_in: 7200 });
      }
      if (u.pathname === "/2/activity/stream") {
        if (auth !== "Bearer fake-app-bearer") return json({ title: "Unauthorized" }, 401);
        streams.push(u.search);
        let ctl!: ReadableStreamDefaultController<Uint8Array>;
        const body = new ReadableStream<Uint8Array>({
          start(c) {
            ctl = c;
            open.add(c);
            c.enqueue(te.encode("\n")); // a keep-alive
          },
          cancel() {
            open.delete(ctl);
          },
        });
        return new Response(body, { headers: { "content-type": "application/json" } });
      }
      if (!auth.startsWith("Bearer fake-access-")) return json({ title: "Unauthorized", detail: "no user token" }, 401);
      let m: RegExpMatchArray | null;
      if (u.pathname === "/2/activity/subscriptions" && req.method === "POST") {
        subscriptions.push(await req.json());
        return json({ data: { subscription: { subscription_id: "s1" } } }, 201);
      }
      if ((m = u.pathname.match(/^\/2\/users\/(\d+)$/))) return json({ data: { id: m[1], username: names[m[1]!] ?? `u${m[1]}` } });
      if (u.pathname === "/2/chat/conversations") return json({ data: [...conversations.keys()].map((id) => ({ id, participant_ids: id.split("-"), encoded_conversation_key: "ciphertext" })) });
      if ((m = u.pathname.match(/^\/2\/chat\/conversations\/([^/]+)\/events$/))) {
        const all = conversations.get(m[1]!) ?? [];
        const max = Number(u.searchParams.get("max_results") ?? 10);
        return json({ data: all.slice(-max).reverse().map((e) => ({ encoded_event: enc(e) })) });
      }
      if ((m = u.pathname.match(/^\/2\/chat\/conversations\/([^/]+)\/messages$/)) && req.method === "POST") {
        const body = (await req.json()) as Record<string, unknown>;
        sent.push({ conversation: m[1]!, body });
        return json({ data: { encoded_message_event: "ZmFrZQ==", is_message_request: false } }, 201);
      }
      return json({ title: "Not Found" }, 404);
    },
  });
  return {
    url: `http://127.0.0.1:${server.port}`,
    stop: () => {
      for (const c of open) {
        try {
          c.close();
        } catch {
          /* closed already */
        }
      }
      server.stop(true);
    },
    conversations,
    sent,
    refreshes,
    subscriptions,
    streams,
    push(line) {
      for (const c of open) c.enqueue(te.encode(line + "\n"));
    },
    end() {
      for (const c of open) c.close();
      open.clear();
    },
  };
}

/** A `chat.received` line as X's stream carries it (ciphertext in the payload). */
export function received(o: { uuid: string; from: string; text: string; to?: string; conversation?: string }): string {
  const conversation = o.conversation ?? `${ME}:${o.from}`;
  return JSON.stringify({
    data: {
      event_type: "chat.received",
      event_uuid: o.uuid,
      created_at: "2026-12-11T09:00:00Z",
      filter: { user_id: o.to ?? ME },
      payload: { id: `msg-${o.uuid}`, sender_id: o.from, conversation_id: conversation, encoded_event: enc({ type: "message", id: `msg-${o.uuid}`, senderId: o.from, conversationId: conversation, text: o.text }) },
    },
  });
}

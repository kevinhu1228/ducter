// X Chat for one person (research/315): their encrypted DMs read through X's `/2/chat/*`, new ones
// heard live on the app's activity stream, and replies sent, each one behind Ducter's Go (every tool
// that isn't a read is a write to the broker; D61). The cipher is X's Chat XDK in the real server
// (xdk.ts), a stand-in in tests: this file never touches cryptography.
//
// X's rules (docs.x.com/developer-guidelines): automated DMs "Only after user DMs you first", no bulk
// or welcome DMs, AI replies may not pass as a human. So a send goes only into a conversation where
// the other side has written, one message per call; anything else is refused with the reason.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ToolAnswer, ToolDef } from "./mcp.ts";
import { XError, type XApi } from "./x-api.ts";

/** One decrypted event, as much of it as the tools need. */
export interface Plain {
  type: string;
  id?: string;
  senderId?: string;
  conversationId?: string;
  text?: string;
  createdAt?: number;
}

/** The Chat XDK's part, behind a seam. `conversationId` is X's canonical form (`A:B`, or `g…`). */
export interface Cipher {
  decrypt(events: string[]): Promise<{ events: Plain[]; failed: number }>;
  encrypt(conversationId: string, text: string): Promise<{ restConversationId: string; requestBody: Record<string, unknown> }>;
}

/** The trigger a new DM is, as Ducter's event waits name it. */
export const RECEIVED = "chat.received";
/** X's prices on 2026-12-11 (pay-per-use, "subject to change"): a DM event read, a received event, a send. */
export const PRICE = { read: 0.01, event: 0.01, send: 0.015 } as const;
/** An encrypted payload is at most 20 KB, about 11,000 plaintext bytes (research/315): a margin under it. */
export const MAX_TEXT = 10_000;
/** New DMs kept in memory for Ducter's event reads (never written to disk: they are plaintext). */
const BUFFER = 200;

/** `A-B` or `A:B` to the canonical `A:B`; a group id (`g…`) as it is. */
export function canonicalId(id: string): string {
  const t = id.trim();
  return /^\d{1,19}-\d{1,19}$/.test(t) ? t.replace("-", ":") : t;
}
/** The form X's URL paths take: `A-B`, or `g…`. */
export const restId = (id: string) => canonicalId(id).replace(":", "-");
const ID_RE = /^(\d{1,19}[:-]\d{1,19}|g\d{1,19})$/;

interface Spend {
  day: string;
  reads: number;
  events: number;
  sends: number;
}

export interface XChatOptions {
  api: XApi;
  cipher: Cipher;
  userId: string;
  /** This server's own folder (its HOME): tokens, the subscription mark, the day's spend. */
  stateDir: string;
  /** Says a trigger has something new (Ducter's events notice). */
  notify: (trigger: string) => void;
  now?: () => number;
  log?: (line: string) => void;
  /** Tests: the stream's first reconnect wait (default 1 s, doubling to a minute). */
  reconnectMs?: number;
}

export function xChat(o: XChatOptions) {
  const now = o.now ?? Date.now;
  const log = o.log ?? ((s: string) => void process.stderr.write(`[x-chat] ${s}\n`));
  // A different boot each start: a checkpoint from before a restart reads everything kept since.
  const boot = `${now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const items: { seq: number; id: string; text: string }[] = [];
  let seq = 0;
  const seen: string[] = [];
  const names = new Map<string, string>();

  // ---------- the day's spend, as X bills it ----------
  const spendFile = join(o.stateDir, "spend.json");
  const today = () => new Date(now()).toISOString().slice(0, 10);
  const spend = (): Spend => {
    try {
      const s = existsSync(spendFile) ? (JSON.parse(readFileSync(spendFile, "utf8")) as Spend) : undefined;
      if (s?.day === today()) return s;
    } catch {
      /* a broken file starts the day again */
    }
    return { day: today(), reads: 0, events: 0, sends: 0 };
  };
  const count = (k: "reads" | "events" | "sends", n = 1) => {
    if (n <= 0) return;
    const s = spend();
    s[k] += n;
    writeFileSync(spendFile, JSON.stringify(s), { mode: 0o600 });
  };
  const usd = (s: Spend) => Math.round((s.reads * PRICE.read + s.events * PRICE.event + s.sends * PRICE.send) * 1000) / 1000;

  // ---------- who wrote ----------
  async function nameOf(id: string | undefined): Promise<string> {
    if (!id) return "someone";
    if (id === o.userId) return "you";
    const had = names.get(id);
    if (had) return had;
    try {
      const j = await o.api.user<{ data?: { username?: string; name?: string } }>("GET", `/2/users/${encodeURIComponent(id)}?user.fields=username`);
      const n = j.data?.username ? `@${j.data.username}` : (j.data?.name ?? id);
      names.set(id, n);
      return n;
    } catch {
      return id;
    }
  }

  // ---------- reading ----------
  const eventsOf = (j: { data?: unknown[] }): string[] =>
    (Array.isArray(j.data) ? j.data : [])
      .map((e) => (typeof e === "string" ? e : ((e as Record<string, unknown>)?.encoded_event ?? (e as Record<string, unknown>)?.encodedEvent)))
      .filter((e): e is string => typeof e === "string" && e.length > 0);

  async function readConversation(id: string, max: number): Promise<{ messages: Plain[]; failed: number }> {
    const j = await o.api.user<{ data?: unknown[] }>("GET", `/2/chat/conversations/${restId(id)}/events?max_results=${max}`);
    const raw = eventsOf(j);
    count("reads", raw.length);
    const got = await o.cipher.decrypt(raw);
    const messages = got.events.filter((e) => e.type === "message" && typeof e.text === "string").sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
    return { messages, failed: got.failed };
  }

  const tools: ToolDef[] = [
    {
      name: "conversations_list",
      title: "X conversations",
      description: "The person's recent X Chat conversations (1:1 and groups), newest first: each one's id for conversation_read and message_send.",
      inputSchema: { type: "object", properties: { max: { type: "integer", minimum: 1, maximum: 50, description: "How many (default 20)" } } },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    {
      name: "conversation_read",
      title: "Read an X conversation",
      description: "The latest messages of one X Chat conversation, decrypted on this computer, oldest first. Costs about a cent per message read.",
      inputSchema: { type: "object", required: ["conversation_id"], properties: { conversation_id: { type: "string", description: "From conversations_list" }, max: { type: "integer", minimum: 1, maximum: 50, description: "How many (default 20)" } } },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    {
      name: "message_send",
      title: "Send an X message",
      description:
        "Sends one message, as the person, into an X Chat conversation where the other side has already written (X allows no automated first or bulk DMs). The person sees the exact text and says Go first.",
      inputSchema: { type: "object", required: ["conversation_id", "text"], properties: { conversation_id: { type: "string" }, text: { type: "string", minLength: 1, maxLength: MAX_TEXT } } },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true, title: "Send an X message" },
    },
    {
      name: "events_read",
      title: "New X messages",
      description: "For Ducter's waits: X messages that arrived after a checkpoint. A null checkpoint only says where to start.",
      inputSchema: { type: "object", properties: { trigger: { type: "string", enum: [RECEIVED] }, checkpoint: {} } },
      annotations: { readOnlyHint: true },
    },
    {
      name: "spend_today",
      title: "X spend today",
      description: "What this connection has cost on X today (UTC), counted here at X's pay-per-use prices: reads, received messages, sends.",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: true },
    },
  ];

  const clampMax = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(50, Math.max(1, Math.round(v))) : 20);
  const idArg = (v: unknown): string | undefined => (typeof v === "string" && ID_RE.test(v.trim()) ? canonicalId(v) : undefined);

  async function call(name: string, a: Record<string, unknown>): Promise<ToolAnswer> {
    try {
      switch (name) {
        case "conversations_list": {
          const j = await o.api.user<{ data?: Record<string, unknown>[] }>("GET", `/2/chat/conversations?max_results=${clampMax(a.max)}`);
          // Ciphertext and key material stay out of what the partner reads.
          const rows = (j.data ?? []).map((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !/^encoded|key|signature/i.test(k))));
          return { data: { conversations: rows } };
        }
        case "conversation_read": {
          const id = idArg(a.conversation_id);
          if (!id) return { error: "conversation_id is one from conversations_list (like 123-456, or g789)" };
          const { messages, failed } = await readConversation(id, clampMax(a.max));
          const out = [];
          for (const m of messages) out.push({ id: m.id, from: await nameOf(m.senderId), at: m.createdAt ? new Date(m.createdAt).toISOString() : undefined, text: m.text });
          return { data: { conversation_id: restId(id), messages: out, ...(failed ? { unreadable: failed } : {}) } };
        }
        case "message_send": {
          const id = idArg(a.conversation_id);
          const text = typeof a.text === "string" ? a.text : "";
          if (!id) return { error: "conversation_id is one from conversations_list (like 123-456, or g789)" };
          if (!text.trim()) return { error: "the message is empty" };
          if (text.length > MAX_TEXT) return { error: `X takes about ${MAX_TEXT.toLocaleString("en")} characters at most in one message; this is ${text.length.toLocaleString("en")}` };
          // X's rule: an automated DM only after they wrote first.
          const { messages } = await readConversation(id, 20);
          if (!messages.some((m) => m.senderId && m.senderId !== o.userId)) {
            return { error: "Not sent: X allows a DM from an app only after the other person has written first, and they haven't in this conversation. The person can write the first message in X themselves." };
          }
          const enc = await o.cipher.encrypt(id, text);
          const body = { ...enc.requestBody };
          if (typeof body.message_id !== "string") body.message_id = crypto.randomUUID();
          const j = await o.api.user<{ data?: { is_message_request?: boolean; encoded_message_event?: string } }>("POST", `/2/chat/conversations/${enc.restConversationId || restId(id)}/messages`, body);
          count("sends");
          // Done only with X's own answer (research/312): its 201 and the message's id.
          if (!j.data?.encoded_message_event) return { error: "X didn't confirm the message; it may not have gone: look in X before sending again" };
          return { data: { sent: true, conversation_id: restId(id), message_id: body.message_id, ...(j.data.is_message_request ? { as_request: true } : {}) } };
        }
        case "events_read": {
          if (a.trigger !== undefined && a.trigger !== RECEIVED) return { error: `no trigger ${String(a.trigger)}: this connection has ${RECEIVED}` };
          const cp = a.checkpoint as { boot?: unknown; seq?: unknown } | null | undefined;
          const here = { boot, seq };
          if (!cp || typeof cp !== "object") return { data: { items: [], checkpoint: here } };
          const after = cp.boot === boot && typeof cp.seq === "number" ? cp.seq : 0;
          return { data: { items: items.filter((x) => x.seq > after).map((x) => ({ id: x.id, text: x.text })), checkpoint: here } };
        }
        case "spend_today": {
          const s = spend();
          return { data: { day: s.day, reads: s.reads, received: s.events, sends: s.sends, usd: usd(s), prices: PRICE } };
        }
      }
      return { error: `no tool ${name}` };
    } catch (e) {
      if (e instanceof XError) return { error: e.message };
      throw e;
    }
  }

  // ---------- live: the activity stream ----------
  async function took(payload: Record<string, unknown>, uuid: string): Promise<void> {
    const enc = typeof payload.encoded_event === "string" ? payload.encoded_event : undefined;
    const sender = typeof payload.sender_id === "string" ? payload.sender_id : undefined;
    if (sender === o.userId) return; // what the person sent themselves is not new to them
    let text = "(a message this computer couldn't decrypt)";
    if (enc) {
      try {
        const got = await o.cipher.decrypt([enc]);
        const m = got.events.find((e) => e.type === "message" && typeof e.text === "string");
        if (!m) return; // a key change, a reaction, a receipt: nothing a person reads
        text = m.text!;
      } catch (e) {
        log(`decrypt: ${(e as Error).message}`);
      }
    }
    const who = await nameOf(sender);
    items.push({ seq: ++seq, id: typeof payload.id === "string" ? payload.id : uuid, text: `${who}: ${text}` });
    if (items.length > BUFFER) items.splice(0, items.length - BUFFER);
    o.notify(RECEIVED);
  }

  async function onLine(line: string): Promise<void> {
    let j: { data?: { event_type?: string; event_uuid?: string; payload?: Record<string, unknown>; filter?: { user_id?: string } } };
    try {
      j = JSON.parse(line);
    } catch {
      return;
    }
    const d = j.data;
    if (!d || d.event_type !== RECEIVED || !d.payload) return;
    if (d.filter?.user_id && d.filter.user_id !== o.userId) return; // the app's stream carries every subscription
    const uuid = d.event_uuid ?? "";
    if (uuid) {
      if (seen.includes(uuid)) return;
      seen.push(uuid);
      if (seen.length > 1000) seen.splice(0, 500);
    }
    count("events");
    await took(d.payload, uuid);
  }

  /** The subscription the stream needs, made once with the person's token (kept as a mark in state). */
  async function subscribe(): Promise<void> {
    const mark = join(o.stateDir, "x-subscribed.json");
    if (existsSync(mark)) return;
    try {
      await o.api.user("POST", "/2/activity/subscriptions", { event_type: RECEIVED, filter: { user_id: o.userId }, tag: "ducter" });
    } catch (e) {
      if (!(e instanceof XError && (e.status === 409 || /duplicate|exists/i.test(e.message)))) {
        log(`subscribe: ${(e as Error).message}`);
        return; // tried again at the next start; the stream still carries any subscription made before
      }
    }
    writeFileSync(mark, JSON.stringify({ user_id: o.userId, at: new Date(now()).toISOString() }), { mode: 0o600 });
  }

  let stopped = false;
  let abort: AbortController | undefined;
  async function streamLoop(): Promise<void> {
    let wait = o.reconnectMs ?? 1000;
    let lastUp = 0;
    while (!stopped) {
      abort = new AbortController();
      try {
        // Back within five minutes: X replays what was missed (backfill_minutes is at most 5).
        const gap = lastUp ? Math.ceil((now() - lastUp) / 60_000) : 0;
        const res = await o.api.stream({ backfillMinutes: lastUp && gap <= 5 ? Math.max(1, gap) : 0, signal: abort.signal });
        if (!res.ok || !res.body) throw new XError(res.status, `the stream answered ${res.status}`);
        wait = o.reconnectMs ?? 1000;
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          lastUp = now();
          buf += dec.decode(value, { stream: true });
          let i: number;
          while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i).trim();
            buf = buf.slice(i + 1);
            if (line) await onLine(line); // keep-alive newlines are empty
          }
        }
      } catch (e) {
        if (stopped) return;
        log(`stream: ${(e as Error).message}`);
      }
      if (stopped) return;
      await new Promise((r) => setTimeout(r, wait));
      wait = Math.min(60_000, wait * 2);
    }
  }

  return {
    tools,
    call,
    /** Starts listening: the subscription once, then the stream, reconnecting with a backoff. */
    start() {
      void subscribe().finally(() => void streamLoop());
    },
    stop() {
      stopped = true;
      abort?.abort();
    },
  };
}

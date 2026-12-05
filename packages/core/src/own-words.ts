// D832 (research/271 §4.1): your own words are the Go. When the person's own words in this
// turn say what to send and to whom ("回她：好的，周五见", "Tell Sam: yes, Thursday works"), those
// words are the Go for that one send: no card. Every such send waits SEND_UNDO_MS with 撤回 / Undo
// and is in Done for you with the exact text (connections.ts runWords, did.ts).
//
// The model judges, code guards (principle 21). The partner judges what the person meant (a
// paraphrase in their voice, small touches they would obviously accept, a recipient the
// conversation clearly implies) and passes its claim: their quote, each recipient with the basis it
// traces it by, and its own `added` / `unsure`. Code reads no meaning here: no phrase list, no
// pattern over the person's words. It checks facts only, and each failed fact means the card:
//   - floor / not_a_send: the write is a plain send (mail or message) by Done for you's own
//     classification, never the floor (paying, sign-ins, deleting), never one the service marks
//     destructive, never one carrying a file (an attachment is content Ducter chose);
//   - turn: the turn was opened by the person's own message (not forwarded, shared, from a chat
//     thread or passed on), or their answer to a card; a read of the thread they answer is allowed
//     (the taint rule applies to recipients and instructions, below);
//   - quote: the quote occurs in that message, or in words of theirs Ducter kept as a rule;
//   - recipient: every address the write goes to is one the partner claimed, and each traces by
//     its basis to a fact: named (in their message, or a name in it with exactly one address),
//     thread (a header participant of one of their threads), group (a chat they are in), rule (a
//     kept rule of theirs names it). An address only a mail body carried traces to nothing;
//   - added / unsure: the partner's own word that the send goes beyond what they said, or that it
//     isn't sure: recorded, and the card.
import type { ConnectionsApi, OwnWordsCheck, OwnWordsClaim } from "@ducter/protocol/src/internal.ts";
import type { Bodies, LogEvent } from "@ducter/protocol";
import { writeKind } from "./did.ts";

/**
 * One person or chat the person has a thread with, as headers say it (from, to, cc), never a body.
 * Since D835 the person's contacts (contacts.ts) join these for a name's resolution only.
 */
export interface Person {
  address: string;
  name?: string;
  /** A group chat the person is in (its id is the address). */
  chat?: boolean;
}

export interface OwnWordsDeps {
  connections: () => ConnectionsApi | undefined;
  /** The person's words Ducter kept as rules or goes (rules.json, standing.json): their texts. */
  rules: () => string[];
  /** Header participants of the person's threads and the chats they are in. */
  people: () => Person[];
  /**
   * D835: the person's contacts (core/src/contacts.ts), as people. Joined into every name a
   * `named` or `rule` recipient is traced by — a name their words used resolves to exactly one
   * address there, and two people of that name is no trace (the partner then asks which) — but
   * never into `thread` or `group`: those stay what the threads themselves say.
   */
  contacts?: () => Person[];
}

export interface OwnWords {
  check(q: { connection: string; action: string; account?: string; input: unknown; claim: OwnWordsClaim }, turn: { triggers: LogEvent[]; readOutside?: boolean } | null | undefined): Promise<OwnWordsCheck>;
}

/**
 * The shortest quote that can ground a send, in characters. A fact check, not a meaning check: a
 * quote this short ("好", "yes") occurs in almost any message, so finding it there proves nothing
 * about which words the person gave; the partner quotes the whole instruction instead.
 */
export const QUOTE_MIN = 4;

/** The input fields a send names its recipients in (MCP and OpenConnector mail and chat actions). */
const TO_KEYS = ["to", "cc", "bcc", "recipient", "recipients", "email", "emails", "channel", "chat", "chat_id", "chatId", "user", "users", "address", "addresses", "phone", "number"];
/** The input fields a send carries its text in, first found wins. */
const TEXT_KEYS = ["text", "body", "message", "content", "plain", "html", "markdown"];
/** Any of these with a value means a file goes with it: content Ducter chose, so the card. */
const FILE_KEYS = ["attachment", "attachments", "file", "files", "file_id", "fileId", "file_ids", "fileIds", "media", "document", "documents"];

const norm = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();
const low = (s: string) => norm(s).toLowerCase();

/** "Lina Chen <lina@x.example>" → "lina@x.example"; a bare address or id as it is (lower case, trimmed). */
function addressOf(v: string): string {
  const angle = /<([^<>\s]+)>/.exec(v)?.[1];
  return low(angle ?? v).replace(/^mailto:/, "");
}

/** Every address the write goes to, read only from its addressing fields (one level in, as oo's `message`). */
export function sendAddresses(input: unknown): string[] {
  const out = new Set<string>();
  const take = (v: unknown) => {
    if (typeof v === "string") {
      // A list in one field: "a@x, b@y". An address never holds a comma or a semicolon.
      for (const part of v.split(/[,;]/)) if (part.trim()) out.add(addressOf(part));
    } else if (Array.isArray(v)) v.forEach(take);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      for (const k of ["email", "address", "id"]) if (typeof o[k] === "string") return take(o[k]);
    }
  };
  const walk = (o: Record<string, unknown>, depth: number) => {
    for (const [k, v] of Object.entries(o)) {
      if (TO_KEYS.includes(k)) take(v);
      else if (depth < 1 && v && typeof v === "object" && !Array.isArray(v)) walk(v as Record<string, unknown>, depth + 1);
    }
  };
  if (input && typeof input === "object" && !Array.isArray(input)) walk(input as Record<string, unknown>, 0);
  return [...out];
}

/** The text the write sends, from its own input (never the model's word for it). */
export function sendText(input: unknown): string | undefined {
  const find = (o: Record<string, unknown>, depth: number): string | undefined => {
    for (const k of TEXT_KEYS) if (typeof o[k] === "string" && (o[k] as string).trim()) return o[k] as string;
    if (depth < 1) for (const v of Object.values(o)) if (v && typeof v === "object" && !Array.isArray(v)) {
      const t = find(v as Record<string, unknown>, depth + 1);
      if (t) return t;
    }
    return undefined;
  };
  return input && typeof input === "object" && !Array.isArray(input) ? find(input as Record<string, unknown>, 0) : undefined;
}

function carriesFile(input: unknown): boolean {
  const has = (o: Record<string, unknown>, depth: number): boolean =>
    Object.entries(o).some(([k, v]) => (FILE_KEYS.includes(k) && v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)) || (depth < 1 && !!v && typeof v === "object" && !Array.isArray(v) && has(v as Record<string, unknown>, depth + 1)));
  return !!input && typeof input === "object" && !Array.isArray(input) && has(input as Record<string, unknown>, 0);
}

/**
 * The person's own messages that opened this turn, or undefined when anything else did: a report,
 * a Bridge message, a find, words forwarded, shared, from a chat thread or passed on by another
 * partner. Their answer to a card may stand beside them. Facts the Log holds, never words.
 */
function ownMessages(turn: { triggers: LogEvent[] } | null | undefined): Bodies["user_msg"][] | undefined {
  if (!turn?.triggers.length) return undefined;
  const said: Bodies["user_msg"][] = [];
  for (const e of turn.triggers) {
    if (e.kind === "user_msg" && e.origin === "user") {
      const b = e.body as Bodies["user_msg"];
      if (b.forwarded || b.shared || b.thread || b.passed) return undefined;
      said.push(b);
      continue;
    }
    if (e.kind === "decision_resolved" && e.origin === "user") continue;
    return undefined;
  }
  return said.length ? said : undefined;
}

/** A name's whole form and its first word, as the contact says it ("Lina Chen", "Lina"); at least two characters. */
function namesOf(p: Person): string[] {
  const n = norm(p.name ?? "");
  if (!n) return [];
  const first = n.split(" ")[0]!;
  return [...new Set([n, first])].filter((x) => [...x].length >= 2);
}

/** The name of this address that `text` says, when that name means this one address only (the longest first). */
function namesOnly(address: string, text: string, people: Person[]): string | undefined {
  const t = text.toLowerCase();
  const own = people.filter((p) => !p.chat && addressOf(p.address) === address);
  for (const name of own.flatMap(namesOf).sort((a, b) => b.length - a.length)) {
    if (!t.includes(name.toLowerCase())) continue;
    const all = new Set(people.filter((p) => !p.chat && namesOf(p).some((x) => x.toLowerCase() === name.toLowerCase())).map((p) => addressOf(p.address)));
    if (all.size === 1) return name;
  }
  return undefined;
}

export function createOwnWords(d: OwnWordsDeps): OwnWords {
  return {
    async check(q, turn) {
      const c = q.claim;
      // The floor and what a send is: the write's own facts, as the service declares it.
      const conns = d.connections();
      const facts = await conns?.facts?.(q.connection, q.action);
      if (!facts) return { ok: false, why: "not_a_send" };
      if (facts.floor) return { ok: false, why: "floor" };
      const k = writeKind(facts.action, facts.connection);
      if (k.kind !== "sent" || (k.sub !== "mail" && k.sub !== "message")) return { ok: false, why: "not_a_send" };
      if (facts.destructive) return { ok: false, why: "floor" };
      const text = sendText(q.input);
      if (!text) return { ok: false, why: "not_a_send" };
      // A file is content Ducter chose (D832 (6)): beyond the person's words.
      if (carriesFile(q.input)) return { ok: false, why: "added" };

      const said = ownMessages(turn);
      if (!said) return { ok: false, why: "turn" };
      const theirs = said.map((b) => norm(b.text ?? ""));
      const rules = d.rules().map(norm);

      const quote = norm(c.quote ?? "");
      if ([...quote].length < QUOTE_MIN) return { ok: false, why: "quote" };
      if (![...theirs, ...rules].some((t) => t.includes(quote))) return { ok: false, why: "quote" };

      // Every address the write goes to was claimed, and every claim traces to a fact.
      const to = sendAddresses(q.input);
      const claimed = new Map((c.recipients ?? []).map((r) => [addressOf(r.address), r.basis] as const));
      if (!to.length || to.some((a) => !claimed.has(a))) return { ok: false, why: "recipient" };
      const people = d.people();
      // D835: contacts join a name's resolution only (never thread or group: those are the
      // threads' own facts), so "回 Lina" is one person in the address book and no trace at all
      // when two Linas are there (the card: the partner asks which).
      const known = [...people, ...(d.contacts?.() ?? [])];
      const words = theirs.join("\n");
      const named = new Map<string, string>();
      for (const a of to) {
        const basis = claimed.get(a)!;
        const name = basis === "named" ? namesOnly(a, words, known) : undefined;
        if (name) named.set(a, name);
        const traced =
          basis === "named"
            ? words.toLowerCase().includes(a) || !!name
            : basis === "thread"
              ? people.some((p) => !p.chat && addressOf(p.address) === a)
              : basis === "group"
                ? people.some((p) => p.chat && addressOf(p.address) === a)
                : basis === "rule"
                  ? rules.some((r) => r.toLowerCase().includes(a) || !!namesOnly(a, r, known))
                  : false;
        if (!traced) return { ok: false, why: "recipient" };
      }

      // The partner's own judgement, recorded: beyond what they said, or not sure. The card.
      if (c.added) return { ok: false, why: "added" };
      if (c.unsure) return { ok: false, why: "unsure" };
      // named: the name their words used, so what they see says it their way (王先生 <wang@…>).
      return { ok: true, text, recipients: to.map((address) => ({ address, basis: claimed.get(address)!, ...(named.has(address) ? { name: named.get(address)! } : {}) })) };
    },
  };
}

/**
 * Before gap-4's contacts: the people of the person's threads, from the facts the watch read out of
 * headers (who asked them, whom they asked), never a body. The ledger is optional (no watch: none).
 */
export function peopleOfLedger(ledger: { all(): unknown[] } | undefined): Person[] {
  if (!ledger) return [];
  const out: Person[] = [];
  for (const f of ledger.all() as { type: string; from?: string; to?: string; name?: string }[]) {
    if (f.type === "ask_in" && typeof f.from === "string" && f.from.includes("@")) out.push({ address: f.from, ...(f.name ? { name: f.name } : {}) });
    else if (f.type === "ask_out" && typeof f.to === "string" && f.to.includes("@")) out.push({ address: f.to, ...(f.name ? { name: f.name } : {}) });
  }
  return out;
}

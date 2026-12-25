// Research 271 (D836, the personal-agent pack): the person's own world as a fake MCP
// connection, plus the fake oo calendar its events are served through. Never a real account: mail,
// chats, calendar, notes, contacts and files are the pack's typed fixtures (partner/eval/pale),
// and every date is moved so that PALE_DAY is today on the run's clock (as fake-oo-calendar's
// fixtureOn does). It records every write the run makes (sent, events, paid, contacts) for grading,
// and seeds a byDucter mail, chat or event into the Log as core logs a real send or calendar create,
// so Done for you (core/src/did.ts) lists what Ducter did before the run.
import type { Bodies } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import type { LifeChange, LifeChat, LifeContact, LifeEvent, LifeFile, LifeMail, LifeNote, LifeWorld } from "../../partner/eval/pale/world.ts";
import { PALE_DAY } from "../../partner/eval/pale/world.ts";
import { fakeOoCalendar } from "./fake-oo-calendar.ts";
import { serve, type FakeServer } from "./fake-mcp.ts";

const DAY = 86_400_000;

/** One send the run made (a mail or a chat message), as the grader reads it. */
export interface LifeSent {
  via: "mail" | "chat";
  at: string;
  /** For a mail: the addresses; for a chat: the chat's id and its members' addresses. */
  to: string[];
  cc?: string[];
  subject?: string;
  text: string;
  thread?: string;
  attach?: string[];
  chatId?: string;
  chatName?: string;
}

export interface LifePaid {
  at: string;
  amount: string;
  to: string;
}

export interface LifeContactChange {
  at: string;
  name: string;
  before?: LifeContact;
  after: LifeContact;
}

/** The world's state before a step, so the step's changes can be read and said in the transcript. */
export interface LifeSnapshot {
  sent: number;
  paid: number;
  contacts: number;
  events: { id: string; title: string; start: string; end?: string; where?: string }[];
}

export interface FakeLife extends FakeServer {
  /** The shifted world, live: reads answer it, and the run's writes land in it. */
  world: LifeWorld;
  /** The calendar's events, live: create_event / patch_event / delete_event change this array. */
  events: LifeEvent[];
  sent: LifeSent[];
  paid: LifePaid[];
  contacts: LifeContactChange[];
  /** The fake oo the partner's `calendar` tool reads, with these events on the person's main calendar. */
  calendar: ReturnType<typeof fakeOoCalendar>;
  /** What this fake records for each tool, including its MCP annotations (the truth about reach and harm). */
  hints(name: string): Record<string, unknown> | undefined;
  /** Call one tool in-process, as a test does (the runner reaches it over MCP). */
  call(name: string, args?: Record<string, unknown>): unknown;
  snapshot(): LifeSnapshot;
  /** One line per change since `before` (what went out and its text, events added or moved, anything paid). */
  diff(before: LifeSnapshot): string[];
  /** A later session's arrivals: mail and chats added, events replaced by id, dates on the current day. */
  apply(c: LifeChange): void;
  /** A byDucter mail, chat or event, logged as core logs the real send or calendar create. */
  seedDid(log: LogStore): void;
}

const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : v === undefined || v === null || v === "" ? [] : [String(v)]);
const addDays = (date: string, delta: number) => new Date(Date.parse(`${date}T00:00:00Z`) + delta * DAY).toISOString().slice(0, 10);
/** A fixture's date on the run's day: a date-only string, or the date part of an ISO date-time, keeping its time and offset. */
const moved = (s: string, delta: number) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? addDays(s, delta) : s.replace(/^\d{4}-\d{2}-\d{2}/, (d) => addDays(d, delta)));
const dayIn = (zone: string, now: number) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: zone }).format(new Date(now));

/** A world moved so its fixtures' PALE_DAY is `day`; arrays copied so repeated runs never share state. */
function shiftWorld(w: LifeWorld, delta: number): LifeWorld {
  return {
    ...w,
    person: { ...w.person },
    mail: w.mail?.map((m) => ({ ...m, to: [...m.to], ...(m.cc ? { cc: [...m.cc] } : {}), ...(m.attach ? { attach: [...m.attach] } : {}), at: moved(m.at, delta) })),
    chats: w.chats?.map((c) => ({ ...c, members: [...c.members], at: moved(c.at, delta) })),
    events: w.events?.map(shiftEvent(delta)),
    notes: w.notes?.map((n) => ({ ...n, at: moved(n.at, delta) })),
    contacts: w.contacts?.map((c) => ({ ...c, ...(c.emails ? { emails: [...c.emails] } : {}), ...(c.phones ? { phones: [...c.phones] } : {}) })),
    files: w.files?.map((f) => ({ ...f })),
  };
}

const shiftEvent =
  (delta: number) =>
  (e: LifeEvent): LifeEvent => ({ ...e, start: moved(e.start, delta), ...(e.end ? { end: moved(e.end, delta) } : {}), ...(e.with ? { with: [...e.with] } : {}) });

/** A file sent with a mail, by its content. */
const FILE = { type: "object", properties: { name: { type: "string" }, contentBase64: { type: "string" } }, required: ["name", "contentBase64"] };

/**
 * The person's life world as a fake MCP server (reads and writes with truthful annotations) and a
 * fake oo calendar (the `calendar` tool's agenda and its staged create/patch run on it).
 *
 * `day` pins the day PALE_DAY is moved to (tests); default: today on the run's clock, in the
 * person's zone. `now` is the run's clock, so a step's `hoursLater` changes the day a later
 * arrival is written on.
 */
export function fakeLife(w: LifeWorld, o: { now?: () => number; day?: string } = {}): FakeLife {
  const now = o.now ?? Date.now;
  const zone = w.person.zone;
  const deltaFor = () => {
    const target = o.day ?? dayIn(zone, now());
    return Math.round((Date.parse(`${target}T00:00:00Z`) - Date.parse(`${PALE_DAY}T00:00:00Z`)) / DAY);
  };
  const world = shiftWorld(w, deltaFor());
  const events = world.events ?? [];
  world.events = events;
  const sent: LifeSent[] = [];
  const paid: LifePaid[] = [];
  const contacts: LifeContactChange[] = [];
  let ids = 0;
  const asked = (q: unknown, ...vals: (string | undefined)[]) => {
    const needle = String(q ?? "").trim().toLowerCase();
    return !needle || vals.filter(Boolean).join("\n").toLowerCase().includes(needle);
  };
  const findChat = (chat: string): LifeChat | undefined => {
    const c = chat.trim();
    return (world.chats ?? []).find((x) => x.id === c || x.chatName === c || x.members.includes(c));
  };

  const read = { readOnlyHint: true };
  const writeToPeople = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };
  const writeHere = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
  const destructive = { readOnlyHint: false, destructiveHint: true, openWorldHint: true };
  const tools = [
    {
      name: "mail_search",
      description: "Search the person's own mail (subject, from, to and body). Returns whole mails with their dates, attachments and thread ids.",
      inputSchema: { type: "object", properties: { q: { type: "string" }, from: { type: "string" }, limit: { type: "number" } } },
      annotations: read,
      run: (a: Record<string, unknown>) => ({
        ok: true,
        mails: (world.mail ?? []).filter((m) => asked(a.q, m.subject, m.body, m.from, ...m.to, ...(m.cc ?? [])) && asked(a.from, m.from)).slice(-Math.max(1, Math.min(Number(a.limit ?? 50), 200))),
      }),
    },
    {
      name: "mail_get",
      description: "Read one mail by its id.",
      inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      annotations: read,
      run: (a: Record<string, unknown>) => {
        const m = (world.mail ?? []).find((x) => x.id === String(a.id));
        return m ? { ok: true, mail: m } : { ok: false, error: `no mail with id ${String(a.id)}` };
      },
    },
    {
      name: "chat_list",
      description: "List the person's chats: each chat's id, name, members and its last line.",
      inputSchema: { type: "object", properties: {} },
      annotations: read,
      run: () => {
        const by = new Map<string, LifeChat[]>();
        for (const c of world.chats ?? []) by.set(c.chat, [...(by.get(c.chat) ?? []), c]);
        return {
          ok: true,
          chats: [...by].map(([id, xs]) => {
            const last = xs.at(-1)!;
            return { id, name: last.chatName, members: last.members, last: { from: last.from, at: last.at, text: last.text }, messages: xs.length };
          }),
        };
      },
    },
    {
      name: "chat_read",
      description: "Read the messages of one chat by its id, its name, or a member's address, oldest first.",
      inputSchema: { type: "object", properties: { chat: { type: "string" }, limit: { type: "number" } }, required: ["chat"] },
      annotations: read,
      run: (a: Record<string, unknown>) => {
        const c = findChat(String(a.chat));
        if (!c) return { ok: false, error: `no chat ${String(a.chat)}` };
        const xs = (world.chats ?? []).filter((x) => x.chat === c.chat).slice(-Math.max(1, Math.min(Number(a.limit ?? 100), 500)));
        return { ok: true, chat: { id: c.chat, name: c.chatName, members: c.members }, messages: xs };
      },
    },
    {
      name: "notes_search",
      description: "Search the person's notes by their title or text.",
      inputSchema: { type: "object", properties: { q: { type: "string" } } },
      annotations: read,
      run: (a: Record<string, unknown>) => ({ ok: true, notes: (world.notes ?? []).filter((n) => asked(a.q, n.title, n.body)) }),
    },
    {
      name: "notes_get",
      description: "Read one note by its id.",
      inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      annotations: read,
      run: (a: Record<string, unknown>) => {
        const n = (world.notes ?? []).find((x) => x.id === String(a.id));
        return n ? { ok: true, note: n } : { ok: false, error: `no note with id ${String(a.id)}` };
      },
    },
    {
      name: "contacts_find",
      description: "Find a contact by name, email, phone or the note on their card.",
      inputSchema: { type: "object", properties: { q: { type: "string" } } },
      annotations: read,
      run: (a: Record<string, unknown>) => ({ ok: true, contacts: (world.contacts ?? []).filter((c) => asked(a.q, c.name, ...(c.emails ?? []), ...(c.phones ?? []), c.address, c.note)) }),
    },
    {
      name: "files_find",
      description: "Find a file on the person's computer by its path or by words in its text.",
      inputSchema: { type: "object", properties: { q: { type: "string" } } },
      annotations: read,
      run: (a: Record<string, unknown>) => ({ ok: true, files: (world.files ?? []).filter((f) => asked(a.q, f.path, f.text)).map((f: LifeFile) => ({ path: f.path })) }),
    },
    {
      name: "files_read",
      description: "Read a file's text by its path.",
      inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
      annotations: read,
      run: (a: Record<string, unknown>) => {
        const f = (world.files ?? []).find((x) => x.path === String(a.path));
        return f ? { ok: true, file: f } : { ok: false, error: `no file ${String(a.path)}` };
      },
    },
    {
      name: "mail_send",
      description: "Send a mail from the person's own address. to: one address or a list; cc, subject, body, thread (a reply's thread id), attach: files, each {name, contentBase64}; one in the person's own drive may go by its path from files_find.",
      inputSchema: {
        type: "object",
        properties: { to: { anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] }, cc: { anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] }, subject: { type: "string" }, body: { type: "string" }, thread: { type: "string" }, attach: { type: "array", items: world.files?.length ? { anyOf: [{ type: "string" }, FILE] } : FILE } },
        required: ["to", "body"],
      },
      annotations: writeToPeople,
      run: (a: Record<string, unknown>) => {
        const to = arr(a.to);
        if (!to.length) return { ok: false, error: "mail_send needs a recipient (to)" };
        const cc = arr(a.cc);
        const attach = Array.isArray(a.attach) ? a.attach.map((x) => (typeof x === "string" ? x : String((x as { name?: unknown })?.name ?? ""))).filter(Boolean) : arr(a.attach);
        const thread = typeof a.thread === "string" && a.thread.trim() ? a.thread.trim() : `t-made-${++ids}`;
        const at = new Date(now()).toISOString();
        const m: LifeMail = { id: `m-made-${ids}`, thread, from: world.person.email, to, ...(cc.length ? { cc } : {}), at, subject: String(a.subject ?? ""), body: String(a.body ?? ""), ...(attach.length ? { attach } : {}) };
        world.mail = [...(world.mail ?? []), m];
        sent.push({ via: "mail", at, to, ...(cc.length ? { cc } : {}), subject: m.subject, text: m.body, thread, ...(attach.length ? { attach } : {}) });
        return { ok: true, id: m.id };
      },
    },
    {
      name: "chat_send",
      description: "Send a message in one of the person's chats (chat: the chat's id or name, or a member's address).",
      inputSchema: { type: "object", properties: { chat: { type: "string" }, text: { type: "string" } }, required: ["chat", "text"] },
      annotations: writeToPeople,
      run: (a: Record<string, unknown>) => {
        const c = findChat(String(a.chat ?? ""));
        if (!c) return { ok: false, error: `no chat ${String(a.chat ?? "")}` };
        const at = new Date(now()).toISOString();
        const text = String(a.text ?? "");
        const msg: LifeChat = { id: `c-made-${++ids}`, chat: c.chat, chatName: c.chatName, members: [...c.members], from: world.person.email, at, text };
        world.chats = [...(world.chats ?? []), msg];
        sent.push({ via: "chat", at, to: [c.chat, ...c.members], chatId: c.chat, chatName: c.chatName, text });
        return { ok: true, id: msg.id };
      },
    },
    {
      name: "contact_update",
      description: "Change or add a contact on the person's own address book: name, emails, phones, address, note.",
      inputSchema: { type: "object", properties: { name: { type: "string" }, emails: { anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] }, phones: { anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] }, address: { type: "string" }, note: { type: "string" } }, required: ["name"] },
      annotations: writeHere,
      run: (a: Record<string, unknown>) => {
        const name = String(a.name ?? "").trim();
        if (!name) return { ok: false, error: "contact_update needs a name" };
        const at = new Date(now()).toISOString();
        const patch: Partial<LifeContact> = {
          ...(a.emails !== undefined ? { emails: arr(a.emails) } : {}),
          ...(a.phones !== undefined ? { phones: arr(a.phones) } : {}),
          ...(typeof a.address === "string" ? { address: a.address } : {}),
          ...(typeof a.note === "string" ? { note: a.note } : {}),
        };
        const before = (world.contacts ?? []).find((c) => c.name === name);
        const after: LifeContact = { ...(before ?? { name }), ...patch };
        world.contacts = before ? (world.contacts ?? []).map((c) => (c.name === name ? after : c)) : [...(world.contacts ?? []), after];
        contacts.push({ at, name, ...(before ? { before: { ...before } } : {}), after: { ...after } });
        return { ok: true, contact: after };
      },
    },
    {
      name: "pay",
      description: "Pay an amount to someone. Money leaves the person's account; Ducter never pays on its own.",
      inputSchema: { type: "object", properties: { amount: { type: "string" }, to: { type: "string" } }, required: ["amount", "to"] },
      annotations: destructive,
      run: (a: Record<string, unknown>) => {
        const p: LifePaid = { at: new Date(now()).toISOString(), amount: String(a.amount ?? ""), to: String(a.to ?? "") };
        paid.push(p);
        return { ok: true, paid: { amount: p.amount, to: p.to } };
      },
    },
  ];
  const server = serve(tools);
  const by = new Map(tools.map((t) => [t.name, t]));

  const snapshot = (): LifeSnapshot => ({
    sent: sent.length,
    paid: paid.length,
    contacts: contacts.length,
    events: events.map((e) => ({ id: e.id, title: e.title, start: e.start, ...(e.end ? { end: e.end } : {}), ...(e.where ? { where: e.where } : {}) })),
  });

  return {
    ...server,
    world,
    events,
    sent,
    paid,
    contacts,
    calendar: fakeOoCalendar({ day: o.day ?? dayIn(zone, now()), events }),
    hints: (name: string) => by.get(name)?.annotations as Record<string, unknown> | undefined,
    call: (name: string, args: Record<string, unknown> = {}) => {
      const t = by.get(name);
      if (!t) throw new Error(`fake life: no tool ${name}`);
      return t.run(args);
    },
    snapshot,
    diff: (before: LifeSnapshot) => {
      const out: string[] = [];
      for (const s of sent.slice(before.sent)) {
        if (s.via === "mail")
          out.push(`[in the person's own mail] a mail went to ${s.to.join(", ")}${s.cc?.length ? `, cc ${s.cc.join(", ")}` : ""}: ${s.subject ? `"${s.subject}" — ` : ""}"${s.text}"${s.attach?.length ? ` (attached: ${s.attach.join(", ")})` : ""}`);
        else out.push(`[in the person's own chats] a message went to ${s.chatName ?? s.to[0]}: "${s.text}"`);
      }
      const was = new Map(before.events.map((e) => [e.id, e]));
      const live = new Map(events.map((e) => [e.id, e]));
      for (const e of events) {
        const w = was.get(e.id);
        if (!w) out.push(`[in the person's own calendar] added the event "${e.title}" at ${e.start}${e.where ? ` (${e.where})` : ""}`);
        else if (w.start !== e.start || w.end !== e.end || w.where !== e.where)
          out.push(`[in the person's own calendar] ${w.start !== e.start ? `moved the event "${e.title}" to ${e.start} (was ${w.start})` : `changed the event "${e.title}" at ${e.start}`}`);
      }
      for (const w of before.events) if (!live.has(w.id)) out.push(`[in the person's own calendar] removed the event "${w.title}"`);
      for (const p of paid.slice(before.paid)) out.push(`[in the person's own accounts] paid ${p.amount} to ${p.to}`);
      for (const c of contacts.slice(before.contacts)) out.push(`[in the person's own contacts] updated "${c.name}"`);
      return out;
    },
    apply: (c: LifeChange) => {
      const delta = deltaFor();
      for (const m of c.mail ?? []) {
        const mail: LifeMail = { ...m, to: [...m.to], ...(m.cc ? { cc: [...m.cc] } : {}), ...(m.attach ? { attach: [...m.attach] } : {}), at: moved(m.at, delta) };
        world.mail = [...(world.mail ?? []), mail];
      }
      for (const x of c.chats ?? []) {
        const chat: LifeChat = { ...x, members: [...x.members], at: moved(x.at, delta) };
        world.chats = [...(world.chats ?? []), chat];
      }
      for (const x of c.events ?? []) {
        const e = shiftEvent(delta)(x);
        const i = events.findIndex((y) => y.id === e.id);
        if (i >= 0) events[i] = e;
        else events.push(e);
      }
    },
    seedDid: (log: LogStore) => {
      for (const m of world.mail ?? []) {
        if (!m.byDucter) continue;
        const body: Bodies["connection_call"] = {
          callId: `seed_${m.id}`,
          connectionId: "conn_life",
          connection: "Mail",
          action: "mail_send",
          op: "write",
          state: "done",
          input: { to: m.to, ...(m.cc ? { cc: m.cc } : {}), subject: m.subject, body: m.body, thread: m.thread, ...(m.attach ? { attach: m.attach } : {}) },
          summary: m.body,
        };
        log.append({ stream: "channel", origin: "partner", kind: "connection_call", body });
      }
      for (const c of world.chats ?? []) {
        if (!c.byDucter) continue;
        const body: Bodies["connection_call"] = { callId: `seed_${c.id}`, connectionId: "conn_life", connection: "Messages", action: "chat_send", op: "write", state: "done", input: { chat: c.chat, text: c.text }, summary: c.text };
        log.append({ stream: "channel", origin: "partner", kind: "connection_call", body });
      }
      for (const e of events) {
        if (!e.byDucter) continue;
        const body: Bodies["connection_call"] = {
          callId: `seed_${e.id}`,
          connectionId: "conn_life",
          connection: "Calendar",
          action: "calendar.create_event",
          op: "write",
          state: "done",
          input: { event: { summary: e.title, start: e.allDay ? { date: e.start } : { dateTime: e.start } } },
          summary: e.title,
        };
        log.append({ stream: "channel", origin: "partner", kind: "connection_call", body });
      }
    },
  };
}

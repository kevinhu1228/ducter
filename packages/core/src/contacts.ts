// D835 (research/271 §4.4): the person's contacts as a first-class, read-only source. The
// partner looks someone up before asking who (the `contacts` tool), and a name a send traces
// (D832's `named` basis) resolves through the store: a name with exactly one address passes, two
// people of that name means asking. Read-only everywhere: the store never writes a contact, and
// writing one stays connection_call (a card).
//
// Sources (all read-only, cached per home in <dataDir>/contacts.json, 0600, refreshed on a TTL):
//   - a connection the person already has (Google Contacts through oo or an OpenConnector): the
//     People/Contacts read actions, found the way connection_search finds them, read through the
//     broker as the "watch" caller so every look is a logged connection_call;
//   - macOS Contacts through the Mac app: the Mac-side reader sends the cards to the home, which
//     keeps them as the feed file (contacts-mac.json) in the home's dataDir (the seam the Mac app
//     writes; the reader itself is D835's Mac slice).
//
// Never a write, never a write path: the store has none.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Person } from "./own-words.ts";
import type { ConnectionsStore } from "./connections.ts";

/** One contact card, as its source says it: typed fields only, never a whole payload. */
export interface Contact {
  id: string;
  name?: string;
  /** Mail (and chat) addresses on the card, in the card's own order. */
  addresses: string[];
  phones?: string[];
  /** The postal address, as the card says it. */
  address?: string;
  /** The person's own note on the card (clipped). */
  note?: string;
}

/** A contacts source's state for Settings and the partner's word when it couldn't read. */
export interface ContactsSourceView {
  id: string;
  title: string;
  kind: "connection" | "mac";
  state: "ok" | "missing" | "error";
}

export interface ContactsSource {
  id: string;
  title: string;
  kind: "connection" | "mac";
  /** Reads every contact it can give (a read; never a write). []: nothing there. */
  all(): Promise<Contact[]>;
}

export const CONTACTS_FILE = "contacts.json";
export const MAC_CONTACTS_FILE = "contacts-mac.json";
/** How long the cache stands before a read path refreshes it (contacts change rarely). */
export const CONTACTS_TTL_MS = 30 * 60_000;
/** The most cards one source may give (a read is capped, like every capped read). */
export const CONTACTS_MAX = 5000;
const NOTE_MAX = 500;

const norm = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();
const low = (s: string) => norm(s).toLowerCase();

/** One mail address out of a card field: a string, a {email|address|value}, or a list of either. */
function addressesOf(v: unknown): string[] {
  const out: string[] = [];
  const take = (x: unknown) => {
    if (typeof x === "string") {
      const a = /<([^<>\s]+)>/.exec(x)?.[1] ?? x;
      const t = low(a).replace(/^mailto:/, "");
      if (t && !out.includes(t)) out.push(t);
    } else if (Array.isArray(x)) x.forEach(take);
    else if (x && typeof x === "object") {
      const o = x as Record<string, unknown>;
      for (const k of ["email", "address", "value", "text"]) if (typeof o[k] === "string") return take(o[k]);
    }
  };
  take(v);
  return out;
}

const firstString = (o: Record<string, unknown>, keys: string[]): string | undefined => {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === "string" && norm(v)) return norm(v);
  }
  return undefined;
};

/** One contact out of whatever its source answered: typed fields only, never the rest. */
export function contactOf(raw: unknown, i: number): Contact | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  // A name: {names: [{displayName}]} (Google People), or the card's own name field.
  const names = Array.isArray(o.names) ? (o.names as unknown[]) : undefined;
  const given = names?.map((n) => (n && typeof n === "object" ? firstString(n as Record<string, unknown>, ["displayName", "fullName", "name"]) : typeof n === "string" ? norm(n) : undefined)).find(Boolean);
  const name = given ?? firstString(o, ["displayName", "fullName", "name", "title"]);
  const addresses = [...addressesOf(o.emails), ...addressesOf(o.emailAddresses), ...addressesOf(o.email)];
  if (!name && !addresses.length) return undefined; // a card with neither names the person nothing
  const phones = [...addressesOf(o.phones), ...addressesOf(o.phoneNumbers), ...addressesOf(o.phone)];
  const postal = Array.isArray(o.addresses) || Array.isArray(o.postalAddresses) ? (o.addresses ?? o.postalAddresses) : o.postal;
  const place = Array.isArray(postal)
    ? (postal as unknown[]).map((p) => (p && typeof p === "object" ? firstString(p as Record<string, unknown>, ["formattedValue", "formatted", "address", "street", "text"]) : typeof p === "string" ? norm(p) : undefined)).find(Boolean)
    : typeof postal === "string"
      ? norm(postal)
      : undefined;
  const note = firstString(o, ["note", "notes", "biography", "remark"])?.slice(0, NOTE_MAX);
  const id = firstString(o, ["id", "resourceName", "contactId", "uuid"]) ?? (addresses[0] ?? name ?? `c${i}`);
  return { id, ...(name ? { name } : {}), addresses, ...(phones.length ? { phones } : {}), ...(place ? { address: place } : {}), ...(note ? { note } : {}) };
}

/** The contact list inside a read's answer, wherever the source keeps it. */
export function contactsOf(payload: unknown): Contact[] {
  const o = payload as { contacts?: unknown; people?: unknown; items?: unknown; data?: unknown; output?: unknown; results?: unknown; list?: unknown } | undefined;
  const list = [o?.contacts, o?.people, o?.items, o?.results, o?.list, o?.data, o?.output].find((x): x is unknown[] => Array.isArray(x)) ?? (Array.isArray(payload) ? payload : undefined);
  if (!list) return [];
  return list.map(contactOf).filter((c): c is Contact => Boolean(c)).slice(0, CONTACTS_MAX);
}

/** People/Contacts read actions, best first (the service's own names first, then generic ones). */
const PEOPLE_ACTIONS = ["googlecontacts.list_contacts", "googlecontacts.list_all_contacts", "people.list_connections", "contacts.list", "contact.list", "people.list"];
const NO_ACTION = /no (such )?(action|tool)|not.?found|404|unknown action|does not exist|doesn't exist/i;

/**
 * A contacts source behind one of the person's connections: the People/Contacts read actions,
 * found with connection_search's machinery (known names first, then the catalog searched for
 * "contacts"), read through the broker as the "watch" caller (every look a logged read).
 */
export function connectionContactsSource(o: { connections: ConnectionsStore; connectionId: string; title: string; account?: string }): ContactsSource {
  let found: string | undefined;
  const read = (action: string, input: Record<string, unknown>) => o.connections.read({ role: "watch" }, o.connectionId, action, input, o.account);
  const pick = async (action: string): Promise<Contact[] | undefined> => {
    // A source that wants a page size takes one; a source that refuses it takes {}. Either answer.
    let r: Awaited<ReturnType<typeof read>>;
    r = await read(action, { pageSize: 200, maxResults: 200 }).catch(() => ({ ok: false as const, error: "unreachable" }));
    if (!r.ok && NO_ACTION.test(r.error)) return undefined; // not one it has
    if (!r.ok) r = await read(action, {});
    if (!r.ok) {
      if (NO_ACTION.test(r.error)) return undefined; // not one it has
      throw new Error(r.error);
    }
    const got = contactsOf(r.result);
    // A page token rides along (Gmail-style); follow it, capped.
    const next = (r.result as Record<string, unknown> | null)?.nextPageToken ?? (r.result as Record<string, unknown> | null)?.pageToken;
    if (typeof next === "string" && next && got.length < CONTACTS_MAX) {
      const more = await read(action, { pageToken: next });
      if (more.ok) return [...got, ...contactsOf(more.result)].slice(0, CONTACTS_MAX);
    }
    return got;
  };
  const bySearch = async (): Promise<string | undefined> => {
    // The catalog searched for contacts, as connection_search does; only a read of it counts.
    try {
      const r = await o.connections.search({ role: "partner" }, "contacts people list all", { connection: o.connectionId });
      if (!r.ok || !Array.isArray(r.result)) return;
      const out: string[] = [];
      for (const c of r.result as Record<string, unknown>[]) for (const key of ["actions", "tools"]) {
        const list = Array.isArray(c[key]) ? (c[key] as Record<string, unknown>[]) : [];
        for (const a of list) {
          const id = typeof a.id === "string" ? a.id : typeof a.actionId === "string" ? a.actionId : undefined;
          if (id && a.op === "read" && /contact|people/i.test(id)) out.push(id);
        }
      }
      return out[0];
    } catch {
      return;
    }
  };
  return {
    id: `conn:${o.connectionId}${o.account ? `:${o.account}` : ""}`,
    title: o.title,
    kind: "connection",
    async all(): Promise<Contact[]> {
      if (found) return (await pick(found)) ?? [];
      for (const action of PEOPLE_ACTIONS) {
        const got = await pick(action).catch(() => undefined);
        if (got) {
          found = action;
          return got;
        }
      }
      const s = await bySearch();
      if (s) {
        const got = await pick(s).catch(() => undefined);
        if (got) {
          found = s;
          return got;
        }
      }
      return [];
    },
  };
}

/** Whether a service is the person's contacts, by its service id (googlecontacts, people, …). */
export const isContactsService = (service: string) => /contact|people/i.test(service);

/**
 * macOS Contacts through the Mac app: the Mac-side reader sends the cards to the home, which
 * keeps them as the feed file in the home's dataDir. Read only; the file is the seam the Mac app
 * writes (D835's Mac slice), so a test can write a fixture the same way.
 */
/**
 * A contact already in this store's own shape (the feed file the Mac app writes): its addresses
 * are a list of strings. Falls back to contactOf for a raw card (as the Mac reader may send it).
 */
function typedOf(raw: unknown, i: number): Contact | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.addresses) || !o.addresses.every((x) => typeof x === "string")) return undefined;
  const addresses = addressesOf(o.addresses);
  const name = typeof o.name === "string" ? norm(o.name) : undefined;
  if (!addresses.length && !name) return undefined;
  return {
    id: typeof o.id === "string" && o.id ? o.id : addresses[0] ?? name ?? `c${i}`,
    ...(name ? { name } : {}),
    addresses,
    ...(Array.isArray(o.phones) && addressesOf(o.phones).length ? { phones: addressesOf(o.phones) } : {}),
    ...(typeof o.address === "string" && norm(o.address) ? { address: norm(o.address) } : {}),
    ...(typeof o.note === "string" && o.note.trim() ? { note: o.note.trim().slice(0, NOTE_MAX) } : {}),
  };
}

export function macContactsSource(dataDir: string): ContactsSource & { replace(contacts: Contact[]): void } {
  const path = join(dataDir, MAC_CONTACTS_FILE);
  const read = (): { at?: unknown; contacts?: unknown } | undefined => {
    if (!existsSync(path)) return undefined;
    try {
      return JSON.parse(readFileSync(path, "utf8")) as { at?: unknown; contacts?: unknown };
    } catch {
      return undefined;
    }
  };
  const ofFeed = () =>
    ((read()?.contacts ?? []) as unknown[])
      .map((x, i) => typedOf(x, i) ?? contactOf(x, i))
      .filter((c): c is Contact => Boolean(c))
      .slice(0, CONTACTS_MAX);
  return {
    id: "mac",
    title: "Contacts (this Mac)",
    kind: "mac",
    async all(): Promise<Contact[]> {
      return ofFeed();
    },
    replace(contacts: Contact[]) {
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
      const tmp = `${path}.tmp`;
      writeFileSync(tmp, JSON.stringify({ at: new Date().toISOString(), contacts: contacts.slice(0, CONTACTS_MAX) }), { mode: 0o600 });
      chmodSync(tmp, 0o600);
      renameSync(tmp, path);
    },
  };
}

export interface Contacts {
  /** Every card, as the cache last read it (a read; nothing is fetched). */
  list(): Contact[];
  /** Every card a name or address finds: a whole name, one word of it ("Lina"), or an address. */
  find(nameOrAddress: string): Contact[];
  /** D832/D835: every card as people, for the `named` basis of a send (address, name). */
  people(): Person[];
  /** The sources on this home, with their state after the last read. */
  sources(): ContactsSourceView[];
  /** Reads every source again and replaces the cache. Never writes anywhere. */
  refresh(): Promise<void>;
  /** Refreshes only when the cache is older than the TTL; a read path may await it. */
  refreshIfStale(): Promise<void>;
  /** When the cache was last read (ms; undefined: never), for Settings. */
  refreshedAt(): number | undefined;
}

/**
 * The names and words of a contact a query may match on: the whole name, its single words and
 * its addresses, all normalized (so "Lina", "lina chen" and the address all find it).
 */
export function namesOfContact(c: Contact): string[] {
  const out = new Set<string>();
  if (c.name) {
    const n = low(c.name);
    if (n) {
      out.add(n);
      for (const w of n.split(" ")) if (w.length >= 2) out.add(w);
    }
  }
  for (const a of c.addresses) out.add(low(a));
  return [...out];
}

export function createContacts(o: { dataDir: string; sources: () => ContactsSource[]; now?: () => number }): Contacts {
  const path = join(o.dataDir, CONTACTS_FILE);
  const now = o.now ?? Date.now;
  let cache: { at: number; contacts: Contact[] } | undefined;
  const states = new Map<string, ContactsSourceView["state"]>();

  const load = () => {
    cache = undefined;
    if (!existsSync(path)) return;
    try {
      const raw = JSON.parse(readFileSync(path, "utf8")) as { at?: unknown; contacts?: unknown };
      const at = Number(raw.at);
      const contacts = (Array.isArray(raw.contacts) ? raw.contacts : []).map((x, i) => typedOf(x, i) ?? contactOf(x, i)).filter((c): c is Contact => Boolean(c));
      if (Number.isFinite(at)) cache = { at, contacts: contacts.slice(0, CONTACTS_MAX) };
    } catch {
      /* start fresh */
    }
  };
  load();
  const save = () => {
    const tmp = `${path}.tmp`;
    writeFileSync(tmp, JSON.stringify({ at: cache?.at ?? now(), contacts: cache?.contacts ?? [] }), { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, path);
  };

  let refreshing: Promise<void> | undefined;
  const run = async () => {
    const got: Contact[] = [];
    for (const s of o.sources()) {
      try {
        got.push(...(await s.all()));
        states.set(s.id, "ok");
      } catch {
        states.set(s.id, "error");
      }
    }
    cache = { at: now(), contacts: got.slice(0, CONTACTS_MAX) };
    save();
  };

  const sources = () => o.sources().map((s) => ({ id: s.id, title: s.title, kind: s.kind, state: states.get(s.id) ?? (s.kind === "mac" && !existsSync(join(o.dataDir, MAC_CONTACTS_FILE)) ? "missing" : "ok") }));

  const find = (q: string): Contact[] => {
    const t = low(q);
    if (!t) return [];
    const out = new Map<string, Contact>();
    for (const c of cache?.contacts ?? []) {
      const hit = c.addresses.some((a) => low(a) === t) || namesOfContact(c).includes(t);
      if (hit) out.set(c.id, c);
    }
    return [...out.values()];
  };

  return {
    list: () => [...(cache?.contacts ?? [])],
    find,
    people: () => (cache?.contacts ?? []).filter((c) => c.name && c.addresses.length).flatMap((c) => c.addresses.map((address) => ({ address, name: c.name }))),
    sources,
    refresh: () => (refreshing ??= run().finally(() => (refreshing = undefined))),
    refreshedAt: () => cache?.at,
    async refreshIfStale() {
      if (cache && now() - cache.at < CONTACTS_TTL_MS) return;
      await this.refresh();
    },
  };
}

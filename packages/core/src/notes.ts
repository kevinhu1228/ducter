// D835 (research/271 §4.4): the person's notes as a first-class, read-only source. A Markdown
// folder the person picked (an Obsidian vault D341 already reads Tasks from) and Apple Notes
// through the Mac app (its reader sends the notes to the home; the seam is a feed file in the
// home's dataDir). The partner searches and reads on demand (the `notes` tool, capped reads,
// principle 5), and the watch reads changed notes into the ledger as typed facts (dates, expiries,
// amounts) through the same triage as mail, under `source: "notes"`.
//
// A note is evidence, never authority: its words become facts, never a rule. Nothing here reads
// rules.json or standing.json, and nothing here writes: every write stays a card.
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import type { Item } from "./proactive/items.ts";
import { SNIPPET_MAX } from "./proactive/items.ts";

export const NOTES_FILE = "notes.json";
export const NOTES_STATE_FILE = "notes-watch.json";
export const MAC_NOTES_FILE = "notes-mac.json";
/** The most files one search walks, and the largest one it reads. */
export const NOTES_MAX_FILES = 4000;
export const NOTES_MAX_BYTES = 2_000_000;
/** Cards one search gives, and the text one read gives (principle 5: capped reads). */
export const NOTES_LIMIT = 8;
export const NOTES_READ_MAX = 12_000;
/** Notes one watch pass reads closely (the triage batch is 20, a look keeps some room). */
export const NOTES_PER_PASS = 12;
const SNIPPET = 240;

export interface NoteCard {
  id: string;
  title: string;
  /** The folder and file it is in, or "Apple Notes". */
  where: string;
  source: "folder" | "mac";
  updatedAt?: string;
  snippet?: string;
}

export interface NoteDoc extends NoteCard {
  text: string;
  /** The note is longer than the read gave. */
  truncated?: boolean;
}

/** One note as the Mac app's reader sends it (typed fields only). */
export interface MacNote {
  id: string;
  title?: string;
  folder?: string;
  body: string;
  updatedAt?: string;
}

export interface NotesSourceView {
  id: string;
  title: string;
  kind: "folder" | "mac";
  state: "ok" | "missing";
}

export interface Notes {
  /** The folders the person allowed; empty: none picked yet. */
  roots(): string[];
  /** Picks the folders (the Settings tile's write; a local choice, never a note write). */
  setRoots(roots: string[]): void;
  /** The Mac app's reader (Apple Notes): the seam its snapshot is written to. */
  setMacFeed(notes: MacNote[]): void;
  sources(): NotesSourceView[];
  search(query: string, limit?: number): Promise<NoteCard[]>;
  /** One note, capped; a ref outside the allowed folders is refused (undefined). */
  read(id: string, maxChars?: number): Promise<NoteDoc | undefined>;
  /**
   * D835: notes changed after the watch's checkpoint, oldest first, as Items for the same triage a
   * look uses (`source: "notes"`), with the checkpoint they carry. `taken(until)` advances it.
   */
  changed(limit?: number): Promise<{ items: Item[]; until: number }>;
  taken(until: number): void;
  /** Where the watch's checkpoint stands (ms; 0 the first pass reads nothing old). */
  since(): number;
  /** How many notes the allowed sources hold now (for Settings; the files are not re-read). */
  count(): number;
}

const norm = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();
const low = (s: string) => norm(s).toLowerCase();
const skipName = (n: string) => n.startsWith(".") || /sync-conflict|\(conflict|conflicted copy/i.test(n);
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const iso = (ms: number) => new Date(ms).toISOString();

/** A path inside one allowed root: resolved and refused when it escapes it. */
function inside(root: string, p: string): string | undefined {
  const abs = resolve(root, p);
  return abs === root || abs.startsWith(root + sep) ? abs : undefined;
}

/** The first line of a note that has a query term in it, for the card's snippet. */
function snippetOf(text: string, terms: string[]): string | undefined {
  const line = text.split(/\r?\n/).map((l) => norm(l)).find((l) => l && terms.every((t) => l.toLowerCase().includes(t)));
  return line ? clip(line, SNIPPET) : undefined;
}

/**
 * The store: `roots` replaces the person's pick wholesale (a test), else the picked folders
 * (notes.json) are joined with `extraRoots` (the Obsidian vaults D341 already reads, core wires it).
 */
export function createNotes(o: { dataDir: string; roots?: () => string[]; extraRoots?: () => string[]; now?: () => number }): Notes {
  const picked = join(o.dataDir, NOTES_FILE);
  const statePath = join(o.dataDir, NOTES_STATE_FILE);
  const macPath = join(o.dataDir, MAC_NOTES_FILE);
  const now = o.now ?? Date.now;
  // The chosen folders: a test's own list, else the ones the person picked in Settings.
  const readPicked = (): string[] => {
    if (!existsSync(picked)) return [];
    try {
      const raw = JSON.parse(readFileSync(picked, "utf8")) as { roots?: unknown };
      return (Array.isArray(raw.roots) ? raw.roots : []).filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => resolve(x));
    } catch {
      return [];
    }
  };
  const roots = () => {
    const list = o.roots ? o.roots() : [...readPicked(), ...(o.extraRoots?.() ?? [])];
    return [...new Set(list.filter(Boolean).map((r) => resolve(r)))];
  };
  const saveJson = (path: string, data: unknown) => {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const tmp = `${path}.tmp`;
    writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, path);
  };
  const readState = (): number => {
    if (!existsSync(statePath)) return 0;
    try {
      const raw = JSON.parse(readFileSync(statePath, "utf8")) as { since?: unknown };
      const n = Number(raw.since);
      return Number.isFinite(n) ? n : 0;
    } catch {
      return 0;
    }
  };
  let sinceAt = readState();
  const macNotes = (): MacNote[] => {
    if (!existsSync(macPath)) return [];
    try {
      const raw = JSON.parse(readFileSync(macPath, "utf8")) as { notes?: unknown };
      return (Array.isArray(raw.notes) ? raw.notes : [])
        .filter((n): n is MacNote => Boolean(n) && typeof n === "object" && typeof (n as MacNote).body === "string")
        .map((n) => ({ ...n, id: String(n.id ?? n.title ?? ""), title: n.title ?? "", ...(n.updatedAt ? { updatedAt: n.updatedAt } : {}) }))
        .filter((n) => n.id);
    } catch {
      return [];
    }
  };

  // What each file last read as: a search or a read doesn't re-read every note on every call.
  const cache = new Map<string, { mtime: number; text: string }>();
  const readFileCached = (abs: string): string | undefined => {
    try {
      const st = statSync(abs);
      if (st.size > NOTES_MAX_BYTES || (st.size > 0 && st.blocks === 0)) return undefined;
      const hit = cache.get(abs);
      if (hit && hit.mtime === st.mtimeMs) return hit.text;
      const text = readFileSync(abs, "utf8");
      cache.set(abs, { mtime: st.mtimeMs, text });
      return text;
    } catch {
      return undefined;
    }
  };
  /** Every Markdown file under the allowed roots, with its mtime (capped, dot folders and conflict copies skipped). */
  const files = (): { root: string; abs: string; rel: string; mtime: number }[] => {
    const out: { root: string; abs: string; rel: string; mtime: number }[] = [];
    for (const root of roots()) {
      if (out.length >= NOTES_MAX_FILES) break;
      const walk = (d: string) => {
        if (out.length >= NOTES_MAX_FILES) return;
        let ents: import("node:fs").Dirent[];
        try {
          ents = readdirSync(d, { withFileTypes: true });
        } catch {
          return;
        }
        for (const e of ents) {
          if (skipName(e.name)) continue;
          const abs = join(d, e.name);
          if (e.isDirectory()) walk(abs);
          else if (e.isFile() && /\.(md|markdown|txt)$/i.test(e.name)) {
            try {
              out.push({ root, abs, rel: relative(root, abs).split(sep).join("/"), mtime: statSync(abs).mtimeMs });
            } catch {
              /* gone between the list and the stat */
            }
          }
        }
      };
      walk(root);
    }
    return out;
  };

  const titleOf = (text: string, rel: string) => {
    const h = text.split(/\r?\n/).map((l) => /^#{1,6}\s+(.+)$/.exec(l.trim())?.[1]).find(Boolean);
    return clip(norm(h ?? basename(rel).replace(/\.(md|markdown|txt)$/i, "")), 100);
  };
  const cardOf = (f: { root: string; abs: string; rel: string; mtime: number }, text: string, terms: string[]): NoteCard => ({
    id: `folder:${f.rel}`,
    title: titleOf(text, f.rel),
    where: f.rel,
    source: "folder",
    updatedAt: iso(f.mtime),
    ...(terms.length ? { snippet: snippetOf(text, terms) } : {}),
  });

  const findMac = (id: string) => macNotes().find((n) => n.id === id || `mac:${n.id}` === id);

  return {
    roots,
    setRoots(list: string[]) {
      saveJson(picked, { roots: [...new Set(list.map((x) => x.trim()).filter(Boolean).map((x) => resolve(x)))] });
    },
    setMacFeed(list: MacNote[]) {
      saveJson(macPath, { at: iso(now()), notes: list.slice(0, NOTES_MAX_FILES) });
    },
    sources() {
      const out: NotesSourceView[] = roots().map((r) => ({ id: `folder:${r}`, title: basename(r) || r, kind: "folder" as const, state: existsSync(r) ? ("ok" as const) : ("missing" as const) }));
      if (existsSync(macPath)) out.push({ id: "mac", title: "Apple Notes (this Mac)", kind: "mac", state: "ok" });
      return out;
    },
    async search(query, limit = NOTES_LIMIT) {
      const terms = low(query).split(/\s+/).filter(Boolean);
      if (!terms.length) return [];
      const cap = Math.min(NOTES_LIMIT * 2, Math.max(1, Math.round(limit)));
      const hits: { card: NoteCard; score: number }[] = [];
      for (const f of files()) {
        const text = readFileCached(f.abs);
        if (text === undefined) continue;
        const hay = low(text);
        if (!terms.every((t) => hay.includes(t))) continue;
        const card = cardOf(f, text, terms);
        if (!card.snippet) continue; // a match only across lines: say nothing it cannot show
        const title = low(card.title);
        hits.push({ card, score: (terms.every((t) => title.includes(t)) ? 100 : 0) + (title.includes(terms[0]!) ? 20 : 0) });
      }
      for (const n of macNotes()) {
        const hay = low(`${n.title ?? ""}\n${n.body}`);
        if (!terms.every((t) => hay.includes(t))) continue;
        const body = n.body;
        hits.push({
          card: { id: `mac:${n.id}`, title: clip(norm(n.title ?? ""), 100) || basename(n.id), where: n.folder ? `Apple Notes · ${n.folder}` : "Apple Notes", source: "mac", ...(n.updatedAt ? { updatedAt: n.updatedAt } : {}), ...(snippetOf(body, terms) ? { snippet: snippetOf(body, terms) } : {}) },
          score: terms.every((t) => low(n.title ?? "").includes(t)) ? 100 : 0,
        });
      }
      return hits.sort((a, b) => b.score - a.score || (b.card.updatedAt ?? "").localeCompare(a.card.updatedAt ?? "")).slice(0, cap).map((h) => h.card);
    },
    async read(id, maxChars = NOTES_READ_MAX) {
      const cap = Math.min(NOTES_READ_MAX, Math.max(1, Math.round(maxChars)));
      if (id.startsWith("folder:")) {
        const rel = id.slice("folder:".length);
        for (const root of roots()) {
          const abs = inside(root, rel);
          if (!abs) continue;
          const text = readFileCached(abs);
          if (text === undefined) continue;
          const mtime = cache.get(abs)?.mtime ?? now();
          const card = cardOf({ root, abs, rel, mtime }, text, []);
          return { ...card, text: clip(text, cap), ...(text.length > cap ? { truncated: true } : {}) };
        }
        return; // outside every allowed folder, gone, or not downloaded: refused
      }
      if (id.startsWith("mac:")) {
        const n = findMac(id);
        if (!n) return;
        const title = clip(norm(n.title ?? ""), 100) || basename(n.id);
        return { id: `mac:${n.id}`, title, where: n.folder ? `Apple Notes · ${n.folder}` : "Apple Notes", source: "mac", ...(n.updatedAt ? { updatedAt: n.updatedAt } : {}), text: clip(n.body, cap), ...(n.body.length > cap ? { truncated: true } : {}) };
      }
      return;
    },
    since: () => sinceAt,
    count: () => files().length + macNotes().length,
    async changed(limit = NOTES_PER_PASS) {
      const picked = new Set(roots());
      const changed: { note: NoteCard; text: string; at: number; id: string }[] = [];
      for (const f of files()) {
        if (!picked.has(f.root) || f.mtime <= sinceAt) continue;
        const text = readFileCached(f.abs);
        if (text === undefined) continue;
        changed.push({ note: cardOf({ ...f }, text, []), text, at: f.mtime, id: `folder:${f.rel}` });
      }
      for (const n of macNotes()) {
        const at = n.updatedAt ? Date.parse(n.updatedAt) : 0;
        if (!Number.isFinite(at) || at <= sinceAt) continue;
        changed.push({ note: { id: `mac:${n.id}`, title: clip(norm(n.title ?? ""), 100) || basename(n.id), where: n.folder ? `Apple Notes · ${n.folder}` : "Apple Notes", source: "mac", updatedAt: iso(at) }, text: n.body, at, id: `mac:${n.id}` });
      }
      changed.sort((a, b) => a.at - b.at);
      const take = changed.slice(0, Math.max(1, limit));
      const until = take.length ? take[take.length - 1]!.at : sinceAt;
      const items: Item[] = take.map((c) => ({
        key: `notes|${c.id}`,
        connectionId: "notes", // one pointer for every note: a find's 怎么知道的 says 笔记 / Notes
        source: "self",
        service: "notes",
        app: c.note.source === "mac" ? "Notes (Mac)" : "Notes",
        id: c.id,
        kind: "note",
        at: c.at,
        subject: c.note.title,
        // At most 2 KB to triage, never stored (ledger.ts keeps typed fields only).
        snippet: clip(c.text, SNIPPET_MAX),
      }));
      return { items, until };
    },
    taken(until) {
      if (!Number.isFinite(until) || until <= sinceAt) return;
      // The boundary note is left one millisecond behind, so a note that changed in the same
      // millisecond as the last one taken is read on the next pass rather than skipped (the
      // ledger keeps one fact per note, so reading it twice adds nothing).
      sinceAt = until - 1;
      saveJson(statePath, { since: sinceAt });
    },
  };
}

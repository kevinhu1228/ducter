// D835 (research/271 §4.4), slice 3: folders the person allowed, as one read-only source. The
// partner finds a file by its name or the words inside it (the `files` tool), and attaching one to
// a send stays `connection_call` (a Go card): own-words refuses a write carrying a file, because a
// file is content Ducter chose (D832 (6)). Nothing here writes, moves or deletes a file.
//
// The allowed folders are the person's own choice in Settings (<dataDir>/folders.json). A path
// outside them is never searched and never resolved. Files are capped like every read: at most
// FILES_MAX_FILES walked, FILES_MAX_BYTES read, FILES_LIMIT results, FILES_READ_MAX characters.
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";

export const FOLDERS_FILE = "folders.json";
export const FILES_MAX_FILES = 4000;
export const FILES_MAX_BYTES = 2_000_000;
export const FILES_LIMIT = 10;
export const FILES_READ_MAX = 12_000;
const SNIPPET = 200;

/** A file the partner found: its path (what a send attaches) and how to show it. */
export interface FileCard {
  id: string; // the absolute path: what connection_call attaches
  name: string;
  /** The allowed folder it is in, then its folder inside it ("续租/2027"). */
  in: string;
  where: string; // the folder inside the allowed root ("" at its top)
  ext: string;
  size: number;
  updatedAt: string;
  snippet?: string;
}

export interface FoldersSourceView {
  path: string;
  name: string;
  count: number;
  state: "ok" | "missing";
}

export interface Folders {
  roots(): string[];
  /** Picks the allowed folders (Settings' write; never a file write). */
  setRoots(list: string[]): void;
  sources(): FoldersSourceView[];
  /** Files whose name, or text (for text files), holds every word of the query. */
  find(query: string, limit?: number): Promise<FileCard[]>;
  /** A text file's first characters, capped; undefined for a binary, missing, or outside path. */
  read(id: string, maxChars?: number): Promise<{ card: FileCard; text: string; truncated?: boolean } | undefined>;
  /** The absolute path to attach, only when it is a real file inside an allowed folder. */
  allow(id: string): string | undefined;
}

/** Files whose words are read by a text search; anything else is found by name only. */
const TEXT = /\.(md|markdown|txt|csv|tsv|json|jsonl|yml|yaml|toml|ini|cfg|conf|log|html?|css|js|mjs|cjs|ts|tsx|jsx|py|go|rs|rb|java|kt|swift|m|mm|sh|zsh|bash|sql|xml|srt|vtt)$/i;
/** Never walked: version control, dependencies and build output (a file there is not the person's document). */
const SKIP_DIR = new Set([".git", "node_modules", "dist", "build", "target", ".next", ".cache", "__pycache__", "venv", ".venv"]);
const skipName = (n: string) => n.startsWith(".") || /sync-conflict|\(conflict|conflicted copy/i.test(n);
const norm = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();
const low = (s: string) => norm(s).toLowerCase();
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function inside(root: string, p: string): string | undefined {
  const abs = resolve(root, p);
  return abs === root || abs.startsWith(root + sep) ? abs : undefined;
}

/** The first line of a text that holds every term, for the card's snippet. */
function snippetOf(text: string, terms: string[]): string | undefined {
  const line = text.split(/\r?\n/).map((l) => norm(l)).find((l) => l && terms.every((t) => l.toLowerCase().includes(t)));
  return line ? clip(line, SNIPPET) : undefined;
}

export function createFolders(o: { dataDir: string; roots?: () => string[] }): Folders {
  const picked = join(o.dataDir, FOLDERS_FILE);
  const readPicked = (): string[] => {
    if (!existsSync(picked)) return [];
    try {
      const raw = JSON.parse(readFileSync(picked, "utf8")) as { roots?: unknown };
      return (Array.isArray(raw.roots) ? raw.roots : []).filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => resolve(x));
    } catch {
      return [];
    }
  };
  const roots = () => [...new Set((o.roots ? o.roots() : readPicked()).filter(Boolean).map((r) => resolve(r)))];
  const save = (list: string[]) => {
    mkdirSync(dirname(picked), { recursive: true, mode: 0o700 });
    const tmp = `${picked}.tmp`;
    writeFileSync(tmp, JSON.stringify({ roots: list }), { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, picked);
  };

  /** Every file under the allowed roots (capped; hidden, dependency and build folders skipped). */
  const files = (): { root: string; abs: string; rel: string; mtime: number; size: number }[] => {
    const out: { root: string; abs: string; rel: string; mtime: number; size: number }[] = [];
    for (const root of roots()) {
      if (out.length >= FILES_MAX_FILES) break;
      if (!existsSync(root)) continue;
      const walk = (d: string) => {
        if (out.length >= FILES_MAX_FILES) return;
        let ents: import("node:fs").Dirent[];
        try {
          ents = readdirSync(d, { withFileTypes: true });
        } catch {
          return;
        }
        for (const e of ents) {
          if (skipName(e.name) || (e.isDirectory() && SKIP_DIR.has(e.name))) continue;
          const abs = join(d, e.name);
          if (e.isDirectory()) {
            walk(abs);
            continue;
          }
          if (!e.isFile()) continue;
          try {
            const st = statSync(abs);
            out.push({ root, abs, rel: relative(root, abs).split(sep).join("/"), mtime: st.mtimeMs, size: st.size });
          } catch {
            /* gone between the list and the stat */
          }
        }
      };
      walk(root);
    }
    return out;
  };

  /** The absolute path to attach, only when it is a real file inside an allowed folder. */
  const allow = (id: string): string | undefined => {
    const abs = resolve(id);
    if (!roots().some((r) => abs === r || abs.startsWith(r + sep))) return; // outside every allowed folder
    try {
      return statSync(abs).isFile() ? abs : undefined;
    } catch {
      return;
    }
  };

  const cardOf = (f: { root: string; abs: string; rel: string; mtime: number; size: number }, terms: string[], text?: string): FileCard => {
    const dir = f.rel.includes("/") ? f.rel.slice(0, f.rel.lastIndexOf("/")) : "";
    return {
      id: f.abs,
      name: basename(f.abs),
      in: [basename(f.root), dir].filter(Boolean).join("/"),
      where: dir,
      ext: extname(f.abs).replace(/^\./, "").toLowerCase(),
      size: f.size,
      updatedAt: new Date(f.mtime).toISOString(),
      ...(text !== undefined && terms.length ? { snippet: snippetOf(text, terms) } : {}),
    };
  };

  return {
    roots,
    setRoots(list: string[]) {
      save([...new Set(list.map((x) => x.trim()).filter(Boolean).map((x) => resolve(x)))]);
    },
    sources() {
      const all = files();
      return roots().map((r) => ({ path: r, name: basename(r) || r, count: all.filter((f) => f.root === r).length, state: existsSync(r) ? ("ok" as const) : ("missing" as const) }));
    },
    async find(query, limit = FILES_LIMIT) {
      const terms = low(query).split(/\s+/).filter(Boolean);
      if (!terms.length) return [];
      const cap = Math.min(FILES_LIMIT * 2, Math.max(1, Math.round(limit)));
      const hits: { card: FileCard; score: number }[] = [];
      for (const f of files()) {
        const name = low(f.rel);
        const nameHit = terms.every((t) => name.includes(t));
        let text: string | undefined;
        if (!nameHit && TEXT.test(f.abs) && f.size <= FILES_MAX_BYTES) {
          try {
            text = readFileSync(f.abs, "utf8");
            const hay = low(text);
            if (!terms.every((t) => hay.includes(t))) continue;
          } catch {
            continue;
          }
        } else if (!nameHit) continue;
        const card = cardOf(f, terms, text);
        if (!nameHit && !card.snippet) continue; // found only across lines: nothing to show
        hits.push({ card, score: (nameHit ? 100 : 0) + (terms.every((t) => basename(name).includes(t)) ? 20 : 0) });
      }
      return hits.sort((a, b) => b.score - a.score || b.card.updatedAt.localeCompare(a.card.updatedAt)).slice(0, cap).map((h) => h.card);
    },
    async read(id, maxChars = FILES_READ_MAX) {
      const abs = allow(id);
      if (!abs) return;
      if (!TEXT.test(abs)) return; // a binary is found, never read out as text
      let st: import("node:fs").Stats;
      try {
        st = statSync(abs);
      } catch {
        return;
      }
      if (st.size > FILES_MAX_BYTES) return;
      const root = roots().find((r) => abs === r || abs.startsWith(r + sep));
      if (!root) return;
      const text = readFileSync(abs, "utf8");
      const cap = Math.min(FILES_READ_MAX, Math.max(1, Math.round(maxChars)));
      const card = cardOf({ root, abs, rel: relative(root, abs).split(sep).join("/"), mtime: st.mtimeMs, size: st.size }, []);
      return { card, text: clip(text, cap), ...(text.length > cap ? { truncated: true } : {}) };
    },
    allow,
  };
}

/** A file's size as a person reads it ("1.2 MB"), for the partner's card and the tool's answer. */
export function fileSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

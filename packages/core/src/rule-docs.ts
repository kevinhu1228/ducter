// D846 (design/neo-corp.md §4.1): every limit is a document someone owns. The organization's floor, a
// policy (the expense policy finance writes, the access rules, the release runbook), or a keeper's own
// words saved as a short document. Nobody writes a rule format.
//
// The runtime compiles each document's checkable clauses into the strict form only code reads
// (standing-yes.ts `Allow`), keyed by the document's version: the model gives the clauses as fields,
// code renders and reads them strictly and traces every number, category, environment and step to the
// document's own words (allows-talk.ts `settle`). The compiled list is read back in plain words to the
// document's owner once per version, and only a version its owner said yes to is in force.
//
// Phase 1: a document is a file in the repository (`policy: [policy/expenses.md]`) or a local document
// on the home (the keeper's words); Mem Artifacts (`mem:artifact/<id>`) come in phase 2.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { langOf, settle, VOCAB, type TalkOut, type Vocab } from "./allows-talk.ts";
import type { Allow } from "./standing-yes.ts";

export interface RuleDoc {
  /** Where it lives: a repository path, `mem:artifact/<id>`, or `words/<owner>` (a local document). */
  id: string;
  title: string;
  /** The person who owns it: only their yes puts a version in force. */
  owner: string;
  version: string;
  /** The prose, clauses and all (what every number must trace to). */
  text: string;
}

/** A document's file: front matter with title, owner and version, then the prose. */
export function readRuleDoc(id: string, file: string): RuleDoc | { error: string } {
  const lines = file.replace(/\r\n?/g, "\n").split("\n");
  if (lines[0]?.trim() !== "---") return { error: `${id}: a document starts with ---, then title, owner and version` };
  const end = lines.indexOf("---", 1);
  if (end < 0) return { error: `${id}: the front matter has no closing ---` };
  const f = new Map<string, string>();
  for (const l of lines.slice(1, end)) {
    const m = /^([a-z]+):\s*(.*)$/.exec(l.trim());
    if (m) f.set(m[1]!, m[2]!.replace(/^["']|["']$/g, "").trim());
  }
  const title = f.get("title");
  const owner = f.get("owner");
  const version = f.get("version");
  if (!title || !owner || !version) return { error: `${id}: a document names its title, owner and version` };
  const text = lines.slice(end + 1).join("\n").trim();
  if (!text) return { error: `${id}: the document says nothing` };
  return { id, title, owner, version, text };
}

/** One compiled version of one document. */
export interface Compiled {
  key: string;
  doc: Omit<RuleDoc, "text">;
  allows: Allow[];
  /** The read-back, in the owner's language: the head line, then each clause in plain words. */
  readBack: string;
  /** Its owner's yes (only then is it in force). */
  confirmed?: { by: string; at: number };
}

export const keyOf = (d: Pick<RuleDoc, "id" | "version">) => `${d.id}@${d.version}`;

/** The read-back's head line (design/product-model.md, D846's row). */
const READ_BACK_HEAD: Record<"zh" | "en", (title: string, version: string) => string> = {
  zh: (title, version) => `我从「${title}」第 ${version} 版读出这些规矩，对吗？`,
  en: (title, version) => `These are the rules I read from “${title}” version ${version}. Right?`,
};
export function readBackHead(doc: Pick<RuleDoc, "title" | "version">, lang: "zh" | "en"): string {
  return READ_BACK_HEAD[lang](doc.title, doc.version);
}

export type CompileResult =
  | { ok: true; compiled: Compiled; move: "more" | "less" | "neither" }
  /** One question to the document's owner (an unclear clause); its answer becomes a clarification and a test. */
  | { ok: false; ask: string }
  | { ok: false; why: string[] };

/**
 * The model's reading of a document (`out`: its checkable clauses as fields, or one question) settled
 * by code: each clause rendered and read strictly, every value traced to the document's own words (or
 * to the same clause of the version before), and the read-back rendered by code, never the model's.
 */
export function compileRuleDoc(doc: RuleDoc, out: TalkOut, before?: Compiled, vocab: Vocab = VOCAB): CompileResult {
  const s = settle(before?.allows ?? [], doc.text, out, vocab);
  if (s.kind === "ask") return { ok: false, ask: s.question };
  if (s.kind === "refused") return { ok: false, why: s.why };
  const meta = { id: doc.id, title: doc.title, owner: doc.owner, version: doc.version };
  const allows = s.allows.map((a, i) => ({ ...a, doc: { ...meta, clause: i + 1 } }));
  return { ok: true, move: s.move, compiled: { key: keyOf(doc), doc: meta, allows, readBack: `${readBackHead(doc, langOf(doc.text))}\n${s.readBack}` } };
}

/**
 * A keeper with no policy document says it ("500 以内的差旅餐饮有票就批，每人每月最多 800"): their words
 * become a short document of their own, a new version each time, read back before it applies.
 */
export function wordsDocument(owner: string, words: string, before?: RuleDoc): RuleDoc {
  const t = words.replace(/\s+/g, " ").trim();
  const title = [...t].length > 24 ? [...t].slice(0, 23).join("").trimEnd() + "…" : t;
  return { id: `words/${owner}`, title, owner, version: String(before ? Number(before.version) + 1 : 1), text: words.trim() };
}

/**
 * The compiled versions a home keeps, by `id@version`, in one file. A version is in force only once its
 * owner confirmed the read-back; a new version is not in force until it is confirmed in turn.
 */
export function openRuleBook(o: { file?: string; now: () => number }) {
  const book = new Map<string, Compiled>();
  if (o.file && existsSync(o.file)) for (const c of JSON.parse(readFileSync(o.file, "utf8")) as Compiled[]) book.set(c.key, c);
  const save = () => {
    if (!o.file) return;
    writeFileSync(o.file + ".tmp", JSON.stringify([...book.values()], null, 1));
    renameSync(o.file + ".tmp", o.file);
  };
  return {
    put(c: Compiled) {
      const had = book.get(c.key);
      book.set(c.key, had?.confirmed && JSON.stringify(had.allows) === JSON.stringify(c.allows) ? { ...c, confirmed: had.confirmed } : c);
      save();
    },
    get: (key: string) => book.get(key),
    /** The owner's yes to a version's read-back. Anyone else's word changes nothing. */
    confirm(key: string, by: string): boolean {
      const c = book.get(key);
      if (!c || c.doc.owner !== by) return false;
      c.confirmed = { by, at: o.now() };
      save();
      return true;
    },
    /** The read-backs still waiting for their owner. */
    waiting: () => [...book.values()].filter((c) => !c.confirmed),
    /**
     * The clauses in force for an Auto: for each document its policy names, the current version's
     * compiled clauses if its owner confirmed them, numbered across documents.
     */
    inForce(current: Pick<RuleDoc, "id" | "version">[]): Allow[] {
      const out: Allow[] = [];
      for (const d of current) {
        const c = book.get(keyOf(d));
        if (!c?.confirmed) continue;
        for (const a of c.allows) out.push({ ...a, line: out.length + 1 });
      }
      return out;
    },
  };
}
export type RuleBook = ReturnType<typeof openRuleBook>;

/** The local documents on a home (the keepers' own words): one file each, the newest version kept. */
export function openLocalRuleDocs(dir: string) {
  const path = (id: string) => join(dir, `${id.replace(/[^A-Za-z0-9._-]/g, "_")}.md`);
  const render = (d: RuleDoc) => ["---", `title: ${JSON.stringify(d.title)}`, `owner: ${d.owner}`, `version: ${d.version}`, "---", "", d.text, ""].join("\n");
  return {
    get(id: string): RuleDoc | undefined {
      const p = path(id);
      if (!existsSync(p)) return undefined;
      const r = readRuleDoc(id, readFileSync(p, "utf8"));
      return "error" in r ? undefined : r;
    },
    all(): RuleDoc[] {
      if (!existsSync(dir)) return [];
      return readdirSync(dir)
        .filter((f) => f.endsWith(".md"))
        .map((f) => readRuleDoc(f.slice(0, -3).replace(/_/, "/"), readFileSync(join(dir, f), "utf8")))
        .filter((r): r is RuleDoc => !("error" in r));
    },
    /** The keeper's words, saved as the next version of their own document. */
    saveWords(owner: string, words: string): RuleDoc {
      const d = wordsDocument(owner, words, this.get(`words/${owner}`));
      this.save(d);
      return d;
    },
    /** D-PENDING-NC2: one version already drafted and read back, written on its owner's Go. */
    save(d: RuleDoc): void {
      mkdirSync(dir, { recursive: true });
      writeFileSync(path(d.id) + ".tmp", render(d));
      renameSync(path(d.id) + ".tmp", path(d.id));
    },
  };
}

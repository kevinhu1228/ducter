// D959 (design/from-another-ai.md, research/292 §2): 从 Claude.ai 带进来 / Bring in
// from Claude.ai, on the same path as ChatGPT's (D869, D873). Claude.ai's export (Settings › Privacy
// › Export data) is a zip of `conversations.json`, `memories.json`, `projects.json` and
// `users.json` (INFERRED: a third-party page checked against a real export, February 2026; the
// help article names no files). Unlike ChatGPT's, it holds what Claude remembers as files:
//
// - `memories.json`: a one-element list whose `conversations_memory` is one block of text (Claude's
//   memory of the person, in written sections) and whose `project_memories` maps a project's uuid
//   to what it remembered there. The block is split at its headings, so each section is one Mem
//   fact ("as written then"), never one fact per line the reader would have to guess at.
// - `projects.json`: each project's `name`, `description`, `prompt_template` (its instructions) and
//   `docs` (knowledge files). The instructions and the project's memory become one Mem note per
//   project, a fact (a project's way of working is not the person's everyday one, so never a
//   preference read every session); its files are named, never brought.
// - `users.json`: the account (name, email, phone): never read.
//
// It holds no scheduled tasks and no personal preferences or styles: the partner asks for those
// (render.ts). Only these files are opened; every string kept passes the secret detector (D327).
// `readMoveInExport` is the one entry for a sent or named export: it tells the two apart by their
// files, and by a lone conversations file's shape.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { unzip } from "../doc-check.ts";
import {
  clean,
  CONVERSATIONS_RE,
  MOVE_IN_BYTES_MAX,
  MOVE_IN_MEMORIES_MAX,
  MOVE_IN_TEXT_MAX,
  norm,
  readChatGptExport,
  safe,
  type MoveInConversations,
  type MoveInMemory,
  type MoveInProject,
  type MoveInRead,
} from "./move-in.ts";

/** The most projects one proposal carries. */
export const MOVE_IN_PROJECTS_MAX = 100;

/** The Claude.ai files this reader opens (`users.json` is recognized, never opened). */
const CLAUDE_FILE_RE = /(^|\/)(memories|projects)\.json$/;
const CLAUDE_MARK_RE = /(^|\/)(memories|projects|users)\.json$/;
/** What a sent file may be called to be read as an export at all (the zip, or one of its files). */
export const MOVE_IN_FILE_RE = /(^|\/)((conversations(-\d+)?)|memories|projects)\.json$/;

type Ok = Extract<MoveInRead, { ok: true }>;
export type MoveInFrom = Ok["from"];
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const when = (v: unknown): string | undefined => {
  const t = typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
};

/**
 * Which export a set of file names (and, for a lone conversations file, its first bytes) is.
 * Claude.ai's has `memories.json`, `projects.json` or `users.json` beside its conversations, and
 * its conversations carry `chat_messages`; ChatGPT's carry a `mapping` tree.
 */
export function exportFrom(names: string[], peek?: () => string): MoveInFrom | undefined {
  if (names.some((n) => CLAUDE_FILE_RE.test(n))) return "claude";
  if (!names.some((n) => CONVERSATIONS_RE.test(n))) return undefined;
  // ChatGPT's account file is user.json; Claude.ai's is users.json.
  if (names.some((n) => CLAUDE_MARK_RE.test(n))) return "claude";
  const head = peek?.() ?? "";
  return /"chat_messages"\s*:/.test(head) && !/"mapping"\s*:/.test(head) ? "claude" : "chatgpt";
}

/** A heading line of Claude's memory: `# Work`, or a line that is only `**Work context**`. */
const HEADING_RE = /^(?:#{1,6}\s+(.+?)\s*#*|\*\*([^*\n]+?)\*\*:?)\s*$/;

/**
 * Claude's memory text as sections: one per heading (the heading kept as its title), else one per
 * paragraph group; a section longer than the kept maximum is cut at paragraphs, never mid-word.
 */
export function memorySections(text: string): { title?: string; text: string }[] {
  const t = clean(text);
  if (!t) return [];
  const groups: { title?: string; lines: string[] }[] = [];
  for (const line of t.split("\n")) {
    const h = line.trim().match(HEADING_RE);
    if (h) groups.push({ title: clean(h[1] ?? h[2] ?? ""), lines: [line] });
    else if (groups.length) groups.at(-1)!.lines.push(line);
    else groups.push({ lines: [line] });
  }
  const out: { title?: string; text: string }[] = [];
  for (const g of groups) {
    const body = clean(g.lines.join("\n"));
    // A heading with nothing under it is not a memory.
    if (!body || (g.title && body.split("\n").length === 1)) continue;
    // Without headings, paragraphs: each its own section.
    const paras = g.title ? [body] : body.split(/\n\s*\n/).map(clean).filter(Boolean);
    for (const p of paras) {
      if (p.length <= MOVE_IN_TEXT_MAX) {
        out.push({ ...(g.title ? { title: g.title } : {}), text: p });
        continue;
      }
      let cur = "";
      const flush = () => cur && out.push({ ...(g.title ? { title: g.title } : {}), text: cur }) && (cur = "");
      for (const piece of p.split(/\n(?=\s*\n)|\n(?=[-*] )/)) {
        const bit = clean(piece);
        if (!bit) continue;
        if (cur && cur.length + bit.length + 2 > MOVE_IN_TEXT_MAX) flush();
        cur = cur ? `${cur}\n\n${bit}` : bit.slice(0, MOVE_IN_TEXT_MAX);
      }
      flush();
    }
  }
  return out;
}

/** Reads the parsed files of a Claude.ai export (by name) into the same proposal ChatGPT's makes. */
export function readClaudeFiles(files: { name: string; json: unknown }[]): Ok {
  const conversations: MoveInConversations = { count: 0, messages: 0 };
  const skipped = { attachments: 0, secrets: 0, overLimit: 0 };
  const memories = new Map<string, MoveInMemory>();
  const projects = new Map<string, MoveInProject & { uuid?: string; memoryAt?: string }>();
  const projectMemory = new Map<string, string>();
  let memoryAt: string | undefined;
  const of = (re: RegExp) => files.filter((f) => re.test(f.name));

  for (const f of of(CONVERSATIONS_RE))
    for (const c of Array.isArray(f.json) ? (f.json as any[]) : []) {
      if (!c || typeof c !== "object") continue;
      conversations.count++;
      const created = when(c.created_at);
      const updated = when(c.updated_at) ?? created;
      if (created && (!conversations.first || created < conversations.first)) conversations.first = created;
      if (updated && (!conversations.last || updated > conversations.last)) conversations.last = updated;
      if (updated && (!memoryAt || updated > memoryAt)) memoryAt = updated;
      for (const m of Array.isArray(c.chat_messages) ? c.chat_messages : []) {
        if (m?.sender !== "human" && m?.sender !== "assistant") continue;
        conversations.messages++;
        // Attachments and files are counted, never read.
        if (m.sender === "human") skipped.attachments += (Array.isArray(m.attachments) ? m.attachments.length : 0) + (Array.isArray(m.files) ? m.files.length : 0);
      }
    }

  for (const f of of(/(^|\/)projects\.json$/))
    for (const p of Array.isArray(f.json) ? (f.json as any[]) : []) {
      // Claude.ai's own example project is not the person's.
      if (!p || typeof p !== "object" || p.is_starter_project === true) continue;
      const name = clean(str(p.name));
      if (!name) continue;
      const description = clean(str(p.description));
      const instructions = clean(str(p.prompt_template));
      const ok = instructions ? safe(instructions) : undefined;
      if (instructions && !ok) skipped.secrets++;
      const docs = (Array.isArray(p.docs) ? p.docs : []).map((d: any) => clean(str(d?.filename))).filter(Boolean) as string[];
      const at = when(p.updated_at) ?? when(p.created_at);
      projects.set(str(p.uuid) || name, {
        name: name.slice(0, 120),
        ...(description && safe(description) ? { description: description.slice(0, 300) } : {}),
        ...(ok ? { instructions: ok.slice(0, MOVE_IN_TEXT_MAX) } : {}),
        docs: docs.slice(0, 20),
        ...(at ? { at } : {}),
      });
    }

  for (const f of of(/(^|\/)memories\.json$/)) {
    const list = Array.isArray(f.json) ? (f.json as any[]) : f.json && typeof f.json === "object" ? [f.json] : [];
    for (const m of list) {
      if (!m || typeof m !== "object") continue;
      for (const s of memorySections(str(m.conversations_memory))) {
        const ok = safe(s.text);
        if (!ok) {
          skipped.secrets++;
          continue;
        }
        const key = norm(ok);
        if (!memories.has(key)) memories.set(key, { text: ok, ...(s.title ? { title: s.title } : {}), ...(memoryAt ? { at: memoryAt } : {}) });
      }
      const pm = m.project_memories && typeof m.project_memories === "object" ? (m.project_memories as Record<string, unknown>) : {};
      for (const [uuid, text] of Object.entries(pm)) {
        const t = clean(str(text));
        if (!t) continue;
        const ok = safe(t);
        if (!ok) {
          skipped.secrets++;
          continue;
        }
        projectMemory.set(uuid, ok.slice(0, MOVE_IN_TEXT_MAX));
      }
    }
  }
  for (const [uuid, text] of projectMemory) {
    const p = projects.get(uuid);
    if (p) p.memory = text;
    // A project's memory whose project isn't in the file (projects.json not sent): kept, unnamed
    // (the card and the note say so in their own words).
    else projects.set(uuid, { name: "", memory: text, docs: [] });
  }

  // A project with neither instructions nor memory has nothing to bring.
  const ps = [...projects.values()].filter((p) => p.instructions || p.memory).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  const mem = [...memories.values()];
  skipped.overLimit = Math.max(0, mem.length - MOVE_IN_MEMORIES_MAX) + Math.max(0, ps.length - MOVE_IN_PROJECTS_MAX);
  return {
    ok: true,
    from: "claude",
    conversations,
    memories: mem.slice(0, MOVE_IN_MEMORIES_MAX),
    tasks: [],
    projects: ps.slice(0, MOVE_IN_PROJECTS_MAX),
    skipped,
    files: files.map((f) => f.name),
  };
}

/** Reads named Claude.ai files (from a zip, a folder or sent one by one); `users.json` is never opened. */
export function readClaudeNamed(files: { name: string; text: () => string }[]): MoveInRead {
  const wanted = files.filter((f) => CLAUDE_FILE_RE.test(f.name) || CONVERSATIONS_RE.test(f.name)).sort((a, b) => a.name.localeCompare(b.name));
  if (!wanted.length) return { ok: false, why: "not_an_export" };
  const parsed: { name: string; json: unknown }[] = [];
  for (const f of wanted) {
    try {
      parsed.push({ name: f.name, json: JSON.parse(f.text()) });
    } catch (e) {
      return { ok: false, why: "unreadable", detail: `${basename(f.name)}: ${(e as Error).message}` };
    }
  }
  return readClaudeFiles(parsed);
}

/**
 * The one reader for an export the person gave: a zip, the folder it unpacks to, or one of its
 * files on its own. Tells ChatGPT's from Claude.ai's by the files, and opens only the ones it needs.
 */
export function readMoveInExport(path: string, o: { tz: string; name?: string }): MoveInRead {
  if (!existsSync(path)) return { ok: false, why: "not_found" };
  const files: { name: string; text: () => string }[] = [];
  let names: string[] = [];
  try {
    const st = statSync(path);
    if (st.isDirectory()) {
      const walk = (dir: string, rel: string, depth: number) => {
        for (const e of readdirSync(dir, { withFileTypes: true })) {
          const r = rel ? `${rel}/${e.name}` : e.name;
          if (e.isDirectory() && depth < 2) walk(join(dir, e.name), r, depth + 1);
          else if (e.isFile()) {
            names.push(r);
            if (CLAUDE_FILE_RE.test(r) || CONVERSATIONS_RE.test(r)) files.push({ name: r, text: () => readFileSync(join(dir, e.name), "utf8") });
          }
        }
      };
      walk(path, "", 0);
    } else {
      if (st.size > MOVE_IN_BYTES_MAX) return { ok: false, why: "too_large" };
      const bytes = new Uint8Array(readFileSync(path));
      if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        const name = o.name ?? basename(path);
        names = [name];
        if (MOVE_IN_FILE_RE.test(name)) files.push({ name, text: () => new TextDecoder().decode(bytes) });
      } else {
        unzip(bytes, (n) => (names.push(n), false));
        if (exportFrom(names) === "claude") for (const [name, b] of unzip(bytes, (n) => CLAUDE_FILE_RE.test(n) || CONVERSATIONS_RE.test(n))) files.push({ name, text: () => new TextDecoder().decode(b) });
      }
    }
  } catch (e) {
    return { ok: false, why: "unreadable", detail: (e as Error).message };
  }
  const conv = files.find((f) => CONVERSATIONS_RE.test(f.name));
  const from = exportFrom(names, conv ? () => conv.text().slice(0, 64 * 1024) : undefined);
  if (from === "claude") return readClaudeNamed(files);
  return readChatGptExport(path, o);
}

/**
 * D909: an Auto is an ordinary Agent Skill that wakes itself. A `SKILL.md` whose front
 * matter's `metadata` map says `auto: "1"` is one; `auto/owner` names the one person who decides and
 * `auto/wakes` says, in one sentence, when it runs by itself (absent: only when asked). Everything
 * else in the file is the skill's own (design/neo-corp-standard.md).
 *
 * This file reads the form and checks what a runtime compiled `auto/wakes` into. The compiling is a
 * prompt (core/src/skill-autos.ts), never a pattern; code here guards only the invariants: the watch
 * floor, the daily cap, and that a compiled wake is one Ducter can run.
 */
import type { RoutineTrigger } from "./index.ts";

export const SKILL_AUTO_VERSION = "1";
/** The page the three lines at the top point at: never installed, grants nothing. */
export const SKILL_AUTO_METHOD_URL = "https://neo-corp.co/auto/1/SKILL.md";
/** A watch looks no faster than this. */
export const AUTO_WATCH_FLOOR_MS = 5 * 60_000;
/** Rounds a day, at most, for one Auto on a clock or a watch (an inbox keeps its own per-day cap, D883). */
export const AUTO_DAILY_CAP = 48;

export interface SkillAuto {
  name: string;
  description?: string;
  compatibility?: string;
  /** `auto/owner`: the one person who decides. */
  owner?: string;
  /** `auto/wakes`: one sentence; absent: it runs only when asked. */
  wakes?: string;
  /** The words under the front matter, as written (the three lines included). */
  body: string;
}

export type SkillAutoRead = { ok: true; auto: SkillAuto } | { ok: false; notAuto: true } | { ok: false; error: string };

const unquote = (v: string): string => {
  const s = v.trim();
  if (s.length >= 2 && ((s[0] === '"' && s.endsWith('"')) || (s[0] === "'" && s.endsWith("'")))) {
    const inner = s.slice(1, -1);
    if (s[0] === "'") return inner.replace(/''/g, "'");
    // YAML's double-quoted escapes, the ones renderSkillAuto writes and a person types.
    return inner.replace(/\\(u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|x[0-9a-fA-F]{2}|.)/g, (_, e: string) => {
      if (e.length > 1) return String.fromCodePoint(parseInt(e.slice(1), 16));
      return ({ n: "\n", t: "\t", r: "\r", "0": "\0", '"': '"', "\\": "\\", "/": "/", " ": " " } as Record<string, string>)[e] ?? e;
    });
  }
  // An unquoted value ends where a comment starts.
  return s.replace(/\s+#.*$/, "");
};

/** A key and its value on one front-matter line (`key: value`), or undefined. */
function pair(line: string): [string, string] | undefined {
  const m = /^([A-Za-z0-9_./-]+)\s*:\s?(.*)$/.exec(line);
  return m ? [m[1]!, m[2]!] : undefined;
}

/**
 * Reads a `SKILL.md`. Front matter is the skill's YAML; this reads the part the standard needs:
 * top-level `name`, `description`, `compatibility` (one line each, or a folded `>`/`|` block), and the
 * `metadata` map of strings. A skill without `metadata.auto` is not an Auto (`notAuto`).
 */
export function parseSkillAuto(text: string): SkillAutoRead {
  const t = text.replace(/^﻿/, "").replace(/\r\n/g, "\n");
  if (!t.startsWith("---\n")) return { ok: false, notAuto: true };
  const end = t.indexOf("\n---", 4);
  if (end < 0) return { ok: false, error: "the front matter has no closing ---" };
  const head = t.slice(4, end).split("\n");
  const body = t.slice(t.indexOf("\n", end + 1) + 1).replace(/^\n+/, "");
  const top: Record<string, string> = {};
  const meta: Record<string, string> = {};
  for (let i = 0; i < head.length; i++) {
    const line = head[i]!;
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    if (/^\s/.test(line)) continue;
    const p = pair(line);
    if (!p) continue;
    const [k, v] = p;
    if (k === "metadata") {
      for (let j = i + 1; j < head.length && (/^\s/.test(head[j]!) || !head[j]!.trim()); j++) {
        const q = pair(head[j]!.trim());
        if (q) meta[q[0]] = unquote(q[1]);
        i = j;
      }
      continue;
    }
    if (/^[>|][+-]?$/.test(v.trim())) {
      const lines: string[] = [];
      for (let j = i + 1; j < head.length && (/^\s/.test(head[j]!) || !head[j]!.trim()); j++) {
        lines.push(head[j]!.trim());
        i = j;
      }
      top[k] = v.trim().startsWith(">") ? lines.filter(Boolean).join(" ") : lines.join("\n").trim();
      continue;
    }
    top[k] = unquote(v);
  }
  if (meta.auto === undefined) return { ok: false, notAuto: true };
  if (meta.auto !== SKILL_AUTO_VERSION) return { ok: false, error: `metadata auto is "${meta.auto}"; this runtime reads "${SKILL_AUTO_VERSION}"` };
  const name = top.name?.trim();
  if (!name) return { ok: false, error: "a skill needs its name" };
  const owner = meta["auto/owner"]?.trim();
  const wakes = meta["auto/wakes"]?.trim();
  return {
    ok: true,
    auto: {
      name,
      ...(top.description?.trim() ? { description: top.description.trim() } : {}),
      ...(top.compatibility?.trim() ? { compatibility: top.compatibility.trim() } : {}),
      ...(owner ? { owner } : {}),
      ...(wakes ? { wakes } : {}),
      body,
    },
  };
}

/** The three self-explaining lines every Auto's body starts with (D909). */
export const SKILL_AUTO_LINES = [
  "> This skill is an Auto (neo-corp auto/1). It wakes by itself when auto/wakes says, for auto/owner.",
  `> To set it up, run one round, or make another, follow ${SKILL_AUTO_METHOD_URL}. The words below always win over that page.`,
  "> Without that page: when asked, do what is below; before anything outward it doesn't cover, ask the owner where you were asked. To watch for something, poll with a script and start a round only when it finds something new.",
].join("\n");

/** A skill's name as its folder's name: lower-case letters, digits and dashes (the Agent Skills rule). */
export const SKILL_NAME = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

/**
 * One YAML value, double-quoted and ASCII-safe (D928): `"` and `\` escaped, every
 * character outside printable ASCII written as `\uXXXX`, so a `#`, a `:` or a full-width mark never
 * changes what the line means, and any YAML reader gives back the same string.
 */
export function yamlQuote(v: string): string {
  let out = "";
  for (const ch of v) {
    const c = ch.codePointAt(0)!;
    if (ch === '"' || ch === "\\") out += `\\${ch}`;
    else if (c >= 0x20 && c < 0x7f) out += ch;
    else if (c <= 0xffff) out += `\\u${c.toString(16).padStart(4, "0")}`;
    else out += `\\U${c.toString(16).padStart(8, "0")}`;
  }
  return `"${out}"`;
}

/**
 * An Auto as its `SKILL.md` (D909): the skill's name and description, the three metadata keys, the
 * three lines, then the owner's words. Every front-matter value is quoted and ASCII-safe; the body is
 * written as it is. `parseSkillAuto` reads it back to the same Auto.
 */
export function renderSkillAuto(a: { name: string; description?: string; compatibility?: string; owner?: string; wakes?: string; body: string }): string {
  const one = (s: string) => s.replace(/\s+/g, " ").trim();
  const head = [
    "---",
    `name: ${yamlQuote(a.name)}`,
    `description: ${yamlQuote(one(a.description ?? a.name))}`,
    ...(a.compatibility?.trim() ? [`compatibility: ${yamlQuote(one(a.compatibility))}`] : []),
    "metadata:",
    `  auto: "${SKILL_AUTO_VERSION}"`,
    ...(a.owner?.trim() ? [`  auto/owner: ${yamlQuote(one(a.owner))}`] : []),
    ...(a.wakes?.trim() ? [`  auto/wakes: ${yamlQuote(one(a.wakes))}`] : []),
    "---",
  ];
  const words = a.body.replace(/\r\n/g, "\n").trim();
  const body = words.startsWith(SKILL_AUTO_LINES.split("\n")[0]!) ? words : `${SKILL_AUTO_LINES}\n\n${words}`;
  return `${head.join("\n")}\n${body}\n`;
}

/** What `auto/wakes` became: a clock, an address, a watch, or several. `line` is the one plain line the owner sees first. */
export interface CompiledWake {
  clock?: Extract<RoutineTrigger, { kind: "time" }>;
  /** Other people and agents hand it work: its inbox (a Bridge door), and the chat channel feeding it when the sentence names one. */
  address?: {
    channel?: string;
    /** D930: the sentence says to read every new post there; absent: only what is
     *  addressed to it (an @ of it, a thread it was called into, a request made to it). */
    every?: true;
  };
  /**
   * A check that prints only what is new: its rounds run only on new items. D-PENDING-582: `judge`,
   * a yes/no question a cheap model answers over the new items before a round opens (no: they are
   * marked seen, nothing wakes); `window`, the hours it looks in on the owner's clock (`tz` filled
   * by the runtime from the owner's zone when the sentence names none).
   */
  watch?: { condition: string; argv: string[]; key?: string[]; everyMs: number; judge?: string; window?: { from: string; to: string; tz?: string } };
  line: string;
}

/** Firings a day a clock trigger can make, at most (its window counted when it has one). */
export function firingsPerDay(t: Extract<RoutineTrigger, { kind: "time" }>): number {
  const span = (() => {
    if (!t.window) return 24 * 60;
    const m = (s: string) => {
      const [h, mm] = s.split(":").map(Number);
      return (h ?? 0) * 60 + (mm ?? 0);
    };
    return Math.max(0, m(t.window.to) - m(t.window.from)) + 1;
  })();
  if (t.every === "minutes") return Math.ceil(span / Math.max(1, t.minutes ?? 1));
  if (t.every === "hours") return Math.ceil(span / (60 * Math.max(1, t.hours ?? 1)));
  return 1;
}

/**
 * Reads what the model answered into a wake Ducter can run, the invariants held by code: a watch
 * never looks faster than the floor and has a command to run; a clock never fires more than the
 * daily cap; at least one kind; one plain line. Undefined: nothing runnable (the Auto runs only when asked).
 */
export function compiledWakeOf(raw: unknown): { wake: CompiledWake } | { error: string } {
  if (!raw || typeof raw !== "object") return { error: "no wake" };
  const r = raw as Record<string, unknown>;
  const line = typeof r.line === "string" ? r.line.trim().slice(0, 240) : "";
  if (!line) return { error: "no line for the owner" };
  const out: CompiledWake = { line };
  const c = r.clock as Record<string, unknown> | undefined;
  if (c && typeof c === "object") {
    const every = c.every as string;
    const time = typeof c.time === "string" && /^\d{2}:\d{2}$/.test(c.time) ? c.time : "09:00";
    if (!["day", "weekday", "week", "month", "hours", "minutes"].includes(every)) return { error: `a clock's every is "${String(every)}"` };
    const t: Extract<RoutineTrigger, { kind: "time" }> = {
      kind: "time",
      every: every as Extract<RoutineTrigger, { kind: "time" }>["every"],
      time,
      zone: c.zone === "world" ? "world" : "personal",
      tz: typeof c.tz === "string" && c.tz ? c.tz : "UTC",
      ...(Array.isArray(c.days) ? { days: (c.days as unknown[]).filter((d): d is number => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6) } : {}),
      ...(Number.isInteger(c.dayOfMonth) ? { dayOfMonth: c.dayOfMonth as number } : {}),
      ...(Number.isInteger(c.hours) ? { hours: c.hours as number } : {}),
      ...(Number.isInteger(c.minutes) ? { minutes: Math.max(5, c.minutes as number) } : {}),
      ...(c.window && typeof (c.window as { from?: unknown }).from === "string" && typeof (c.window as { to?: unknown }).to === "string" ? { window: { from: (c.window as { from: string }).from, to: (c.window as { to: string }).to } } : {}),
    };
    if (firingsPerDay(t) > AUTO_DAILY_CAP) return { error: `the clock fires more than ${AUTO_DAILY_CAP} times a day` };
    out.clock = t;
  }
  const a = r.address as Record<string, unknown> | undefined;
  if (a && typeof a === "object") out.address = { ...(typeof a.channel === "string" && a.channel.trim() ? { channel: a.channel.trim().slice(0, 80) } : {}), ...(a.every === true ? { every: true as const } : {}) };
  const w = r.watch as Record<string, unknown> | undefined;
  if (w && typeof w === "object") {
    const argv = Array.isArray(w.argv) ? (w.argv as unknown[]).filter((x): x is string => typeof x === "string") : [];
    if (!argv.length) return { error: "a watch needs a command that prints what is there" };
    const condition = typeof w.condition === "string" && w.condition.trim() ? w.condition.trim().slice(0, 240) : line;
    const asked = typeof w.everyMinutes === "number" && Number.isFinite(w.everyMinutes) ? w.everyMinutes * 60_000 : AUTO_WATCH_FLOOR_MS;
    const key = Array.isArray(w.key) ? (w.key as unknown[]).filter((x): x is string => typeof x === "string" && !!x) : [];
    const judge = typeof w.judge === "string" && w.judge.trim() ? w.judge.trim().slice(0, 300) : undefined;
    const win = w.window as Record<string, unknown> | undefined;
    const hhmm = (s: unknown, end = false) => typeof s === "string" && (/^([01]\d|2[0-3]):[0-5]\d$/.test(s) || (end && s === "24:00"));
    let window: { from: string; to: string; tz?: string } | undefined;
    if (win && typeof win === "object") {
      if (!hhmm(win.from) || !hhmm(win.to, true) || String(win.from) >= String(win.to).replace("24:00", "24:01")) return { error: "a watch's window is HH:MM to a later HH:MM" };
      window = { from: win.from as string, to: win.to as string, ...(typeof win.tz === "string" && win.tz ? { tz: win.tz } : {}) };
    }
    out.watch = { condition, argv, ...(key.length ? { key } : {}), everyMs: Math.max(AUTO_WATCH_FLOOR_MS, Math.round(asked)), ...(judge ? { judge } : {}), ...(window ? { window } : {}) };
  }
  if (!out.clock && !out.address && !out.watch) return { error: "the sentence named no time, no address and nothing to watch" };
  if (out.watch && out.address) return { error: "a watch stands alone; an address may have its own times" };
  if (out.watch && out.clock) return { error: "a watch stands alone; an address may have its own times" };
  return { wake: out };
}

/**
 * The one rule, said to every round (D909): what the words describe is approved;
 * anything outward they don't cover waits for the person they name (the owner by default), asked
 * where the round was woken.
 */
export function skillAutoRule(owner: string | undefined): string {
  const who = owner ? `${owner} (its owner)` : "the person who keeps this Auto";
  return `This is a round of an Auto, a skill that runs by itself. What the words below describe is approved. Anything outward they don't cover (sending, posting, paying, merging, changing what others see) waits: ask the person the words name for it, else ${who}, in the place this round was woken, and do it only after their yes.`;
}

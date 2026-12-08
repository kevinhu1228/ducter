// D-PENDING-WMSECTION (design/memory.md "Ducter's lines in Working Memory"): the one section of the
// person's Nowledge Mem Working Memory that Ducter writes, so their other AI tools (Claude Code, Codex
// with the Mem plugin) start the day knowing what Ducter is carrying. Opt-in (Settings `memToday`, off
// by default), written only while memory is on and Mem answers, with `nmem working-memory patch
// --heading '## Ducter' --content <body>` (nmem 0.10.131's help, VERIFIED): "Update a single WM
// section without affecting the rest". Never any other section, never `edit`.
//
// What goes: task titles only (no ids, no paths), in at most four lines: what needs the person, what
// is in progress, what finished in the last day. When: once each morning, after the needs-you set
// changes (debounced), when the switch is turned on, and again when Mem's own daily regeneration
// dropped the section (seen on the next read of Working Memory). Never when nothing changed; at most
// WRITES_PER_DAY automatic writes a day. Turning the switch off writes one closing line.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import type { OnHand, TruthItem } from "@ducter/protocol";
import type { NmemCall } from "./bridge-link.ts";
import { oneLine } from "./working-memory.ts";

export const WM_HEADING = "## Ducter";
/** A needs-you change waits this long before it is written (a burst of changes is one write). */
export const DEBOUNCE_MS = 10 * 60_000;
/** The morning write: the first look at or after this hour, in the person's zone. */
export const MORNING_HOUR = 7;
/** Automatic writes in one day (the morning's, needs-you changes', a lost section's); the switch's own aren't counted. */
export const WRITES_PER_DAY = 6;
const TICK_MS = 60 * 60_000;
const PER_LINE = 4;
const TITLE_MAX = 80;
const FINISHED_MS = 24 * 60 * 60_000;
const FILE = "wm-section.json";

/** What the section says, read from the board (titles only). */
export interface WmFacts {
  /** The partner's name, so another tool knows who "Ducter" is to the person. */
  name: string;
  needs: string[];
  running: string[];
  finished: string[];
}

export interface WmSectionState {
  /** The body's key (without its time line) last written, or undefined before the first write. */
  key?: string;
  /** The needs-you titles' key at the last write. */
  needsKey?: string;
  /** When it was last written (ISO). */
  at?: string;
  /** The day (YYYY-MM-DD) the morning write was done. */
  morning?: string;
  /** Automatic writes on `day`. */
  day?: string;
  count?: number;
  /** The Working Memory date a lost section was written again for (once per date). */
  rewrote?: string;
}

/** A title as one plain line: no markdown, no newlines, no absolute paths, clipped; quoted. */
export function titleOf(s: string): string {
  const t = oneLine(String(s).replace(/(?:~|\/(?:Users|home|private|tmp|var|opt|Volumes))\/\S+/g, "").replace(/[A-Za-z]:\\\S+/g, ""), TITLE_MAX);
  return t ? `"${t.replace(/"/g, "'")}"` : "";
}

function listLine(label: string, items: string[]): string | undefined {
  const t = [...new Set(items.map(titleOf).filter(Boolean))];
  if (!t.length) return undefined;
  const shown = t.slice(0, PER_LINE).join(", ");
  return `- ${label} (${t.length}): ${shown}${t.length > PER_LINE ? `, and ${t.length - PER_LINE} more` : ""}`;
}

/**
 * The facts from the board's one computed state (D661): this partner's tasks only (a second partner's
 * may live in another Space, D309), by title. A needs-you row without a task (the partner's own
 * question, a paused routine) is named by its routine's title, else said as a question in the
 * conversation, never by its words.
 */
export function wmFacts(o: Pick<OnHand, "tasks" | "truth" | "keeps">, partner: { name: string; /** Whether a row's persona is this partner's (core's isOf). */ mine: (persona: string | undefined) => boolean }, now: number): WmFacts {
  const card = new Map(o.tasks.map((c) => [c.taskId, c]));
  const mine = (it: TruthItem) => partner.mine(it.taskId ? card.get(it.taskId)?.persona ?? it.persona : it.persona);
  const title = (it: TruthItem): string | undefined => {
    if (it.taskId) return card.get(it.taskId)?.title;
    const k = it.keepId ? o.keeps?.find((x) => x.id === it.keepId) : undefined;
    return k?.title ?? "a question in the conversation with Ducter";
  };
  const t = o.truth;
  const pick = (xs: TruthItem[] | undefined, keep: (it: TruthItem) => boolean = () => true) => (xs ?? []).filter((it) => mine(it) && keep(it)).map(title).filter((x): x is string => !!x);
  const recent = (it: TruthItem) => !!it.taskId && (it.since ? now - Date.parse(it.since) <= FINISHED_MS : !!it.doneToday);
  return {
    name: partner.name,
    needs: pick(t?.needsYou),
    running: pick([...(t?.working ?? []), ...(t?.waiting ?? [])], (it) => !!it.taskId),
    finished: pick(t?.done, recent),
  };
}

/** The section's lines (without the time line) and their key; the key moves only when what they say does. */
export function sectionLines(f: WmFacts): { lines: string[]; key: string; needsKey: string } {
  const lines = [listLine("Needs the person", f.needs), listLine("In progress", f.running), listLine("Finished in the last day", f.finished)].filter((x): x is string => !!x);
  if (!lines.length) lines.push("- Nothing in progress and nothing waiting on the person.");
  const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
  return { lines, key: hash(lines), needsKey: hash([...new Set(f.needs.map(titleOf))].sort()) };
}

/** The whole body: one time line saying who writes it, then the lines. Agent-facing, English. */
export function sectionBody(f: WmFacts, when: string): string {
  const who = oneLine(f.name, 40);
  const head = `Written by Ducter${who && who !== "Ducter" ? ` (the person's AI partner, ${who})` : " (the person's AI partner)"} at ${when}: the tasks it is carrying, by title only. Ask the person, or Ducter, for more.`;
  return [head, ...sectionLines(f).lines].join("\n");
}

/** The closing body, written once when the person turns the switch off. */
export function closingBody(when: string): string {
  return `Ducter stopped updating this section at ${when}; what was here is out of date.`;
}

/** Whether Working Memory's Markdown still holds Ducter's section (a heading line of its own). */
export function hasSection(content: string): boolean {
  return content.split("\n").some((l) => l.trim() === WM_HEADING);
}

/** Whether `working-memory patch --help` offers what the write uses. */
export function patchSupported(help: string): boolean {
  return /--heading\b/.test(help) && /--content\b/.test(help);
}

const localParts = (ms: number, zone: string) => {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return { day: `${g("year")}-${g("month")}-${g("day")}`, hour: Number(g("hour")), hm: `${g("hour")}:${g("minute")}` };
};

export interface WmSection {
  /** Something on the board moved: a needs-you change is written after the debounce. */
  poke(): void;
  /** Working Memory was read (its Markdown and date): a section Mem's regeneration dropped is written again. */
  sawWorkingMemory(content: string | undefined, date: string | undefined): void;
  /** The switch, memory or Mem's state may have moved: on → write now; off → one closing line. */
  settingsMoved(): void;
  /** "old_nmem" when the installed nmem has no `working-memory patch` (help read); else undefined. */
  cant(): "old_nmem" | undefined;
  /** When it was last written (ISO), while it is on. */
  at(): string | undefined;
  /** One look now (tests, and the hourly tick). */
  tick(): Promise<void>;
  stop(): void;
}

export function createWmSection(opts: {
  dataDir: string;
  run: NmemCall;
  /** Memory on, Mem answers, not a test without a fake nmem. */
  memOn: () => boolean;
  /** The person's switch (Settings `memToday`). */
  switchOn: () => boolean;
  facts: () => WmFacts;
  space?: () => string | undefined;
  now: () => number;
  zone: () => string;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (h: unknown) => void;
  /** Settings' view moved (the switch's line). */
  changed?: () => void;
}): WmSection {
  const path = join(opts.dataDir, FILE);
  let st: WmSectionState = {};
  try {
    if (existsSync(path)) st = JSON.parse(readFileSync(path, "utf8")) as WmSectionState;
  } catch {
    st = {};
  }
  const save = () => {
    try {
      writeFileSync(`${path}.tmp`, JSON.stringify(st) + "\n", { mode: 0o600 });
      renameSync(`${path}.tmp`, path);
    } catch {
      // The data folder is gone (the home is stopping): the next write tries again.
    }
  };
  let support: boolean | undefined;
  let probing: Promise<boolean> | undefined;
  let busy: Promise<void> | undefined;
  let debounce: unknown;
  let tickT: unknown;
  let wasSwitch = opts.switchOn();
  let wasMem = false;
  let stopped = false;

  const supported = (): Promise<boolean> => {
    if (support !== undefined) return Promise.resolve(support);
    probing ??= (async () => {
      const h = await opts.run(["working-memory", "patch", "--help"]).catch(() => undefined);
      // nmem away: not known yet (asked again next time), never said as "too old".
      if (!h) return false;
      support = h.code === 0 && patchSupported(`${h.out}\n${h.err}`);
      opts.changed?.();
      return support;
    })().finally(() => (probing = undefined));
    return probing;
  };
  const whenNow = () => {
    const z = opts.zone();
    const p = localParts(opts.now(), z);
    return `${p.day} ${p.hm} (${z})`;
  };
  const patch = async (body: string): Promise<boolean> => {
    const space = opts.space?.();
    const r = await opts.run(["working-memory", "patch", "--heading", WM_HEADING, "--content", body, ...(space ? ["--space", space] : [])]).catch(() => undefined);
    return !!r && r.code === 0;
  };
  const counted = (day: string) => (st.day === day ? st.count ?? 0 : 0);

  /** One write if it should: why decides whether an unchanged body still goes (a lost section, the switch). */
  const write = (why: "change" | "resume" | "morning" | "lost" | "on"): Promise<void> => {
    if (busy) return busy;
    busy = (async () => {
      if (stopped || !opts.switchOn() || !opts.memOn()) return;
      if (!(await supported())) return;
      const f = opts.facts();
      const { key, needsKey } = sectionLines(f);
      const day = localParts(opts.now(), opts.zone()).day;
      const auto = why !== "on";
      if (why === "change" && needsKey === st.needsKey) return;
      if (why !== "lost" && why !== "on" && key === st.key) {
        if (why === "morning") (st.morning = day), save();
        return;
      }
      if (auto && why !== "morning" && counted(day) >= WRITES_PER_DAY) return;
      if (!(await patch(sectionBody(f, whenNow())))) return; // Mem away: the next trigger tries again.
      // Any write from the morning hour on is that day's morning write (the day already starts fresh).
      const morning = why === "morning" || localParts(opts.now(), opts.zone()).hour >= MORNING_HOUR;
      st = { ...st, key, needsKey, at: new Date(opts.now()).toISOString(), ...(morning ? { morning: day } : {}), ...(auto ? { day, count: counted(day) + 1 } : {}) };
      save();
      opts.changed?.();
    })().finally(() => (busy = undefined));
    return busy;
  };

  const tick = async () => {
    if (stopped || !opts.switchOn() || !opts.memOn()) return;
    const p = localParts(opts.now(), opts.zone());
    if (p.hour >= MORNING_HOUR && st.morning !== p.day) await write("morning");
  };
  const arm = () => {
    if (stopped) return;
    tickT = opts.setTimeout(() => {
      void tick().finally(arm);
    }, TICK_MS);
  };
  arm();

  return {
    poke() {
      if (stopped || debounce !== undefined || !opts.switchOn() || !opts.memOn()) return;
      debounce = opts.setTimeout(() => {
        debounce = undefined;
        void write("change");
      }, DEBOUNCE_MS);
    },
    sawWorkingMemory(content, date) {
      if (!opts.switchOn() || !opts.memOn() || !st.key || typeof content !== "string" || !date) return;
      if (hasSection(content) || st.rewrote === date) return;
      st.rewrote = date;
      save();
      // Forced: its lines may be the same as before, but Mem no longer holds them.
      void write("lost");
    },
    settingsMoved() {
      const sw = opts.switchOn();
      const mem = opts.memOn();
      // Mem answers (a start, a reconnect, memory turned on): learn what the installed nmem can do, once.
      if (mem && support === undefined) void supported();
      if (sw !== wasSwitch) {
        wasSwitch = sw;
        if (sw && mem) {
          // The person turned it on: written now, even when the lines are the same as before.
          st = { ...st, key: undefined, needsKey: undefined };
          void write("on");
        } else if (!sw && mem && st.at) {
          // The person turned it off: one closing line, so no tool reads stale work as current.
          void (async () => {
            if (await supported()) await patch(closingBody(whenNow()));
            st = {};
            save();
            opts.changed?.();
          })();
        }
      } else if (sw && mem && !wasMem) {
        // Mem answers again with the switch on: written only if the lines moved meanwhile.
        void write("resume");
      }
      wasMem = mem;
    },
    cant: () => (support === false ? "old_nmem" : undefined),
    at: () => (opts.switchOn() ? st.at : undefined),
    tick,
    stop() {
      stopped = true;
      if (debounce !== undefined) opts.clearTimeout(debounce);
      if (tickT !== undefined) opts.clearTimeout(tickT);
    },
  };
}

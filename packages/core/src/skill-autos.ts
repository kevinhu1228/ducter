/**
 * D909: Autos written as skills, run by this home (design/auto.md §0).
 *
 * Where skills live (the person's own skills folders, as the home's agents list them, and the
 * home's `autos/` folder), a `SKILL.md` whose `metadata.auto` is "1" is an Auto. Its `auto/wakes`
 * sentence is turned by a prompt (the cheapest model; never a pattern) into a clock, an address or a
 * watch. Code guards only the invariants:
 *   - the owner sees one plain line of what was set up, behind a Go, before anything runs;
 *   - the compiled wake is cached by the file's version: an unchanged file is never compiled again;
 *   - a watch looks no faster than every 5 minutes, and only new items start a round;
 *   - a clock or a watch runs at most AUTO_DAILY_CAP rounds a day (an inbox keeps its own cap);
 *   - every round hears the one rule: anything outward its words don't cover waits for the person
 *     they name, asked where it woke.
 * A skill without `auto/wakes` is left as a skill: it runs when asked. Nothing here decides which
 * Auto takes a message at a shared door: today's routing stays (the decision model waits for the
 * routing research).
 */
import { createHash } from "node:crypto";
import { AUTO_DAILY_CAP, compiledWakeOf, parseSkillAuto, skillAutoRule, type CompiledWake, type KeepChange, type KeepMakeInput, type LangTag, type SkillAuto } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";

/** One Auto found, as the home keeps it between looks. */
export interface SkillAutoState {
  path: string;
  name: string;
  /** The file's version: a hash of its text. */
  version: string;
  owner?: string;
  /** What `auto/wakes` became for this version (the cache). */
  wake?: CompiledWake;
  /** Why this version didn't compile, in the model's or the guard's words. */
  error?: string;
  /** The card that asks the owner to start it (or to take a changed wake), open. */
  asked?: string;
  /** The version the owner said Not now to: never asked again for it. */
  declined?: string;
  /** The Auto running it, and the version it runs. */
  keepId?: string;
  runs?: string;
}

export interface SkillAutosDeps {
  log: LogStore;
  now: () => number;
  lang: () => LangTag;
  /** The person's time zone, for a clock said in their time. */
  tz: () => string;
  /** The `SKILL.md` files where skills live on this home. */
  list: () => Promise<string[]>;
  read: (path: string) => string | undefined;
  /** The prompt: one JSON object for one sentence (see WAKE_PROMPT). Undefined: no model now. */
  compile?: (prompt: string) => Promise<string | undefined>;
  make: (input: KeepMakeInput) => Promise<{ ok: true; keep: { keepId: string } } | { ok: false; error: string }>;
  change: (keepId: string, c: KeepChange) => Promise<unknown>;
  /** Stops an Auto for good (a changed wake replaces it). */
  end: (keepId: string) => Promise<unknown>;
  /** Whether an Auto is still there and not ended. */
  alive: (keepId: string) => boolean;
  /** The routine a clock or watch Auto runs on. */
  routineOf: (keepId: string) => string | undefined;
  store: { load(): unknown; save(data: unknown): void };
  onChange?: () => void;
}

export interface SkillAutos {
  /** One look where skills live: new and changed Autos compiled and asked about. */
  scan(): Promise<void>;
  list(): SkillAutoState[];
  /** The daily cap for a routine an Auto runs on (routines.ts skips a round past it). */
  capFor(routineId: string): number | undefined;
  stop(): void;
}

const W = {
  zh: {
    ask: "「{name}」是一个会自己跑的技能：{line}。要开始吗？",
    change: "「{name}」改了什么时候跑：{line}。按新的来吗？",
    go: "开始",
    changeGo: "按新的来",
    hold: "先不",
    owner: "归 {owner}。",
    every: "它会读 {channel} 里的每条新帖，不只是 @ 它的。",
    everyHere: "它会读那里的每条新帖，不只是 @ 它的。",
  },
  en: {
    ask: "“{name}” is a skill that runs by itself: {line}. Start it?",
    change: "“{name}” changed when it runs: {line}. Go by the new one?",
    go: "Start",
    changeGo: "Go by the new one",
    hold: "Not now",
    owner: "{owner} decides.",
    every: "It reads every new post in {channel}, not only the ones addressed to it.",
    everyHere: "It reads every new post there, not only the ones addressed to it.",
  },
};
const words = (l: LangTag) => (l.startsWith("zh") ? W.zh : W.en);
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/** The prompt that turns one sentence into a wake. The model answers one JSON object; code checks it (compiledWakeOf). */
export function wakePrompt(a: SkillAuto, tz: string, lang: LangTag): string {
  return [
    "An Auto is a skill that runs by itself. Turn the sentence that says when it runs into what a runtime sets up.",
    "",
    `The skill: ${a.name}${a.description ? `: ${a.description}` : ""}`,
    `When it runs (auto/wakes): ${a.wakes}`,
    `The owner's time zone: ${tz}`,
    "",
    "Answer with one JSON object and nothing else, with any of:",
    '- "clock": times, {"every": "day"|"weekday"|"week"|"month"|"hours"|"minutes", "time": "HH:MM", "days": [0-6, Sunday is 0] for a week, "dayOfMonth", "hours", "minutes", "window": {"from": "HH:MM", "to": "HH:MM"}, "tz": the zone};',
    '- "address": when people or agents hand it work or post somewhere it reads (a chat channel, a group, its inbox): {"channel": the channel as written, e.g. "#claim", or omit; "every": true only when the sentence says to read every new post there (not only the ones that mention it, reply in its thread or ask it), else omit}. By default an Auto wakes only on what is addressed to it;',
    '- "watch": when something happens that a command can see: {"condition": what is watched, in words; "argv": one read-only command, as an array, that prints the current items as JSON (e.g. ["gh","pr","list","--repo","owner/repo","--search","review-requested:@me","--json","number,headRefOid,url"]; only reading commands); "key": the fields that make an item new (e.g. ["number","headRefOid"]); "everyMinutes": how often to look, 5 or more}.',
    'A watch stands alone; an address may also have a clock. Always add "line": one plain sentence for the owner, in ' + (lang.startsWith("zh") ? "Chinese" : "English") + ', saying when it will run and how often it looks, with no jargon.',
  ].join("\n");
}

/** The words a round is given: the one rule, the owner, then the skill's own words. */
export function skillAutoBrief(a: SkillAuto, path: string): string {
  return `${skillAutoRule(a.owner)}\n\nThe skill is ${a.name}, in ${path}. Its words:\n\n${a.body.trim()}`;
}

const lastJson = (text: string): unknown => {
  const m = text.match(/\{[\s\S]*\}/g);
  if (!m) return undefined;
  for (let i = m.length - 1; i >= 0; i--) {
    try {
      return JSON.parse(m[i]!);
    } catch {
      /* try the one before */
    }
  }
  return undefined;
};

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);

export function createSkillAutos(d: SkillAutosDeps): SkillAutos {
  const byPath = new Map<string, SkillAutoState>();
  try {
    const saved = d.store.load() as { v?: number; autos?: SkillAutoState[] } | undefined;
    if (saved?.v === 1) for (const s of saved.autos ?? []) if (s?.path && s.version) byPath.set(s.path, s);
  } catch {
    /* an unreadable store is an empty one: the next look compiles again */
  }
  const save = () => {
    try {
      d.store.save({ v: 1, autos: [...byPath.values()] });
    } catch {
      /* kept in memory */
    }
  };
  let scanning: Promise<void> | undefined;

  function ask(s: SkillAutoState, kind: "ask" | "change") {
    const x = words(d.lang());
    const decisionId = `dec_auto_${createHash("sha256").update(`${s.path}:${s.version}:${d.now()}`).digest("hex").slice(0, 12)}`;
    // D-PENDING-ADDRESSED: watching more than what is addressed to it is said before it starts, by code
    // (the model's line may or may not say it).
    const a = s.wake!.address;
    const every = a?.every ? (a.channel ? fill(x.every, { channel: a.channel }) : x.everyHere) : "";
    const question = [fill(kind === "ask" ? x.ask : x.change, { name: s.name, line: s.wake!.line.replace(/[。.]$/, "") }), every, s.owner ? fill(x.owner, { owner: s.owner }) : ""].filter(Boolean).join(" ");
    d.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId, question, goLabel: kind === "ask" ? x.go : x.changeGo, holdLabel: x.hold, defaultOption: "hold", reversible: true } } as never);
    s.asked = decisionId;
  }

  async function start(s: SkillAutoState) {
    const text = d.read(s.path);
    const r = text === undefined ? undefined : parseSkillAuto(text);
    if (!r?.ok || !s.wake) return;
    const a = r.auto;
    const w = s.wake;
    const wake: KeepMakeInput["wake"] = w.watch
      ? { watch: { kind: "condition", condition: w.watch.condition, everyMs: w.watch.everyMs, watch: { argv: w.watch.argv, ...(w.watch.key ? { key: w.watch.key } : {}) } } }
      : w.address
        ? { address: true, ...(w.clock ? { at: w.clock } : {}) }
        : { at: w.clock! };
    const inbox = w.address ? slug(a.name) : undefined;
    const made = await d.make({ title: a.name, said: a.body.trim(), brief: skillAutoBrief(a, s.path), wake, whenWords: w.line, ...(inbox ? { inbox } : {}), ...(w.address?.channel ? { channel: w.address.channel } : {}), ...(w.address?.every ? { everyPost: true } : {}) });
    if (!made.ok) {
      s.error = made.error;
      return;
    }
    s.keepId = made.keep.keepId;
    s.runs = s.version;
    s.error = undefined;
  }

  const unsub = d.log.subscribe((e) => {
    if (e.kind !== "decision_resolved") return;
    const r = e.body as { decisionId: string; option: string; by?: string };
    const s = [...byPath.values()].find((x) => x.asked === r.decisionId);
    if (!s) return;
    s.asked = undefined;
    if (r.option === "go" && r.by === "user") {
      void (async () => {
        const old = s.keepId;
        if (old && d.alive(old)) await d.end(old).catch(() => undefined);
        s.keepId = undefined;
        await start(s);
        save();
        d.onChange?.();
      })();
      return;
    }
    if (r.by !== "ended") s.declined = s.version;
    save();
  });

  async function look() {
    const paths = await d.list().catch(() => [] as string[]);
    let changed = false;
    for (const path of paths) {
      const text = d.read(path);
      if (text === undefined) continue;
      const r = parseSkillAuto(text);
      if (!r.ok && "notAuto" in r) continue;
      const version = createHash("sha256").update(text).digest("hex").slice(0, 16);
      const had = byPath.get(path);
      if (had && had.version === version) continue; // cached by version: never compiled twice
      changed = true;
      const s: SkillAutoState = { path, name: r.ok ? r.auto.name : (had?.name ?? path), version, ...(r.ok && r.auto.owner ? { owner: r.auto.owner } : {}), ...(had?.keepId ? { keepId: had.keepId, runs: had.runs } : {}) };
      byPath.set(path, s);
      if (!r.ok) {
        s.error = r.error;
        continue;
      }
      // A skill that names no wake is a skill: it runs when asked.
      if (!r.auto.wakes) continue;
      if (!d.compile) {
        s.error = "no model to read when it runs";
        continue;
      }
      const prompt = wakePrompt(r.auto, d.tz(), d.lang());
      let got: { wake: CompiledWake } | { error: string } = { error: "no answer" };
      for (let t = 0; t < 2 && "error" in got; t++) {
        const answer: string | undefined = await d.compile(t ? `${prompt}\n\nYour previous answer could not be used (${got.error}). Answer with exactly one JSON object.` : prompt).catch(() => undefined);
        got = answer === undefined ? { error: "no answer" } : compiledWakeOf(lastJson(answer));
      }
      if ("error" in got) {
        s.error = got.error;
        continue;
      }
      s.wake = got.wake;
      const bound = s.keepId && d.alive(s.keepId);
      // Only the words changed: the running Auto takes them, and nothing is asked.
      if (bound && had?.wake && JSON.stringify(had.wake) === JSON.stringify(s.wake)) {
        await d.change(s.keepId!, { said: r.auto.body.trim() }).catch(() => undefined);
        s.runs = version;
        continue;
      }
      ask(s, bound ? "change" : "ask");
    }
    if (changed) {
      save();
      d.onChange?.();
    }
  }

  return {
    scan() {
      // One look at a time: a second call while one runs waits for it.
      scanning ??= look().finally(() => (scanning = undefined));
      return scanning;
    },
    list: () => [...byPath.values()],
    capFor(routineId) {
      for (const s of byPath.values()) if (s.keepId && d.routineOf(s.keepId) === routineId) return AUTO_DAILY_CAP;
      return undefined;
    },
    stop: () => unsub(),
  };
}

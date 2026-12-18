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
 *
 * D928: a changed version of a running Auto is judged against the last version this
 * home took in (imported, or seen in its folder), the way D919 compares a repository file: a model
 * says whether the new words let it do more (wakes more, a limit loosened, a new outward step); a
 * changed owner always does. What does no more applies quietly; what does more is one ask that only
 * the person's own Go applies. When the last version was held by a Not now, what does no more than it
 * but more than what runs keeps what runs, asking nothing. `ducter auto import` writes a file into
 * the home's `autos/<name>/SKILL.md` and runs the same look on it at once; `ducter auto export`
 * renders an Auto as its file.
 */
import { createHash } from "node:crypto";
import { join } from "node:path";
import { AUTO_DAILY_CAP, KEEP_SAID_MAX, SKILL_NAME, compiledWakeOf, parseSkillAuto, renderSkillAuto, skillAutoRule, type AutoImportRow, type AutoSkillFile, type CompiledWake, type KeepChange, type KeepMakeInput, type LangTag, type SkillAuto } from "@ducter/protocol";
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
  /** D928: the last version taken in (the baseline a new one is judged against, D919). */
  text?: string;
  /** The text of the version that runs, and its `auto/wakes` sentence. */
  runsText?: string;
  runsWakes?: string;
}

/** An Auto made by talking, as `ducter auto export` writes it. */
export interface SkillExportable {
  keepId: string;
  title: string;
  /** Its name in Bridge, when it has an inbox: kept as the skill's name so nothing that mails it breaks. */
  inbox?: string;
  said: string;
  owner?: string;
  /** When it runs, in one sentence. */
  wakes?: string;
  /** Bound to a repository file (D829): rendered, never taken over by the reader. */
  bound?: boolean;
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
  /** The prompt that judges whether a new version does more (widenPrompt); default: compile. */
  judge?: (prompt: string) => Promise<string | undefined>;
  make: (input: KeepMakeInput) => Promise<{ ok: true; keep: { keepId: string } } | { ok: false; error: string }>;
  /** D989 (#579): changes a running Auto's words (its Keep's, clipped) and, when a file's edit
   *  passed them, its routine's whole brief (opt.brief); ok false: the words guard refused it. */
  change: (keepId: string, c: KeepChange, brief?: string) => Promise<{ ok: boolean; error?: string }>;
  /** Stops an Auto for good (a changed wake replaces it). */
  end: (keepId: string) => Promise<unknown>;
  /** Whether an Auto is still there and not ended. */
  alive: (keepId: string) => boolean;
  /** The routine a clock or watch Auto runs on. */
  routineOf: (keepId: string) => string | undefined;
  store: { load(): unknown; save(data: unknown): void };
  onChange?: () => void;
  /** The home's own `autos/` folder, where an imported file goes. */
  autosDir?: string;
  /** Writes an imported file (its folder made; a link where the folder should be replaced by a folder). */
  write?: (path: string, text: string) => void;
  /** The running Auto whose inbox has this name, when there is one (a Start takes it over). */
  byInbox?: (name: string) => { keepId: string; title: string } | undefined;
  /** D1025: the runtime settings of the Auto a Start takes over go to the one it makes (computer, agent, pushes, accounts). */
  carryRuntime?: (fromKeepId: string, toKeepId: string) => void;
  /** The person's words a running Auto has now (a change made in Ducter shows in its export). */
  saidOf?: (keepId: string) => string | undefined;
  /** D1011: who this runtime runs for (the GitHub login); unknown when it can't be read. */
  me?: () => Promise<string | undefined>;
  /** Every running Auto made by talking, for export. */
  exportable?: () => Promise<SkillExportable[]>;
}

export interface SkillAutos {
  /** One look where skills live: new and changed Autos compiled and asked about. */
  scan(): Promise<void>;
  list(): SkillAutoState[];
  /** The daily cap for a routine an Auto runs on (routines.ts skips a round past it). */
  capFor(routineId: string): number | undefined;
  /** `ducter auto import`: each file taken in as the home's `autos/<name>/SKILL.md` (plan: nothing changes). */
  importFiles(files: { path: string; text: string }[], plan?: boolean): Promise<AutoImportRow[]>;
  /** `ducter auto export`: Autos as their `SKILL.md`, named (a name, a title, an inbox or an id) or all. */
  exportFiles(names?: string[]): Promise<{ files: AutoSkillFile[]; missing: string[] }>;
  stop(): void;
}

const W = {
  zh: {
    ask: "「{name}」是一个会自己跑的技能：{line}。要开始吗？",
    change: "「{name}」改了什么时候跑：{line}。按新的来吗？",
    widen: "「{name}」的文件改了，有的地方会让它做得更多：{what}。照文件改吗？",
    go: "开始",
    changeGo: "按新的来",
    widenGo: "照文件改",
    hold: "先不",
    widenHold: "先不改",
    owner: "归 {owner}。",
    takes: "它会接替正在跑的「{title}」。",
    sep: "；",
    who: "归谁：{from} → {to}",
    unchecked: "要做的事改了，没能判断改了什么",
    every: "它会读 {channel} 里的每条新帖，不只是 @ 它的。",
    everyHere: "它会读那里的每条新帖，不只是 @ 它的。",
  },
  en: {
    ask: "“{name}” is a skill that runs by itself: {line}. Start it?",
    change: "“{name}” changed when it runs: {line}. Go by the new one?",
    widen: "The file of “{name}” changed, and some of it lets it do more: {what}. Apply the file?",
    go: "Start",
    changeGo: "Go by the new one",
    widenGo: "Apply the file",
    hold: "Not now",
    widenHold: "Not now",
    owner: "{owner} decides.",
    takes: "It takes over the running “{title}”.",
    sep: "; ",
    who: "who decides: {from} → {to}",
    unchecked: "its words changed, and what changed couldn't be checked",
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
    '- "watch": when something happens that a command can see: {"condition": what is watched, in words; "argv": one read-only command, as an array, that prints the current items as JSON (e.g. ["gh","pr","list","--repo","owner/repo","--search","review-requested:@me","--json","number,headRefOid,url"]; only reading commands); "key": the fields that make an item new (e.g. ["number","headRefOid"]); "everyMinutes": how often to look, 5 or more; "judge": only when the sentence says to wake for some new items and not others, the yes/no question that tells them apart, asked over the new items alone (e.g. "Does any of these comments ask for a code change, a test or a reply, rather than only thanking or approving?"), else omit; "window": only when the sentence names the hours to look in, {"from": "HH:MM", "to": "HH:MM"} on the owner\'s clock, else omit}.',
    'A watch stands alone (its hours go in its own window, never a clock); an address may also have a clock. Always add "line": one plain sentence for the owner, in ' + (lang.startsWith("zh") ? "Chinese" : "English") + ', saying when it will run and how often it looks, with no jargon.',
  ].join("\n");
}

/** The first line of the widening prompt: a fake model in a test knows it by this. */
export const WIDEN_PROMPT_HEAD = "An Auto is a skill that runs by itself. Its file changed. Say whether the new version lets it do more than the old one.";

/**
 * The prompt that judges a new version against the last one (model judges, code guards): one JSON
 * object listing what lets it do more, in the person's language; an empty list when it does no more.
 */
export function widenPrompt(before: string, after: string, lang: LangTag): string {
  return [
    WIDEN_PROMPT_HEAD,
    "",
    "It does more when: it wakes more often or on more things (auto/wakes); a limit is loosened or removed (a cap raised, a \"never\" removed or weakened, a step that waited for someone's yes no longer waits); or it takes a new outward step (sending, posting, paying, merging, deleting, granting access, changing what others see), or an old one in more cases or places.",
    "It does not do more when it only rewords, reorders, fixes a typo, adds a limit, drops a step, or wakes less often.",
    "",
    "The old version:",
    "<<<",
    before.trim(),
    ">>>",
    "",
    "The new version:",
    "<<<",
    after.trim(),
    ">>>",
    "",
    `Answer with one JSON object and nothing else: {"widens": [{"part": "wakes" | "limits" | "outward", "what": "a few plain words in ${lang.startsWith("zh") ? "Chinese" : "English"} naming what it may now do"}]}, with an empty list when it does no more.`,
  ].join("\n");
}

/** What the model answered, read: the parts that do more, in words; undefined when it isn't that object. */
export function widensOf(raw: unknown): string[] | undefined {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { widens?: unknown }).widens)) return undefined;
  const out: string[] = [];
  for (const x of (raw as { widens: unknown[] }).widens) {
    if (!x || typeof x !== "object") return undefined;
    const part = (x as { part?: unknown }).part;
    const what = (x as { what?: unknown }).what;
    if (part !== "wakes" && part !== "limits" && part !== "outward") return undefined;
    out.push(typeof what === "string" && what.trim() ? what.trim().slice(0, 120) : part);
  }
  return out;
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
const hashOf = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 16);
/** Two versions that differ only in line endings, trailing spaces or blank lines read the same. */
/** A file's front matter, both `---` lines included, as written (the words follow it). */
const frontOf = (text: string) => {
  const t = text.replace(/\r\n/g, "\n");
  const end = t.indexOf("\n---", 4);
  const nl = end < 0 ? -1 : t.indexOf("\n", end + 1);
  return end < 0 ? "" : nl < 0 ? `${t}\n` : t.slice(0, nl + 1);
};
const norm = (text: string) => text.replace(/\r\n/g, "\n").split("\n").map((l) => l.trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim();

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
  /** Judgements already made, by the two versions' hashes: a plan and the import after it ask once. */
  const judged = new Map<string, string[]>();
  /** What an open ask applies on the Go: the whole new version (its words, and its wake when that changed). */
  const bound = (s: SkillAutoState) => !!s.keepId && d.alive(s.keepId);

  function ask(s: SkillAutoState, kind: "ask" | "change" | "widen", extra: { what?: string[]; takes?: string } = {}) {
    const x = words(d.lang());
    const decisionId = `dec_auto_${createHash("sha256").update(`${s.path}:${s.version}:${d.now()}`).digest("hex").slice(0, 12)}`;
    const line = s.wake?.line.replace(/[。.]$/, "") ?? "";
    const head = kind === "ask" ? fill(x.ask, { name: s.name, line }) : kind === "change" ? fill(x.change, { name: s.name, line }) : fill(x.widen, { name: s.name, what: (extra.what ?? []).join(x.sep) });
    // D930: watching more than what is addressed to it is said before it starts, by code
    // (the model's line may or may not say it).
    const a = s.wake?.address;
    const every = a?.every ? (a.channel ? fill(x.every, { channel: a.channel }) : x.everyHere) : "";
    const question = [head, every, extra.takes ? fill(x.takes, { title: extra.takes }) : "", s.owner ? fill(x.owner, { owner: s.owner }) : ""].filter(Boolean).join(" ");
    const goLabel = kind === "ask" ? x.go : kind === "change" ? x.changeGo : x.widenGo;
    d.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId, question, goLabel, holdLabel: kind === "widen" ? x.widenHold : x.hold, defaultOption: "hold", reversible: true } } as never);
    s.asked = decisionId;
  }

  async function start(s: SkillAutoState, text: string) {
    const r = parseSkillAuto(text);
    if (!r.ok || !s.wake) return;
    const a = r.auto;
    const w = s.wake;
    // D954: a watch's judge and hours go with it; its hours are the owner's when the sentence named no zone.
    const ww = w.watch;
    const wake: KeepMakeInput["wake"] = ww
      ? { watch: { kind: "condition", condition: ww.condition, everyMs: ww.everyMs, watch: { argv: ww.argv, ...(ww.key ? { key: ww.key } : {}) }, ...(ww.judge ? { judge: ww.judge } : {}), ...(ww.window ? { window: { from: ww.window.from, to: ww.window.to, tz: ww.window.tz ?? d.tz() } } : {}) } }
      : w.address
        ? { address: true, ...(w.clock ? { at: w.clock } : {}) }
        : { at: w.clock! };
    const inbox = w.address ? slug(a.name) : undefined;
    // The Start took over the Auto already at this inbox (an older file's, or one made by talking).
    const before = d.byInbox?.(inbox ?? slug(a.name));
    // D1025: an inbox Auto takes the older one's mailbox and settings over (never a stop and a new
    // address); any other kind ends the older one first.
    const over = before && before.keepId !== s.keepId ? before.keepId : undefined;
    if (over && !inbox) await d.end(over).catch(() => undefined);
    const made = await d.make({ title: a.name, said: a.body.trim(), brief: skillAutoBrief(a, s.path), wake, whenWords: w.line, ...(inbox ? { inbox } : {}), ...(w.address?.channel ? { channel: w.address.channel } : {}), ...(w.address?.every ? { everyPost: true } : {}), ...(over && inbox ? { takeOver: over } : {}) });
    if (!made.ok) {
      s.error = made.error;
      return;
    }
    s.keepId = made.keep.keepId;
    // D1025: what its owner's runtime held for the older one stays: where it runs, its agent, what it may push.
    if (before && before.keepId !== made.keep.keepId) d.carryRuntime?.(before.keepId, made.keep.keepId);
    took(s, text);
    s.error = undefined;
  }

  /** The version that runs now is this one. */
  function took(s: SkillAutoState, text: string) {
    const r = parseSkillAuto(text);
    s.runs = hashOf(text);
    s.runsText = text;
    s.runsWakes = r.ok ? (r.auto.wakes ?? "") : s.runsWakes;
  }

  /** The running Auto takes the whole of this version: its words, and its wake when that changed. */
  async function applyVersion(s: SkillAutoState, text: string) {
    const r = parseSkillAuto(text);
    if (!r.ok) return;
    if (bound(s) && (r.auto.wakes ?? "") === (s.runsWakes ?? r.auto.wakes ?? "")) {
      // D989 (#579): a file's words reach its routine's brief whole (the full text, never
      // clipped), while the Keep's words stay the summary its page shows. A refused change keeps the
      // old version running and records why: it never counts as taken.
      const said = [...r.auto.body.trim()].slice(0, KEEP_SAID_MAX).join("");
      const changed = await d.change(s.keepId!, { said }, skillAutoBrief(r.auto, s.path)).catch((err: unknown) => ({ ok: false as const, error: (err as Error)?.message || "the change didn't take." }));
      if (changed.ok) {
        took(s, text);
        s.error = undefined;
      } else {
        s.error = changed.error ?? "the change didn't take.";
      }
      return;
    }
    const old = s.keepId;
    if (old && d.alive(old)) await d.end(old).catch(() => undefined);
    s.keepId = undefined;
    await start(s, text);
  }

  const unsub = d.log.subscribe((e) => {
    if (e.kind !== "decision_resolved") return;
    const r = e.body as { decisionId: string; option: string; by?: string };
    const s = [...byPath.values()].find((x) => x.asked === r.decisionId);
    if (!s) return;
    s.asked = undefined;
    if (r.option === "go" && r.by === "user") {
      void (async () => {
        const text = s.text ?? d.read(s.path);
        if (text !== undefined && hashOf(text) === s.version) await applyVersion(s, text);
        save();
        d.onChange?.();
      })();
      return;
    }
    if (r.by !== "ended") s.declined = s.version;
    save();
  });

  /** Compiles a version's wake (two tries); the error in words when it can't. */
  async function compileWake(a: SkillAuto): Promise<{ wake: CompiledWake } | { error: string }> {
    if (!d.compile) return { error: "no model to read when it runs" };
    const prompt = wakePrompt(a, d.tz(), d.lang());
    let got: { wake: CompiledWake } | { error: string } = { error: "no answer" };
    for (let t = 0; t < 2 && "error" in got; t++) {
      const answer: string | undefined = await d.compile(t ? `${prompt}\n\nYour previous answer could not be used (${got.error}). Answer with exactly one JSON object.` : prompt).catch(() => undefined);
      got = answer === undefined ? { error: "no answer" } : compiledWakeOf(lastJson(answer));
    }
    return got;
  }

  /**
   * What lets the new version do more than the old one, in the person's words: a changed owner (a
   * fact, checked by code), then the model's reading of the rest. Same text: nothing. No model, or no
   * answer it can use: its words changed and couldn't be checked, which asks (never a silent widening).
   */
  async function widens(before: string | undefined, after: string): Promise<string[]> {
    const x = words(d.lang());
    if (before === undefined) return [x.unchecked];
    if (norm(before) === norm(after)) return [];
    const key = `${hashOf(before)}>${hashOf(after)}:${d.lang()}`;
    const hit = judged.get(key);
    if (hit) return hit;
    const out: string[] = [];
    const a = parseSkillAuto(before);
    const b = parseSkillAuto(after);
    if (a.ok && b.ok && (a.auto.owner ?? "") !== (b.auto.owner ?? "")) out.push(fill(x.who, { from: a.auto.owner ?? "—", to: b.auto.owner ?? "—" }));
    const judge = d.judge ?? d.compile;
    let read: string[] | undefined;
    if (judge) {
      const prompt = widenPrompt(before, after, d.lang());
      for (let t = 0; t < 2 && !read; t++) {
        const answer = await judge(t ? `${prompt}\n\nYour previous answer could not be used. Answer with exactly one JSON object.` : prompt).catch(() => undefined);
        read = answer === undefined ? undefined : widensOf(lastJson(answer));
      }
    }
    out.push(...(read ?? [x.unchecked]));
    // A failed reading is never cached: the next look asks the model again.
    if (read) judged.set(key, out);
    return out;
  }

  /**
   * One file, one look: a new Auto asks its owner to start it (D910); a changed one applies what does
   * no more and asks for what does more (D919's baseline: the last version taken in); `plan` says
   * which, changing nothing. The row is what the CLI prints.
   */
  async function consider(path: string, text: string, plan: boolean): Promise<AutoImportRow> {
    const r = parseSkillAuto(text);
    if (!r.ok && "notAuto" in r) return { path, act: "plain" };
    const version = hashOf(text);
    const had = byPath.get(path);
    if (!r.ok) {
      if (!plan && had?.version !== version) {
        byPath.set(path, { ...(had ?? { path, name: path }), version, error: r.error });
      }
      return { path, ...(had?.name ? { name: had.name } : {}), act: "unreadable", error: r.error };
    }
    const a = r.auto;
    const base = { path, name: a.name, ...(a.owner ? { owner: a.owner } : {}) };
    // A skill that names no wake is a skill: it runs when asked.
    if (!a.wakes && !(had && bound(had))) return { ...base, act: "plain" };
    // D1011: one Auto, one keeper. An Auto someone else owns runs on their own runtime: it is never
    // started here, where only this person could tap its Start. One that already runs here stays.
    if (a.owner && !(had && bound(had))) {
      const me = await d.me?.().catch(() => undefined);
      if (me && a.owner.trim().toLowerCase() !== me.trim().toLowerCase()) return { ...base, act: "theirs" };
    }

    if (had && had.version === version) {
      // Seen before. A state from before texts were kept learns them now from the version that runs.
      if (!had.text) had.text = text;
      if (!had.runsText && had.runs === version) took(had, text);
      if (had.asked) return { ...base, act: "waits" };
      if (bound(had)) return { ...base, act: had.runs === version ? "same" : "held" };
      if (had.declined === version) return { ...base, act: "held" };
      if (had.error) return { ...base, act: "unreadable", error: had.error };
      return { ...base, act: "same" };
    }

    if (!had || !bound(had)) {
      const takes = d.byInbox?.(slug(a.name));
      const row: AutoImportRow = { ...base, act: "new", ...(takes ? { takesOver: takes.title } : {}) };
      if (plan) return row;
      const s: SkillAutoState = { path, name: a.name, version, text, ...(a.owner ? { owner: a.owner } : {}) };
      byPath.set(path, s);
      const got = await compileWake(a);
      if ("error" in got) {
        s.error = got.error;
        return { ...base, act: "unreadable", error: got.error };
      }
      s.wake = got.wake;
      ask(s, "ask", takes ? { takes: takes.title } : {});
      return row;
    }

    // A running Auto's file changed: judged against the last version taken in (D919).
    const baseline = had.text ?? (had.runs === had.version ? had.runsText : undefined);
    const more = await widens(baseline, text);
    const sameWake = (a.wakes ?? "") === (had.runsWakes ?? a.wakes ?? "");
    if (more.length) {
      const row: AutoImportRow = { ...base, act: "asks", widens: more };
      if (plan) return row;
      const s: SkillAutoState = { ...had, version, text, ...(a.owner ? { owner: a.owner } : {}), name: a.name, asked: undefined, declined: undefined, error: undefined };
      byPath.set(path, s);
      if (!sameWake) {
        const got = await compileWake(a);
        if ("error" in got) {
          s.error = got.error;
          return { ...base, act: "unreadable", error: got.error };
        }
        s.wake = got.wake;
      }
      // Only the wake does more: D910's words for it; anything else: the file's ask, naming what.
      const onlyWake = !sameWake && more.length === 1 && !!s.wake && widensWakeOnly(baseline, text);
      ask(s, onlyWake ? "change" : "widen", { what: more });
      return row;
    }
    // Nothing does more than the last version. When that version was held by a Not now, what runs
    // is older: a change that still does more than what runs keeps what runs, asking nothing.
    const runsText = had.runsText ?? baseline;
    if (runsText !== undefined && norm(runsText) !== norm(baseline ?? runsText)) {
      const overRuns = await widens(runsText, text);
      if (overRuns.length) {
        if (plan) return { ...base, act: "held" };
        byPath.set(path, { ...had, version, text, declined: version, name: a.name, ...(a.owner ? { owner: a.owner } : {}) });
        return { ...base, act: "held" };
      }
    }
    if (plan) return { ...base, act: "quiet" };
    const s: SkillAutoState = { ...had, version, text, name: a.name, ...(a.owner ? { owner: a.owner } : {}), asked: undefined, error: undefined };
    byPath.set(path, s);
    if (!sameWake) {
      const got = await compileWake(a);
      if ("error" in got) {
        s.error = got.error;
        return { ...base, act: "unreadable", error: got.error };
      }
      s.wake = got.wake;
    }
    await applyVersion(s, text);
    return { ...base, act: "quiet" };
  }

  /** Whether two versions differ only in `auto/wakes` (the words and everything else the same). */
  function widensWakeOnly(before: string | undefined, after: string): boolean {
    if (before === undefined) return false;
    const a = parseSkillAuto(before);
    const b = parseSkillAuto(after);
    return a.ok && b.ok && norm(a.auto.body) === norm(b.auto.body) && (a.auto.owner ?? "") === (b.auto.owner ?? "") && (a.auto.description ?? "") === (b.auto.description ?? "");
  }

  async function look() {
    const paths = await d.list().catch(() => [] as string[]);
    let changed = false;
    for (const path of paths) {
      const text = d.read(path);
      if (text === undefined) continue;
      const had = byPath.get(path);
      if (had && had.version === hashOf(text) && had.text) continue; // cached by version: never compiled twice
      changed = true;
      await consider(path, text, false);
    }
    if (changed) {
      save();
      d.onChange?.();
    }
  }

  async function importFiles(files: { path: string; text: string }[], plan = false): Promise<AutoImportRow[]> {
    const rows: AutoImportRow[] = [];
    for (const f of files) {
      const r = parseSkillAuto(f.text);
      if (!r.ok) {
        rows.push({ path: f.path, act: "notAuto" in r ? "plain" : "unreadable", ...("error" in r ? { error: r.error } : {}) });
        continue;
      }
      const name = r.auto.name;
      if (!SKILL_NAME.test(name)) {
        rows.push({ path: f.path, name, act: "unreadable", error: `its name is its folder's name: lower-case letters, digits and dashes (like ${slug(name) || "expense-check"})` });
        continue;
      }
      if (!d.autosDir) {
        rows.push({ path: f.path, name, act: "unreadable", error: "this home has no autos folder" });
        continue;
      }
      const target = join(d.autosDir, name, "SKILL.md");
      // D1035: from a shared repository, only this person's own Autos come in. One its owner names as
      // someone else, or any while this Ducter can't tell whose it is, is never copied here (it
      // runs on its owner's own runtime); one that already runs here stays, as consider() keeps it.
      const hadHere = byPath.get(target);
      if (r.auto.owner && !(hadHere && bound(hadHere))) {
        const me = await d.me?.().catch(() => undefined);
        if (!me || r.auto.owner.trim().toLowerCase() !== me.trim().toLowerCase()) {
          rows.push({ path: f.path, name, owner: r.auto.owner, act: "theirs", ...(me ? {} : { error: "this Ducter doesn't know whose Autos are its own yet: sign in with ducter git login" }) });
          continue;
        }
      }
      // Another folder already runs an Auto by this name (an agent's own skills): left to that one.
      const other = [...byPath.values()].find((s) => s.name === name && s.path !== target && s.keepId && d.alive(s.keepId));
      if (other) {
        rows.push({ path: f.path, name, act: "elsewhere", error: other.path });
        continue;
      }
      if (!plan && d.read(target) !== f.text) d.write?.(target, f.text);
      const row = await consider(target, f.text, plan);
      rows.push({ ...row, path: f.path });
    }
    if (!plan) {
      save();
      d.onChange?.();
    }
    return rows;
  }

  async function exportFiles(names?: string[]): Promise<{ files: AutoSkillFile[]; missing: string[] }> {
    const want = (names ?? []).map((n) => n.trim().toLowerCase()).filter(Boolean);
    const files: AutoSkillFile[] = [];
    const seen = new Set<string>();
    const hit = (...keys: (string | undefined)[]) => !want.length || keys.some((k) => k && want.includes(k.toLowerCase()));
    const found = new Set<string>();
    const mark = (...keys: (string | undefined)[]) => {
      for (const k of keys) if (k && want.includes(k.toLowerCase())) found.add(k.toLowerCase());
    };
    // An Auto that is a skill already: its own file, with the words it runs now (a change made in Ducter shows).
    for (const s of byPath.values()) {
      if (!bound(s)) continue;
      const text = d.read(s.path) ?? s.runsText;
      const r = text === undefined ? undefined : parseSkillAuto(text);
      if (!r?.ok || !hit(s.name, s.keepId)) continue;
      mark(s.name, s.keepId);
      seen.add(s.keepId!);
      // D1009: a long file's Keep holds its words clipped (D989: the rounds read the file whole), so
      // the clipped words are the file unchanged, never a change made in Ducter to export.
      const said = d.saidOf?.(s.keepId!)?.trim();
      const same = (w: string) => norm(w) === norm(r.auto.body) || norm(w) === norm([...r.auto.body.trim()].slice(0, KEEP_SAID_MAX).join(""));
      const out = said && !same(said) ? `${frontOf(text!)}${said}\n` : text!;
      files.push({ name: s.name, title: s.name, text: out });
    }
    // An Auto made by talking: rendered; its inbox's name is its name, so whoever mails it still reaches it.
    for (const e of (await d.exportable?.().catch(() => [])) ?? []) {
      if (seen.has(e.keepId)) continue;
      const name = slug(e.inbox ?? e.title) || `auto-${e.keepId.replace(/^kp_/, "").slice(0, 6)}`;
      if (!hit(name, e.title, e.inbox, e.keepId)) continue;
      mark(name, e.title, e.inbox, e.keepId);
      const text = renderSkillAuto({ name, description: `${e.title}. An Auto that also runs by itself.`, compatibility: "Wakes by itself under a runtime that supports neo-corp auto/1; otherwise a normal skill.", ...(e.owner ? { owner: e.owner } : {}), ...(e.wakes ? { wakes: e.wakes } : {}), body: e.said });
      files.push({ name, title: e.title, text });
      // From now on the home reads it as the skill it was written as: its own copy in autos/, so the
      // same file imported back is the same version, and a changed one is judged against it.
      if (!e.bound && d.autosDir) {
        const path = join(d.autosDir, name, "SKILL.md");
        const there = d.read(path);
        if (there === undefined || there === text) {
          if (there === undefined) d.write?.(path, text);
          const s: SkillAutoState = { path, name, version: hashOf(text), text, keepId: e.keepId, ...(e.owner ? { owner: e.owner } : {}) };
          took(s, text);
          byPath.set(path, s);
        }
      }
    }
    if (files.length) save();
    return { files, missing: want.filter((w) => !found.has(w)) };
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
    async importFiles(files, plan) {
      // An import waits for a look under way (and the look after it for the import): one at a time.
      await scanning?.catch(() => undefined);
      const run = importFiles(files, plan);
      scanning = run.then(() => undefined).finally(() => (scanning = undefined));
      return run;
    },
    exportFiles,
    stop: () => unsub(),
  };
}

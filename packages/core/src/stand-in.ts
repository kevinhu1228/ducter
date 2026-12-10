// D965 (design/stand-in.md, research/307): the stand-in, phase 1. A task's plain question
// (an Auto's run asking in its thread is one) goes first to the person's own partner in a role, apart
// from the task that wants to finish. It answers only what the person already answered, quoting their
// own words; everything else stays on the card as before.
//
// The model judges whether their words settle this exact question (no phrase list); code holds the
// invariants (protocol/src/stand-in.ts): the person's document (on by default, already_answered only),
// the never-list by structure (D499's plainAsk, an Auto's gate stop, an untrusted task's step) and by
// the verdict's own `touches`, the quote found verbatim in what it was given, the card still open, and
// the guard: when the person takes back too many of its answers, it stops by itself.
//
// Undo (撤回 / Take back): the task hears that the answer is withdrawn, and the same question is asked
// again as a new card (`again`), now the person's.
//
// D967: the stand-in is its own agent. Each question is one fresh session on the person's harness
// (isolateUserConfig, never captured into Mem) with only Ducter's read-only stand-in tools (the hub's
// "standin" role, its token bound to this question): it may pull more of the person's words, their
// rules, their memory and the task's trail, then gives its verdict. Code keeps per answer a why
// record (every ground's id, the prompt's hash, the model, the tools it called) and per kind of
// question a rung (D967's ladder): already-answered kinds start at 2 and act; a take-back drops the
// kind a rung, so that kind stops acting by itself while the others go on.
import { createHash } from "node:crypto";
import type { Bodies, LogEvent, StandInGround, StandInSettings, StandInVerdict, StandingView } from "@ducter/protocol";
import type { StandInKindView, StandInNever, StandInPrepared, StandInOutcome, StandInRecordEntry, StandInRung } from "@ducter/protocol";
import { inTables } from "@ducter/protocol/src/said-in.ts";
import { parseStandIn, runThreadWords, STAND_IN_REVEAL, standInRevealWords, type StandInReveal, STAND_IN_TOOL_CALLS, standInActs, standInHolds, standInKind, standInMoves, standInNarrowed, standInOffers, standInPrompt, standInRung, standInSystem, STAND_IN_DEFAULT_MIN } from "@ducter/protocol";
import type { LogStore, MemLookPort } from "@ducter/protocol/src/internal.ts";
import type { Clock } from "./clock.ts";
import { plainAsk, type Decisions } from "./decisions.ts";
import type { CoreMcpHub } from "./mcp.ts";

/**
 * One stand-in session: the system words and the prompt in; its final text out (a JSON verdict when
 * it had no tools), and which model and harness ran it. `questionId` binds the session's tools to
 * this question (the hub's standin token).
 */
export type StandInAsk = (system: string, prompt: string, call?: { questionId: string }) => Promise<string | { text: string; model?: string; harness?: string }>;

export interface StandIn {
  /** 撤回 / Take back: the person withdraws the answer it gave on this card. */
  undo(decisionId: string): { ok: true; again: string } | { ok: false; error: string };
  /** Whether the guard stopped it (too many of its answers taken back since they turned it on). */
  narrowed(): boolean;
  /** D967: every kind of question it has met, with its rung and record (你交给它的 / What you've handed it). */
  kinds(): StandInKindView[];
  /** D967: open questions its kind has ready (备好 / Prepared). */
  prepared(): StandInPrepared[];
  /** D967: the person's tap: a kind up a rung (only after its record earned the offer) or down. */
  move(kind: string, dir: "up" | "down"): { ok: true; rung: StandInRung } | { ok: false; error: string };
  /** Settles what is in flight (tests). */
  idle(): Promise<void>;
  stop(): void;
}

export interface StandInDeps {
  log: LogStore;
  decisions: Decisions;
  clock: Clock;
  /** The model turn (absent: no agent to think with yet; nothing is answered). */
  ask: () => StandInAsk | undefined;
  settings: () => StandInSettings | undefined;
  /** How the stand-in names the person to itself ("the user" when no name is known). */
  name: () => string;
  /** The person's language, for the answer. */
  lang: () => string;
  /** A task's title, and whether it is still open (an ended task's answer can't be taken back). */
  task: (taskId: string) => { title: string; open: boolean } | undefined;
  /** D413/D499: what the person said goes without asking (their words), for this task. */
  standing?: (taskId: string) => StandingView[];
  /** The person's Mem, read-only (absent: memory off or not connected). */
  mem?: () => MemLookPort | undefined;
  /** Tell a task something in Ducter's words (the take-back). */
  tell: (taskId: string, text: string) => Promise<void> | void;
  /** The task waits for the person again (its card is back). */
  needsYou: (taskId: string) => void;
  /** Questions a task asks that never reach the stand-in, by structure (an Auto's gate, a marked task). */
  skip?: (d: Bodies["decision"]) => boolean;
  /**
   * D967 (谁在跟它说话): this conversation belongs to a partner someone else talks to: what was said
   * there is that person's, never the owner's words (absent: every conversation is the person's).
   */
  someoneElse?: (persona: string | undefined) => boolean;
  /** D967 phase 2: whether the person is here now (a client seen lately): a default doesn't count down then. */
  present?: () => boolean;
  /** D967: the hub its read-only tools are served on (absent: it judges from what it is given). */
  mcp?: CoreMcpHub;
  /**
   * D967: whether its shadow answer and the person's own agree (a model judges the words; absent:
   * shadows are kept unscored).
   */
  agree?: () => ((o: { question: string; would: string; said: string }) => Promise<boolean>) | undefined;
}

/** How many of the person's own messages it reads, and how far back. */
const SAID_MAX = 40;
const SAID_DAYS = 14;
const MEM_MAX = 5;
const CONV_MAX = 3;
const ASK_TIMEOUT_MS = 90_000;
/** What one pull may return (characters), and how far back said_find looks. */
const PULL_MAX = 6_000;
const FIND_DAYS = 90;

/** One question being decided: what it was given and pulled, the tools it called, its verdict. */
interface Case {
  q: Bodies["decision"];
  grounds: StandInGround[];
  calls: string[];
  verdict?: StandInVerdict;
}

export const STAND_IN_TOLD_UNDO = (answer: string) =>
  `The user took back the answer Ducter gave for them on your question ("${answer.slice(0, 200)}"). Don't act on it; if you already did something on it that can be undone in your own place, undo it. Their own answer is on its way: wait for it.`;

export function createStandIn(d: StandInDeps): StandIn {
  const inFlight = new Set<Promise<void>>();
  let stopped = false;

  /** Every stand-in answer, in order, and whether it was taken back (the Log is the record). */
  function history(): { decisionId: string; at: string; undone: boolean; kind: string }[] {
    const out: { decisionId: string; at: string; undone: boolean; kind: string }[] = [];
    const again = new Set<string>();
    for (const e of d.log.read({ fromSeq: 0, limit: Number.MAX_SAFE_INTEGER, kinds: ["decision", "decision_resolved"] })) {
      if (e.kind === "decision") {
        const a = (e.body as Bodies["decision"]).again;
        if (a) again.add(a);
      } else if ((e.body as Bodies["decision_resolved"]).by === "standin") {
        const b = e.body as Bodies["decision_resolved"];
        out.push({ decisionId: b.decisionId, at: e.ts, undone: false, kind: standInKind(b.standin?.kind) });
      }
    }
    for (const h of out) h.undone = again.has(h.decisionId);
    return out;
  }

  function narrowed(): boolean {
    const since = d.settings()?.since;
    const h = history().filter((x) => !since || x.at >= since);
    return standInNarrowed(h);
  }

  // D967: the ladder's record, per kind, from the Log (since the person last turned it on).
  type Shadow = Bodies["standin_shadow"] & { at: string };
  function shadows(): Shadow[] {
    return d.log.read({ stream: "standin", kinds: ["standin_shadow"], fromSeq: 0, limit: Number.MAX_SAFE_INTEGER }).map((e) => ({ ...(e.body as Bodies["standin_shadow"]), at: e.ts }));
  }
  function records(): Map<string, { entries: StandInRecordEntry[]; outcome?: StandInOutcome; touches?: StandInNever[]; last: string; examples: StandInKindView["examples"]; answered: number; takenBack: number }> {
    const since = d.settings()?.since;
    const out = new Map<string, ReturnType<typeof records> extends Map<string, infer V> ? V : never>();
    const of = (kind: string, at: string) => {
      let r = out.get(kind);
      if (!r) out.set(kind, (r = { entries: [], last: at, examples: [], answered: 0, takenBack: 0 }));
      if (at > r.last) r.last = at;
      return r;
    };
    const fresh = (at: string) => !since || at >= since;
    for (const h of history()) {
      if (!fresh(h.at)) continue;
      const r = of(h.kind, h.at);
      r.entries.push({ at: h.at, answered: true, undone: h.undone });
      r.outcome = "already_answered";
      r.answered++;
      if (h.undone) r.takenBack++;
    }
    const sh = new Map(shadows().map((x) => [x.decisionId, x]));
    for (const x of sh.values()) {
      const r = of(x.kind, x.at);
      r.outcome ??= x.outcome;
      if (x.touches?.length) r.touches = x.touches;
    }
    for (const e of d.log.read({ stream: "standin", kinds: ["standin_scored", "standin_rung"], fromSeq: 0, limit: Number.MAX_SAFE_INTEGER })) {
      if (!fresh(e.ts)) continue;
      if (e.kind === "standin_scored") {
        const b = e.body as Bodies["standin_scored"];
        const r = of(b.kind, e.ts);
        r.entries.push({ at: e.ts, scored: true, matched: b.matched, rung: b.rung });
        const x = sh.get(b.decisionId);
        const q = d.decisions.get(b.decisionId);
        const said = d.decisions.resolution(b.decisionId);
        if (x && q) r.examples.unshift({ question: q.question, would: x.answer ?? x.recommend ?? "", said: said?.text ?? said?.option ?? "", matched: b.matched, at: e.ts });
      } else {
        const b = e.body as Bodies["standin_rung"];
        of(b.kind, e.ts).entries.push(b.up ? { at: e.ts, up: true } : { at: e.ts, down: true });
      }
    }
    for (const r of out.values()) r.entries.sort((a, b) => a.at.localeCompare(b.at));
    return out;
  }
  function rungOf(kind: string, outcome: StandInOutcome, touches?: readonly StandInNever[]): StandInRung {
    const r = records().get(kind);
    return standInRung({ outcome, touches: touches ?? r?.touches, record: standInMoves(r?.entries ?? []) });
  }

  /** What the person said, kept and remembered that may bear on this question. */
  async function grounds(q: Bodies["decision"]): Promise<StandInGround[]> {
    const out: StandInGround[] = [];
    const from = d.clock.now() - SAID_DAYS * 86_400_000;
    // Their own messages to Ducter (never a report's, never another agent's; D499 (4)), and their replies on cards.
    const said: StandInGround[] = [];
    for (const e of d.log.read({ stream: "channel", kinds: ["user_msg", "decision_resolved"], limit: 4000 })) {
      if (Date.parse(e.ts) < from || d.someoneElse?.(e.persona)) continue;
      if (e.kind === "user_msg") {
        const b = e.body as Bodies["user_msg"];
        // D943: words through the CLI are never the person's own words for this.
        if (b.relayed || !b.text?.trim()) continue;
        said.push({ source: "said", text: b.text.trim(), at: e.ts, where: "ducter", id: `log:${e.seq}` });
      } else {
        const b = e.body as Bodies["decision_resolved"];
        if (b.by === "user" && b.option === "reply" && b.text?.trim() && !b.relayed) said.push({ source: "said", text: b.text.trim(), at: e.ts, where: "ducter", id: `log:${e.seq}` });
      }
    }
    out.push(...said.slice(-SAID_MAX));
    // In an Auto's thread, their own linked account's words (D939 G): the run's thread, after its first ask.
    if (q.taskId) {
      const bridge = d.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 5000 });
      for (const w of runThreadWords(bridge, q.taskId, 20)) if (w.owner && w.text.trim()) out.push({ source: "said", text: w.text.trim(), at: w.at, where: "thread", id: `thread-line:${w.at}` });
    }
    // Rules they kept: what goes without asking, in their words.
    for (const s of q.taskId ? d.standing?.(q.taskId) ?? [] : []) if (s.text?.trim()) out.push({ source: "rule", text: s.text.trim(), at: s.createdAt, id: `rule:${s.id}` });
    // Their memory: decisions and preferences that match the question.
    const mem = d.mem?.();
    if (mem) {
      const hits = await mem.search(q.question, MEM_MAX).catch(() => undefined);
      out.push(...memGrounds(hits));
      // Their past conversations with other AI tools: their own lines only (research/307: the layer that carries their words).
      const th = mem.threads ? await mem.threads(q.question, CONV_MAX).catch(() => undefined) : undefined;
      out.push(...convGrounds(th));
    }
    return out;
  }

  const memGrounds = (hits: Awaited<ReturnType<NonNullable<ReturnType<NonNullable<StandInDeps["mem"]>>>["search"]>>): StandInGround[] =>
    (hits ?? []).filter((h) => h.title || h.content).map((h) => ({ source: "memory" as const, text: `${h.title ?? ""}: ${h.content ?? ""}`.trim(), ...(h.date ? { at: h.date } : {}), ...(h.kind || h.source ? { label: [h.kind, h.source].filter(Boolean).join(", ") } : {}), ...(h.id ? { id: `mem:${h.id}` } : {}) }));
  // Their past conversations with other AI tools: their own lines only (research/307: the layer that carries their words).
  const convGrounds = (th: { id?: string; title: string; date?: string; lines: { who: string; text: string }[] }[] | undefined): StandInGround[] =>
    (th ?? []).flatMap((t) => t.lines.filter((l) => l.who === "user" && l.text.trim()).map((l) => ({ source: "conversation" as const, text: l.text.trim().slice(0, 600), ...(t.date ? { at: t.date } : {}), label: t.title.slice(0, 60), ...(t.id ? { id: `thread:${t.id}` } : {}) })));

  // D967: the questions being decided now, by decision id (the stand-in's tools find theirs by token).
  const cases = new Map<string, Case>();
  const words = (s: string) => new Set((s.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]{2,}|\p{Script=Han}/gu) ?? []));
  const lineOf = (g: StandInGround) => ({ ...(g.id ? { id: g.id } : {}), ...(g.at ? { at: g.at } : {}), ...(g.where ? { where: g.where } : {}), ...(g.label ? { label: g.label } : {}), source: g.source, text: g.text.slice(0, 600) });
  const capped = <T>(xs: T[]): T[] => {
    const out: T[] = [];
    let n = 0;
    for (const x of xs) {
      n += JSON.stringify(x).length;
      if (n > PULL_MAX) break;
      out.push(x);
    }
    return out;
  };
  /** A pulled ground joins what its quote may be checked against. */
  const keep = (c: Case, gs: StandInGround[]) => {
    for (const g of gs) if (!c.grounds.some((x) => x.text === g.text && x.source === g.source)) c.grounds.push(g);
    return gs;
  };

  function serveTools(hub: CoreMcpHub) {
    const tool = (name: string, description: string, schema: object, run: (c: Case, args: Record<string, unknown>) => unknown | Promise<unknown>, counted = true) =>
      hub.registerStandIn(name, description, schema, async (args, ctx) => {
        const c = ctx.questionId ? cases.get(ctx.questionId) : undefined;
        if (!c) return { ok: false, error: "This question is no longer being decided." };
        if (counted && c.calls.filter((x) => x !== "verdict").length >= STAND_IN_TOOL_CALLS) return { ok: false, error: `That is ${STAND_IN_TOOL_CALLS} looks already: decide from what you have, with verdict.` };
        c.calls.push(name);
        return run(c, (args ?? {}) as Record<string, unknown>);
      });
    const query = { type: "object", properties: { query: { type: "string", description: "Words to look for" } }, required: ["query"] };
    const none = { type: "object", properties: {} };
    const str = (x: unknown) => (typeof x === "string" ? x.trim().slice(0, 200) : "");
    tool("said_find", "Find the person's own words to Ducter (their messages and their replies on cards, last 90 days) that match. Only their words, never an agent's.", query, (c, a) => {
      const want = words(str(a.query));
      const from = d.clock.now() - FIND_DAYS * 86_400_000;
      const hits: { g: StandInGround; n: number }[] = [];
      for (const e of d.log.read({ stream: "channel", kinds: ["user_msg", "decision_resolved"], limit: 20_000 })) {
        if (Date.parse(e.ts) < from || d.someoneElse?.(e.persona)) continue;
        const b = e.body as { text?: string; relayed?: unknown; by?: string; option?: string };
        if (b.relayed || !b.text?.trim()) continue;
        if (e.kind === "decision_resolved" && !(b.by === "user" && b.option === "reply")) continue;
        const have = words(b.text);
        const n = [...want].filter((w) => have.has(w)).length;
        if (n) hits.push({ g: { source: "said", text: b.text.trim(), at: e.ts, where: "ducter", id: `log:${e.seq}` }, n });
      }
      const top = hits.sort((x, y) => y.n - x.n).slice(0, 12).map((h) => h.g);
      return { lines: capped(keep(c, top).map(lineOf)) };
    });
    tool("thread_read", "Read the person's own lines in the thread this question was asked in (an Auto's run), oldest first.", none, (c) => {
      if (!c.q.taskId) return { lines: [] };
      const bridge = d.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 5000 });
      const gs = runThreadWords(bridge, c.q.taskId, 60).filter((w) => w.owner && w.text.trim()).map((w): StandInGround => ({ source: "said", text: w.text.trim(), at: w.at, where: "thread", id: `thread-line:${w.at}` }));
      return { lines: capped(keep(c, gs).map(lineOf)) };
    });
    tool("task_trail", "Read what the asking task did: its reports and checkpoints, newest last. The task's words, never the person's: context, never a quote.", none, (c) => {
      if (!c.q.taskId) return { steps: [] };
      const steps = d.log
        .read({ stream: `task:${c.q.taskId}`, kinds: ["report", "checkpoint"], limit: 200 })
        .map((e) => ({ at: e.ts, kind: e.kind, text: String((e.body as { summary?: string; text?: string; note?: string }).summary ?? (e.body as { text?: string }).text ?? (e.body as { note?: string }).note ?? "").slice(0, 800) }))
        .filter((x) => x.text);
      return { steps: capped(steps.slice(-12)) };
    });
    tool("rules_list", "List what the person said goes without asking (their kept rules), in their words.", none, (c) => {
      const gs = (c.q.taskId ? d.standing?.(c.q.taskId) ?? [] : []).filter((s) => s.text?.trim()).map((s): StandInGround => ({ source: "rule", text: s.text!.trim(), at: s.createdAt, id: `rule:${s.id}` }));
      return { rules: capped(keep(c, gs).map(lineOf)) };
    });
    tool("mem_search", "Search the person's memory (decisions, preferences, facts). A memory is a reason, never a quote.", query, async (c, a) => {
      const mem = d.mem?.();
      if (!mem) return { memories: [], note: "memory is off" };
      return { memories: capped(keep(c, memGrounds(await mem.search(str(a.query), 6).catch(() => undefined))).map(lineOf)) };
    });
    tool("mem_threads", "Search the person's past conversations with other AI tools; returns only their own lines.", query, async (c, a) => {
      const mem = d.mem?.();
      if (!mem?.threads) return { lines: [], note: "memory is off" };
      return { lines: capped(keep(c, convGrounds(await mem.threads(str(a.query), 3).catch(() => undefined))).map(lineOf)) };
    });
    tool("own_record", "Your own past answers for the person (newest last): the kind, and whether they took it back.", none, () => {
      const res = new Map(d.log.read({ fromSeq: 0, limit: Number.MAX_SAFE_INTEGER, kinds: ["decision_resolved"] }).map((e) => [(e.body as Bodies["decision_resolved"]).decisionId, e.body as Bodies["decision_resolved"]]));
      return { answers: history().slice(-20).map((h) => ({ at: h.at, kind: h.kind, answer: (res.get(h.decisionId)?.text ?? "").slice(0, 200), takenBack: h.undone })) };
    });
    tool(
      "verdict",
      "Give your decision for this question (once; a second call replaces the first). Code checks it: the quote must be found verbatim in the person's words you were given or pulled.",
      {
        type: "object",
        properties: {
          outcome: { type: "string", enum: ["already_answered", "reversible_default", "only_owner"] },
          kind: { type: "string", description: "The kind of question, a few words in the person's language" },
          touches: { type: "array", items: { type: "string" } },
          answer: { type: "string" },
          quote: { type: "string" },
          recommend: { type: "string" },
        },
        required: ["outcome", "kind"],
      },
      (c, a) => {
        const v = parseStandIn(JSON.stringify(a));
        if (!v) return { ok: false, error: "Not a verdict: outcome must be already_answered, reversible_default or only_owner." };
        c.verdict = v;
        const held = standInHolds(v, c.grounds, standInActs(d.settings()));
        return held.ok ? { ok: true } : { ok: true, note: held.why === "quote" ? "Kept, but the quote isn't found verbatim in the person's own words or rules: it won't be posted unless you correct it." : "Kept." };
      },
      false,
    );
  }
  if (d.mcp) serveTools(d.mcp);

  async function consider(q: Bodies["decision"]) {
    if (!q.taskId || stopped) return;
    const acts = standInActs(d.settings());
    if (!acts.length || narrowed()) return;
    // The never-list by structure: only a task's plain question (D499), never an Auto's gate stop,
    // a marked task's step, a record, or a question asked again after a take-back (it is the person's now).
    if (!plainAsk(q) || q.stop || q.record || q.again || q.rulePr || d.skip?.(q)) return;
    const ask = d.ask();
    const t = d.task(q.taskId);
    if (!ask || !t?.open) return;
    const g = await grounds(q);
    if (!g.some((x) => x.source !== "memory")) return; // nothing they said or kept: nothing to stand on
    const name = d.name();
    const system = standInSystem({ name, lang: d.lang() });
    const prompt = standInPrompt({ name, question: q.question, asker: `the task "${t.title}"`, grounds: g });
    const c: Case = { q, grounds: [...g], calls: [] };
    cases.set(q.decisionId, c);
    let out: Awaited<ReturnType<StandInAsk>>;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      out = await Promise.race([
        ask(system, prompt, { questionId: q.decisionId }),
        new Promise<string>((_, no) => (timer = setTimeout(() => no(new Error("the stand-in took too long")), ASK_TIMEOUT_MS))),
      ]);
    } catch (err) {
      console.warn(`[stand-in] no verdict for ${q.decisionId}: ${(err as Error).message}`);
      return;
    } finally {
      clearTimeout(timer);
      cases.delete(q.decisionId);
    }
    const text = typeof out === "string" ? out : out.text;
    // Its verdict tool wins; a session without tools answers in its text.
    const verdict = c.verdict ?? parseStandIn(text);
    if (!verdict) return;
    const held = standInHolds(verdict, c.grounds, acts);
    // D967: the kind's rung. Already-answered starts at 2 (answers); every other kind watches first.
    const kind = standInKind(verdict.kind);
    const rung = rungOf(kind, verdict.outcome, verdict.touches);
    const why = {
      grounds: c.grounds.map((x) => x.id).filter((x): x is string => !!x),
      prompt: createHash("sha256").update(system).update("\n\n").update(prompt).digest("hex").slice(0, 16),
      ...(typeof out !== "string" && out.model ? { model: out.model } : {}),
      ...(typeof out !== "string" && out.harness ? { harness: out.harness } : {}),
      ...(c.calls.length ? { calls: c.calls } : {}),
    };
    if (!held.ok || rung < 2) {
      // Not answered: kept silently (看着 / Watching), or the card comes with it ready (备好 / Prepared).
      if (stopped || !d.decisions.isPending(q.decisionId)) return;
      const ready = rung >= 1 && !!(verdict.answer || verdict.recommend);
      d.log.append({
        stream: "standin",
        origin: "system",
        kind: "standin_shadow",
        body: { decisionId: q.decisionId, taskId: q.taskId, kind, outcome: verdict.outcome, ...(verdict.answer ? { answer: verdict.answer } : {}), ...(verdict.quote ? { quote: verdict.quote } : {}), ...(verdict.recommend ? { recommend: verdict.recommend } : {}), ...(verdict.touches.length ? { touches: verdict.touches } : {}), rung, ...(ready ? { prepared: true as const } : {}), why },
      });
      return;
    }
    // Still open, still on, still not narrowed: the person may have answered while it thought.
    if (stopped || !d.decisions.isPending(q.decisionId) || !standInActs(d.settings()).length || narrowed()) return;
    // D967 phase 2: an undoable default waits first (while the person is there, it doesn't count down).
    if (held.undo !== undefined) {
      // A question the task already gave its own default to keeps that default's own clock (decisions.ts).
      if (q.defaultAt) return;
      d.log.append({ stream: "standin", origin: "system", kind: "standin_default", body: { decisionId: q.decisionId, kind, answer: held.answer, undo: held.undo, why } });
      wait(q.decisionId);
      return;
    }
    if (!held.on) return;
    d.log.append({
      stream: "channel",
      origin: "system",
      kind: "decision_resolved",
      body: { decisionId: q.decisionId, option: "reply", text: held.answer, by: "standin", standin: { ...(firstAnswer() ? { first: true as const } : {}), quote: held.quote, source: held.on.source, ...(held.on.at ? { at: held.on.at } : {}), ...(held.on.where ? { where: held.on.where } : {}), ...(kind ? { kind } : {}), ...(held.on.id ? { ground: held.on.id } : {}), why } },
    });
  }

  /** D967: the person answered a question it decided silently: were they of one mind? */
  async function score(r: Bodies["decision_resolved"]) {
    const x = shadows().find((s) => s.decisionId === r.decisionId);
    const q = d.decisions.get(r.decisionId);
    if (!x || !q) return;
    let matched: boolean | undefined;
    // Left to them, and they held it or answered it themselves: of one mind, by structure.
    if (x.outcome === "only_owner") matched = true;
    else {
      const would = x.answer ?? "";
      const said = r.text?.trim() || (r.option === "go" ? "Go" : r.option === "hold" ? "Hold" : "");
      const agree = d.agree?.();
      if (!would || !said || !agree) return;
      matched = await agree({ question: q.question, would, said }).catch(() => undefined);
    }
    if (matched === undefined || stopped) return;
    d.log.append({ stream: "standin", origin: "system", kind: "standin_scored", body: { decisionId: r.decisionId, kind: x.kind, matched, rung: x.rung } });
    reveal();
  }

  /** D967 (the first meeting): no answer was ever given for them on this home. */
  function firstAnswer(): boolean {
    return !d.log.read({ stream: "channel", kinds: ["decision_resolved"], fromSeq: 0, limit: Number.MAX_SAFE_INTEGER }).some((e) => (e.body as Bodies["decision_resolved"]).by === "standin");
  }

  /**
   * D967 (the shadow reveal): at most once a week, and only with something true to say (enough
   * verdicts scored since the last one), the partner says what the silent verdicts showed, with an
   * offer per kind that earned one. Code's words, in every table.
   */
  function reveal() {
    const all = d.log.read({ stream: "standin", kinds: ["standin_scored", "standin_revealed"], fromSeq: 0, limit: Number.MAX_SAFE_INTEGER });
    const lastAt = all.reduce((i, e, j) => (e.kind === "standin_revealed" ? j : i), -1);
    if (lastAt >= 0 && d.clock.now() - Date.parse(all[lastAt]!.ts) < STAND_IN_REVEAL.everyMs) return;
    const scored = all.slice(lastAt + 1).map((e) => e.body as Bodies["standin_scored"]);
    if (scored.length < STAND_IN_REVEAL.scored) return;
    const view = new Map(api.kinds().map((k) => [k.kind, k]));
    const count = (m: boolean) => {
      const c = new Map<string, number>();
      for (const x of scored) if (x.matched === m && x.kind) c.set(x.kind, (c.get(x.kind) ?? 0) + 1);
      return [...c].sort((a, b) => b[1] - a[1]);
    };
    const r: StandInReveal = {
      kinds: count(true).map(([kind, matched]) => ({ kind, matched, ...(view.get(kind)?.offer ? { offer: true as const } : {}) })),
      ...(count(false).length ? { missed: count(false).map(([kind, n]) => ({ kind, n })) } : {}),
    };
    const lang = d.lang() || "zh";
    d.log.append({ stream: "standin", origin: "system", kind: "standin_revealed", body: { scored: scored.length } });
    d.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: standInRevealWords(r, lang), inLang: inTables((l) => ({ text: standInRevealWords(r, l) })), standinReveal: r } });
  }

  // D967 phase 2: the defaults waiting, by question: the timer that looks again.
  const waiting = new Map<string, unknown>();
  const CHECK_MS = 60_000;
  const lastDefault = (id: string) => d.log.read({ stream: "standin", kinds: ["standin_default"], fromSeq: 0, limit: Number.MAX_SAFE_INTEGER }).filter((e) => (e.body as Bodies["standin_default"]).decisionId === id).at(-1);
  function wait(id: string) {
    const h = waiting.get(id);
    if (h !== undefined) d.clock.clearTimeout(h);
    waiting.set(id, d.clock.setTimeout(() => look(id), 0));
  }
  function look(id: string) {
    waiting.delete(id);
    if (stopped) return;
    const e = lastDefault(id);
    if (!e || !d.decisions.isPending(id)) return;
    const b = e.body as Bodies["standin_default"];
    const again = () => waiting.set(id, d.clock.setTimeout(() => look(id), CHECK_MS));
    // Off, or stopped by the guard: it waits for the person, as any question does.
    if (!standInActs(d.settings()).length || narrowed()) return;
    if (d.present?.()) {
      // Where the person is, they answer: no countdown (the card says what it would do if they were away).
      if (b.goesAt) d.log.append({ stream: "standin", origin: "system", kind: "standin_default", body: { ...b, goesAt: undefined } });
      return again();
    }
    if (!b.goesAt) {
      const goesAt = new Date(d.clock.now() + STAND_IN_DEFAULT_MIN * 60_000).toISOString();
      d.log.append({ stream: "standin", origin: "system", kind: "standin_default", body: { ...b, goesAt } });
      return again();
    }
    if (Date.parse(b.goesAt) > d.clock.now()) return again();
    const first = d.log.read({ stream: "standin", kinds: ["standin_default"], fromSeq: 0, limit: Number.MAX_SAFE_INTEGER }).find((x) => (x.body as Bodies["standin_default"]).decisionId === id)!;
    d.log.append({
      stream: "channel",
      origin: "system",
      kind: "decision_resolved",
      body: { decisionId: id, option: "reply", text: b.answer, by: "standin", standin: { quote: "", source: "memory", ...(b.kind ? { kind: b.kind } : {}), why: b.why, default: { undo: b.undo, waited: d.clock.now() - Date.parse(first.ts) } } },
    });
  }
  // A home that restarted: the defaults still waiting are looked at again.
  for (const e of d.log.read({ stream: "standin", kinds: ["standin_default"], fromSeq: 0, limit: Number.MAX_SAFE_INTEGER })) {
    const id = (e.body as Bodies["standin_default"]).decisionId;
    if (d.decisions.isPending(id) && !waiting.has(id)) wait(id);
  }

  /** D967 phase 2: after a default went, the task asking the same question again means it didn't move the work. */
  function stalledBy(r: Bodies["report"] | undefined, taskId: string) {
    if (!r?.questions?.length) return;
    const fold = (s: string) => s.normalize("NFKC").replace(/\s+/gu, "").toLowerCase();
    for (const h of history().filter((x) => !x.undone)) {
      const res = d.decisions.resolution(h.decisionId);
      const q = d.decisions.get(h.decisionId);
      if (!q || q.taskId !== taskId || !res?.standin?.default) continue;
      if (!r.questions.some((x) => fold(x.text) === fold(q.question))) continue;
      d.log.append({ stream: "standin", origin: "system", kind: "standin_stalled", body: { decisionId: h.decisionId } });
      this_undo(h.decisionId);
    }
  }
  let this_undo: (id: string) => void = () => {};

  const track = (p: Promise<void>) => {
    inFlight.add(p);
    void p.finally(() => inFlight.delete(p));
  };
  const off = d.log.subscribe((e: LogEvent) => {
    if (e.kind === "decision") return track(consider(e.body as Bodies["decision"]).catch((err) => console.warn(`[stand-in] ${(err as Error).message}`)));
    if (e.kind === "report") return stalledBy(e.body as Bodies["report"], (e.body as Bodies["report"]).taskId);
    if (e.kind === "decision_resolved" && (e.body as Bodies["decision_resolved"]).by === "user") track(score(e.body as Bodies["decision_resolved"]).catch((err) => console.warn(`[stand-in] ${(err as Error).message}`)));
  });

  const api: StandIn = {
    undo(decisionId) {
      const r = d.decisions.resolution(decisionId);
      const q = d.decisions.get(decisionId);
      if (!q?.taskId || r?.by !== "standin") return { ok: false, error: "That wasn't answered for you." };
      if (history().find((h) => h.decisionId === decisionId)?.undone) return { ok: false, error: "That answer was already taken back." };
      if (!d.task(q.taskId)?.open) return { ok: false, error: "That task has finished; its answer can't be taken back now." };
      const again = "d_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
      const { defaultAt: _a, backstory: _b, ...rest } = q;
      // The same question, now the person's: no default, never answered for them again.
      d.log.append({ stream: "channel", origin: "system", kind: "decision", body: { ...rest, decisionId: again, defaultOption: "hold", reversible: false, again: decisionId } });
      const told = STAND_IN_TOLD_UNDO(r.text ?? "") + (r.standin?.default ? ` It was a default; how it is undone: ${r.standin.default.undo}` : "");
      void Promise.resolve(d.tell(q.taskId, told)).catch((err) => console.warn(`[stand-in] the take-back didn't reach ${q.taskId}: ${(err as Error).message}`));
      d.needsYou(q.taskId);
      return { ok: true, again };
    },
    narrowed,
    kinds() {
      const out: StandInKindView[] = [];
      for (const [kind, r] of records()) {
        if (!kind) continue;
        const outcome = r.outcome ?? "only_owner";
        const rung = standInRung({ outcome, touches: r.touches, record: standInMoves(r.entries) });
        const capped = !!r.touches?.length;
        const scored = r.entries.filter((e): e is Extract<StandInRecordEntry, { scored: true }> => "scored" in e);
        out.push({
          kind,
          rung,
          answered: r.answered,
          takenBack: r.takenBack,
          matched: scored.filter((e) => e.matched).length,
          differed: scored.filter((e) => !e.matched).length,
          ...(capped ? { capped: true as const } : {}),
          ...(standInOffers({ rung, capped, record: r.entries }) ? { offer: true as const } : {}),
          examples: r.examples.slice(0, 3),
          last: r.last,
        });
      }
      return out.sort((a, b) => b.last.localeCompare(a.last));
    },
    prepared() {
      const ready: StandInPrepared[] = shadows()
        .filter((x) => x.prepared && d.decisions.isPending(x.decisionId))
        .map((x) => ({ decisionId: x.decisionId, kind: x.kind, answer: x.answer || x.recommend || "", ...(x.outcome === "only_owner" ? { only: true as const } : {}) }))
        .filter((x) => x.answer);
      // D967 phase 2: a default waiting, the latest word on it per question.
      const dflt = new Map<string, Bodies["standin_default"]>();
      for (const e of d.log.read({ stream: "standin", kinds: ["standin_default"], fromSeq: 0, limit: Number.MAX_SAFE_INTEGER })) dflt.set((e.body as Bodies["standin_default"]).decisionId, e.body as Bodies["standin_default"]);
      for (const b of dflt.values()) if (d.decisions.isPending(b.decisionId)) ready.push({ decisionId: b.decisionId, kind: b.kind, answer: b.answer, default: { undo: b.undo, ...(b.goesAt ? { goesAt: b.goesAt } : {}) } });
      return ready;
    },
    move(kind, dir) {
      const k = standInKind(kind);
      const v = this.kinds().find((x) => x.kind === k);
      if (!v) return { ok: false, error: "It hasn't met that kind of question." };
      if (dir === "up") {
        if (v.capped) return { ok: false, error: "This kind touches what it never answers: it can only prepare." };
        if (v.rung >= 3) return { ok: false, error: "That kind is as far up as it goes." };
        // Up only from the person's tap on an offer its record earned (or from Answers to Answers, tells you later).
        if (v.rung < 2 && !v.offer) return { ok: false, error: "Not yet: it needs a few more of these where you'd have said the same." };
      } else if (v.rung <= 0) return { ok: false, error: "That kind is only watched already." };
      d.log.append({ stream: "standin", origin: "user", kind: "standin_rung", body: dir === "up" ? { kind: k, up: true } : { kind: k, down: true } });
      return { ok: true, rung: (dir === "up" ? v.rung + 1 : v.rung - 1) as StandInRung };
    },
    async idle() {
      while (inFlight.size) await Promise.all([...inFlight]);
    },
    stop() {
      stopped = true;
      off();
      for (const h of waiting.values()) d.clock.clearTimeout(h);
      waiting.clear();
    },
  };
  this_undo = (id) => void api.undo(id);
  return api;
}

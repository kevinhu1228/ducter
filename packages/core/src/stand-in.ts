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
import type { Bodies, LogEvent, StandInGround, StandInSettings, StandingView } from "@ducter/protocol";
import { parseStandIn, runThreadWords, standInActs, standInHolds, standInNarrowed, standInPrompt, standInSystem } from "@ducter/protocol";
import type { LogStore, MemLookPort } from "@ducter/protocol/src/internal.ts";
import type { Clock } from "./clock.ts";
import { plainAsk, type Decisions } from "./decisions.ts";

/** One stand-in turn: the system words and the prompt in, the model's text out. */
export type StandInAsk = (system: string, prompt: string) => Promise<string>;

export interface StandIn {
  /** 撤回 / Take back: the person withdraws the answer it gave on this card. */
  undo(decisionId: string): { ok: true; again: string } | { ok: false; error: string };
  /** Whether the guard stopped it (too many of its answers taken back since they turned it on). */
  narrowed(): boolean;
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
}

/** How many of the person's own messages it reads, and how far back. */
const SAID_MAX = 40;
const SAID_DAYS = 14;
const MEM_MAX = 5;
const CONV_MAX = 3;
const ASK_TIMEOUT_MS = 90_000;

export const STAND_IN_TOLD_UNDO = (answer: string) =>
  `The user took back the answer Ducter gave for them on your question ("${answer.slice(0, 200)}"). Don't act on it; if you already did something on it that can be undone in your own place, undo it. Their own answer is on its way: wait for it.`;

export function createStandIn(d: StandInDeps): StandIn {
  const inFlight = new Set<Promise<void>>();
  let stopped = false;

  /** Every stand-in answer, in order, and whether it was taken back (the Log is the record). */
  function history(): { decisionId: string; at: string; undone: boolean }[] {
    const out: { decisionId: string; at: string; undone: boolean }[] = [];
    const again = new Set<string>();
    for (const e of d.log.read({ fromSeq: 0, limit: Number.MAX_SAFE_INTEGER, kinds: ["decision", "decision_resolved"] })) {
      if (e.kind === "decision") {
        const a = (e.body as Bodies["decision"]).again;
        if (a) again.add(a);
      } else if ((e.body as Bodies["decision_resolved"]).by === "standin") out.push({ decisionId: (e.body as Bodies["decision_resolved"]).decisionId, at: e.ts, undone: false });
    }
    for (const h of out) h.undone = again.has(h.decisionId);
    return out;
  }

  function narrowed(): boolean {
    const since = d.settings()?.since;
    const h = history().filter((x) => !since || x.at >= since);
    return standInNarrowed(h);
  }

  /** What the person said, kept and remembered that may bear on this question. */
  async function grounds(q: Bodies["decision"]): Promise<StandInGround[]> {
    const out: StandInGround[] = [];
    const from = d.clock.now() - SAID_DAYS * 86_400_000;
    // Their own messages to Ducter (never a report's, never another agent's; D499 (4)), and their replies on cards.
    const said: StandInGround[] = [];
    for (const e of d.log.read({ stream: "channel", kinds: ["user_msg", "decision_resolved"], limit: 4000 })) {
      if (Date.parse(e.ts) < from) continue;
      if (e.kind === "user_msg") {
        const b = e.body as Bodies["user_msg"];
        // D943: words through the CLI are never the person's own words for this.
        if (b.relayed || !b.text?.trim()) continue;
        said.push({ source: "said", text: b.text.trim(), at: e.ts, where: "ducter" });
      } else {
        const b = e.body as Bodies["decision_resolved"];
        if (b.by === "user" && b.option === "reply" && b.text?.trim() && !b.relayed) said.push({ source: "said", text: b.text.trim(), at: e.ts, where: "ducter" });
      }
    }
    out.push(...said.slice(-SAID_MAX));
    // In an Auto's thread, their own linked account's words (D939 G): the run's thread, after its first ask.
    if (q.taskId) {
      const bridge = d.log.read({ stream: "channel", kinds: ["bridge_msg"], limit: 5000 });
      for (const w of runThreadWords(bridge, q.taskId, 20)) if (w.owner && w.text.trim()) out.push({ source: "said", text: w.text.trim(), at: w.at, where: "thread" });
    }
    // Rules they kept: what goes without asking, in their words.
    for (const s of q.taskId ? d.standing?.(q.taskId) ?? [] : []) if (s.text?.trim()) out.push({ source: "rule", text: s.text.trim(), at: s.createdAt });
    // Their memory: decisions and preferences that match the question.
    const mem = d.mem?.();
    if (mem) {
      const hits = await mem.search(q.question, MEM_MAX).catch(() => undefined);
      for (const h of hits ?? []) if (h.title || h.content) out.push({ source: "memory", text: `${h.title ?? ""}: ${h.content ?? ""}`.trim(), ...(h.date ? { at: h.date } : {}), ...(h.kind || h.source ? { label: [h.kind, h.source].filter(Boolean).join(", ") } : {}) });
      // Their past conversations with other AI tools: their own lines only (research/307: the layer that carries their words).
      const th = mem.threads ? await mem.threads(q.question, CONV_MAX).catch(() => undefined) : undefined;
      for (const t of th ?? []) for (const l of t.lines) if (l.who === "user" && l.text.trim()) out.push({ source: "conversation", text: l.text.trim().slice(0, 600), ...(t.date ? { at: t.date } : {}), label: t.title.slice(0, 60) });
    }
    return out;
  }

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
    let text: string;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      text = await Promise.race([
        ask(standInSystem({ name, lang: d.lang() }), standInPrompt({ name, question: q.question, asker: `the task "${t.title}"`, grounds: g })),
        new Promise<string>((_, no) => (timer = setTimeout(() => no(new Error("the stand-in took too long")), ASK_TIMEOUT_MS))),
      ]);
    } catch (err) {
      console.warn(`[stand-in] no verdict for ${q.decisionId}: ${(err as Error).message}`);
      return;
    } finally {
      clearTimeout(timer);
    }
    const held = standInHolds(parseStandIn(text), g, acts);
    if (!held.ok) return;
    // Still open, still on, still not narrowed: the person may have answered while it thought.
    if (stopped || !d.decisions.isPending(q.decisionId) || !standInActs(d.settings()).length || narrowed()) return;
    d.log.append({
      stream: "channel",
      origin: "system",
      kind: "decision_resolved",
      body: { decisionId: q.decisionId, option: "reply", text: held.answer, by: "standin", standin: { quote: held.quote, source: held.on.source, ...(held.on.at ? { at: held.on.at } : {}), ...(held.on.where ? { where: held.on.where } : {}) } },
    });
  }

  const off = d.log.subscribe((e: LogEvent) => {
    if (e.kind !== "decision") return;
    const q = e.body as Bodies["decision"];
    const p = consider(q).catch((err) => console.warn(`[stand-in] ${(err as Error).message}`));
    inFlight.add(p);
    void p.finally(() => inFlight.delete(p));
  });

  return {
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
      void Promise.resolve(d.tell(q.taskId, STAND_IN_TOLD_UNDO(r.text ?? ""))).catch((err) => console.warn(`[stand-in] the take-back didn't reach ${q.taskId}: ${(err as Error).message}`));
      d.needsYou(q.taskId);
      return { ok: true, again };
    },
    narrowed,
    async idle() {
      while (inFlight.size) await Promise.all([...inFlight]);
    },
    stop() {
      stopped = true;
      off();
    },
  };
}

// D846 phase 2 (D850, design/neo-corp.md §4): the home's inbound route for the yes rule. A
// teammate's partner asks over Bridge for an act inside one of the person's Autos; behind Settings'
// autos.standingYes (off by default) Ducter reads it against that Auto's rules in force and runs the
// standard's three checks in code (who asks, within limits, reversible; standing-yes.ts is the engine):
//
//   - inside every limit: the act is done, one standing_act record is written (Done for you lists it),
//     and the sender hears "done, checked against {clause}";
//   - otherwise: nothing is done; it is one card for the owner (default Hold), and the sender hears it
//     waits for the owner. The owner's Go does it under their own tap; then one more card offers
//     以后这类都照这样办 / Do this from now on: the owner's own words for this kind, saved as the next
//     version of their words document, read back in one line, in force only after that card's Go.
//
// The model judges meaning (which act a message asks for, the `if` clause, the words for a kind); code
// guards every number, the person (from the transport, never the text), and what goes in force. The
// stop word is the setting itself: "停" / "stop" turns autos.standingYes off at once (setting-talk.ts),
// and then this desk hands every message to the partner as before (D61: the partner can't act for a
// teammate). Nothing here pays, publishes or deletes: the engine has no path to those acts.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import type { Bodies, LangTag, LogEvent } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import type { TalkOut } from "./allows-talk.ts";
import { compileRuleDoc, keyOf, wordsDocument, type RuleBook, type RuleDoc } from "./rule-docs.ts";
import { createStandingYes, LAST_STEP, type Allow, type Authority, type Done, type Inbound, type Outcome, type Reading, type StandingState, type StandingYes, type StandingYesDeps, type Systems, type Waiting } from "./standing-yes.ts";
import { fill, standingWords } from "./standing-words.ts";

/** One of the person's Autos that may act for teammates: its file, its owner and the documents its policy names. */
export interface DeskAuto {
  name: string;
  title: string;
  /** The Auto's file (owner, policy, records, backup and its words). */
  text: string;
  owner: string;
  backup?: string;
  /** The current version of each document its policy names. */
  docs: RuleDoc[];
  /** The systems of record it acts in (the expense system, the cloud's access, the release pipeline). */
  systems: Systems;
}

/** A teammate's message as Bridge delivered it: `person` is the transport's, never the text's. */
export interface DeskMessage {
  messageId: string;
  person?: string;
  agent?: string;
  shown: string;
  text: string;
  lang: "zh" | "en";
  at: number;
  /** The members of the Space it came in, as the transport says (who may ask at all). */
  members: string[];
}

/** What the model drafts on a Go: this kind of request in the owner's own words, and those words as fields. */
export type Drafter = (q: { auto: DeskAuto; request: string; did: string[]; waiting: Waiting[]; facts: string; current?: RuleDoc; currentAllows: Allow[]; lang: "zh" | "en" }) => Promise<{ words: string; out: TalkOut } | undefined>;

export interface StandingDeskDeps {
  settings: { get(): { autos?: { standingYes?: boolean } } };
  log: LogStore;
  now: () => number;
  /** The person's language: the cards, Done for you and the read-back are in it. */
  lang: () => LangTag;
  /** The person's Autos that rest on documents (an empty list: nothing here acts). */
  autos: () => DeskAuto[];
  book: RuleBook;
  /** The owner's own words documents (rule-docs.ts openLocalRuleDocs): read, and written only on a Go. */
  words: { get(id: string): RuleDoc | undefined; save(doc: RuleDoc): void };
  read: StandingYesDeps["read"];
  receiptFields?: StandingYesDeps["receiptFields"];
  draft?: Drafter;
  /** Where each engine's state is kept between restarts (absent: memory only, as in tests). */
  file?: string;
}

export type DeskResult = { handled: false } | { handled: true; kind: Outcome["kind"]; reply: string; askId?: string; done: Done[] };

export interface StandingDesk {
  /** A teammate's Bridge message: handled here (acted or held), or left to the partner. */
  incoming(m: DeskMessage): Promise<DeskResult>;
  /** The partner's way to answer the sender of a message (Bridge reply, no card). */
  setReply(fn: (messageId: string, text: string) => void): void;
  /** The clauses in force for an Auto now: its documents' confirmed versions, then its owner's own words. */
  rulesFor(a: DeskAuto): Allow[];
  /**
   * D850 addendum: 撤回同意 / Withdraw agreement on a decided act's record (its seq). The tap is the owner's own
   * act, so nothing asks again: the mark is withdrawn where it was recorded, a `withdrawn` record cites the act, and
   * the colleague hears it in one line on the same Bridge thread. Idempotent: a second tap does nothing ("already").
   * A claim the expense system says is paid isn't touched: a `paid` record is written and undoing it is the bank's.
   */
  withdraw(seq: number): "withdrawn" | "already" | "paid" | "gone";
  /** D850 addendum: a person wrote back that the step past Ducter happened (paid): withdrawal is no longer offered. */
  paid(seq: number): boolean;
  stop(): void;
}

const DECISION_ID = () => "d_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
const lang2 = (l: LangTag): "zh" | "en" => (l.toLowerCase().startsWith("zh") ? "zh" : "en");

export function createStandingDesk(d: StandingDeskDeps): StandingDesk {
  const on = () => d.settings.get().autos?.standingYes === true;
  let reply: (messageId: string, text: string) => void = () => {};
  const saved: Record<string, StandingState> = d.file && existsSync(d.file) ? (JSON.parse(readFileSync(d.file, "utf8")) as Record<string, StandingState>) : {};
  const engines = new Map<string, { e: StandingYes; buf: { asks: Parameters<StandingYesDeps["ask"]>[0][] } }>();
  /** The members of the Space the message in hand came in (the engine asks during handle). */
  let members: string[] = [];
  const save = () => {
    if (!d.file) return;
    for (const [name, x] of engines) saved[name] = x.e.snapshot();
    writeFileSync(d.file + ".tmp", JSON.stringify(saved));
    renameSync(d.file + ".tmp", d.file);
  };

  function rulesFor(a: DeskAuto): Allow[] {
    const docs: Pick<RuleDoc, "id" | "version">[] = [...a.docs];
    const own = d.words.get(`words/${a.owner}`);
    if (own) docs.push(own);
    return d.book.inForce(docs);
  }

  function engineOf(a: DeskAuto) {
    const rules = rulesFor(a);
    const had = engines.get(a.name);
    if (had) {
      had.e.setRules(rules);
      return had;
    }
    const buf: { asks: Parameters<StandingYesDeps["ask"]>[0][] } = { asks: [] };
    const e = createStandingYes(engineDeps(a, rules, buf), saved[a.name]);
    const x = { e, buf };
    engines.set(a.name, x);
    return x;
  }

  const citeOf = (auth: Authority, lang: "zh" | "en") => {
    const W = standingWords(lang);
    return auth.via === "limit" ? (auth.doc ? fill(W.cite, { title: auth.doc.title, version: auth.doc.version, clause: auth.doc.clause }) : fill(W.citeLine, { line: auth.line })) : undefined;
  };

  function record(a: DeskAuto, x: Done, person: string, request: string, lang: "zh" | "en") {
    const cite = citeOf(x.authority, lang2(d.lang()));
    const did = cite ? fill(standingWords(d.lang()).didUnder, { did: x.did, cite }) : x.did;
    const doc = x.authority.via === "limit" ? x.authority.doc : undefined;
    const body: Bodies["standing_act"] = { auto: a.name, title: a.title, did, by: x.authority.via === "tap" ? "tap" : "clause", state: LAST_STEP[x.act.kind].state, head: x.head ?? x.did, ...(x.amount ? { amount: x.amount } : {}), ...(LAST_STEP[x.act.kind].rest ? { rest: LAST_STEP[x.act.kind].rest } : {}), ...(doc ? { rule: { title: doc.title, version: doc.version } } : {}), ...(cite ? { cite } : {}), ...(x.authority.via === "tap" ? { ask: x.authority.ask } : {}), act: actOf(x.act), lang, person, request };
    d.log.append({ stream: "channel", origin: "system", kind: "standing_act", body });
  }

  function card(a: DeskAuto, ask: Parameters<StandingYesDeps["ask"]>[0]) {
    const W = standingWords(d.lang());
    d.log.append({
      stream: "channel",
      origin: "system",
      kind: "decision",
      body: { decisionId: DECISION_ID(), question: ask.text, goLabel: W.askGo, holdLabel: W.holdLabel, defaultOption: "hold", reversible: false, standing: { kind: "ask", auto: a.name, ask: ask.id, who: whoOf(ask.req, d.lang()), about: aboutOf(ask.waiting.map((w) => w.act), W.list) } },
    });
  }

  /** The asker as the glossary names a teammate's agent: {member} 的 {agent} / {member}'s {agent}. */
  function whoOf(req: Inbound, lang: LangTag | undefined): string {
    const W = standingWords(lang);
    return req.person ? (req.agent ? fill(W.whoBridge, { person: req.person, agent: req.agent }) : req.person) : fill(W.whoStranger, { shown: req.shown });
  }
  /** What was asked about, by its own ids: claims, environments, versions. */
  const aboutOf = (acts: Waiting["act"][], join: string) => [...new Set(acts.flatMap((x) => (!x ? [] : [x.kind === "expense.approve" ? x.claim : x.kind === "access.grant" ? x.env : x.version])))].join(join);

  /** What the sender hears, in their language: done under which clauses, and what waits for the owner. */
  function replyFor(a: DeskAuto, out: Outcome, lang: "zh" | "en"): string {
    const W = standingWords(lang);
    const cites = [...new Set(out.done.map((x) => citeOf(x.authority, lang)).filter(Boolean))].join(W.list);
    const done = out.done.length ? fill(W.replyDone, { cites }) : "";
    if (!out.waiting.length) return done;
    return done ? `${done}${W.keptJoin}${fill(W.replyRest, { owner: a.owner })}` : fill(W.replyHeld, { owner: a.owner });
  }

  // The owner's tap on a card: an ask's Go does what it held; an offer's Go puts their words in force.
  const offers = new Map<string, { auto: string; doc: RuleDoc; compiled: Extract<ReturnType<typeof compileRuleDoc>, { ok: true }>["compiled"] }>();
  const off = d.log.subscribe((e: LogEvent) => {
    if (e.kind !== "decision_resolved") return;
    const r = e.body as Bodies["decision_resolved"];
    const c = d.log.read({ kinds: ["decision"], limit: 5000 }).find((x) => (x.body as Bodies["decision"]).decisionId === r.decisionId)?.body as Bodies["decision"] | undefined;
    const st = c?.standing;
    if (!st) return;
    const a = d.autos().find((x) => x.name === st.auto);
    if (!a) return;
    const x = engineOf(a);
    if (st.kind === "ask") {
      // Only the owner's own Go does it; Hold (or the default) leaves it undone and the ask closed.
      const yes = r.option === "go" && r.by === "user";
      const held = x.e.snapshot().asks.find((q) => q.id === st.ask);
      const done = x.e.tap(st.ask, yes);
      save();
      if (!held) return;
      for (const y of done) record(a, y, held.req.person ?? held.req.shown, held.req.id, held.req.lang);
      if (done.length) reply(held.req.id, fill(standingWords(held.req.lang).replyTapped, { owner: a.owner }));
      if (done.length && d.draft) void offer(a, held, done).catch((err) => console.warn("[standing] the offer couldn't be drafted:", (err as Error).message));
      return;
    }
    const o = offers.get(r.decisionId);
    offers.delete(r.decisionId);
    if (!o || r.option !== "go" || r.by !== "user") return;
    // The Go: the words are saved as the next version of the owner's document, and that version is in force.
    d.words.save(o.doc);
    d.book.put(o.compiled);
    d.book.confirm(o.compiled.key, a.owner);
    x.e.setRules(rulesFor(a));
  });

  async function offer(a: DeskAuto, held: StandingState["asks"][number], done: Done[]) {
    const lang = lang2(d.lang());
    const current = d.words.get(`words/${a.owner}`);
    const before = current ? d.book.get(keyOf(current)) : undefined;
    const x = engineOf(a);
    const drafted = await d.draft!({ auto: a, request: held.req.text, did: done.map((y) => y.did), waiting: held.waiting, facts: x.e.factsFor(held.req.person), ...(current ? { current } : {}), currentAllows: before?.confirmed ? before.allows : [], lang });
    if (!drafted?.words.trim()) return;
    const text = current ? `${current.text}\n${drafted.words.trim()}` : drafted.words.trim();
    const doc = wordsDocument(a.owner, text, current);
    const r = compileRuleDoc(doc, drafted.out, before?.confirmed ? before : undefined);
    // Code guards what goes in force: a number or a name the words don't say is never offered,
    if (!r.ok) return;
    // and no number the owner didn't see: every amount, count and length comes from the case they just said
    // yes to (its request, what was done, why it waited) or from their own words so far.
    const seen = numbersIn([held.req.text, ...done.map((y) => y.did), ...held.waiting.map((w) => ("detail" in w.why ? w.why.detail : "")), current?.text ?? ""].join(" "));
    if (!numbersOf(r.compiled.allows).every((n) => n.some((v) => seen.has(v)))) return;
    const W = standingWords(lang);
    // One line: the clauses and what stays with the owner. The card is itself the tap a wider rule waits for.
    const lines = r.compiled.readBack.split("\n").slice(1).join(W.linesJoin);
    const readBack = lines.startsWith(W.wider) ? lines.slice(W.wider.length) : lines;
    const decisionId = DECISION_ID();
    offers.set(decisionId, { auto: a.name, doc, compiled: r.compiled });
    d.log.append({
      stream: "channel",
      origin: "system",
      kind: "decision",
      body: { decisionId, question: fill(W.offerQuestion, { readBack }), goLabel: W.offerGo, holdLabel: W.offerHold, defaultOption: "hold", reversible: false, standing: { kind: "offer", auto: a.name, ask: held.id, version: doc.version } },
    });
  }

  /** The act's record and what was written about it since (withdrawn, paid). */
  function actRecord(seq: number) {
    const all = d.log.read({ fromSeq: seq, kinds: ["standing_act"], limit: Number.MAX_SAFE_INTEGER });
    const e = all[0]?.seq === seq ? all[0] : undefined;
    const b = e?.body as Bodies["standing_act"] | undefined;
    const later = all.slice(1).map((x) => x.body as Bodies["standing_act"]).filter((x) => x.of === seq);
    return b ? { b, withdrawn: later.some((x) => x.state === "withdrawn"), paid: later.some((x) => x.state === "paid") } : undefined;
  }

  /** A later record about an act: the same Auto, person and thread, citing the act's seq. */
  function about(seq: number, b: Bodies["standing_act"], state: "withdrawn" | "paid", did: string) {
    const body: Bodies["standing_act"] = { auto: b.auto, title: b.title, did, by: "tap", state, of: seq, ...(b.head ? { head: b.head } : {}), ...(b.act ? { act: b.act } : {}), ...(b.lang ? { lang: b.lang } : {}), person: b.person, request: b.request };
    d.log.append({ stream: "channel", origin: "system", kind: "standing_act", body });
  }

  return {
    rulesFor,
    withdraw(seq) {
      const r = actRecord(seq);
      if (!r || r.b.state !== "decided" || !r.b.act) return "gone";
      if (r.withdrawn) return "already";
      if (r.paid) return "paid";
      const a = d.autos().find((x) => x.name === r.b.auto);
      if (!a) return "gone";
      const act = r.b.act;
      const out = engineOf(a).e.withdraw(act);
      save();
      const W = standingWords(d.lang());
      const what = idOf(act);
      if (out === "paid") {
        // The expense system says a person paid it: that is their write-back; nothing is withdrawn here.
        about(seq, r.b, "paid", fill(W.didPaid, { about: what }));
        return "paid";
      }
      if (out !== "withdrawn") return "gone";
      about(seq, r.b, "withdrawn", fill(W.didWithdrawn, { about: what }));
      // One line to the colleague on the thread their ask came in, in their language.
      reply(r.b.request, fill(standingWords(r.b.lang ?? d.lang()).replyWithdrawn, { owner: a.owner, about: what }));
      return "withdrawn";
    },
    paid(seq) {
      const r = actRecord(seq);
      if (!r || r.b.state !== "decided" || r.withdrawn || r.paid) return false;
      about(seq, r.b, "paid", fill(standingWords(d.lang()).didPaid, { about: r.b.act ? idOf(r.b.act) : (r.b.head ?? r.b.did) }));
      return true;
    },
    setReply(fn) {
      reply = fn;
    },
    async incoming(m) {
      if (!on()) return { handled: false };
      const autos = d.autos();
      if (!autos.length) return { handled: false };
      members = m.members;
      const req: Inbound = { id: m.messageId, via: "bridge", ...(m.person ? { person: m.person } : {}), ...(m.agent ? { agent: m.agent } : {}), shown: m.shown, lang: m.lang, text: m.text, at: m.at };
      // An Auto with no clause for this kind of act steps aside for the next one; the first such ask
      // stands only when no other Auto takes the request.
      const asides: { a: DeskAuto; out: Outcome; asks: Parameters<StandingYesDeps["ask"]>[0][] }[] = [];
      const forget = (keep?: string) => {
        for (const y of asides) if (y.a.name !== keep) for (const q of y.asks) engineOf(y.a).e.drop(q.id);
      };
      for (const a of autos) {
        const x = engineOf(a);
        x.buf.asks = [];
        const out = await x.e.handle(req);
        const asks = x.buf.asks;
        x.buf.asks = [];
        if (out.kind === "answer" || out.kind === "none") continue;
        if (out.kind === "ask" && out.waiting.every((w) => w.why.code === "no_line")) {
          asides.push({ a, out, asks });
          continue;
        }
        forget();
        return commit(a, out, asks, m);
      }
      if (asides.length) {
        forget(asides[0]!.a.name);
        return commit(asides[0]!.a, asides[0]!.out, asides[0]!.asks, m);
      }
      save();
      return { handled: false };
    },
    stop: off,
  };

  function commit(a: DeskAuto, out: Outcome, asks: Parameters<StandingYesDeps["ask"]>[0][], m: DeskMessage): DeskResult {
    const x = engineOf(a);
    // A conflict of interest (gate 6) is the backup's to answer, never the owner's alone: this home can't
    // reach the backup yet, so it stays with the partner (who can't act for a teammate) and nothing is done here.
    if (asks.some((q) => q.to)) {
      for (const q of asks) x.e.drop(q.id);
      save();
      return out.done.length ? finish() : { handled: false };
    }
    for (const q of asks) card(a, q);
    return finish();

    function finish(): DeskResult {
      for (const y of out.done) record(a, y, m.person ?? m.shown, m.messageId, m.lang);
      save();
      const text = replyFor(a, out, m.lang);
      return { handled: true, kind: out.kind, reply: text, ...(out.askId ? { askId: out.askId } : {}), done: out.done };
    }
  }

  function engineDeps(a: DeskAuto, rules: Allow[], buf: { asks: Parameters<StandingYesDeps["ask"]>[0][] }): StandingYesDeps {
    return {
      owner: a.owner,
      ...(a.backup ? { backup: a.backup } : {}),
      get ownerLang() {
        return lang2(d.lang());
      },
      auto: { name: a.name, title: a.title, text: a.text },
      rules,
      members: () => members,
      systems: a.systems,
      now: d.now,
      read: d.read,
      ...(d.receiptFields ? { receiptFields: d.receiptFields } : {}),
      // Done for you is the digest: each act is a standing_act record, written from the outcome.
      digest: () => {},
      ask: (q) => void buf.asks.push(q),
      log: () => {},
    };
  }
}

export type { Reading };

/** The act as its record keeps it: which claim, environment or version, so it can be withdrawn where it was recorded. */
function actOf(x: Done["act"]): NonNullable<Bodies["standing_act"]["act"]> {
  return x.kind === "expense.approve" ? { kind: x.kind, claim: x.claim } : x.kind === "access.grant" ? { kind: x.kind, env: x.env } : { kind: x.kind, version: x.version };
}
const idOf = (x: NonNullable<Bodies["standing_act"]["act"]>) => (x.kind === "expense.approve" ? x.claim : x.kind === "access.grant" ? x.env : x.version);

/** Every number a text says ("¥1,200" is 1200). */
export function numbersIn(text: string): Set<number> {
  return new Set([...text.replace(/(\d),(?=\d{3})/g, "$1").matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0])));
}

/** The numbers a set of clauses rests on, each with the ways it may be said (a length in hours or minutes). */
export function numbersOf(allows: Allow[]): number[][] {
  const out: number[][] = [];
  for (const a of allows) {
    if (a.upTo) out.push([a.upTo.amount]);
    if (a.perPerson) out.push([a.perPerson.max.amount]);
    if (a.inAll) out.push([a.inAll.max.amount]);
    if (a.forUpToMin) out.push([a.forUpToMin, a.forUpToMin / 60]);
    if (a.aDay) out.push([a.aDay]);
  }
  return out;
}

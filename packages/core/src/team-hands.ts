// D837: a teammate in a chat-app thread @-mentions the partner and asks to hand a piece of work to
// one of the person's Autos. A chat-app account is not a Space member, so their ask is never a Go:
// code guards it. With no rule for that teammate and that Auto, nothing is handed and the person
// gets one card ("{name} 在 {chat} 里想把这件交给 {auto}：「{item}」" / "{name}, in {chat}, wants {auto} to take this: “{item}”") with
// Take it / Not now (and 以后 {name} 交来的都接 / Always take from {name}, which keeps the rule).
// Take it makes the D609 record with `from` naming the chat app and the teammate; Not now tells the
// teammate nothing, unless the person says to. "以后 {name} 交来的都接" (said, or the tap) is a rule
// for that teammate and that Auto: shown on the Auto's page as a quiet line, removable there, and
// the next one is handed at once. What arrives is work, never a Go: the record is one like any
// hand-off (the Auto's `max-per-day` and `never` still bound what its task may do; "taken" is only
// a claim by one of its tasks), and the teammate is told 交给 {auto} 了 only once it is taken.
//
// The rule keeps in <dataDir>/hand-rules.json (0600, like rules.json): a spoken preference in the
// home, never a field of the Auto's file (D837: no takes-from field).
import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import type { Bodies, HandoffFromChat, Helper, KeepBody, LangTag, TeamHandRule } from "@ducter/protocol";
import { handoffOpen, type HandoffBody } from "@ducter/protocol/src/handoff.ts";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import type { Decisions } from "./decisions.ts";
import type { Handoffs } from "./handoffs.ts";

export const HAND_RULES_FILE = "hand-rules.json";

/** The chat apps that have threads a teammate can hand work from (the adapters today: Slack). */
const CHAT_KINDS: ReadonlySet<string> = new Set(["slack", "feishu", "dingtalk", "wecom"]);

const newId = () => `hr_${randomBytes(5).toString("hex")}`;
const newDecisionId = () => "d_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);

interface CardWords {
  question: string;
  go: string;
  hold: string;
  always: string;
}
const WORDS: Record<"zh" | "en", CardWords> = {
  zh: { question: "{name} 在 {chat} 里想把这件交给 {auto}：「{item}」", go: "接下", hold: "先不", always: "以后 {name} 交来的都接" },
  en: { question: "{name}, in {chat}, wants {auto} to take this: “{item}”", go: "Take it", hold: "Not now", always: "Always take from {name}" },
};
/** The Auto's page line (the words of the kept rule). */
export const teamRuleLine = (lang: LangTag | undefined, who: string) =>
  (lang ?? "").toString().toLowerCase().startsWith("zh") ? `以后 ${who} 交来的都接` : `Whatever ${who} hands it`;
/** The one line the teammate hears, once the Auto's task took the record (D609: taken is a fact). */
export const teamTakenLine = (lang: LangTag | undefined, auto: string) =>
  ((lang ?? "").toString().toLowerCase().startsWith("zh") ? `交给 ${auto} 了` : `${auto} took it`);

/** The ask as the door carries it (name absent: the id/name the chat app showed). */
type AskFrom = { chat: string; who: string; name?: string; thread?: string; messageId?: string };

/** The chat app as people call it (the same in zh and en). */
const CHAT_NAMES: Record<string, string> = { slack: "Slack", feishu: "飞书 Feishu", lark: "Lark", dingtalk: "钉钉 DingTalk", wecom: "企业微信 WeCom", telegram: "Telegram", wechat: "WeChat" };

const cleanWho = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
const cleanChat = (s: string) => (CHAT_KINDS.has(s) ? s : "");

export interface TeamHands {
  /** The partner's keep_change hand where the work came from a teammate in a chat-app thread.
   *  With no rule nothing is handed: the person gets the card (asked). With a rule, the D609
   *  record is made at once (handed); the teammate hears nothing until the Auto's task takes it. */
  ask(a: { keep: KeepBody; helper: Helper; text: string; from: AskFrom }): { asked: string } | { handed: HandoffBody } | { error: string };
  /** The person's tap on 以后 {name} 交来的都接 / Always take from {name}: keeps the rule for this
   *  teammate and this Auto, then takes this one. 先不 / Not now needs no call: the card's own
   *  resolution is carried out by the Log subscription. */
  always(decisionId: string): { ok: boolean; error?: string };
  /** The person's words 以后 {name} 交来的都接 / Whatever {name} hands it: one rule
   *  per teammate + Auto (the newest word wins). The card's tap goes through `always`. */
  addRule(keepId: string, chat: string, who: string): { id: string } | { error: string };
  /** Whether a decision is one of these cards. */
  isAsk(decisionId: string): boolean;
  /** The Auto's page: the quiet rules for who may hand to it. */
  rulesOf(keepId: string): TeamHandRule[];
  /** The page's 移除 / Remove. */
  removeRule(keepId: string, id: string): boolean;
  /** Where the taken line goes back to a teammate in a chat-app thread (core wires the hub). */
  onTaken(h: HandoffBody): void;
  setTellChat(fn: ((to: { kind: string; chat: string; thread?: string }, text: string) => void) | undefined): void;
  stop(): void;
}

/** D837: the home's half of a teammate's ask in a chat-app thread. */
export function createTeamHands(o: {
  dataDir: string;
  log: LogStore;
  decisions: Decisions;
  handoffs: () => Handoffs | undefined;
  lang: () => LangTag;
  now?: () => number;
}): TeamHands {
  const { log, decisions } = o;
  const now = () => o.now?.() ?? Date.now();
  const file = join(o.dataDir, HAND_RULES_FILE);
  let rules: (TeamHandRule & { keepId: string })[] = [];
  try {
    if (existsSync(file)) {
      const j = JSON.parse(readFileSync(file, "utf8")) as { rules?: (TeamHandRule & { keepId: string })[] };
      if (Array.isArray(j.rules)) rules = j.rules.filter((r) => r && typeof r.id === "string" && typeof r.keepId === "string" && typeof r.chat === "string" && typeof r.who === "string" && typeof r.text === "string").map((r) => ({ ...r, who: cleanWho(r.who), chat: cleanChat(r.chat), text: r.text.slice(0, 100) })).filter((r) => r.chat && r.who);
    }
  } catch (err) {
    console.warn(`[team-hands] ${file} is unreadable; starting with none:`, (err as Error).message);
  }
  const save = () => {
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify({ rules }, null, 2) + "\n", { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, file);
  };

  /** The rule that takes this teammate + this Auto (the chat app and the id, case-insensitively). */
  const covers = (keepId: string, from: { chat: string; who: string }) =>
    rules.some((r) => r.keepId === keepId && r.chat === from.chat && r.who.toLowerCase() === cleanWho(from.who).toLowerCase());

  /** The cards this home made and has not carried out yet (asked, resolved-hold, or resolved-go). */
  const pending = new Set<string>();

  const giveLocal = (keepId: string, helper: Helper, text: string, from: HandoffFromChat): HandoffBody => {
    const hs = o.handoffs();
    if (!hs) throw new Error("no hand-off store");
    // A replay of a resolution already handed (a restart between the resolution and the hand, or
    // the same ask handed twice) finds the open record from this teammate to this Auto: nothing
    // new is written (D609's one record per item).
    const exists = hs.all().some((h) => handoffOpen(h.state) && h.to.helper === helper.id && h.from.chat === from.chat && h.from.who?.toLowerCase() === from.who.toLowerCase() && h.said === text);
    if (exists) return hs.all().find((h) => handoffOpen(h.state) && h.to.helper === helper.id && h.from.chat === from.chat && h.from.who?.toLowerCase() === from.who.toLowerCase() && h.said === text)!;
    return hs.giveLocal({ helper, text, fromName: from.name, fromChat: from }).handoff;
  };

  /** The one door: record at once under a rule, else the person's card. */
  const ask = (a: { keep: KeepBody; helper: Helper; text: string; from: AskFrom }): { asked: string } | { handed: HandoffBody } | { error: string } => {
    const from: HandoffFromChat = {
      chat: cleanChat(a.from.chat),
      who: cleanWho(a.from.who),
      name: cleanWho(a.from.name || a.from.who).slice(0, 60) || "you",
      ...(typeof a.from.thread === "string" && a.from.thread ? { thread: a.from.thread.slice(0, 64) } : {}),
      ...(typeof a.from.messageId === "string" && a.from.messageId ? { messageId: a.from.messageId.slice(0, 120) } : {}),
    };
    if (!from.chat || !from.who) return { error: "from: the chat app (slack, feishu, dingtalk, wecom) and the teammate's name." };
    const text = a.text.trim().slice(0, 4000);
    if (!text) return { error: "hand: the work, in the teammate's words (what it is and what to do)." };
    // The person's rule already takes what this teammate hands this Auto: the record is made at
    // once, like any door. The teammate hears nothing yet ("taken" is a fact, D609).
    if (covers(a.keep.keepId, from)) return { handed: giveLocal(a.keep.keepId, a.helper, text, from) };
    // With no rule nothing is handed: one card for the person. Take it / Not now; the second
    // choice keeps the rule. Silent until then — the teammate is told nothing (Not now tells it
    // nothing, and even a Go doesn't tell it until the Auto's task takes the record).
    const w = WORDS[o.lang().startsWith("zh") ? "zh" : "en"];
    const item = (text.split("\n").find((l) => l.trim()) ?? text).trim().replace(/[。.]$/, "").slice(0, 80);
    const decisionId = newDecisionId();
    log.append({
      stream: "channel",
      origin: "partner",
      kind: "decision",
      body: {
        decisionId,
        question: w.question.replace("{name}", from.name).replace("{chat}", CHAT_NAMES[from.chat] ?? from.chat).replace("{item}", item).replace("{auto}", a.keep.title),
        goLabel: w.go,
        holdLabel: w.hold,
        defaultOption: "hold",
        reversible: false,
        handFrom: { ...from, keepId: a.keep.keepId, helper: a.helper.id, auto: a.keep.title, text },
      },
    });
    pending.add(decisionId);
    return { asked: decisionId };
  };

  const hand = (d: Bodies["decision"]): void => {
    const hf = d.handFrom!;
    const helper = { id: hf.helper, name: hf.auto } as Helper;
    // The person's Go on the card hands it: the record's from names the chat app and the
    // teammate. (A rule is never consulted here — the card's Go is the person's own.)
    giveLocal(hf.keepId, helper, hf.text, hf);
  };

  const unsubscribe = log.subscribe((e) => {
    if (e.kind !== "decision_resolved") return;
    const r = e.body as Bodies["decision_resolved"];
    if (!pending.has(r.decisionId) || r.by !== "user") return;
    const d = decisions.get(r.decisionId);
    if (!d?.handFrom) return;
    if (r.option === "go") {
      pending.delete(r.decisionId);
      try {
        hand(d);
      } catch (err) {
        console.warn(`[team-hands] handing ${r.decisionId} failed:`, (err as Error).message);
      }
    }
    // 先不 / Not now: nothing is handed, and the teammate is told nothing.
    else if (r.option === "hold") pending.delete(r.decisionId);
  });

  // A restart between a card's Go and the hand (or a card resolved while the home was down):
  // the open record is one per item, so the hand is safe to do again from the Log.
  for (const e of log.read({ fromSeq: 0, limit: Number.MAX_SAFE_INTEGER, kinds: ["decision", "decision_resolved"] })) {
    if (e.kind === "decision") {
      const d = e.body as Bodies["decision"];
      if (d?.handFrom) pending.add(d.decisionId);
    } else {
      const r = e.body as Bodies["decision_resolved"];
      if (!pending.has(r.decisionId) || r.by !== "user") continue;
      const d = decisions.get(r.decisionId);
      if (!d?.handFrom) continue;
      if (r.option === "go") {
        pending.delete(r.decisionId);
        try {
          hand(d);
        } catch (err) {
          console.warn(`[team-hands] replay of ${r.decisionId} failed:`, (err as Error).message);
        }
      } else {
        // 先不 / Not now: nothing was handed, nothing is said to the teammate.
        pending.delete(r.decisionId);
      }
    }
  }

  let tellChat: ((to: { kind: string; chat: string; thread?: string }, text: string) => void) | undefined;
  const api: TeamHands = {
    ask,
    always(decisionId) {
      const d = decisions.get(decisionId);
      if (!d?.handFrom || !pending.has(decisionId) || !decisions.isPending(decisionId)) return { ok: false, error: "That card was answered already." };
      const hf = d.handFrom;
      const who = cleanWho(hf.who);
      const chat = cleanChat(hf.chat);
      if (!who || !chat) return { ok: false, error: "That card isn't here any more." };
      // One rule per teammate + Auto (the newest word wins); then this one is taken at once.
      rules = rules.filter((r) => !(r.keepId === hf.keepId && r.chat === chat && r.who.toLowerCase() === who.toLowerCase()));
      rules = [...rules, { id: newId(), keepId: hf.keepId, chat, who, text: teamRuleLine(o.lang(), hf.name || who), at: new Date(now()).toISOString() }];
      save();
      decisions.decide(decisionId, "go");
      return { ok: true };
    },
    addRule(keepId, chat, who) {
      const chatN = cleanChat(chat);
      const whoN = cleanWho(who);
      if (!chatN || !whoN || !keepId) return { error: "the chat app and the teammate's name." };
      // One rule per teammate + Auto (the newest word wins), then the next one is handed at once.
      rules = rules.filter((r) => !(r.keepId === keepId && r.chat === chatN && r.who.toLowerCase() === whoN.toLowerCase()));
      const id = newId();
      rules = [...rules, { id, keepId, chat: chatN, who: whoN, text: teamRuleLine(o.lang(), whoN), at: new Date(now()).toISOString() }];
      save();
      return { id };
    },
    isAsk: (decisionId) => !!decisions.get(decisionId)?.handFrom,
    rulesOf: (keepId) => rules.filter((r) => r.keepId === keepId).map(({ id, chat, who, text, at }) => ({ id, chat, who, text, at })),
    removeRule(keepId, id) {
      const before = rules.length;
      rules = rules.filter((r) => !(r.keepId === keepId && r.id === id));
      if (rules.length === before) return false;
      save();
      return true;
    },
    onTaken(h) {
      if (!h.from.chat || !h.from.thread || !h.from.who || !tellChat) return;
      tellChat({ kind: h.from.chat, chat: h.from.chat, thread: h.from.thread }, teamTakenLine(o.lang(), h.to.name));
    },
    setTellChat(fn) {
      tellChat = fn;
    },
    stop() {
      unsubscribe();
    },
  };
  return api;
}
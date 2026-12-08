// D869 phase 2 (design/from-another-ai.md): 从 ChatGPT 带进来 / Bring your AI along, in the
// conversation. A ChatGPT export the person sends (dropped on the conversation, or picked on
// Settings › 导入's row, which sends it the same way) is read here, on the home, into one card;
// the card is Ducter's own (no partner tool): code reads, code writes the card, and the person's
// own Go brings it in through the partner's Mem client (its switch, its identity, its outbox) and
// `routines.propose` (each scheduled task its own draft with its own Go, D29).
//
// The partner's turn for that message waits until the card (or the nothing-found line) is in the
// Log, so it sees the card and never answers the file blind: it says the one line about what the
// export can't hold and offers the sentence to ask ChatGPT for (design note, "What the export
// doesn't hold"). The answer itself wakes nobody: how it went is the card's own line.
//
// D-PENDING-CLAUDEAIIN: a Claude.ai export takes the same path (move-in-claude.ts tells the two
// apart by their files); the card, the reading line and the partner's line name Claude.ai.
import type { Bodies, LogEvent, MediaRef, MoveInAsk, MoveInBody } from "@ducter/protocol";
import { MOVE_IN_NAME_RE } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import { readFileSync } from "node:fs";
import { unzip } from "../doc-check.ts";
import { describeTrigger } from "../schedule.ts";
import { applyMoveIn, CONVERSATIONS_RE, moveInProposal, type MoveInMemoryAdd, type MoveInRead, type MoveInResult } from "./move-in.ts";
import { exportFrom, readClaudeNamed, readMoveInExport, type MoveInFrom } from "./move-in-claude.ts";

type Lang = "zh" | "en";
type Ok = Extract<MoveInRead, { ok: true }>;

export interface MoveInCardDeps {
  log: LogStore;
  decisions: () => { get(id: string): Bodies["decision"] | undefined } | undefined;
  /** The home's media store: where a sent file's bytes are. */
  media: () => { get(id: string): MediaRef | undefined; path(id: string): string | undefined } | undefined;
  /** Proposes a routine draft (core's routines.propose); `has` is one already here with this name and brief. */
  routines: () => { propose(d: { name: string; trigger: any; brief: string; reports: "every"; effect: "read_only"; language?: string }): Promise<unknown>; has(name: string, brief: string): boolean } | undefined;
  lang: () => string;
  zone: () => string;
  persona: () => string;
  /** The held turn of the message that carried the file, once its card or line is in the Log. */
  release: (e: LogEvent) => void;
  /** Test seam: the Mem the Go writes to (else the partner's, set with setMem). */
  mem?: MoveInMemoryAdd;
  /** Test seam: how long the reading line stands before the read (ms). */
  readDelayMs?: number;
}

export interface MoveInCard {
  /** False for a message carrying a ChatGPT export: its turn is released once the card is there. */
  wakes(e: LogEvent): boolean;
  /** The partner hands over its Mem client (D329's outbox and the memory switch included). */
  setMem(m: MoveInMemoryAdd | undefined): void;
  /** Tests: every read and Go in flight has finished. */
  idle(): Promise<void>;
  stop(): void;
}

const W = {
  en: {
    tooLarge: "That file is too big to read here. Unzip the export and send its conversations.json on its own.",
    unreadable: "That export couldn't be read: the file looks cut off. Download it again from ChatGPT and send it once more.",
    // D-PENDING-CLAUDEAIIN: Claude.ai's memory and projects are small files beside a large conversations.json.
    tooLargeClaude: "That file is too big to read here. Unzip the export and send its memories.json and projects.json together.",
    unreadableClaude: "That export couldn't be read: the file looks cut off. Download it again from Claude.ai and send it once more.",
    thingsClaude: (n: number) => (n === 1 ? "what it remembered about you" : `${n} parts of what it remembered about you`),
    projects: (n: number) => (n === 1 ? "1 project's note" : `${n} projects' notes`),
    kept: (things: string[]) => `In your memory now: ${things.join(", and ")}.`,
    things: (n: number) => (n === 1 ? "1 thing it noted about you" : `${n} things it noted about you`),
    how: "how you like things done",
    waiting: (n: number) => `${n === 1 ? "1 waits" : `${n} wait`} for your memory to answer and ${n === 1 ? "goes" : "go"} in then.`,
    drafts: (n: number) => `${n === 1 ? "1 scheduled task is a draft" : `${n} scheduled tasks are drafts`} waiting for ${n === 1 ? "its" : "their"} own Go.`,
    askAgain: (titles: string[]) => `Say when again for ${titles.join(", ")}: Ducter can't keep ${titles.length === 1 ? "that rhythm" : "those rhythms"} the same way.`,
    already: (n: number) => `${n === 1 ? "1 scheduled task was" : `${n} scheduled tasks were`} already here.`,
    nothingNew: "Nothing new: it was all here already.",
    sep: " ",
    noMem: (why: string) => `Nothing went in yet: ${why}. Turn it on in Settings › Memory, then bring them in on the card below.`,
    why: { off: "memory is off", missing: "Nowledge Mem isn't set up on this computer", signed_out: "you're signed out of Nowledge Mem", unreachable: "your memory isn't answering" },
  },
  zh: {
    tooLarge: "这个文件太大，在这儿读不了。把导出解压，单独发里面的 conversations.json。",
    unreadable: "这份导出读不出来：文件像是没下载完。从 ChatGPT 重新下载一次，再发给我。",
    tooLargeClaude: "这个文件太大，在这儿读不了。把导出解压，把里面的 memories.json 和 projects.json 一起发给我。",
    unreadableClaude: "这份导出读不出来：文件像是没下载完。从 Claude.ai 重新下载一次，再发给我。",
    thingsClaude: (n: number) => (n === 1 ? "它记得的关于你的事" : `它记得的关于你的 ${n} 段`),
    projects: (n: number) => `关于 ${n} 个项目的说明和记忆`,
    kept: (things: string[]) => `已放进你的记忆：${things.join("，还有")}。`,
    things: (n: number) => `它记下的 ${n} 件关于你的事`,
    how: "你喜欢的做法",
    waiting: (n: number) => `其中 ${n} 件等记忆连上再放进去。`,
    drafts: (n: number) => `${n} 个定时任务是草稿，各自等你点「好」。`,
    askAgain: (titles: string[]) => `${titles.map((t) => `「${t}」`).join("、")}的时间要你再说一次：这种节奏 Ducter 没法照原样定。`,
    already: (n: number) => `${n} 个定时任务之前已经带进来了。`,
    nothingNew: "没有新的：这些之前都带进来了。",
    sep: "",
    noMem: (why: string) => `还什么都没放进去：${why}。在 设置 › 记忆 里打开，再在下面的卡片上带进来。`,
    why: { off: "记忆是关着的", missing: "这台电脑上还没装好 Nowledge Mem", signed_out: "Nowledge Mem 退出登录了", unreachable: "记忆现在连不上" },
  },
} as const;

/** The done line under an answered card, in the person's language. */
export function doneLine(r: MoveInResult, lang: Lang, from: MoveInFrom = "chatgpt"): string {
  const w = W[lang];
  if (r.noMem) return w.noMem(w.why[r.noMemWhy ?? "unreachable"]);
  const parts: string[] = [];
  const things: string[] = [];
  const kept = r.memories.saved + r.memories.waiting;
  if (kept) things.push(from === "claude" ? w.thingsClaude(kept) : w.things(kept));
  if (r.instructions === "saved" || r.instructions === "waiting") things.push(w.how);
  const projects = (r.projects?.saved ?? 0) + (r.projects?.waiting ?? 0);
  if (projects) things.push(w.projects(projects));
  if (things.length) parts.push(w.kept(things));
  const waiting = r.memories.waiting + (r.instructions === "waiting" ? 1 : 0) + (r.projects?.waiting ?? 0);
  if (waiting) parts.push(w.waiting(waiting));
  if (r.drafts) parts.push(w.drafts(r.drafts));
  if (r.askAgain.length) parts.push(w.askAgain(r.askAgain.slice(0, 3).map((t) => t.title)));
  if (r.already) parts.push(w.already(r.already));
  return parts.length ? parts.join(w.sep) : w.nothingNew;
}

/** The plain words of a card, for surfaces that show only a question (On hand, a chat app, an older client). */
export function questionOf(a: MoveInAsk): string {
  return [a.head, ...a.sections.map((s) => s.line), a.note].join("\n");
}

/**
 * The sent file worth reading as an export, if any, and whose: a zip that holds conversations (or
 * Claude.ai's memory and projects), or one of its files. Claude.ai's files sent together in one
 * message are read together (`more`), so a person whose zip is too big sends memories.json and
 * projects.json at once.
 */
export function exportOf(media: MediaRef[] | undefined, pathOf: (id: string) => string | undefined): { m: MediaRef; from: MoveInFrom; more?: MediaRef[] } | undefined {
  const jsons: { m: MediaRef; path: string }[] = [];
  for (const m of media ?? []) {
    if (m.type.startsWith("image/") || !m.name || !MOVE_IN_NAME_RE.test(m.name)) continue;
    const path = pathOf(m.id);
    if (!path) continue;
    if (/\.json$/i.test(m.name)) {
      jsons.push({ m, path });
      continue;
    }
    try {
      // Only the zip's directory is read here (names, nothing inflated): a zip that isn't an export says nothing.
      const names: string[] = [];
      unzip(new Uint8Array(readFileSync(path)), (n) => (names.push(n), false));
      const from = exportFrom(names);
      if (from) return { m, from };
    } catch {
      /* not a zip we can read: not an export */
    }
  }
  if (!jsons.length) return undefined;
  const peek = (path: string) => {
    try {
      return readFileSync(path).subarray(0, 64 * 1024).toString("utf8");
    } catch {
      return "";
    }
  };
  const conv = jsons.find((j) => CONVERSATIONS_RE.test(j.m.name!));
  const from = exportFrom(
    jsons.map((j) => j.m.name!),
    () => (conv ? peek(conv.path) : ""),
  );
  if (!from) return undefined;
  if (from === "chatgpt") return conv ? { m: conv.m, from } : undefined;
  // Claude.ai's: its memory or projects file first, the rest read with it.
  const first = jsons.find((j) => !CONVERSATIONS_RE.test(j.m.name!)) ?? jsons[0]!;
  const more = jsons.filter((j) => j !== first).map((j) => j.m);
  return { m: first.m, from, ...(more.length ? { more } : {}) };
}

export function createMoveInCard(o: MoveInCardDeps): MoveInCard {
  let mem: MoveInMemoryAdd | undefined = o.mem;
  const inflight = new Set<Promise<void>>();
  const track = (p: Promise<void>) => {
    inflight.add(p);
    void p.finally(() => inflight.delete(p));
  };
  const lang = (): Lang => (o.lang().startsWith("zh") ? "zh" : "en");
  const say = (body: MoveInBody) => o.log.append({ stream: "channel", origin: "system", kind: "move_in", body });
  const read = (m: MoveInAsk["media"], name?: string, more?: string[]): MoveInRead => {
    const store = o.media();
    const path = store?.path(m);
    if (!store || !path) return { ok: false, why: "not_found" };
    // Claude.ai's files sent one by one: read together, each by its own name.
    if (more?.length) {
      const files = [m, ...more].flatMap((id) => {
        const p = store.path(id);
        const n = id === m ? name : store.get(id)?.name;
        return p && n ? [{ name: n, text: () => readFileSync(p, "utf8") }] : [];
      });
      return readClaudeNamed(files);
    }
    return readMoveInExport(path, { tz: o.zone(), ...(name ? { name } : {}) });
  };

  /** The card: one decision with the proposal, and the line that says the card is there. */
  const card = (r: Ok, msgSeq: number, media: { id: string; name?: string; more?: string[] }) => {
    const l = lang();
    const p = moveInProposal(r, l, (t) => describeTrigger(t, l));
    const named = { msgSeq, media: media.id, ...(media.name ? { name: media.name } : {}), from: r.from };
    if (p.empty) return say({ ...named, state: "empty", line: p.empty });
    const ask: MoveInAsk = { from: r.from, media: media.id, ...(media.more?.length ? { more: media.more } : {}), head: p.head, sections: p.sections, note: p.note };
    const decisionId = "d_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    o.log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId, question: questionOf(ask), goLabel: p.go, holdLabel: p.hold, defaultOption: "hold", reversible: false, moveIn: ask } });
    say({ ...named, state: "ready", decisionId });
  };
  const unreadable = (from: MoveInFrom | undefined) => (from === "claude" ? W[lang()].unreadableClaude : W[lang()].unreadable);

  const reading = async (e: LogEvent, x: { m: MediaRef; from: MoveInFrom; more?: MediaRef[] }) => {
    const { m, from } = x;
    const more = x.more?.map((r) => r.id);
    const base = { msgSeq: e.seq, media: m.id, ...(m.name ? { name: m.name } : {}), from };
    try {
      say({ ...base, state: "reading" });
      // The reading line reaches the screens before the read (a large export takes a moment).
      await Bun.sleep(o.readDelayMs ?? 60);
      const r = read(m.id, m.name, more);
      if (r.ok) card(r, e.seq, { id: m.id, ...(m.name ? { name: m.name } : {}), ...(more ? { more } : {}) });
      else say({ ...base, state: "failed", ...(r.why === "too_large" ? { line: from === "claude" ? W[lang()].tooLargeClaude : W[lang()].tooLarge } : r.why === "unreadable" ? { line: unreadable(from) } : {}) });
    } catch (err) {
      console.warn("[move-in] couldn't read a sent export:", (err as Error).message);
      say({ ...base, state: "failed", line: unreadable(from) });
    } finally {
      o.release(e);
    }
  };

  // The Go: the person's own tap. Read again from the stored file (a restart between the card and
  // the tap loses nothing), write, and say how it went on the card.
  const bring = async (decisionId: string, ask: MoveInAsk) => {
    const at = o.log.read({ kinds: ["move_in"], limit: 2000 }).find((x) => (x.body as MoveInBody).decisionId === decisionId);
    const was = at?.body as MoveInBody | undefined;
    const base = { msgSeq: was?.msgSeq ?? 0, media: ask.media, ...(was?.name ? { name: was.name } : {}), from: ask.from, decisionId };
    say({ ...base, state: "bringing" });
    const l = lang();
    const r = read(ask.media, was?.name, ask.more);
    if (!r.ok) return void say({ ...base, state: "done", line: unreadable(ask.from) });
    const rs = o.routines();
    const res = mem
      ? await applyMoveIn(r, {
          memory: mem,
          persona: o.persona(),
          ...(rs ? { propose: (d) => rs.propose({ ...d, language: l }), already: (t) => rs.has(t.name, t.brief) } : {}),
        })
      : ({ memories: { saved: 0, waiting: 0, failed: 0 }, instructions: "none", drafts: 0, askAgain: [], already: 0, noMem: "no memory client", noMemWhy: "missing" } satisfies MoveInResult);
    say({
      ...base,
      state: "done",
      line: doneLine(res, l, r.from),
      ...(res.noMem ? { noMem: true as const } : {}),
      kept: {
        memories: res.memories.saved + res.memories.waiting,
        waiting: res.memories.waiting + (res.instructions === "waiting" ? 1 : 0) + (res.projects?.waiting ?? 0),
        instructions: res.instructions === "saved" || res.instructions === "waiting",
        drafts: res.drafts,
        askAgain: res.askAgain.map((t) => t.title),
        ...(res.projects ? { projects: res.projects.saved + res.projects.waiting } : {}),
      },
    });
    // Memory off, missing or signed out: the same card again, still answerable once it is on.
    if (res.noMem) card(r, base.msgSeq, { id: ask.media, ...(was?.name ? { name: was.name } : {}), ...(ask.more?.length ? { more: ask.more } : {}) });
  };

  const off = o.log.subscribe((e: LogEvent) => {
    if (e.kind !== "decision_resolved") return;
    const r = e.body as Bodies["decision_resolved"];
    if (r.option !== "go" || r.by !== "user") return;
    const d = o.decisions()?.get(r.decisionId);
    if (!d?.moveIn) return;
    track(
      bring(r.decisionId, d.moveIn).catch((err) => {
        console.warn("[move-in] the Go failed:", (err as Error).message);
        say({ msgSeq: 0, media: d.moveIn!.media, from: d.moveIn!.from, decisionId: r.decisionId, state: "done", line: unreadable(d.moveIn!.from) });
      }),
    );
  });

  return {
    wakes(e) {
      // Only the person's own message in the default conversation (another partner's has its own Mem).
      if (e.kind !== "user_msg" || e.origin !== "user" || e.stream !== "channel") return true;
      const store = o.media();
      if (!store) return true;
      const m = exportOf((e.body as Bodies["user_msg"]).media, (id) => store.path(id));
      if (!m) return true;
      track(reading(e, m));
      return false;
    },
    setMem(m) {
      mem = m ?? o.mem;
    },
    async idle() {
      while (inflight.size) await Promise.all([...inflight]);
    },
    stop: off,
  };
}

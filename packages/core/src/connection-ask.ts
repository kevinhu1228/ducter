// D1134: a task's own write in one of the person's connections (a mail with the file it made), on one
// card. The task says what goes out; Ducter fetches the files it names from its computer into the
// home's store at that moment, writes who it goes to and its exact words on the card from the input
// itself, and on the person's Go runs that very write once and tells the task what came of it. The
// incident it comes from (2026-12-24): a task that could only read the mailbox handed its reply back,
// the partner had no way to put a file on a mail, and the letter went out through the browser.
// Who judges what (principle 21): the model says what to send and why; code reads who and what from
// the input, keeps the files that were on the card, and sends nothing without the person's own Go.
import type { Bodies } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import type { MediaRef } from "@ducter/protocol/src/media.ts";
import { BRING_LIMITS } from "@ducter/protocol/src/bring-files.ts";
import { FILE_REF, FILES_MAX, fileSpots, type GoesOut, mapFiles } from "@ducter/protocol/src/connection-files.ts";
import { words } from "@ducter/protocol/src/lang.ts";
import { jsonArg, jsonText } from "@ducter/protocol/src/tool-schema.ts";
import type { BringCall } from "./bring-files.ts";
import type { ConnectionsStore } from "./connections.ts";
import type { CoreMcpHub } from "./mcp.ts";
import type { Decisions } from "./decisions.ts";
import type { CoreRegistry } from "./registry.ts";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
/** More than this isn't read on a card: it goes as a file. */
const WORDS_MAX = 6000;

/** A field's name as people say it, how a list and a label read. */
const LABELS = {
  zh: { to: "收件人", cc: "抄送", bcc: "密送", subject: "主题", account: "用这个账号", channel: "频道", and: "、", colon: "：" },
  en: { to: "To", cc: "Cc", bcc: "Bcc", subject: "Subject", account: "From the account", channel: "Channel", and: ", ", colon: ": " },
};
type Lang = Parameters<typeof words>[1];
/** The message itself: shown as it is, last, with no label. */
const BODY = new Set(["body", "text", "message", "content", "html", "htmlbody", "textbody", "bodytext", "bodyhtml", "comment", "markdown", "plain"]);

/** The service's own handles, nothing a person reads: the thread or message it answers. */
const HANDLE = /^(thread|message|conversation|parent|reply|in_?reply_?to)[a-z_]*id$/i;

/** What goes out, from the input itself: who, the other fields, then the words. Files show on the card. */
export function goesOut(input: unknown, lang: Lang, account?: string): GoesOut {
  const head: [number, GoesOut["facts"][number]][] = [], body: string[] = [];
  const L: Record<string, string> = words(LABELS, lang);
  const order = ["to", "cc", "bcc", "channel", "subject"];
  const put = (path: string, key: string, v: string) => {
    const k = key.toLowerCase();
    if (BODY.has(k)) return void body.push(v);
    if (HANDLE.test(key)) return;
    head.push([order.includes(k) ? order.indexOf(k) : 9, { label: (order.includes(k) ? L[k] : undefined) ?? path, value: v }]);
  };
  const walk = (v: unknown, path: string, key: string): void => {
    if (v === null || v === undefined || v === "") return;
    if (Array.isArray(v)) {
      if (v.every((x) => typeof x !== "object")) return v.length ? put(path, key, v.join(L.and)) : undefined;
      return v.forEach((x) => walk(x, path, key));
    }
    if (typeof v === "object") {
      // An object that holds a file is the file: its name and type are on the card's own file.
      if (Object.values(v).some((x) => typeof x === "string" && x.startsWith(FILE_REF))) return;
      for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k, k);
      return;
    }
    if (typeof v === "string" && v.startsWith(FILE_REF)) return;
    put(path, key, String(v).trim());
  };
  walk(input, "", "");
  if (account) head.push([10, { label: L.account!, value: account }]);
  return { facts: head.sort((a, b) => a[0] - b[0]).map((x) => x[1]), text: body.filter(Boolean).join("\n\n") };
}

/** The same as plain text, for a chat app or an app that doesn't draw the box yet. */
export const goesText = (g: GoesOut, lang: Lang): string => [g.facts.map((f) => `${f.label}${words(LABELS, lang).colon}${f.value}`).join("\n"), g.text].filter(Boolean).join("\n\n");

export function createConnectionAsk(o: {
  log: LogStore;
  mcp: CoreMcpHub;
  decisions: Decisions;
  tasks: CoreRegistry;
  connections: ConnectionsStore;
  /** Whether the person's calendar has its own cards here (D222): those changes are the partner's. */
  calendars: () => boolean;
  media: () => { put(bytes: Uint8Array, o?: { name?: string; from?: { taskId: string }; files?: boolean }): MediaRef; get(id: string): MediaRef | undefined } | undefined;
  /** Reads a file on the task's own computer. */
  call: BringCall;
  lang: () => string;
  send: (taskId: string, text: string) => Promise<unknown>;
}): { stop(): void } {
  const { log, tasks, decisions, connections } = o;
  const lang = () => o.lang() as Lang;

  /** The files the input names, brought into the home's store as they are now; the input names those. */
  async function takeFiles(taskId: string, device: string, input: unknown): Promise<{ input: unknown } | { error: string }> {
    const store = o.media();
    const took = new Map<string, string>();
    let total = 0;
    for (const s of fileSpots(input)) {
      if (took.has(s.ref)) continue;
      if (store?.get(s.ref)) {
        took.set(s.ref, s.ref);
        continue;
      }
      if (!store) return { error: "the home's file store isn't ready" };
      const looks = ((await o.call(device, "files_look", { paths: [s.ref] }, 30_000)) as { looks?: ({ ok: true; item: { path: string; name: string; kind: string; bytes: number } } | { ok: false; why: string })[] })?.looks ?? [];
      const l = looks[0];
      if (!l?.ok) return { error: `${s.ref}: ${l?.why ?? "not found"}` };
      if (l.item.kind === "dir") return { error: `${s.ref} is a folder: name one file` };
      total += l.item.bytes;
      if (total > FILES_MAX || l.item.bytes > BRING_LIMITS.bytes) return { error: `the files are over ${FILES_MAX / 1024 / 1024} MB together, more than a message carries` };
      const r = (await o.call(device, "files_pack", { path: l.item.path }, 5 * 60_000)) as { name?: string; data?: string };
      took.set(s.ref, store.put(new Uint8Array(Buffer.from(String(r?.data ?? ""), "base64")), { name: String(r?.name || l.item.name), from: { taskId }, files: true }).id);
    }
    return { input: mapFiles(input, (s) => FILE_REF + took.get(s.ref)) };
  }

  o.mcp.registerWhen(
    "task",
    "connection_ask",
    "Send, change or delete something in a connection shared with this task (reply to a mail, post a message). Give the whole action; the user sees who it goes to, its exact words and its files on one card, and on their Go Ducter does it, once, and tells you what came of it. Use it instead of a browser whenever a connection has the action. A file: write \"ducter-file:<its full path here>\" where the action wants the file's base64 content. Calling again replaces your card that is still open.",
    {
      type: "object",
      properties: {
        connection: { type: "string" },
        action: { type: "string", description: "The write action's id, from connection_search" },
        input: jsonText("The action's whole input, as its guide says, final words included"),
        account: { type: "string", description: "Optional named account inside the connection" },
        question: { type: "string", description: "The card's one question, in the user's language: what goes out, to whom, why now. Don't repeat the text; it is shown" },
        goLabel: { type: "string", description: "What Go does, short, in the user's language: 发给 Lina / Send to Lina" },
      },
      required: ["connection", "action", "input", "question", "goLabel"],
    },
    async (a, ctx) => {
      const taskId = ctx.taskId!;
      const card = tasks.get(taskId);
      if (!card) throw new Error("this task isn't known to Ducter");
      const who = { role: "task", taskId } as const;
      const key = str(a.connection), action = str(a.action), question = str(a.question), goLabel = str(a.goLabel), account = str(a.account) || undefined;
      if (!action || !question || !goLabel) return "connection_ask needs connection, action, input, question and goLabel.";
      const c = connections.list(who).find((x) => x.id === key || x.name === key);
      if (!c?.granted) return `${key || "That connection"} isn't shared with this task. Tell the partner what you need it for (report_to_main).`;
      let input: unknown;
      try {
        input = jsonArg(a.input, "input") ?? {};
      } catch (err) {
        return (err as Error).message;
      }
      if ((await connections.classify(c.id, action)) === "read") return `${action} only reads: call connection_read.`;
      if (/^googlecalendar\./i.test(action) && o.calendars()) return "Calendar changes have their own card, which the partner makes: say what to change in your report.";
      const wrong = await connections.inputProblem?.(c.id, action, input);
      if (wrong) return wrong;
      let files: { input: unknown } | { error: string };
      try {
        files = await takeFiles(taskId, (card.place as { device?: string } | undefined)?.device || "local", input);
      } catch (err) {
        files = { error: `the file couldn't be read (${clip((err as Error).message, 160)})` };
      }
      if ("error" in files) return `Nothing was put on a card: ${files.error}.`;
      const goes = goesOut(files.input, lang(), account);
      const full = goesText(goes, lang());
      if (full.length > WORDS_MAX) return `That is ${full.length} characters, more than anyone reads on a card. Shorten it, or attach the long part as a file.`;
      const decisionId = "d_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
      // Its own card still open is the draft before this one.
      for (const id of decisions.pendingOf(taskId)) if (decisions.get(id)?.write) decisions.close(id);
      const staged = connections.stage(c.id, action, files.input, decisionId, account, { wake: "none", taskId });
      if (!staged.ok) return staged.error;
      const body: Bodies["report"] = {
        taskId,
        state: "needs_input",
        summary: clip(question, 600),
        questions: [{ id: "connection-ask", text: `${question}\n\n${full}`, default: goLabel, blocking: true, reversible: false, write: { ...staged.write, decisionId, ask: question, goes } }],
        evidence: [],
        ...(staged.media ? { media: staged.media } : {}),
      };
      log.append({ persona: card.persona, stream: `task:${taskId}`, origin: "task", kind: "report", body });
      tasks.setState(taskId, "needs_you", (card.residency as never) ?? "hot");
      return `The user has it on a card${staged.media ? ` with ${staged.media.map((m) => m.name).join(", ")}` : ""}. Nothing has been sent. End your turn now (no report needed); Ducter does it on their Go and tells you. Don't send it another way.`;
    },
    // Listed like connection_read, before anything is shared: an agent reads its tools once, at its
    // start, and the partner may share the mailbox after. What isn't shared is refused above.
    () => connections.list({ role: "partner" }).some((x) => x.source !== "public"),
  );

  const outcome = (b: Bodies["connection_call"]): string => {
    const what = `${b.action} on ${b.connection}`;
    if (b.state === "done") return `The user said Go and it went out: Ducter ran ${what}, once${b.summary ? ` (${clip(b.summary, 200)})` : ""}. Don't send it again, here or any other way. Carry on, and report.`;
    if (b.lost) return `The user said Go, and Ducter ran ${what}, but no answer came back (${clip(b.error, 160)}): it may or may not have gone out. Look first with connection_read (the sent mail, the thread). Ask again only if it isn't there, and say so on the card.`;
    return `The user said Go, but it didn't go out: ${what} answered "${clip(b.error, 300)}". Fix what it says and call connection_ask again; the user sees the new card. If the connection can't do it, say so in your report and ask before you use any other way.`;
  };
  let stopped = false;
  const tell = async (taskId: string, text: string) => {
    // Right after a restart the runner isn't up yet.
    for (let i = 0; i < 12 && !stopped; i++) {
      try {
        return void (await o.send(taskId, text));
      } catch (err) {
        if (i === 11) console.warn(`[connection-ask] ${taskId} didn't hear what came of its write: ${(err as Error).message}`);
        await Bun.sleep(Math.min(500 * 2 ** i, 10_000));
      }
    }
  };
  const off = log.subscribe((e) => {
    if (e.kind !== "connection_call") return;
    const b = e.body as Bodies["connection_call"];
    if (b.staged && b.taskId && (b.state === "done" || b.state === "failed")) void tell(b.taskId, outcome(b));
  });
  connections.recoverTaskWrites?.();
  return { stop: () => ((stopped = true), off()) };
}

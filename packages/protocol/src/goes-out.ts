// D1134: what a write in the person's account sends, as its card shows it: read from the action's own
// input by code, never from the model's description of it.
import { FILE_REF, type GoesOut } from "./connection-files.ts";
import { words } from "./lang.ts";

/** A field's name as people say it, how a list and a label read. */
const LABELS = {
  zh: { to: "收件人", cc: "抄送", bcc: "密送", subject: "主题", account: "用这个账号", channel: "频道", and: "、", colon: "：" },
  en: { to: "To", cc: "Cc", bcc: "Bcc", subject: "Subject", account: "From the account", channel: "Channel", and: ", ", colon: ": " },
};
export type GoesLang = Parameters<typeof words>[1];
/** The message itself: shown as it is, last, with no label. */
const BODY = new Set(["body", "text", "message", "content", "html", "htmlbody", "textbody", "messagebody", "bodytext", "bodyhtml", "comment", "markdown", "plain"]);

/** Other names services give a field people know. */
const SAME: Record<string, string> = { recipientemail: "to", extrarecipients: "to", recipient: "to", recipients: "to", fromemail: "account" };

/** The service's own handles, nothing a person reads: the thread or message it answers. */
const HANDLE = /^(thread|message|conversation|parent|reply|in_?reply_?to)[a-z_]*id$/i;

/** What goes out, from the input itself: who, the other fields, then the words. Files show on the card. */
export function goesOut(input: unknown, lang: GoesLang, account?: string): GoesOut {
  const head: [number, GoesOut["facts"][number]][] = [], body: string[] = [];
  const L: Record<string, string> = words(LABELS, lang);
  const order = ["to", "cc", "bcc", "channel", "subject"];
  const put = (path: string, key: string, v: string) => {
    const k = SAME[key.toLowerCase()] ?? key.toLowerCase();
    if (BODY.has(k)) return void body.push(v);
    if (HANDLE.test(key)) return;
    const label = L[k] && k !== "and" && k !== "colon" ? L[k]! : path;
    // Everyone it goes to reads as one line.
    const same = head.find(([, f]) => f.label === label);
    if (same) return void (same[1].value += L.and + v);
    head.push([order.includes(k) ? order.indexOf(k) : 9, { label, value: v }]);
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
export const goesText = (g: GoesOut, lang: GoesLang): string => [g.facts.map((f) => `${f.label}${words(LABELS, lang).colon}${f.value}`).join("\n"), g.text].filter(Boolean).join("\n\n");

/** Whether it is words to someone (a mail, a post), which its card shows whole; a changed setting is not. */
export const isMessage = (g: GoesOut): boolean => !!g.text;

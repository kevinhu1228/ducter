// D-PENDING-578 (#578): where a remote MCP server's sign-in page sends the person back
// (`/oauth/callback?code=…&state=…`). Answered before the device gate: the browser that comes
// back carries no device token. The `state` is the secret (random, single use, ten minutes, bound
// to the one waiting sign-in), and the code is worthless without the PKCE verifier only the home
// holds. The page says how it ended in a line and asks for nothing; the card in Ducter changes by
// itself (connection_signin frames).

import type { SignInView } from "@ducter/protocol";
import { OAUTH_CALLBACK_PATH } from "./connections.ts";

type Finish = (p: { state: string; code?: string; error?: string }) => Promise<SignInView | undefined>;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type Ending = "done" | "denied" | "expired" | "failed" | "unknown";
const HTML_LANG = { zh: "zh-CN", en: "en" } as const;

const WORDS: Record<"zh" | "en", Record<Ending, (name: string) => [string, string]>> = {
  zh: {
    done: (n) => [`已连上 ${n}`, "可以关掉这一页，回到 Ducter。"],
    denied: (n) => [`没有连上 ${n}`, "你在登录页上没同意，什么都没连。"],
    expired: (n) => [`没有连上 ${n}`, "这次登录超过了十分钟。回到 Ducter 再试一次。"],
    failed: (n) => [`没有连上 ${n}`, "回到 Ducter 再试一次。"],
    unknown: () => ["这个登录链接用不了了", "它已经用过，或者过期了。回到 Ducter 再试一次。"],
  },
  en: {
    done: (n) => [`${n} is connected`, "You can close this page and go back to Ducter."],
    denied: (n) => [`${n} isn't connected`, "You declined on the sign-in page, so nothing was connected."],
    expired: (n) => [`${n} isn't connected`, "The sign-in took longer than ten minutes. Go back to Ducter and try again."],
    failed: (n) => [`${n} isn't connected`, "Go back to Ducter and try again."],
    unknown: () => ["This sign-in link no longer works", "It was used already, or it expired. Go back to Ducter and try again."],
  },
};

/** The page's language: the browser's first choice, zh or en. */
export const langOf = (accept: string | null): "zh" | "en" => (/^\s*zh/i.test(accept ?? "") ? "zh" : "en");

/** The page: Ducter's own paper, ink and card (app.css's tokens), one title and one line. */
export function callbackPage(ending: Ending, name: string, lang: "zh" | "en"): string {
  const [title, line] = WORDS[lang][ending](esc(name));
  return `<!doctype html><html lang="${HTML_LANG[lang]}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ducter</title><link rel="stylesheet" href="/app/app.css"><style>html,body{height:auto;overflow:auto}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font-family:var(--font)}main{box-sizing:border-box;width:min(28rem,calc(100vw - 2*var(--s4)));padding:var(--s6) var(--s5);background:var(--surface);border-radius:var(--r-lg);box-shadow:var(--base)}h1{margin:0 0 var(--s2);font-size:var(--lg);font-weight:700;line-height:1.3}p{margin:0;font-size:var(--md);line-height:1.5;color:var(--ink-soft)}</style></head><body><main role="status"><h1>${title}</h1><p>${line}</p></main></body></html>`;
}

/** Answers `/oauth/callback`; undefined for any other path. */
export async function handleOAuthCallback(req: Request, finish: Finish | undefined): Promise<Response | undefined> {
  const url = new URL(req.url);
  if (url.pathname !== OAUTH_CALLBACK_PATH) return;
  const headers = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff" };
  if (req.method !== "GET") return new Response("method not allowed", { status: 405 });
  const lang = langOf(req.headers.get("accept-language"));
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? undefined;
  const error = url.searchParams.get("error") ?? undefined;
  const v = finish && state ? await finish({ state, ...(code ? { code } : {}), ...(error ? { error } : {}) }) : undefined;
  if (!v) return new Response(callbackPage("unknown", "", lang), { status: 400, headers });
  const ending: Ending = v.state === "done" || v.state === "denied" || v.state === "expired" ? v.state : "failed";
  return new Response(callbackPage(ending, v.name, lang), { status: ending === "done" ? 200 : 400, headers });
}

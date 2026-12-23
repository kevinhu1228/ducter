// D405: 小应用 / Apps (design/apps.md). A small app the partner makes for the person from one
// sentence ("给我做个记北京出差花销的小应用"), kept on the home, reopened on the Mac, the web and the
// phone, changed by talking. One HTML file, run in a sandbox with no network: everything it keeps
// goes through ducter.get/set (on the home, so every device sees the same numbers), and the one
// way out is ducter.ask, which puts the app's words in the conversation for the partner, where
// anything outward still waits for the person's Go.
import { APP_GLYPHS, APP_ICON_WORDS } from "./app-glyphs.ts";
import { APP_BOARD_CSS, APP_BOARD_JS } from "./app-board.ts";
import { APP_VIEWS_CSS, APP_VIEWS_JS } from "./app-views.ts";
import { APP_POINT_JS } from "./app-point.ts";
import { appRowsInMarkup } from "./app-lift.ts";
import { words, type LangTag } from "./lang.ts";

/** A whole app, in characters: a small app is a few thousand; this stops a runaway file. */
export const APP_HTML_MAX = 200_000;
/** All of an app's data, as JSON characters. */
export const APP_DATA_MAX = 500_000;
/** A key's length. */
export const APP_KEY_MAX = 64;
/** An app's name, in characters. */
export const APP_NAME_MAX = 40;
/** At most this many apps per partner: a shelf, not a store. */
export const APPS_MAX = 40;
/** How many earlier versions the home keeps (改回去 / Undo the change goes back one at a time). */
export const APP_VERSIONS_KEPT = 10;
/** ducter.ask: one at a time, at most this many an hour per app (a loop in an app can't spend the person's model). */
export const APP_ASKS_PER_HOUR = 20;
/** An ask's words, in characters. */
export const APP_ASK_MAX = 2000;
/** D407: a task's writes into an app it fills (app_data calls), at most this many an hour per app. */
export const APP_TASK_WRITES_PER_HOUR = 60;
/** D407: keys one app_data call may set or remove. */
export const APP_TASK_KEYS_PER_CALL = 40;
/** D410: the one line an app says of itself on its shelf tile (ducter.summary), in characters. */
export const APP_SUMMARY_MAX = 80;
/** D410: a deleted app can be brought back for this long (its card's 撤销 / Undo, the shelf's toast). */
export const APP_REMOVED_DAYS = 30;
/**
 * D410, D422: the marks an app's tile can carry (drawn, never an emoji; app-glyphs.ts), the partner's
 * pick by what the app is about; else the one its own words point to (appIcon).
 */
export type AppIcon = keyof typeof APP_GLYPHS;
export const APP_ICONS = Object.keys(APP_GLYPHS) as AppIcon[];
/** D410: the tiles' clay tints: the person's muted clays (D285), never a state's colour. */
export const APP_TINTS = ["clay", "sand", "sage", "mist", "lilac", "stone"] as const;
export type AppTint = (typeof APP_TINTS)[number];
/** D410: an app's tint: its own, else one picked from its id (the same on every device). */
export function appTint(m: { id: string; tint?: string }): AppTint {
  if (m.tint && (APP_TINTS as readonly string[]).includes(m.tint)) return m.tint as AppTint;
  let h = 0;
  for (const ch of m.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return APP_TINTS[h % APP_TINTS.length]!;
}
/**
 * D410, D422: an app's mark: its own, else the review board's board, else the one its name or the
 * sentence it was made from points to (出差花销: a suitcase), else the window.
 */
export function appIcon(m: { icon?: string; kind?: string; name?: string; ask?: string }): AppIcon {
  if (m.icon && m.icon in APP_GLYPHS && m.icon !== "window") return m.icon as AppIcon;
  if (m.kind === "reviews") return "board";
  return appIconFor(m.name ?? "") ?? appIconFor(m.ask ?? "") ?? "window";
}
/** D422: the mark some words point to (APP_ICON_WORDS, in order), or none. */
export function appIconFor(words: string): AppIcon | undefined {
  if (!words.trim()) return undefined;
  return APP_ICON_WORDS.find(([, re]) => re.test(words))?.[0];
}
/** D410: an app's own line, cleaned: one line, clipped. */
export function appSummary(s: unknown): string {
  // D990: a Chinese line keeps its full-width comma ("2 笔,合计" → "2 笔，合计"); a number's own comma stays.
  const one = String(s ?? "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();
  // D291: never facts joined with a middle dot, even in a line an app said before the check: it becomes a comma.
  const han = /\p{Script=Han}/u.test(one);
  const cs = [...(han ? one.replace(/\s*(?<!\d),\s*|(?<=\d),\s+|(?<=\d),(?=\p{Script=Han})|\s*[\u00b7\u2022]\s*/gu, "，") : one.replace(/\s+[\u00b7\u2022]\s+/g, ", "))];
  return cs.length > APP_SUMMARY_MAX ? cs.slice(0, APP_SUMMARY_MAX - 1).join("") + "…" : cs.join("");
}

/** D407: the task that fills an app each round (it writes the app's data, never its code). */
export interface AppTask {
  id: string;
  title: string;
  /**
   * D1013: the Keep was made with the app, for it (the app keeps itself current): its states name no
   * Keep ("18:00 再更新", never 「{name}」…), and deleting the app pauses it (Undo resumes it).
   */
  own?: true;
}

/**
 * D1044: one thing a mini app reads through the home, by its name (`ducter.read(name)`): a GET of
 * GitHub's API with the home's own sign-in, one public page or JSON on the web, a search of the
 * person's Mem, or Ducter's own tasks or Autos. Declared on the app; the person's Go once on a card
 * lets every read the app declares (a changed list asks again). Never a write: anything outward is a Go card.
 */
export type AppRead =
  | { name: string; kind: "github"; path: string }
  | { name: string; kind: "web"; url: string }
  | { name: string; kind: "mem"; query: string }
  | { name: string; kind: "ducter"; what: "tasks" | "autos"; /** D1105: it may also change them (tasks only; ducter.act), after the person's Go. */ change?: true };

/**
 * D1105: what an app may do to one of the person's tasks (ducter.act), each the person's own gesture
 * elsewhere and each undone in one tap. Anything that talks to an agent or starts work goes through the
 * task's page or the New task sheet (ducter.open); anything outward through ducter.ask.
 */
export const APP_ACTS = ["finish", "continue", "pause", "put_down", "keep_going", "pin", "unpin"] as const;
export type AppAct = (typeof APP_ACTS)[number];
/** D1105: one app's acts a minute (a person dragging cards stays far under). */
export const APP_ACTS_PER_MINUTE = 30;

/** D1105: one of the person's tasks as an app reads it (kind ducter, what tasks). */
export interface AppTaskRow {
  id: string;
  title: string;
  /** Where it stands, for a board: it waits for them, it is worked on (or waits for something that
   *  comes back by itself), a round is done and they are still in it, or it is over. */
  stage: "needs" | "working" | "going" | "done";
  /** The registry's own word (working, needs_you, done, failed, dropped …). */
  state: string;
  /** One line on it now: what it waits for, else what it last came to. */
  line?: string;
  project?: string;
  agent?: string;
  updatedAt: string;
  pinned?: true;
  /** Asked to finish while it works: it does when this round ends. */
  ending?: true;
}
/** D1044: the most reads one app declares. */
export const APP_READS_MAX = 8;
/** D1044: one app's reads an hour (a page that reads on open and every few minutes stays far under). */
export const APP_READS_PER_HOUR = 240;
/** D1044: the most of a read's answer an app gets back (characters of JSON or text). */
export const APP_READ_MAX = 400_000;
/** D1044: a GitHub path an app may GET: a repository's, a search, an org's or a user's. */
export const APP_GITHUB_PATH = /^(repos|search|orgs|users)\/[\w.\-/%?=&,:+*@~]+$/;

/** D1044: an app's declared reads, read again by the home (the partner's word is never trusted as is). */
export function appReads(x: unknown): { ok: true; reads: AppRead[] } | { ok: false; error: string } {
  if (x === undefined || x === null) return { ok: true, reads: [] };
  if (!Array.isArray(x)) return { ok: false, error: "reads is a list" };
  if (x.length > APP_READS_MAX) return { ok: false, error: `at most ${APP_READS_MAX} reads` };
  const out: AppRead[] = [];
  const names = new Set<string>();
  for (const r of x) {
    const o = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    const name = typeof o.name === "string" ? o.name.trim() : "";
    if (!/^[\w-]{1,40}$/.test(name)) return { ok: false, error: "each read has a name: letters, digits, - or _ (it is what ducter.read takes)" };
    if (names.has(name)) return { ok: false, error: `two reads named ${name}` };
    names.add(name);
    if (o.kind === "github") {
      const path = typeof o.path === "string" ? o.path.trim().replace(/^\/+/, "") : "";
      if (!APP_GITHUB_PATH.test(path) || path.includes("..")) return { ok: false, error: `${name}: a GitHub path is repos/…, search/…, orgs/… or users/… (a GET of GitHub's API)` };
      out.push({ name, kind: "github", path });
    } else if (o.kind === "web") {
      const url = typeof o.url === "string" ? o.url.trim() : "";
      let u: URL | undefined;
      try {
        u = new URL(url);
      } catch {}
      if (!u || !/^https?:$/.test(u.protocol) || !appPublicHost(u.hostname)) return { ok: false, error: `${name}: a web read is one public http(s) address` };
      out.push({ name, kind: "web", url: u.toString() });
    } else if (o.kind === "mem") {
      const query = typeof o.query === "string" ? o.query.trim().slice(0, 300) : "";
      if (!query) return { ok: false, error: `${name}: a Mem read has a query` };
      out.push({ name, kind: "mem", query });
    } else if (o.kind === "ducter") {
      if (o.what !== "tasks" && o.what !== "autos") return { ok: false, error: `${name}: a Ducter read is what: tasks or autos` };
      if (o.change === true && o.what !== "tasks") return { ok: false, error: `${name}: only tasks can be changed` };
      out.push({ name, kind: "ducter", what: o.what, ...(o.change === true ? { change: true as const } : {}) });
    } else return { ok: false, error: `${name}: kind is github, web, mem or ducter` };
  }
  return { ok: true, reads: out };
}

/** D1105: only Ducter's own, only looked at: the app is theirs, on their home, and can send nothing out; no card asks. */
export const appReadsOwn = (reads: AppRead[] | undefined): boolean => !!reads?.length && reads.every((r) => r.kind === "ducter" && !r.change);
/** D1105: may this read run now: Ducter's own beside nothing from outside, or the person's Go for exactly this list. */
export const appReadLet = (m: Pick<AppMeta, "reads" | "readsOk">, r: AppRead): boolean => m.readsOk === appReadsSig(m.reads) || (r.kind === "ducter" && m.reads!.every((x) => x.kind === "ducter"));

/** D1044: a host a web read may reach: never this computer, a private network or a link-local address. */
export function appPublicHost(h: string): boolean {
  const host = h.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (/^(127|10|0)\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)) return false;
  if (host.includes(":")) return !(host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80"));
  return host.includes(".");
}

/** D1044: the reads as one stable string: the person's Go is for exactly these. */
export const appReadsSig = (reads: AppRead[] | undefined): string => JSON.stringify((reads ?? []).map((r) => ({ ...r })).sort((a, b) => a.name.localeCompare(b.name)));

/** D1044: what one read reaches, in the person's words, for the card that asks their Go. */
const READ_WORDS = {
  en: { github: (p: string) => `GitHub: ${p}`, web: (h: string) => `The web: ${h}`, mem: (q: string) => `Your Mem: a search for "${q}"`, tasks: "Your tasks in Ducter", change: "Your tasks in Ducter, and change them: finish, continue, pause, put down, keep going, pin", autos: "Your Autos in Ducter" },
  zh: { github: (p: string) => `GitHub：${p}`, web: (h: string) => `网页：${h}`, mem: (q: string) => `你的 Mem：搜「${q}」`, tasks: "Ducter 里你的任务", change: "Ducter 里你的任务，也能改它们：做完、接着做、暂停、放下、留在前面、置顶", autos: "Ducter 里你的 Auto" },
};
export function appReadWords(r: AppRead, lang: string): string {
  const w = words(READ_WORDS, lang as LangTag);
  switch (r.kind) {
    case "github":
      return w.github(r.path);
    case "web":
      return w.web(new URL(r.url).host);
    case "mem":
      return w.mem(r.query);
    case "ducter":
      return r.what === "tasks" ? (r.change ? w.change : w.tasks) : w.autos;
  }
}

export interface AppMeta {
  id: string;
  name: string;
  /** The partner it belongs to (its persona id). */
  persona: string;
  /** When it was made and last changed, including a fill of its data (ISO). */
  made: string;
  updated: string;
  /** 1 when made; +1 at each change (an undo is a change too). */
  version: number;
  /** The HTML's size, in characters. */
  size: number;
  /** When it was last opened on any device (ISO). */
  opened?: string;
  /** D636: the first time its data was filled (a screen, a task or the partner): its card
   *  stands once, at the make or at this first fill, never after every later fill. */
  filled?: string;
  /** D1014: when a task's or Keep's round last wrote its data (app_data): the time its tile says it updated. */
  fed?: string;
  /** The person's words it was made from. */
  ask?: string;
  /** What the last change was, in the partner's own short words ("加了合计"). */
  note?: string;
  /** An earlier version exists to go back to. */
  back?: true;
  /** D407: the routine task that keeps it current (its rounds write the data). */
  task?: AppTask;
  /** D612, legacy: every task whose work an old reviews board showed (`task` is the first); never written now. */
  tasks?: AppTask[];
  /** D612: the Keep whose rounds fill it (a task per round writes app_data; a board or any app may follow a Keep). */
  keep?: AppTask;
  /** D407, legacy: an app made from the old review-board template (D624: no longer offered; kept as the person's app, its data untouched). */
  kind?: "reviews";
  /**
   * D612: it shows a task's or a Keep's work but is not given to it: a snapshot, never kept
   * current. The app says 截至 {time} and the partner says it is a snapshot.
   */
  snapshot?: true;
  /** D410: the one line the app says of itself (ducter.summary, or the partner's when it made or filled it): "3 笔，合计 ¥1,698". */
  summary?: string;
  /** D410: its mark and its clay tint on the shelf (the partner's pick; else the window and a tint from its id). */
  icon?: AppIcon;
  tint?: AppTint;
  /** D410: pinned: first on the shelf, and in the strip at the top of the conversation. */
  pinned?: true;
  /** D1044: what it reads through the home (ducter.read), as declared. */
  reads?: AppRead[];
  /** D1044: the reads the person said Go to (appReadsSig); a read runs only while it matches. */
  readsOk?: string;
  /** D422: its page threw when it ran (that version; a new version clears it): the first words of the error. */
  broke?: { text: string; at: string; version: number };
  /** D422: what it is doing now, worked out by the home on every list (never kept): AppLive. */
  live?: AppLive;
  /**
   * D562: where this home serves the app's own icon and Home Screen manifest, worked out on every
   * list (never kept): `/app-icon/<id>/<key>/` + `icon-<size>.png` (a Home Screen's and the Dock's), `manifest.webmanifest`.
   */
  home?: string;
  /** D1105: its page is a board's (k-app wide): a client opens it with room for its columns. Worked out on every list. */
  wide?: true;
}

/**
 * D422: an app's state, one truth for its tile, its window and the partner. The home works it out
 * from Ongoing (the task that keeps it current), the conversation (a change asked for and not yet
 * answered) and the app itself (its page threw; it was made before the kit). Absent: nothing to say.
 */
export interface AppLive {
  /** A repeating task keeps it current: which, how it stands, when it last updated it and when it will next. `ended`: the task or Keep it follows has ended (the app says 已停止更新, 截至 {last}). */
  kept?: { task?: string; keep?: string; title: string; state: "running" | "resting" | "paused" | "failed" | "ended"; last?: string; next?: string; why?: string; of: { kind: "routine" | "task" | "keep"; id: string } };
  /** D612: it shows work it does not follow (a snapshot); the time its numbers are from. */
  snapshot?: { at: string };
  /** The person asked the partner to change it and the answer hasn't come yet (since when). */
  changing?: { since: string };
  /** Its page threw when it ran: the first words of the error (fixes: ask the partner, or go back a version). */
  broke?: { text: string };
  /** It was made before the kit (the system's grey controls, no kit): 换成新样子 / Give it the new look. */
  old?: true;
  /** D431: rows of the person's items written into its markup, not its data (the partner moves them when it next changes it; no line of its own). */
  inFile?: number;
}

/**
 * D422: the one thing an app's tile and window say about its state, the most urgent first: being
 * changed now; its page broke; its task failed or is paused or running; it still has the old look;
 * a task will update it next; else nothing (plain: when it last changed). The Mac's StateOf is the same.
 */
export type AppState = "changing" | "broke" | "kept_failed" | "kept_paused" | "kept_running" | "kept_ended" | "old" | "kept_next" | "plain";
export function appState(m: Pick<AppMeta, "live">): AppState {
  const l = m.live;
  if (l?.changing) return "changing";
  if (l?.broke) return "broke";
  if (l?.kept?.state === "failed") return "kept_failed";
  if (l?.kept?.state === "paused") return "kept_paused";
  if (l?.kept?.state === "running") return "kept_running";
  if (l?.kept?.state === "ended") return "kept_ended";
  if (l?.old) return "old";
  if (l?.kept) return "kept_next";
  return "plain";
}

/** D612: every task an app follows (a board may show more than one review task's work). */
export const appTasks = (m: Pick<AppMeta, "task" | "tasks">): AppTask[] => {
  const all = [...(m.task ? [m.task] : []), ...(m.tasks ?? [])];
  const seen = new Set<string>();
  return all.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
};

/** D422: a file's look problems only (the lint's kit rules): an app made before the kit has some. */
export function appKitIssues(html: string): string[] {
  return appLint(html).filter((x) => /native <select>|number stepper|date or time picker|doesn't use the kit/.test(x));
}

/**
 * D410: a first app to make, while the shelf is empty: what the person could say, in both
 * languages, drawn from what the home knows (a trip coming up, a routine that repeats), else a
 * plain everyday one. A tap sends `say` as the person's own words.
 */
export interface AppIdea {
  say: { zh: string; en: string };
  /** Why this one: "你 11/20 去北京" (absent for an everyday one). */
  why?: { zh: string; en: string };
  icon: AppIcon;
}

/** An app as a client opens it: the document to run (the home composes it, bridge included) and its data. */
export interface AppOpen extends AppMeta {
  doc: string;
  /** The web's frame: this home's path for the app under its own policy (by a one-app token, 30 minutes). */
  src?: string;
  data: Record<string, unknown>;
}

/** What a partner message carries when it made or changed an app (ai_msg.app): the card under its words. */
export interface AppCard {
  id: string;
  name: string;
  version: number;
  /** D410: removed: deleted on the person's word (the card offers 撤销 / Undo for APP_REMOVED_DAYS). */
  change: "made" | "changed" | "data" | "removed";
}

/** user_msg.app: the person's words about one app (typed in its sheet), or the app's own ask (ask = its ref). */
export interface AppRef {
  id: string;
  name: string;
  /** Set when the app asked through ducter.ask: the ref its answer is matched by. */
  ask?: string;
}

/** ai_msg.appAnswer: this message answers an app's ask; the app gets its words. */
export interface AppAnswer {
  id: string;
  ask: string;
}

export type AppsClientFrame =
  // The apps list (answered by apps; it also comes after the welcome and on every change).
  | { t: "apps" }
  // Open one: answered by app_open (doc composed for this client: "message" = an iframe's
  // postMessage, "fetch" = the Mac's own scheme); dark and lang set the look it starts with.
  | { t: "app_open"; id: string; transport?: "message" | "fetch"; dark?: boolean; lang?: string }
  // The app wrote a key (value null deletes it): every device with it open hears app_data.
  | { t: "app_put"; id: string; key: string; value: unknown }
  // The app asked the partner (ducter.ask): logged as the person's message from the app.
  | { t: "app_ask"; id: string; text: string; ref: string }
  // 改回去 / Undo the change: the version before the last one comes back (a new version).
  | { t: "app_back"; id: string }
  // 删掉 / Delete: the app and its data go (its messages stay in the conversation as a record).
  // D410: kept APP_REMOVED_DAYS to bring back (app_restore), then gone.
  | { t: "app_remove"; id: string }
  // D410: 撤销 / Undo a delete: the app and its data come back as they were.
  | { t: "app_restore"; id: string }
  // D410: the shelf's 「⋯」: 改名 / Rename, 置顶 / Pin, 不再自动更新 / Stop updating it (untask).
  | { t: "app_set"; id: string; name?: string; pinned?: boolean; untask?: true }
  // D410: the app's own line for its tile (ducter.summary).
  | { t: "app_summary"; id: string; text: string }
  // D422: the app's page threw (the bridge's error): kept on that version, shown with a fix.
  | { t: "app_error"; id: string; version: number; text: string }
  // D1044: the app reads one of its declared reads (ducter.read): answered by app_read_result.
  | { t: "app_read"; id: string; name: string; ref: string }
  // D1105: ducter.act: one of APP_ACTS on one task, or undo of the act that answered this undo id. Answered by app_read_result.
  | { t: "app_act"; id: string; ref: string; act?: AppAct; task?: string; undo?: string };

export type AppsServerFrame =
  // ideas (D410): while there are none, up to three things to say for a first one, from what the home knows.
  | { t: "apps"; apps: AppMeta[]; ideas?: AppIdea[] }
  | { t: "app_open"; id: string; app?: AppOpen; gone?: true }
  // A key changed (by the app on another device, by the partner, or by the task that fills it, D407): by says who.
  | { t: "app_data"; id: string; key: string; value: unknown; by: "app" | "partner" | "task" }
  // An ask refused before it reached the partner (busy: one is waiting; limit: too many this hour).
  | { t: "app_ask_refused"; id: string; ref: string; why: "busy" | "limit" | "gone" | "empty" }
  // D1105: what these reads answered has changed: the open app reads them again (ducter.watch). Said once per read.
  | { t: "app_stale"; id: string; names: string[] }
  // D1044: a read's answer (and D1105 an act's): its value (JSON, or a page's text), or why not (waiting: the person hasn't said Go yet).
  | { t: "app_read_result"; id: string; ref: string; ok: boolean; value?: unknown; at?: string; why?: "unknown" | "waiting" | "limit" | "failed" | "gone"; message?: string };

/** D407: what ducter.open may show: one pull request's draft (owner/repo#n). */
export function appShowRef(x: unknown): string | undefined {
  const d = x && typeof x === "object" ? (x as { draft?: unknown }).draft : undefined;
  return typeof d === "string" && /^[\w.-]+\/[\w.-]+#\d+$/.test(d) ? d : undefined;
}

/** D1012: the most text an app may put in New task's field. */
export const APP_NEWTASK_MAX = 4000;
/** D1012: a task id as an app may name one. */
export const APP_TASK_ID = /^[a-z0-9][a-z0-9_-]{3,31}$/i;

/**
 * D407, D1012: what ducter.open may show, read again by the window around the app (the page's own
 * check is never trusted): one pull request's draft, one task's page, or Ducter's own New task sheet
 * with text in its field. Nothing here starts anything: the person's tap in Ducter's sheet does.
 */
export type AppShow = { draft: string } | { taskId: string } | { newTask: { text: string } } | { url: string };
export function appShow(x: unknown): AppShow | undefined {
  if (!x || typeof x !== "object") return undefined;
  const draft = appShowRef(x);
  if (draft) return { draft };
  // D1044: a link in the app opens in the person's own browser (http or https, never this computer's).
  const url = (x as { url?: unknown }).url;
  if (typeof url === "string") {
    try {
      const u = new URL(url);
      return /^https?:$/.test(u.protocol) && appPublicHost(u.hostname) ? { url: u.toString() } : undefined;
    } catch {
      return undefined;
    }
  }
  const o = x as { taskId?: unknown; newTask?: unknown };
  if (typeof o.taskId === "string" && APP_TASK_ID.test(o.taskId)) return { taskId: o.taskId };
  const nt = o.newTask && typeof o.newTask === "object" ? (o.newTask as { text?: unknown }).text : undefined;
  if (typeof nt !== "string") return undefined;
  const text = [...nt.replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n\t]/gu, "").trim()].slice(0, APP_NEWTASK_MAX).join("").trim();
  // D1105: no words is a plain New task (a board's 新任务): the sheet, empty.
  return { newTask: { text } };
}

/** D1012: a window opens at most one thing a second and twenty a minute for one app (D1105: a board's cards are opened one after another). */
export function appShowPace(times: number[], now: number): boolean {
  const recent = times.filter((t) => now - t < 60_000);
  times.length = 0;
  times.push(...recent);
  if (recent.length >= 20 || (recent.length && now - recent[recent.length - 1]! < 1000)) return false;
  times.push(now);
  return true;
}

/** A key the bridge accepts: short, printable. */
export function appKeyOk(key: unknown): key is string {
  return typeof key === "string" && key.length > 0 && key.length <= APP_KEY_MAX && !/[\p{Cc}]/u.test(key);
}

/** An app's name, cleaned: one line, clipped. */
export function appName(s: string): string {
  const cs = [...String(s ?? "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim()];
  return cs.length > APP_NAME_MAX ? cs.slice(0, APP_NAME_MAX - 1).join("") + "…" : cs.join("");
}

/** What a file may not do, said back to the partner (the sandbox blocks it anyway; these break the app silently). */
export function appLint(html: string): string[] {
  const out: string[] = [];
  // D410: the kit's controls, never the system's grey ones (they break the clay look).
  // D421: a select is the kit's clay one (<select class="k-select">), never the system's grey one.
  if (/<select\b(?![^>]*\bclass\s*=\s*["'][^"']*\bk-select\b)/i.test(html)) out.push(`uses a native <select>: use the kit's chips, <div class="k-chips"><button class="k-chip" aria-pressed="true">…</button></div>, or for a longer list the kit's <select class="k-select">`);
  if (/<input\b[^>]*\btype\s*=\s*["']?number\b/i.test(html)) out.push(`uses a number stepper (type=number): use <input class="k-num" inputmode="decimal">`);
  if (/<input\b[^>]*\btype\s*=\s*["']?(date|time|datetime-local|month|week)\b/i.test(html)) out.push(`uses a date or time picker (the system's grey one): use chips (今天, 昨天, the times they said) or a k-input`);
  // D431: the person's things live in its data (every device; the partner reads and fills them), never written in as markup.
  const rows = appRowsInMarkup(html);
  if (rows >= 2) out.push(`writes ${rows} rows into the markup: keep the items in data (the app tool's data) and draw the rows from ducter.get in the script`);
  if (!/class\s*=\s*["'][^"']*\bk-app\b/.test(html)) out.push(`doesn't use the kit: put it all in <main class="k-app">, the total or the state first in a .k-sum`);
  if (/<(script|link|img|iframe|source|audio|video)\b[^>]*\b(src|href)\s*=\s*["']?(https?:)?\/\//i.test(html)) out.push("loads something from the internet (a CDN script, a font, a picture by URL): nothing outside the file loads; inline it or draw it");
  if (/@import\s+url\(\s*["']?https?:/i.test(html)) out.push("imports a stylesheet from the internet: inline the CSS");
  if (/\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket|EventSource\(/.test(html)) out.push("calls the network (fetch, XHR, WebSocket): it has none of its own; declare what it reads (the app tool's reads) and call ducter.read(name), or have the partner put data in");
  if (/\blocalStorage\b|\bsessionStorage\b|indexedDB/.test(html)) out.push("uses browser storage: it throws in the sandbox; keep data with ducter.get/ducter.set");
  if (/(^|[^.\w])(alert|confirm|prompt)\s*\(/.test(html)) out.push("uses alert/confirm/prompt: blocked in the sandbox; draw the question in the page");
  // D1044: a link opens in the person's browser (an <a href>, a [data-url], ducter.open({ url })); a window of its own never.
  if (/\bwindow\.open\s*\(/.test(html)) out.push("opens a window (window.open): blocked; use an <a href> or ducter.open({ url }), which opens in their browser");
  // D1044: the kit is the default, never a cage: an app may draw its own look, in Ducter's tokens (var(--d-*)).
  // D291: each fact its own element, in the file as on the screen.
  if (/\s[\u00b7\u2022]\s/.test(html.replace(/<style\b[\s\S]*?<\/style>/gi, "").replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ""))) out.push("joins facts with a middle dot: give each fact its own element (a k-row-sub, a span of its own), and say a shelf line in words");
  return out;
}

/** D990: the kit's own classes an app's <style> draws again (a rule that starts with one). */
export function appKitRedrawn(html: string): string[] {
  const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1] ?? "").join("\n");
  const kit = /(?:^|[}\s,;])\.(k-(?:app|sum|sum-label|sum-value|sum-sub|sum-next|card|h|list|row|row-main|row-sub|row-value|chips|chip|num|input|field|btn|add|empty|from|check|days|day|none))\s*(?=[{,])/g;
  return [...new Set([...css.matchAll(kit)].map((m) => m[1]!))];
}

/** Pebble's tokens an app draws with (light, then dark), so it looks like Ducter and follows the theme. */
export const APP_TOKENS = {
  light: { bg: "#fff6ea", card: "#ffffff", sunken: "#f7ebda", ink: "#2b2118", soft: "#4a3d30", muted: "#75654f", line: "#e8d9c4", accent: "#ff8a3d", "on-accent": "#2b2118", good: "#1f5e2f", "good-bg": "#d6f5dc", bad: "#8a1f3b", "bad-bg": "#fbdde4", highlight: "#ffe9a8", "accent-ledge": "#c9642a", hi: "rgba(255,255,255,.65)" },
  dark: { bg: "#17120e", card: "#231c16", sunken: "#1d1712", ink: "#f6ebdd", soft: "#dccbb6", muted: "#a8957e", line: "#3a3027", accent: "#ff8a3d", "on-accent": "#2b2118", good: "#a6ecbb", "good-bg": "#163222", bad: "#f8a9bc", "bad-bg": "#3a1621", highlight: "#5a4512", "accent-ledge": "#c9642a", hi: "rgba(255,255,255,.05)" },
} as const;

/**
 * D410: Ducter's app kit, in every app's document before its own file: Pebble's clay for the few
 * shapes a small app needs, so a generated app looks finished without the model inventing a design
 * (and never the system's grey select or number stepper; the home's lint rejects those). Summary
 * first: the total or the state at the top, big. The partner's tool lists the class names.
 *   k-app (the page) · k-sum > k-sum-label, k-sum-value, k-sum-sub · k-card · k-h · k-list > k-row >
 *   k-row-main, k-row-sub, k-row-value · k-chips > button.k-chip[aria-pressed] · input.k-num ·
 *   k-field > label + input.k-input · select.k-select (D421) · k-btn, k-btn.primary, k-btn.quiet · k-from · k-empty · k-bar > i ·
 *   button.k-check[aria-pressed] (D990: a tick) · k-days > button.k-day[aria-pressed] (D990: a week of days) · k-facts > span (D990: facts side by side, each its own)
 */
export const APP_KIT_CSS = [
  `*,*::before,*::after{box-sizing:border-box}`,
  `button,input,textarea{font:inherit;color:inherit}`,
  `.k-app{max-width:560px;margin:0 auto;padding:18px 16px 32px;display:flex;flex-direction:column;gap:14px;font-size:15px;line-height:1.5}`,
  `.k-sum{position:relative;padding:16px 18px 18px;border-radius:20px;background:var(--d-card);box-shadow:inset 0 1.5px 0 var(--d-hi),0 4px 0 var(--d-line)}`,
  `.k-sum-label{font-size:13px;font-weight:700;color:var(--d-muted)}`,
  `.k-sum-value{display:block;margin-top:2px;font-size:40px;font-weight:800;line-height:1.1;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--d-ink)}`,
  `.k-sum-sub{display:block;margin-top:6px;font-size:13px;color:var(--d-soft)}`,
  `.k-card{padding:14px 16px;border-radius:var(--d-radius);background:var(--d-card);box-shadow:0 3px 0 var(--d-line);display:flex;flex-direction:column;gap:12px}`,
  `.k-h{margin:6px 2px 0;font-size:13px;font-weight:800;letter-spacing:.02em;color:var(--d-muted)}`,
  `.k-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}`,
  `.k-row{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:var(--d-radius);background:var(--d-card);box-shadow:0 2px 0 var(--d-line)}`,
  `.k-row-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;font-weight:700;overflow-wrap:anywhere}`,
  `.k-row-sub{font-size:13px;font-weight:400;color:var(--d-muted)}`,
  `.k-row-value{flex:none;font-weight:800;font-variant-numeric:tabular-nums}`,
  `.k-chips{display:flex;flex-wrap:wrap;gap:8px}`,
  `.k-chip{min-height:38px;padding:0 14px;border:0;border-radius:999px;background:var(--d-sunken);color:var(--d-soft);font-size:14px;font-weight:700;cursor:pointer;box-shadow:inset 0 0 0 1px var(--d-line)}`,
  `.k-chip[aria-pressed=true]{background:var(--d-ink);color:var(--d-bg);box-shadow:0 2px 0 var(--d-line)}`,
  `.k-field{display:flex;flex-direction:column;gap:6px}`,
  `.k-field>label,.k-label{font-size:13px;font-weight:700;color:var(--d-muted)}`,
  `.k-input,.k-num{width:100%;min-height:44px;padding:0 14px;border:0;border-radius:12px;background:var(--d-sunken);color:var(--d-ink);box-shadow:inset 0 0 0 1px var(--d-line);outline:none}`,
  `.k-num{min-height:60px;font-size:30px;font-weight:800;letter-spacing:-.01em;font-variant-numeric:tabular-nums}`,
  `.k-input:focus,.k-num:focus{box-shadow:inset 0 0 0 2px var(--d-accent)}`,
  `.k-input::placeholder,.k-num::placeholder{color:var(--d-muted);opacity:.7}`,
  `.k-btn{min-height:44px;padding:0 18px;border:0;border-radius:14px;background:var(--d-card);color:var(--d-ink);font-weight:800;cursor:pointer;box-shadow:inset 0 0 0 1px var(--d-line),0 3px 0 var(--d-line);transition:transform .08s,box-shadow .08s}`,
  `.k-btn.primary{background:var(--d-accent);color:var(--d-on-accent);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.38),0 3px 0 var(--d-accent-ledge)}`,
  `.k-btn.quiet{background:transparent;box-shadow:none;color:var(--d-soft);min-height:36px;padding:0 10px}`,
  `.k-btn:active{transform:translateY(3px);box-shadow:0 0 0 var(--d-line)}`,
  `.k-btn:disabled{opacity:.45;cursor:default;transform:none}`,
  // D422: where a prefilled item came from: a quiet word, never a dotted pill.
  `.k-from{font-size:12px;font-weight:700;color:var(--d-muted);white-space:nowrap}`,
  // D422: rows inside a card are one list (no ledge on a ledge).
  `.k-card .k-list{gap:0}.k-card .k-row{padding:11px 2px;border-radius:0;background:transparent;box-shadow:none;border-top:1px solid var(--d-line)}.k-card .k-row:first-child{border-top:0}`,
  // D422: adding comes last and folded: <details class="k-add"><summary>记一笔</summary>…</details>.
  `.k-add{border-radius:var(--d-radius)}.k-add>summary{list-style:none;display:flex;align-items:center;justify-content:center;min-height:48px;border-radius:14px;background:var(--d-accent);color:var(--d-on-accent);font-weight:800;cursor:pointer;box-shadow:inset 0 1.5px 0 rgba(255,255,255,.38),0 3px 0 var(--d-accent-ledge)}`,
  `.k-add>summary::-webkit-details-marker{display:none}.k-add[open]>summary{background:var(--d-card);color:var(--d-soft);box-shadow:inset 0 0 0 1px var(--d-line),0 3px 0 var(--d-line)}`,
  `.k-add>:not(summary){margin-top:12px}.k-add[open]{padding-bottom:4px}`,
  // D990: facts side by side keep a gap; a k-sum-sub or k-sum-next of spans keeps it even without k-facts.
  `.k-facts,.k-sum-sub:has(>span+span),.k-sum-next:has(>span+span){display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px}`,
  `.k-sum-next{display:block;margin-top:10px;padding-top:10px;border-top:1px solid var(--d-line);font-size:14px;font-weight:700;color:var(--d-ink)}`,
  `.k-empty{padding:22px 18px;border-radius:var(--d-radius);background:var(--d-sunken);color:var(--d-soft);text-align:center;font-size:14px}`,
  // D431: the first state. While the app keeps nothing yet (html[data-empty], set by the bridge), its
  // answer is a promise, not a bleak zero: the value muted (or a word, .k-none); k-empty shows two
  // ghost rows of what will list there over its line; the add opens by itself right under it as a
  // card (data-first). Empty shells an app left (a card round an empty list, an empty next line) fold away.
  `.k-none{font-size:28px;color:var(--d-muted)}[data-empty] .k-sum-value{color:var(--d-muted)}`,
  `[data-empty] .k-empty{position:relative;padding-top:88px;border:1.5px dashed var(--d-line);background:transparent}`,
  `[data-empty] .k-empty::before,[data-empty] .k-empty::after{content:"";position:absolute;top:26px;height:9px;border-radius:999px;background:var(--d-line);box-shadow:0 28px 0 var(--d-line);opacity:.8}`,
  `[data-empty] .k-empty::before{left:20px;width:46%}[data-empty] .k-empty::after{right:20px;width:16%}`,
  `.k-add[data-first]{padding:16px 16px 18px;border-radius:20px;background:var(--d-card);box-shadow:inset 0 1.5px 0 var(--d-hi),0 4px 0 var(--d-line)}`,
  `.k-add[data-first]>summary{min-height:0;justify-content:flex-start;padding:0 2px;background:none;box-shadow:none;color:var(--d-ink);font-size:16px;pointer-events:none}`,
  `.k-row>.k-row-sub{flex:0 1 42%;min-width:0;text-align:right}[hidden]{display:none!important}.k-list:empty,.k-sum-sub:empty,.k-sum-next:empty{display:none}.k-card:has(>.k-list:only-child:empty){display:none}`,
  // D990: a tick, the control every list of things to do needs: <button class="k-check" aria-pressed="false" aria-label="…">.
  // A 44 px target round a clay well; pressed, the well fills good and a drawn tick springs in (still under reduced motion).
  `.k-check{flex:none;position:relative;width:44px;height:44px;margin:-6px -8px -6px 0;padding:0;border:0;border-radius:999px;background:transparent;cursor:pointer;-webkit-tap-highlight-color:transparent}`,
  `.k-check::before{content:"";position:absolute;inset:9px;border-radius:999px;background:var(--d-sunken);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--d-muted) 45%,transparent),inset 0 2px 0 rgba(43,33,24,.06);transition:background .14s,box-shadow .14s}`,
  `.k-check::after{content:"";position:absolute;left:17px;top:16px;width:10px;height:5.5px;border:solid var(--d-card);border-width:0 0 2.5px 2.5px;border-radius:1px;transform:rotate(-45deg) scale(.3);opacity:0;transition:transform .22s cubic-bezier(.3,1.6,.5,1),opacity .1s}`,
  `.k-check[aria-pressed=true]::before{background:var(--d-good);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.28),0 2px 0 var(--d-line)}.k-check[aria-pressed=true]::after{opacity:1;transform:rotate(-45deg) scale(1)}`,
  `.k-check:focus-visible{outline:none}.k-check:focus-visible::before{box-shadow:inset 0 0 0 2px var(--d-accent)}`,
  `.k-row:has(.k-check[aria-pressed=true]) .k-row-main{color:var(--d-muted)}`,
  // D990: a week of days to tick: <div class="k-days"><button class="k-day" aria-pressed="true">四<b>10</b></button>…</div>;
  // seven always fit, down to a 320 phone; today carries aria-current="date".
  `.k-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.k-days>*{min-width:0}`,
  `.k-day{min-height:46px;padding:4px 0;border:0;border-radius:12px;background:var(--d-sunken);color:var(--d-muted);font-size:11px;font-weight:700;line-height:1.2;cursor:pointer;box-shadow:inset 0 0 0 1px var(--d-line);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;-webkit-tap-highlight-color:transparent}`,
  `.k-day b{font-size:15px;font-weight:800;color:var(--d-ink);font-variant-numeric:tabular-nums}`,
  `.k-day[aria-pressed=true]{background:var(--d-good-bg);color:var(--d-good);box-shadow:inset 0 1.5px 0 var(--d-hi),inset 0 0 0 1px color-mix(in srgb,var(--d-good) 22%,transparent),0 2px 0 var(--d-line)}.k-day[aria-pressed=true] b{color:var(--d-good)}`,
  `.k-day[aria-current=date]{box-shadow:inset 0 0 0 2px var(--d-accent)}.k-day[aria-current=date][aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--d-accent),0 2px 0 var(--d-line)}`,
  `.k-day:focus-visible{outline:2px solid var(--d-accent);outline-offset:2px}.k-day:disabled{opacity:.45;cursor:default}`,
  // D990: a row that is a button stays a row (never a clay button), and a k-from used as a line wraps.
  `button.k-row{width:100%;border:0;font:inherit;color:inherit;text-align:left;cursor:pointer}p.k-from,div.k-from{white-space:normal}`,
  `.k-bar{height:8px;border-radius:999px;background:var(--d-sunken);overflow:hidden}`,
  `.k-bar>i{display:block;height:100%;border-radius:999px;background:var(--d-accent)}`,
  `.k-good{color:var(--d-good)}.k-bad{color:var(--d-bad)}.k-muted{color:var(--d-muted)}`,
  // D422: a floor under every control the app didn't style (an app made before the kit, or a model
  // that forgot it): clay, never the system's grey. :where() keeps it below anything the app says.
  `:where(input:not([type=checkbox],[type=radio],[type=range],[type=color]),select,textarea){min-height:44px;padding:0 12px;border:0;border-radius:12px;background-color:var(--d-sunken);color:var(--d-ink);box-shadow:inset 0 0 0 1px var(--d-line);font:inherit;-webkit-appearance:none;appearance:none}`,
  `:where(textarea){padding:10px 12px}:where(select){padding-right:34px;background-image:linear-gradient(45deg,transparent 50%,var(--d-muted) 50%),linear-gradient(135deg,var(--d-muted) 50%,transparent 50%);background-position:calc(100% - 19px) 52%,calc(100% - 14px) 52%;background-size:5px 5px;background-repeat:no-repeat}`,
  `input::-webkit-inner-spin-button,input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}input[type=number]{-moz-appearance:textfield}`,
  `:where(button:not([class])){min-height:44px;padding:0 18px;border:0;border-radius:14px;background:var(--d-card);color:var(--d-ink);font:inherit;font-weight:800;cursor:pointer;box-shadow:inset 0 0 0 1px var(--d-line),0 3px 0 var(--d-line)}`,
  // D421: the clay select. Closed, a field with a drawn caret; open, the kit's clay list (APP_KIT_JS) where
  // there is a mouse, the phone's own picker under a finger.
  `.k-select{appearance:none;-webkit-appearance:none;width:100%;min-height:44px;padding:0 38px 0 14px;border:0;border-radius:12px;background:var(--d-sunken) no-repeat right 14px center/10px 10px;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Cpath d='M2 3.5 5 6.7 8 3.5' fill='none' stroke='%2375654f' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");color:var(--d-ink);font-weight:700;box-shadow:inset 0 0 0 1px var(--d-line);outline:none;cursor:pointer}`,
  `.k-select:focus-visible{box-shadow:inset 0 0 0 2px var(--d-accent)}`,
  `.k-menu{position:fixed;z-index:50;display:flex;flex-direction:column;max-height:min(320px,60vh);overflow-y:auto;padding:6px;border-radius:16px;background:var(--d-card);box-shadow:0 10px 32px rgba(43,33,24,.18),0 0 0 1px var(--d-line)}`,
  `.k-menu button{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:38px;padding:0 12px;border:0;border-radius:10px;background:transparent;color:var(--d-ink);font-size:14px;text-align:left;white-space:nowrap;cursor:pointer}`,
  `.k-menu button:hover,.k-menu button:focus-visible{background:var(--d-sunken);outline:none}`,
  `.k-menu button[aria-selected=true]{font-weight:800}.k-menu button[aria-selected=true]::after{content:"";width:10px;height:6px;margin-top:-3px;border:solid currentColor;border-width:0 0 2px 2px;transform:rotate(-45deg)}`,
  // D1044: a board, for things out in the world that each stand somewhere (pull requests, issues,
  // releases, tasks): a wide page, a few numbers, then compact rows grouped by where they stand.
  `.k-app.wide{max-width:1040px}`,
  `.k-stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,184px));gap:10px}.k-stats:empty,.k-items:empty{display:none}@media (max-width:520px){.k-stats{grid-template-columns:repeat(auto-fit,minmax(96px,1fr))}}`,
  `.k-stat{padding:12px 14px 13px;border-radius:16px;background:var(--d-card);box-shadow:inset 0 1.5px 0 var(--d-hi),0 3px 0 var(--d-line);display:flex;flex-direction:column;gap:2px;min-width:0}`,
  `.k-stat>b{font-size:28px;font-weight:800;line-height:1.1;letter-spacing:-.01em;font-variant-numeric:tabular-nums;color:var(--d-ink)}.k-stat>span{font-size:12px;font-weight:700;color:var(--d-muted)}`,
  `.k-stat[data-state=needs]>b{color:var(--d-accent-ledge)}.k-stat[data-state=done]>b{color:var(--d-good)}.k-stat[data-state=failed]>b{color:var(--d-bad)}`,
  `.k-items{list-style:none;margin:0;padding:2px 0;border-radius:var(--d-radius);background:var(--d-card);box-shadow:0 3px 0 var(--d-line)}`,
  `.k-item{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;column-gap:12px;row-gap:1px;min-height:52px;padding:9px 16px;border-top:1px solid var(--d-line)}.k-item:first-child{border-top:0}`,
  `.k-item>.k-mark{grid-row:1/span 2}.k-item-main{min-width:0;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
  `.k-item-sub{grid-column:2;min-width:0;font-size:13px;color:var(--d-muted);display:flex;flex-wrap:wrap;gap:0 12px}`,
  `.k-item-end{grid-column:3;grid-row:1/span 2;display:flex;align-items:center;gap:10px;font-size:13px;color:var(--d-soft);white-space:nowrap}`,
  `button.k-item{width:100%;border:0;background:none;font:inherit;color:inherit;text-align:left;cursor:pointer}button.k-item:hover{background:var(--d-sunken)}`,
  `.k-mark{flex:none;width:10px;height:10px;border-radius:999px;background:var(--d-line);box-shadow:inset 0 -1.5px 0 rgba(43,33,24,.12)}`,
  `.k-state{display:inline-flex;align-items:center;min-height:24px;padding:0 10px;border-radius:999px;background:var(--d-sunken);color:var(--d-soft);font-size:12px;font-weight:800;white-space:nowrap}`,
  `[data-state=needs].k-mark{background:var(--d-accent)}[data-state=needs].k-state{background:color-mix(in srgb,var(--d-accent) 18%,var(--d-card));color:var(--d-accent-ledge)}`,
  `[data-state=working].k-mark{background:var(--d-ink);animation:k-breathe 1.6s ease-in-out infinite}[data-state=working].k-state{color:var(--d-ink)}`,
  `[data-state=waiting].k-mark{background:var(--d-muted)}[data-state=waiting].k-state{color:var(--d-muted)}`,
  `[data-state=done].k-mark{background:var(--d-good)}[data-state=done].k-state{background:var(--d-good-bg);color:var(--d-good)}`,
  `[data-state=failed].k-mark{background:var(--d-bad)}[data-state=failed].k-state{background:var(--d-bad-bg);color:var(--d-bad)}`,
  `@keyframes k-breathe{50%{opacity:.35}}@media (prefers-reduced-motion:reduce){[data-state=working].k-mark{animation:none}}`,
  `.k-link{display:inline-flex;align-items:center;gap:3px;padding:2px 0;border:0;background:none;font:inherit;font-size:13px;font-weight:700;color:var(--d-soft);text-decoration:none;white-space:nowrap;cursor:pointer}`,
  `.k-link::after{content:"\\2197";font-size:.9em;opacity:.65}.k-link:hover{color:var(--d-ink)}.k-link:focus-visible{outline:2px solid var(--d-accent);outline-offset:2px;border-radius:4px}`,
  `details.k-group{display:flex;flex-direction:column;gap:8px}details.k-group+details.k-group{margin-top:14px}details.k-group>summary{list-style:none;display:flex;align-items:baseline;gap:8px;margin:6px 2px 0;font-size:13px;font-weight:800;letter-spacing:.02em;color:var(--d-muted);cursor:pointer}`,
  `details.k-group>summary::-webkit-details-marker{display:none}details.k-group>summary::after{content:"";width:6px;height:6px;margin-left:2px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(-45deg) translateY(-1px);transition:transform .15s}details.k-group[open]>summary::after{transform:rotate(45deg) translateY(-2px)}`,
  `.k-count{font-variant-numeric:tabular-nums;font-weight:700}details.k-group>.k-items{margin-top:6px}`,
  `@media (max-width:520px){.k-item{grid-template-columns:auto minmax(0,1fr)}.k-item-end{grid-column:2;grid-row:auto;flex-wrap:wrap;gap:4px 10px}}`,
  // D1044: what the home is reading for it: a quiet line while a read is out (ducter.read marks the page).
  `[data-reading] .k-reading{display:block}.k-reading{display:none;font-size:12px;color:var(--d-muted)}`,
].join("");

/**
 * D421: the kit's clay select at work. With a mouse, a press on a select.k-select opens the kit's own
 * list (.k-menu: role listbox, Up/Down/Home/End, Enter, Escape, a first letter) in place of the
 * system's grey pop-up; the choice sets the select's value and fires its input and change events, so
 * the app reads it as from any select. Under a finger the phone's own picker stays.
 */
export const APP_KIT_JS = `(function(){if(!window.matchMedia||!matchMedia("(pointer:fine)").matches)return;var open=null;
function shut(back){if(!open)return;var o=open;open=null;o.m.remove();document.removeEventListener("mousedown",away,true);if(back)o.s.focus();}
function away(e){if(open&&!open.m.contains(e.target)&&e.target!==open.s)shut(false);}
function show(s){shut(false);var m=document.createElement("div");m.className="k-menu";m.setAttribute("role","listbox");if(s.getAttribute("aria-label"))m.setAttribute("aria-label",s.getAttribute("aria-label"));
[].forEach.call(s.options,function(o,i){if(o.hidden)return;var b=document.createElement("button");b.type="button";b.className="k-menu-item";b.setAttribute("role","option");b.textContent=o.textContent;b.disabled=o.disabled;b.setAttribute("aria-selected",i===s.selectedIndex?"true":"false");
b.onclick=function(){var ch=s.selectedIndex!==i;s.selectedIndex=i;shut(true);if(ch){s.dispatchEvent(new Event("input",{bubbles:true}));s.dispatchEvent(new Event("change",{bubbles:true}));}};m.appendChild(b);});
document.body.appendChild(m);var r=s.getBoundingClientRect();m.style.minWidth=r.width+"px";var h=m.offsetHeight,w=m.offsetWidth,top=r.bottom+6;if(top+h>innerHeight-8&&r.top-6-h>8)top=r.top-6-h;
m.style.top=Math.max(8,Math.min(top,innerHeight-8-h))+"px";m.style.left=Math.max(8,Math.min(r.left,innerWidth-8-w))+"px";open={s:s,m:m};document.addEventListener("mousedown",away,true);
var all=[].slice.call(m.querySelectorAll("button:not([disabled])"));(m.querySelector("[aria-selected=true]")||all[0]||m).focus();
m.onkeydown=function(e){var i=all.indexOf(document.activeElement),k=e.key,go=function(n){e.preventDefault();all[(n+all.length)%all.length].focus();};
if(k==="ArrowDown")return go(i+1);if(k==="ArrowUp")return go(i-1);if(k==="Home")return go(0);if(k==="End")return go(all.length-1);if(k==="Escape"||k==="Tab"){e.preventDefault();return shut(true);}
if(k.length===1){for(var n=1;n<=all.length;n++){var b=all[(i+n)%all.length];if(b.textContent.trim().toLowerCase().indexOf(k.toLowerCase())===0)return go(all.indexOf(b));}}};}
document.addEventListener("mousedown",function(e){var s=e.target&&e.target.closest&&e.target.closest("select.k-select");if(!s||s.disabled)return;e.preventDefault();open&&open.s===s?shut(true):show(s);},true);
document.addEventListener("keydown",function(e){var s=document.activeElement;if(!s||!s.matches||!s.matches("select.k-select")||open)return;if(e.key==="ArrowDown"||e.key==="ArrowUp"||e.key===" "||e.key==="Enter"){e.preventDefault();show(s);}},true);
addEventListener("resize",function(){shut(false)});})();`;

/** The policy every app runs under: nothing loads from outside the file; no network but the Mac's own scheme. */
export function appCsp(transport: "message" | "fetch"): string {
  return [
    "default-src 'none'",
    "script-src 'unsafe-inline'",
    "style-src 'unsafe-inline'",
    "img-src data: blob:",
    "font-src data:",
    "media-src data: blob:",
    `connect-src ${transport === "fetch" ? "'self'" : "'none'"}`,
    "form-action 'none'",
    "base-uri 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "object-src 'none'",
  ].join("; ");
}

/** The iframe's sandbox on the web: scripts and forms (their submit events), never the parent's origin, popups, top navigation or modals. */
export const APP_SANDBOX = "allow-scripts allow-forms";

const LS = String.fromCharCode(0x2028);
const PS = String.fromCharCode(0x2029);
/** JSON safe inside a script element. */
const esc = (s: string) => s.replace(/</g, "\\u003c").split(LS).join("\\u2028").split(PS).join("\\u2029");

/**
 * The document a client runs: the policy first, the tokens and the bridge, then the app's own
 * file. The bridge is `window.ducter`:
 *   ducter.get(key) → the value (sync; the data comes with the app) · ducter.set(key, value) ·
 *   ducter.all() · ducter.onChange(fn(key, value, by)) · ducter.ask(text) → Promise<string> ·
 *   ducter.watch(name, fn, onError) (D1105: a read, and again whenever it changes) · ducter.act({ act, task } | { undo })
 *   (D1105: one of APP_ACTS on a task) · ducter.board / ducter.taskBoard (D1105, app-board.ts) ·
 *   ducter.table / calendar / timeline / chart (D1108, app-views.ts) · ducter.ago(iso) ·
 *   ducter.lang · ducter.dark · ducter.open({ draft: "owner/repo#n" }) (D407: the person's own draft
 *   sheet for that pull request opens over the app; nothing is sent), ducter.open({ taskId }) (D1012:
 *   that task's page) and ducter.open({ newTask: { text } }) (D1012: Ducter's New task sheet with the
 *   text in it; nothing starts until the person taps Start) · ducter.summary(text) (D410:
 *   the one line its shelf tile shows, "3 笔，合计 ¥1,698"; said again on every change, sent once it settles).
 * D603: the bridge also tells the window around it of the person's first touch in the app (`touch`:
 * the first-open line has been seen) and of / or ⌘L pressed outside the app's own fields (`compose`:
 * the composer to change it comes up), since the page has the keys while it is focused.
 * The kit (APP_KIT_CSS) comes before the app's own styles, so the app can still restyle anything.
 * "message": the iframe posts to its parent (the web and the phone). "fetch": the Mac's web view
 * posts to its own scheme (/bridge) and long-polls /events.
 */
export function appDocument(a: { id: string; name: string; html: string; data: Record<string, unknown> }, o: { transport: "message" | "fetch"; dark?: boolean; lang?: string }): string {
  const vars = (t: Record<string, string>) => Object.entries(t).map(([k, v]) => `--d-${k}:${v}`).join(";");
  const style =
    `:root{${vars(APP_TOKENS.light)};--d-radius:14px;--d-font:"Bricolage Grotesque","Ducter Rounded SC",-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif;--d-mono:"JetBrains Mono",ui-monospace,Menlo,monospace;color-scheme:light}` +
    `:root[data-theme=dark]{${vars(APP_TOKENS.dark)};color-scheme:dark}` +
    `html,body{margin:0;background:var(--d-bg);color:var(--d-ink);font-family:var(--d-font);-webkit-text-size-adjust:100%}` +
    APP_KIT_CSS +
    APP_BOARD_CSS +
    APP_VIEWS_CSS;
  const boot = JSON.stringify({ id: a.id, name: a.name, data: a.data, dark: !!o.dark, lang: o.lang ?? "en", transport: o.transport });
  const bridge = `(function(){var B=${esc(boot)};var data=B.data||{};var subs=[];var asks={};var reads={};var watches={};var out=0;var n=0;var said=null,st=0;
document.documentElement.setAttribute("data-theme",B.dark?"dark":"light");document.documentElement.lang=B.lang;
function post(m){m.ducterApp=B.id;if(B.transport==="fetch"){fetch("/bridge",{method:"POST",body:JSON.stringify(m)}).catch(function(){});}else{parent.postMessage(m,"*");}}
function onMsg(m){if(!m||m.ducterApp!==B.id)return;if(m.t==="data"){if(m.value===null||m.value===undefined)delete data[m.key];else data[m.key]=m.value;subs.forEach(function(f){try{f(m.key,m.value,m.by)}catch(e){}});}
else if(m.t==="answer"||m.t==="refused"){var p=asks[m.ref];if(p){delete asks[m.ref];m.t==="answer"?p[0](m.text):p[1](new Error(m.why||"refused"));}}
else if(m.t==="readResult"){var q=reads[m.ref];if(q){delete reads[m.ref];if(--out<=0){out=0;document.documentElement.removeAttribute("data-reading");}m.ok?q[0](m.value):q[1](Object.assign(new Error(m.message||m.why||"read failed"),{why:m.why||"failed"}));}}
else if(m.t==="stale"){(m.names||[]).forEach(function(k){(watches[k]||[]).forEach(function(f){f()});});}
else if(m.t==="theme"){B.dark=!!m.dark;document.documentElement.setAttribute("data-theme",B.dark?"dark":"light");ducter.dark=B.dark;if(P)pntTheme();}
else if(m.t==="pointing"){if(m.on)pointOn();else pointOff(false);}
else if(m.t==="pointRemove"){if(P&&m.id)pointRemoveById(m.id,false);}
else if(m.t==="pointClear"){if(P)pointClearAll(false);}}
if(B.transport==="fetch"){(function poll(after){fetch("/events?after="+after).then(function(r){return r.json()}).then(function(j){(j.events||[]).forEach(onMsg);poll(j.after);}).catch(function(){setTimeout(function(){poll(after)},2000)});})(0);}
else{window.addEventListener("message",function(e){if(e.source===parent)onMsg(e.data);});}
var ducter={id:B.id,name:B.name,lang:B.lang,dark:B.dark,
get:function(k){var v=data[k];return v===undefined?null:JSON.parse(JSON.stringify(v));},
all:function(){return JSON.parse(JSON.stringify(data));},
set:function(k,v){if(typeof k!=="string"||!k)throw new Error("ducter.set needs a key");if(v===undefined)v=null;var s=JSON.stringify(v);if(v===null)delete data[k];else data[k]=JSON.parse(s);post({t:"put",key:k,value:v});mark();return v;},
onChange:function(f){subs.push(f);return function(){subs=subs.filter(function(x){return x!==f})};},
ask:function(text){var ref="a"+(++n)+"-"+Date.now().toString(36);return new Promise(function(res,rej){asks[ref]=[res,rej];post({t:"ask",text:String(text||""),ref:ref});});},
read:function(name){var ref="r"+(++n)+"-"+Date.now().toString(36);out++;document.documentElement.setAttribute("data-reading","");return new Promise(function(res,rej){reads[ref]=[res,rej];post({t:"read",name:String(name||""),ref:ref});});},
watch:function(name,fn,bad){name=String(name||"");var on=true,busy=false,again=false;function go(){if(!on)return;if(busy){again=true;return;}busy=true;ducter.read(name).then(function(v){if(on)fn(v);},function(e){if(on&&bad)bad(e);}).then(function(){busy=false;if(again){again=false;go();}},function(e){busy=false;setTimeout(function(){throw e},0);});}
(watches[name]=watches[name]||[]).push(go);var t=setInterval(go,300000);function seen(){if(!document.hidden)go();}document.addEventListener("visibilitychange",seen);go();return function(){on=false;clearInterval(t);document.removeEventListener("visibilitychange",seen);watches[name]=watches[name].filter(function(x){return x!==go;});};},
act:function(a){a=a||{};var ref="c"+(++n)+"-"+Date.now().toString(36);return new Promise(function(res,rej){var t=setTimeout(function(){if(reads[ref])reads[ref][1](Object.assign(new Error("no answer"),{why:"failed"})),delete reads[ref],out=Math.max(0,out-1);},20000);out++;reads[ref]=[function(v){clearTimeout(t);res(v)},function(e){clearTimeout(t);rej(e)}];post({t:"act",ref:ref,act:String(a.act||""),task:String(a.task||""),undo:String(a.undo||"")});});},
board:function(el,o){return kitBoard(el,o)},taskBoard:function(el,o){return kitTaskBoard(el,o)},
table:function(el,o){return kitTable(el,o)},calendar:function(el,o){return kitCalendar(el,o)},timeline:function(el,o){return kitTimeline(el,o)},chart:function(el,o){return kitChart(el,o)},ago:function(t){return ago(t)},
open:function(w){if(!w||typeof w!=="object")return;if(typeof w.url==="string"&&/^https?:\\/\\//i.test(w.url))return post({t:"show",url:w.url});var d=typeof w.draft==="string"?w.draft:"";if(/^[\\w.-]+\\/[\\w.-]+#\\d+$/.test(d))return post({t:"show",draft:d});if(typeof w.taskId==="string"&&/^[a-z0-9][a-z0-9_-]{3,31}$/i.test(w.taskId))return post({t:"show",taskId:w.taskId});var nt=w.newTask&&typeof w.newTask==="object"&&typeof w.newTask.text==="string"?w.newTask.text.slice(0,${APP_NEWTASK_MAX}):"";if(nt.trim()||w.newTask)post({t:"show",newTask:{text:nt}});},
summary:function(t){var s=String(t==null?"":t).slice(0,200);if(s===said)return;said=s;clearTimeout(st);st=setTimeout(function(){post({t:"summary",text:s});},400);}};
${APP_BOARD_JS}
${APP_VIEWS_JS}
Object.freeze(ducter);window.ducter=ducter;
function kept(v,d){if(typeof v==="number")return v!==0;if(!v||typeof v!=="object"||d>4)return false;if(Array.isArray(v)){if(v.some(function(x){return x&&typeof x==="object"}))return true;return v.some(function(x){return typeof x==="number"||(typeof x==="string"&&x.trim()&&!/^\\d{4}-\\d\\d-\\d\\d/.test(x))});}for(var k in v)if(kept(v[k],d+1))return true;return false;}
function none(){for(var k in data)if(kept(data[k],0))return false;return true;}
var first=none(),booting=true;
function mark(){var e=booting?first:none();if(e)return document.documentElement.setAttribute("data-empty","");document.documentElement.removeAttribute("data-empty");
var a=document.querySelector("details.k-add[data-first]");if(a){a.removeAttribute("data-first");a.open=false;}}
mark();subs.push(mark);
document.addEventListener("DOMContentLoaded",function(){booting=false;if(!first)return;var a=document.querySelector("details.k-add");if(a&&!a.open){a.open=true;a.setAttribute("data-first","");}});
window.addEventListener("error",function(e){post({t:"error",text:String(e.message||"error").slice(0,300)});});
var touched=false;function touch(){if(touched)return;touched=true;post({t:"touch"});}
document.addEventListener("click",function(e){var el=e.target&&e.target.closest&&e.target.closest("a[href],[data-url]");if(!el)return;var h=el.getAttribute("data-url")||el.getAttribute("href")||"";if(/^https?:\\/\\//i.test(h)){e.preventDefault();post({t:"show",url:h});}},true);
addEventListener("pointerdown",function(e){if(pointing)return;touch();},true);
addEventListener("keydown",function(e){if(pointing)return;var a=document.activeElement,f=a&&(a.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
if(!f&&!e.altKey&&((e.key==="/"&&!e.metaKey&&!e.ctrlKey)||((e.metaKey||e.ctrlKey)&&!e.shiftKey&&(e.key==="l"||e.key==="L")))){e.preventDefault();post({t:"compose"});return;}touch();},true);
${APP_POINT_JS}
post({t:"ready"});})();`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${appCsp(o.transport)}"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${style}</style><script>${bridge}</script><script>${APP_KIT_JS}</script></head><body>${a.html}</body></html>`;
}

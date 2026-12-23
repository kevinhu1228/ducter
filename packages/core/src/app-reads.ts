// D1044 (Ducter Mini Apps): what a mini app reads through the home. An app declares its reads by
// name (AppRead: a GET of GitHub's API with the home's own sign-in, one public page or JSON, a search
// of the person's Mem, Ducter's own tasks or Autos); the person's Go once, on a card that lists them in
// plain words, lets them; a changed list asks again. `ducter.read(name)` then answers from here: only
// a declared and allowed read, never a write, at most APP_READS_PER_HOUR an hour per app, each answer
// kept a minute so a page that reads on open and every few minutes costs little. The app never holds a
// key or reaches the network itself (its CSP has no connect-src): the home reads for it.
import { spawn } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { APP_READ_MAX, APP_READS_PER_HOUR, words, type LangTag, appPublicHost, appReadLet, appReadsOwn, appReadsSig, appReadWords, APP_ACTS_PER_MINUTE, type AppMeta, type AppRead, type Bodies, type LogEvent } from "@ducter/protocol";

/** How long one read's answer is kept (a page that opens twice in a minute reads once). */
export const APP_READ_KEEP_MS = 60_000;

type Run = (cmd: string, args: string[], o: { timeoutMs: number }) => Promise<{ code: number; out: string; err: string }>;

export interface AppReadsDeps {
  dataDir: string;
  apps: { get(id: string): AppMeta | undefined; set(id: string, c: { readsOk?: string | null }): unknown };
  log: { append(e: { stream: string; origin: string; kind: string; body: unknown; persona?: string }): unknown; subscribe(fn: (e: LogEvent) => void): () => void };
  lang: () => string;
  now?: () => number;
  /** A command on the home (gh, nmem); tests pass a fake, never the real gh. */
  run?: Run;
  fetch?: typeof fetch;
  /** Ducter's own: the person's tasks and Autos, as plain rows. */
  tasks?: () => unknown[];
  autos?: () => unknown[];
}

export type AppReadAnswer = { ok: true; value: unknown; at: string } | { ok: false; why: "unknown" | "waiting" | "limit" | "failed" | "gone"; message?: string };

export interface AppReads {
  /** After an app's reads were set: a card asks the person's Go for them, once per list. */
  consider(appId: string): void;
  /** Whether a card for this app's reads waits for the person now. */
  waiting(appId: string): boolean;
  read(appId: string, name: string): Promise<AppReadAnswer>;
  /** D1105: what a read of Ducter's own would say now, as one string (a task's clock left out), so a
   *  socket hears only of a real change; any other read's changes only with the person's Go. */
  stamp(appId: string, name: string): string;
  /** D1105: may this app change this task now: it declared it, the person said Go, the task is one it reads, and it isn't racing. */
  mayAct(appId: string, taskId?: string): "ok" | "gone" | "unknown" | "waiting" | "limit";
  stop(): void;
}

const defaultRun: Run = (cmd, args, o) =>
  new Promise((res) => {
    let out = "";
    let err = "";
    let done = false;
    const p = spawn(cmd, args, { env: { ...process.env, GH_PROMPT_DISABLED: "1", NO_COLOR: "1" }, stdio: ["ignore", "pipe", "pipe"] });
    const t = setTimeout(() => {
      if (done) return;
      done = true;
      p.kill("SIGKILL");
      res({ code: -1, out, err: "timed out" });
    }, o.timeoutMs);
    p.stdout.on("data", (d) => (out.length < APP_READ_MAX * 2 ? (out += d) : undefined));
    p.stderr.on("data", (d) => (err.length < 4000 ? (err += d) : undefined));
    p.on("error", (e) => {
      if (done) return;
      done = true;
      clearTimeout(t);
      res({ code: -1, out, err: e.message });
    });
    p.on("close", (code) => {
      if (done) return;
      done = true;
      clearTimeout(t);
      res({ code: code ?? -1, out, err });
    });
  });

const WORDS = {
  zh: { q: "「{name}」想读这些，好吗？", go: "让它读", hold: "先不", qc: "「{name}」想用这些，好吗？", goc: "让它用" },
  en: { q: "“{name}” would like to read these. All right?", go: "Let it read", hold: "Not now", qc: "“{name}” would like to use these. All right?", goc: "Let it" },
};

export function createAppReads(d: AppReadsDeps): AppReads {
  const now = d.now ?? (() => Date.now());
  const run = d.run ?? defaultRun;
  const file = join(d.dataDir, "app-reads.json");
  // Each open card: which app's which list it asks about.
  let asks: Record<string, { app: string; sig: string }> = {};
  try {
    if (existsSync(file)) asks = (JSON.parse(readFileSync(file, "utf8")) as { asks?: typeof asks }).asks ?? {};
  } catch {
    asks = {};
  }
  const save = () => {
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify({ asks }) + "\n", { mode: 0o600 });
    renameSync(tmp, file);
  };
  const cache = new Map<string, { at: number; answer: AppReadAnswer }>();
  const counts = new Map<string, number[]>();
  const acts = new Map<string, number[]>();

  const off = d.log.subscribe((e) => {
    if (e.kind !== "decision_resolved") return;
    const b = e.body as Bodies["decision_resolved"];
    const a = asks[b.decisionId];
    if (!a) return;
    delete asks[b.decisionId];
    save();
    const m = d.apps.get(a.app);
    // A Go lets exactly the list it asked about; a list changed meanwhile asks again.
    if (b.option === "go" && m && appReadsSig(m.reads) === a.sig) d.apps.set(a.app, { readsOk: a.sig });
  });

  const waiting = (appId: string) => Object.values(asks).some((a) => a.app === appId);

  async function github(path: string): Promise<AppReadAnswer> {
    const r = await run("gh", ["api", "-X", "GET", "-H", "Accept: application/vnd.github+json", path], { timeoutMs: 20_000 });
    if (r.code !== 0) return { ok: false, why: "failed", message: (r.err || r.out).trim().split("\n")[0]!.slice(0, 200) || "GitHub didn't answer" };
    try {
      return { ok: true, value: JSON.parse(r.out), at: new Date(now()).toISOString() };
    } catch {
      return { ok: false, why: "failed", message: "GitHub's answer wasn't JSON" };
    }
  }

  async function web(url: string): Promise<AppReadAnswer> {
    const u = new URL(url);
    if (!appPublicHost(u.hostname)) return { ok: false, why: "failed", message: "not a public address" };
    const f = d.fetch ?? fetch;
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 15_000);
    try {
      const res = await f(url, { method: "GET", redirect: "follow", signal: ctl.signal, headers: { "user-agent": "Ducter mini app", accept: "application/json, text/*;q=0.9" } });
      // A redirect that lands on this computer or a private network is refused, as the first address would be.
      if (res.url && !appPublicHost(new URL(res.url).hostname)) return { ok: false, why: "failed", message: "it moved to a private address" };
      if (!res.ok) return { ok: false, why: "failed", message: `the page answered ${res.status}` };
      const text = (await res.text()).slice(0, APP_READ_MAX);
      const type = res.headers.get("content-type") ?? "";
      if (/json/.test(type)) {
        try {
          return { ok: true, value: JSON.parse(text), at: new Date(now()).toISOString() };
        } catch {}
      }
      return { ok: true, value: text, at: new Date(now()).toISOString() };
    } catch (e) {
      return { ok: false, why: "failed", message: (e as Error).name === "AbortError" ? "the page took too long" : (e as Error).message.slice(0, 200) };
    } finally {
      clearTimeout(t);
    }
  }

  async function mem(query: string): Promise<AppReadAnswer> {
    const r = await run("nmem", ["--json", "m", "search", query, "-n", "10"], { timeoutMs: 20_000 });
    if (r.code !== 0) return { ok: false, why: "failed", message: (r.err || r.out).trim().split("\n")[0]!.slice(0, 200) || "Mem didn't answer" };
    try {
      return { ok: true, value: JSON.parse(r.out), at: new Date(now()).toISOString() };
    } catch {
      return { ok: false, why: "failed", message: "Mem's answer wasn't JSON" };
    }
  }

  async function perform(r: AppRead): Promise<AppReadAnswer> {
    switch (r.kind) {
      case "github":
        return github(r.path);
      case "web":
        return web(r.url);
      case "mem":
        return mem(r.query);
      case "ducter":
        return { ok: true, value: (r.what === "tasks" ? d.tasks?.() : d.autos?.()) ?? [], at: new Date(now()).toISOString() };
    }
  }

  return {
    consider(appId) {
      const m = d.apps.get(appId);
      if (!m?.reads?.length || appReadsOwn(m.reads)) return;
      const sig = appReadsSig(m.reads);
      if (m.readsOk === sig || Object.values(asks).some((a) => a.app === appId && a.sig === sig)) return;
      const lang = d.lang();
      const w = words(WORDS, lang as LangTag);
      const decisionId = `d_${Math.random().toString(36).slice(2, 12)}`;
      const lines = m.reads.map((r) => `${m.reads!.length > 1 ? "- " : ""}${appReadWords(r, lang)}`).join("\n");
      const changes = m.reads.some((r) => r.kind === "ducter" && r.change);
      const body = { decisionId, question: `${(changes ? w.qc : w.q).replace("{name}", m.name)}\n${lines}`, goLabel: changes ? w.goc : w.go, holdLabel: w.hold, defaultOption: "hold", reversible: true, appReads: { id: m.id, name: m.name } };
      d.log.append({ stream: "channel", origin: "system", kind: "decision", body, ...(m.persona ? { persona: m.persona } : {}) });
      asks[decisionId] = { app: appId, sig };
      save();
    },
    waiting,
    async read(appId, name) {
      const m = d.apps.get(appId);
      if (!m) return { ok: false, why: "gone" };
      const r = m.reads?.find((x) => x.name === name);
      if (!r) return { ok: false, why: "unknown", message: `no read named ${name}` };
      if (!appReadLet(m, r)) return { ok: false, why: "waiting", message: "waits for the person's Go" };
      // D1105: Ducter's own is read from memory, always as it is now.
      if (r.kind === "ducter") return perform(r);
      const key = `${appId}\n${name}`;
      const kept = cache.get(key);
      if (kept && now() - kept.at < APP_READ_KEEP_MS) return kept.answer;
      const t = now();
      const recent = (counts.get(appId) ?? []).filter((x) => t - x < 3_600_000);
      if (recent.length >= APP_READS_PER_HOUR) return { ok: false, why: "limit", message: "too many reads this hour" };
      recent.push(t);
      counts.set(appId, recent);
      const answer = await perform(r).catch((e: Error) => ({ ok: false as const, why: "failed" as const, message: e.message.slice(0, 200) }));
      if (answer.ok && JSON.stringify(answer.value ?? null).length > APP_READ_MAX) {
        const out = { ok: false as const, why: "failed" as const, message: "the answer is too big; read a narrower path" };
        cache.set(key, { at: now(), answer: out });
        return out;
      }
      cache.set(key, { at: now(), answer });
      return answer;
    },
    stamp(appId, name) {
      const m = d.apps.get(appId);
      const r = m?.reads?.find((x) => x.name === name);
      if (!m || !r) return "";
      if (!appReadLet(m, r)) return "waiting";
      if (r.kind !== "ducter") return m.readsOk ?? "";
      return JSON.stringify((r.what === "tasks" ? d.tasks?.() : d.autos?.()) ?? [], (k, v) => (k === "updatedAt" ? undefined : v));
    },
    mayAct(appId, taskId) {
      const m = d.apps.get(appId);
      if (!m) return "gone";
      if (!m.reads?.some((r) => r.kind === "ducter" && r.change)) return "unknown";
      if (m.readsOk !== appReadsSig(m.reads)) return "waiting";
      if (taskId !== undefined && !((d.tasks?.() ?? []) as { id?: string }[]).some((x) => x.id === taskId)) return "unknown";
      const t = now();
      const recent = (acts.get(appId) ?? []).filter((x) => t - x < 60_000);
      if (recent.length >= APP_ACTS_PER_MINUTE) return "limit";
      acts.set(appId, [...recent, t]);
      return "ok";
    },
    stop: () => off(),
  };
}

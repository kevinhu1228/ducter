// D831 (design/auto.md §4.2, §7): what the keeper's home writes to a repository, as
// code: one branch per Auto, one pull request carrying the fields changed in Ducter, one commit
// status saying how it runs. Never a task and never a model; all of it through the home's own
// `gh` sign-in. Reads are cheap and ordinary (`gh api`, through the read-only check path); writes
// happen only behind the standing go `auto_write` the caller checks before it calls anything here.
//
// D891 (hel, 0.1.194): the writes went through the same read-only check path as the
// reads, which refuses every non-GET `gh api` and every field, so no status or pull request ever
// reached GitHub while ducter.db recorded them. Writes now go through their own runner
// (`createAutoGhWrite`): exactly the calls below, for a repository an Auto is bound to and the
// person allowed, and every write says whether it went.
import type { Clock } from "./clock.ts";
import { realClock } from "./clock.ts";
import { autoBranch } from "@ducter/protocol";
import { checkEnv, realExec, type Exec } from "@ducter/protocol/src/checks-run.ts";
import { specFromContents, type SpecText } from "./keep-specs.ts";

export type GhRun = { ok: boolean; exitCode?: number; output: string };
export type GhApi = (args: string[], outputMax?: number) => Promise<GhRun>;

const SHA = /^[0-9a-f]{40}$/;
const notFound = (s: string) => /Not Found|HTTP 404/.test(s);
const repoOf = (repo: string) => repo.split("/")[0]!;
const enc = (path: string) => path.split("/").map(encodeURIComponent).join("/");
const firstLine = (s: string) => s.trim().split("\n")[0]?.slice(0, 200) || "gh didn't answer";

/** The words one Ducter pull request carries: its title and body, already in the keeper's language. */
export interface PrWords {
  title: string;
  body: string;
}

export interface AutoGit {
  /** This home's GitHub login (cached an hour); undefined while `gh` is signed out. */
  whoami(): Promise<string | undefined>;
  /** The repository's default branch and its head. */
  defaultHead(repo: string): Promise<{ branch: string; sha: string }>;
  /** A file at a ref (a commit sha, a branch, or the default branch when omitted). */
  readFile(repo: string, path: string, ref?: string): Promise<SpecText>;
  /** The commit that last touched a file (on the default branch, or at a ref). */
  lastCommit(repo: string, path: string, ref?: string): Promise<{ commit?: string; author?: string }>;
  /** The files in one repository directory at a ref (the default branch when omitted; undefined when
   *  the directory doesn't exist). `sha`: a file's blob, a folder's tree. */
  /** D950: a commit's whole tree (blobs, trees, submodules), for the gate's pin; an error when
   *  GitHub cut it short. Optional: a fake without it writes no pin. */
  tree?(repo: string, commit: string): Promise<import("@ducter/protocol/src/gate-pin.ts").GateTreeEntry[] | { error: string }>;
  listDir(repo: string, dir: string, ref?: string): Promise<{ path: string; name: string; type: string; sha?: string }[] | undefined>;
  /** Whether .github/CODEOWNERS has a line covering `path` (SPEC §9; a missing file is false). */
  hasCodeowners(repo: string, path: string): Promise<boolean>;
  /** The number of the open pull request a merged commit came through, if one names it. */
  commitPulls(repo: string, sha: string): Promise<number | undefined>;
  /** The open pull request from one branch (the Auto's own), if any. */
  openPr(repo: string, branch: string): Promise<number | undefined>;
  /**
   * Ducter's one pull request for this Auto: set a fresh branch to the default head, put one commit
   * per file changed (one for a one-file Auto; AUTO.md and binding.md for a folder, D864), open the
   * PR or update its title and body. `prev`: the branch and commit this home wrote last; a head that
   * is not it means someone else pushed, and nothing is touched.
   */
  writePending(repo: string, files: { path: string; text: string }[], stem: string, prev: { pr?: number; head?: string } | undefined, words: PrWords): Promise<{ pr: number; head: string } | { foreign: number } | { error: string }>;
  prState(repo: string, pr: number): Promise<{ state: "open" | "merged" | "closed"; head: string } | undefined>;
  closePr(repo: string, pr: number, comment: string): Promise<void>;
  /** One commit status; `ok: false` with GitHub's (or the guard's) reason when it didn't go. */
  setStatus(repo: string, sha: string, context: string, state: string, description: string, url: string): Promise<{ ok: true } | { ok: false; error: string }>;
  statuses(repo: string, sha: string): Promise<{ context: string; state: string; creator: string; at?: string; description?: string }[]>;
}

function createCall(gh: GhApi, write: GhApi = gh) {
  return async (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, o: { jq?: string; fields?: Record<string, string>; outputMax?: number } = {}): Promise<GhRun> => {
    const args = ["api"];
    if (method !== "GET") args.push("-X", method);
    args.push(url);
    if (o.jq) args.push("--jq", o.jq);
    for (const [k, v] of Object.entries(o.fields ?? {})) args.push("-f", `${k}=${v}`);
    try {
      return await (method === "GET" ? gh : write)(args, o.outputMax);
    } catch (err) {
      return { ok: false, exitCode: 1, output: (err as Error).message };
    }
  };
}

const json = <T>(s: string): T | undefined => {
  try {
    return JSON.parse(s) as T;
  } catch {
    return undefined;
  }
};

/**
 * `gh`: reads (GET only; the home's read-only check path). `write`: every other call (absent: `gh`,
 * as a test's one fake answers both). Core passes `createAutoGhWrite`.
 */
export function createAutoGit(o: { gh: GhApi; write?: GhApi; clock?: Clock }): AutoGit {
  const clock = o.clock ?? realClock;
  const call = createCall(o.gh, o.write);
  let me: { at: number; login?: string } | undefined;

  async function whoami(): Promise<string | undefined> {
    if (me && clock.now() - me.at < 3600_000) return me.login;
    const r = await call("GET", "user", { jq: ".login" });
    const login = r.exitCode === 0 ? r.output.trim() || undefined : undefined;
    me = { at: clock.now(), ...(login ? { login } : {}) };
    return login;
  }

  async function defaultHead(repo: string) {
    const r = await call("GET", `repos/${repo}`, { jq: ".default_branch" });
    if (r.exitCode !== 0) throw new Error(firstLine(r.output));
    const branch = r.output.trim() || "main";
    const h = await call("GET", `repos/${repo}/commits/${encodeURIComponent(branch)}`, { jq: ".sha" });
    if (h.exitCode !== 0 || !SHA.test(h.output.trim())) throw new Error(firstLine(h.output));
    return { branch, sha: h.output.trim() };
  }

  const readFile: AutoGit["readFile"] = async (repo, path, ref) => {
    const r = await call("GET", `repos/${repo}/contents/${enc(path)}${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`, { jq: "{sha: .sha, content: .content}", outputMax: 96 * 1024 });
    if (r.exitCode !== 0) {
      if (notFound(r.output)) {
        const repoReads = (await call("GET", `repos/${repo}`, { jq: ".full_name" })).exitCode === 0;
        if (repoReads) return { state: "gone" };
      }
      return { state: "error", why: firstLine(r.output) };
    }
    const j = json<{ sha?: string; content?: string }>(r.output);
    if (!j) return { state: "error", why: "the file was too large or not a file" };
    return specFromContents(j, ref && SHA.test(ref) ? { commit: ref } : {});
  };

  const lastCommit: AutoGit["lastCommit"] = async (repo, path, ref) => {
    const r = await call("GET", `repos/${repo}/commits?path=${encodeURIComponent(path)}&per_page=1${ref ? `&sha=${encodeURIComponent(ref)}` : ""}`, { jq: ".[0] | {sha: .sha, author: (.author.login // .commit.author.name)}" });
    if (r.exitCode !== 0) return {};
    const j = json<{ sha?: string; author?: string }>(r.output);
    return { ...(j?.sha ? { commit: j.sha } : {}), ...(j?.author ? { author: j.author } : {}) };
  };

  async function findPr(repo: string, branch: string): Promise<number | undefined> {
    const r = await call("GET", `repos/${repo}/pulls?head=${encodeURIComponent(`${repoOf(repo)}:${branch}`)}&state=open`, { jq: ".[0].number" });
    const n = Number(r.output.trim());
    return r.exitCode === 0 && Number.isFinite(n) && n > 0 ? n : undefined;
  }

  const codeownersCache = new Map<string, { at: number; ok: boolean }>();
  async function hasCodeowners(repo: string, path: string): Promise<boolean> {
    const at = clock.now();
    const key = `${repo}\0${path}`;
    const cached = codeownersCache.get(key);
    if (cached && at - cached.at < 3600_000) return cached.ok;
    const r = await call("GET", "repos/" + repo + "/contents/.github/CODEOWNERS", { jq: ".content", outputMax: 96 * 1024 });
    // A CODEOWNERS that couldn't be read (no access, offline) is not a missing line: the plan says
    // nothing rather than "add one" to a repo that has it (hel, 2026-12-06).
    if (r.exitCode !== 0 && !notFound(r.output)) return true;
    // `--jq .content` prints the string itself (base64, wrapped in lines), never an object: read as
    // JSON it was always nothing, so every file read "no CODEOWNERS line" (hel, 0.1.194).
    const text = r.exitCode === 0 ? codeownersText(r.output) : "";
    const ok = text
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .some((l) => codeownersCovers(l.split(/\s+/)[0] ?? "", path));
    codeownersCache.set(key, { at, ok });
    return ok;
  }
  return {
    whoami,
    defaultHead,
    readFile,
    lastCommit,
    hasCodeowners,
    async tree(repo, commit) {
      if (!SHA.test(commit)) return { error: "no full commit" };
      const r = await call("GET", `repos/${repo}/git/trees/${commit}?recursive=1`, { jq: "{t: .truncated, e: [.tree[] | [.path, .mode, .type, .sha]]}", outputMax: 16 * 1024 * 1024 });
      if (r.exitCode !== 0) return { error: firstLine(r.output) };
      const j = json<{ t?: boolean; e?: [string, string, string, string][] }>(r.output);
      if (!j || !Array.isArray(j.e)) return { error: "the tree didn't read" };
      if (j.t) return { error: "the repository is too large to list in one read" };
      return j.e.filter((x) => x[2] === "blob" || x[2] === "tree" || x[2] === "commit").map(([path, mode, type, sha]) => ({ path, mode, type: type as "blob" | "tree" | "commit", sha }));
    },
    async listDir(repo, dir, ref) {
      const r = await call("GET", `repos/${repo}/contents/${enc(dir.replace(/\/+$/, ""))}${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`, { jq: "[.[] | {path, name, type, sha}]" });
      if (r.exitCode !== 0) return undefined;
      const j = json<{ path?: string; name?: string; type?: string; sha?: string }[]>(r.output);
      return Array.isArray(j) ? j.filter((x): x is { path: string; name: string; type: string; sha?: string } => !!x.path && !!x.name && !!x.type) : undefined;
    },
    async commitPulls(repo, sha) {
      const r = await call("GET", `repos/${repo}/commits/${sha}/pulls`, { jq: ".[0].number" });
      const n = Number(r.output.trim());
      return r.exitCode === 0 && Number.isFinite(n) && n > 0 ? n : undefined;
    },
    openPr: (repo, branch) => findPr(repo, branch),
    async writePending(repo, files, stem, prev, words) {
      const branch = autoBranch(stem);
      const head = await defaultHead(repo);
      const ref = await call("GET", `repos/${repo}/git/ref/heads/${branch.split("/").map(encodeURIComponent).join("/")}`, { jq: ".object.sha" });
      const exists = ref.exitCode === 0 && SHA.test(ref.output.trim());
      if (exists && ref.output.trim() !== prev?.head) return { foreign: (await findPr(repo, branch)) ?? prev?.pr ?? 0 };
      if (exists) {
        const moved = await call("PATCH", `repos/${repo}/git/refs/heads/${branch.split("/").map(encodeURIComponent).join("/")}`, { fields: { sha: head.sha, force: "true" } });
        if (moved.exitCode !== 0) return { error: firstLine(moved.output) };
      } else {
        const made = await call("POST", `repos/${repo}/git/refs`, { fields: { ref: `refs/heads/${branch}`, sha: head.sha } });
        if (made.exitCode !== 0) return { error: firstLine(made.output) };
      }
      let commit: string | undefined;
      for (const { path, text } of files) {
        const onBranch = await call("GET", `repos/${repo}/contents/${enc(path)}?ref=${encodeURIComponent(branch)}`, { jq: ".sha" });
        const blob = onBranch.exitCode === 0 && SHA.test(onBranch.output.trim()) ? onBranch.output.trim() : undefined;
        const put = await call("PUT", `repos/${repo}/contents/${enc(path)}`, {
          jq: "{commit: .commit.sha}",
          fields: { message: words.title, content: Buffer.from(text, "utf8").toString("base64"), branch, ...(blob ? { sha: blob } : {}) },
        });
        commit = put.exitCode === 0 ? json<{ commit?: string }>(put.output)?.commit : undefined;
        if (!commit) return { error: firstLine(put.output) };
      }
      if (!commit) return { error: "nothing to write" };
      const had = await findPr(repo, branch);
      if (had) {
        const patched = await call("PATCH", `repos/${repo}/pulls/${had}`, { fields: { title: words.title, body: words.body } });
        if (patched.exitCode !== 0) return { error: firstLine(patched.output) };
        return { pr: had, head: commit };
      }
      const opened = await call("POST", `repos/${repo}/pulls`, { jq: ".number", fields: { title: words.title, body: words.body, head: branch, base: head.branch } });
      const pr = Number(opened.output.trim());
      if (opened.exitCode !== 0 || !Number.isFinite(pr) || pr <= 0) return { error: firstLine(opened.output) };
      return { pr, head: commit };
    },
    async prState(repo, pr) {
      const r = await call("GET", `repos/${repo}/pulls/${pr}`, { jq: "{state: .state, merged: .merged, head: .head.sha}" });
      if (r.exitCode !== 0) return undefined;
      const j = json<{ state?: string; merged?: boolean; head?: string }>(r.output);
      if (!j) return undefined;
      return { state: j.merged ? "merged" : j.state === "closed" ? "closed" : "open", head: j.head ?? "" };
    },
    async closePr(repo, pr, comment) {
      const st = await call("GET", `repos/${repo}/pulls/${pr}`, { jq: "{ref: .head.ref, merged: .merged}" });
      const j = st.exitCode === 0 ? json<{ ref?: string; merged?: boolean }>(st.output) : undefined;
      if (j?.merged) return;
      await call("POST", `repos/${repo}/issues/${pr}/comments`, { fields: { body: comment } });
      await call("PATCH", `repos/${repo}/pulls/${pr}`, { fields: { state: "closed" } });
      if (j?.ref) await call("DELETE", `repos/${repo}/git/refs/heads/${j.ref.split("/").map(encodeURIComponent).join("/")}`);
    },
    async setStatus(repo, sha, context, state, description, url) {
      const r = await call("POST", `repos/${repo}/statuses/${sha}`, {
        fields: { state, context, description: [...description].slice(0, 140).join(""), target_url: url },
      });
      return r.ok && r.exitCode === 0 ? { ok: true as const } : { ok: false as const, error: firstLine(r.output) };
    },
    async statuses(repo, sha) {
      const r = await call("GET", `repos/${repo}/commits/${sha}/statuses`, { jq: "[.[] | {context, state, creator: .creator.login, at: .created_at, description}]" });
      if (r.exitCode !== 0) return [];
      const j = json<{ context?: string; state?: string; creator?: string; at?: string; description?: string }[]>(r.output);
      return Array.isArray(j)
        ? j.filter((x): x is { context: string; state: string; creator: string; at?: string; description?: string } => typeof x.context === "string" && typeof x.state === "string" && typeof x.creator === "string")
        : [];
    },
  };
}

/** What `gh api …/contents/.github/CODEOWNERS --jq .content` printed, as the file's text. */
export function codeownersText(output: string): string {
  const out = output.trim();
  if (!out || out === "null") return "";
  // An older gh, or a fake, may still print the whole object (or a quoted string).
  const raw = out.startsWith("{") ? (json<{ content?: string }>(out)?.content ?? "") : out.startsWith('"') ? (json<string>(out) ?? "") : out;
  return Buffer.from(raw.replace(/\\n|\s+/g, ""), "base64").toString("utf8");
}

// ---------- the writes' own runner (D891) ----------

const REPO_SEG = "([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)";
/** Ducter's own branch for an Auto (autoBranch: `auto/<stem>`), never the default branch. */
const autoRef = (b: string) => b.startsWith(autoBranch("")) && b.length > autoBranch("").length && !b.includes("..") && /^[A-Za-z0-9._/-]+$/.test(b);
const onlyKeys = (f: Record<string, string>, keys: string[]) => Object.keys(f).every((k) => keys.includes(k));
/** Every write auto-git makes, and nothing else: its method, its address, and what its fields may say. */
const WRITES: { method: string; url: RegExp; fields: (f: Record<string, string>, m: RegExpExecArray) => boolean }[] = [
  // The Auto's commit status.
  { method: "POST", url: new RegExp(`^repos/${REPO_SEG}/statuses/[0-9a-f]{40}$`), fields: (f) => onlyKeys(f, ["state", "context", "description", "target_url"]) },
  // Its own branch: made, moved to the default head, or deleted when its pull request closes.
  { method: "POST", url: new RegExp(`^repos/${REPO_SEG}/git/refs$`), fields: (f) => onlyKeys(f, ["ref", "sha"]) && (f.ref ?? "").startsWith("refs/heads/") && autoRef((f.ref ?? "").slice("refs/heads/".length)) },
  { method: "PATCH", url: new RegExp(`^repos/${REPO_SEG}/git/refs/heads/(.+)$`), fields: (f, m) => onlyKeys(f, ["sha", "force"]) && autoRef(m[2]!.split("/").map(decodeURIComponent).join("/")) },
  { method: "DELETE", url: new RegExp(`^repos/${REPO_SEG}/git/refs/heads/(.+)$`), fields: (f, m) => onlyKeys(f, []) && autoRef(m[2]!.split("/").map(decodeURIComponent).join("/")) },
  // One commit per file on that branch.
  { method: "PUT", url: new RegExp(`^repos/${REPO_SEG}/contents/.+$`), fields: (f) => onlyKeys(f, ["message", "content", "branch", "sha"]) && autoRef(f.branch ?? "") },
  // Its pull request: opened from that branch, its words updated, closed with one comment.
  { method: "POST", url: new RegExp(`^repos/${REPO_SEG}/pulls$`), fields: (f) => onlyKeys(f, ["title", "body", "head", "base"]) && autoRef(f.head ?? "") },
  { method: "PATCH", url: new RegExp(`^repos/${REPO_SEG}/pulls/\\d+$`), fields: (f) => onlyKeys(f, ["title", "body", "state"]) && (f.state === undefined || f.state === "closed") },
  { method: "POST", url: new RegExp(`^repos/${REPO_SEG}/issues/\\d+/comments$`), fields: (f) => onlyKeys(f, ["body"]) },
];

/**
 * Whether one `gh` call is a write auto-git makes, to a repository it may write: `gh api -X <method>
 * <url> [--jq <q>] [-f k=v]…` and nothing else (no -F, which reads files; no --input; no other
 * command). The reason when it isn't.
 */
export function autoWriteAllowed(args: string[], mayWrite: (repo: string) => boolean): { ok: true; repo: string } | { ok: false; error: string } {
  if (args[0] !== "api" || args[1] !== "-X" || !args[2] || !args[3]) return { ok: false, error: "only gh api -X <method> <url> writes for an Auto" };
  const method = args[2].toUpperCase();
  const url = args[3];
  const fields: Record<string, string> = {};
  for (let i = 4; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--jq" && i + 1 < args.length) i++;
    else if (a === "-f" && i + 1 < args.length) {
      const kv = args[++i]!;
      const eq = kv.indexOf("=");
      if (eq <= 0) return { ok: false, error: "a field is k=v" };
      fields[kv.slice(0, eq)] = kv.slice(eq + 1);
    } else return { ok: false, error: `${a} isn't part of an Auto's write` };
  }
  for (const w of WRITES) {
    if (w.method !== method) continue;
    const m = w.url.exec(url);
    if (!m) continue;
    const repo = m[1]!;
    if (!w.fields(fields, m)) return { ok: false, error: `${method} ${url}: only Ducter's own auto/ branch, its commit status and its pull request` };
    if (!mayWrite(repo)) return { ok: false, error: `${repo} isn't a repository this home may write to (no Auto bound there, or writes not allowed)` };
    return { ok: true, repo };
  }
  return { ok: false, error: `${method} ${url} isn't a write an Auto makes` };
}

/**
 * D891: the runner auto-git's writes go through. Each call is checked against
 * `autoWriteAllowed` (the repository: an Auto is bound there and the person said Ducter may write,
 * the standing go auto_write), then runs `gh` on this computer with the checks' small environment
 * (gh reads its own sign-in). A refused call never runs and says why.
 */
export function createAutoGhWrite(o: { mayWrite: (repo: string) => boolean; exec?: Exec; timeoutMs?: number }): GhApi {
  return async (args, outputMax) => {
    const v = autoWriteAllowed(args, o.mayWrite);
    if (!v.ok) return { ok: false, exitCode: 1, output: `refused: ${v.error}` };
    try {
      const r = await (o.exec ?? realExec)(["gh", ...args], { env: checkEnv(process.env), timeoutMs: o.timeoutMs ?? 30_000 });
      return { ok: true, exitCode: r.exitCode, output: outputMax ? r.stdout.slice(0, outputMax) : r.stdout };
    } catch (err) {
      return { ok: false, exitCode: 1, output: (err as Error).message };
    }
  };
}

/**
 * Whether one CODEOWNERS pattern covers a path, as GitHub reads it: `*` and `**` cover everything,
 * a pattern with no slash matches a name at any depth (`*.md`), a leading `/` anchors at the root,
 * and a trailing `/` (or `/*`, `/**`) covers a folder.
 */
export function codeownersCovers(pattern: string, path: string): boolean {
  if (!pattern) return false;
  if (pattern === "*" || pattern === "**" || pattern === "/*" || pattern === "/**") return true;
  const anchored = pattern.startsWith("/") || pattern.replace(/\/+$/, "").includes("/");
  let p = pattern.replace(/^\/+/, "");
  if (/\/\*\*?$/.test(p)) p = p.replace(/\*+$/, "");
  const folder = p.endsWith("/");
  const esc = p.replace(/\/$/, "").replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\u0000/g, ".*");
  const re = new RegExp(`${anchored ? "^" : "(^|/)"}${esc}${folder ? "/" : "(/|$)"}`);
  return re.test(path);
}


// D831 (design/auto.md): a fake GitHub behind a fake `gh api`, for the Auto-as-code
// tests. One repository with a default branch `main`, commits as whole snapshots of its files,
// branches, pull requests, commit statuses and comments. It answers exactly the calls the home's
// reader (`ghSpecReader`) and writer (`createAutoGit`) make, and records every call, so a test can
// assert that nothing was written. Never a real `gh`.
import { createHash } from "node:crypto";

type Commit = { sha: string; files: Map<string, string>; parent?: string; author: string; message: string };
type Pull = { n: number; branch: string; base: string; title: string; body: string; state: "open" | "closed"; merged: boolean; mergeCommit?: string };
type Status = { context: string; state: string; description: string; creator: string; at: string; url: string };

export const blobSha = (text: string) => createHash("sha1").update(`blob ${Buffer.byteLength(text)}\0${text}`).digest("hex");

/** D891: a CODEOWNERS that covers every Auto file the tests bind (auto/ and autos/ folders). */
export const CODEOWNERS_FIXTURE = "# Autos are reviewed by their owner.\n/auto/ @wey-gu\n/autos/ @wey-gu @nowledge-co/maintainers\n";

export function fakeGitHubWorld(o: { repo: string; login?: string | null; now?: () => number; /** The number the first pull request gets (a demo wants a known one). */ prStart?: number }) {
  const repo = o.repo;
  const owner = repo.split("/")[0]!;
  let login: string | null = o.login === undefined ? "wey-gu" : o.login;
  const now = o.now ?? (() => Date.now());
  const commits = new Map<string, Commit>();
  const branches = new Map<string, string>();
  const pulls = new Map<number, Pull>();
  const statuses = new Map<string, Status[]>();
  const comments: { pr: number; body: string }[] = [];
  const calls: string[][] = [];
  let n = 0;
  let prN = o.prStart ?? 40;
  let readable = true;
  const nextSha = () => createHash("sha1").update(`commit ${++n}`).digest("hex");

  function commit(branch: string, change: (files: Map<string, string>) => void, author: string, message: string): string {
    const parent = branches.get(branch);
    const files = new Map(parent ? commits.get(parent)!.files : []);
    change(files);
    const sha = nextSha();
    commits.set(sha, { sha, files, ...(parent ? { parent } : {}), author, message });
    branches.set(branch, sha);
    return sha;
  }
  commit("main", () => {}, "wey-gu", "init");

  const resolve = (ref: string | undefined) => (ref === undefined ? branches.get("main") : (branches.get(ref) ?? (commits.has(ref) ? ref : undefined)));
  /** The newest commit from `from` back whose change touched `path`. */
  function lastTouching(path: string, from: string | undefined): Commit | undefined {
    let c = from ? commits.get(from) : undefined;
    while (c) {
      const p = c.parent ? commits.get(c.parent) : undefined;
      if ((p?.files.get(path) ?? null) !== (c.files.get(path) ?? null)) return c;
      c = p;
    }
    return undefined;
  }

  const ok = (output: string) => ({ ok: true, exitCode: 0, output });
  const notFound = { ok: true, exitCode: 1, output: '{"message":"Not Found","status":"404"}' };

  async function gh(args: string[]) {
    calls.push(args);
    if (args[0] !== "api") return { ok: true, exitCode: 1, output: "unknown command" };
    let i = 1;
    let method = "GET";
    if (args[i] === "-X") {
      method = args[i + 1]!;
      i += 2;
    }
    const raw = args[i++] ?? "";
    let jq = "";
    const fields: Record<string, string> = {};
    for (; i < args.length; i++) {
      if (args[i] === "--jq") jq = args[++i] ?? "";
      else if (args[i] === "-f") {
        const kv = args[++i] ?? "";
        const eq = kv.indexOf("=");
        fields[kv.slice(0, eq)] = kv.slice(eq + 1);
      }
    }
    const [url, qs = ""] = raw.split("?");
    const q = new URLSearchParams(qs);
    if (url === "user") return login ? ok(`${login}\n`) : { ok: true, exitCode: 1, output: "gh auth login: not logged in" };
    if (!login) return { ok: true, exitCode: 1, output: "gh auth login: not logged in" };
    const m = /^repos\/([^/]+\/[^/]+)(?:\/(.*))?$/.exec(url!);
    if (!m || m[1] !== repo || !readable) return notFound;
    const rest = m[2] ?? "";
    if (!rest) return ok(jq === ".default_branch" ? "main\n" : `${repo}\n`);
    let r: RegExpExecArray | null;
    // Commits.
    if (rest === "commits" && q.get("path")) {
      const c = lastTouching(q.get("path")!, resolve(q.get("sha") ?? undefined));
      return ok(c ? JSON.stringify({ sha: c.sha, author: c.author }) : "null");
    }
    if ((r = /^commits\/([0-9a-f]{40})\/pulls$/.exec(rest))) {
      const p = [...pulls.values()].find((x) => x.mergeCommit === r![1]);
      return ok(p ? `${p.n}\n` : "null\n");
    }
    if ((r = /^commits\/([0-9a-f]{40})\/statuses$/.exec(rest))) {
      return ok(JSON.stringify((statuses.get(r[1]!) ?? []).map((s) => ({ context: s.context, state: s.state, creator: s.creator, at: s.at, description: s.description }))));
    }
    if ((r = /^commits\/(.+)$/.exec(rest)) && method === "GET") {
      const sha = resolve(decodeURIComponent(r[1]!));
      return sha ? ok(`${sha}\n`) : notFound;
    }
    if ((r = /^statuses\/([0-9a-f]{40})$/.exec(rest)) && method === "POST") {
      const list = statuses.get(r[1]!) ?? [];
      list.unshift({ context: fields.context ?? "", state: fields.state ?? "", description: fields.description ?? "", creator: login, at: new Date(now()).toISOString(), url: fields.target_url ?? "" });
      statuses.set(r[1]!, list);
      return ok("{}");
    }
    // Contents.
    if ((r = /^contents\/(.+)$/.exec(rest))) {
      const path = r[1]!.split("/").map(decodeURIComponent).join("/");
      if (method === "PUT") {
        const branch = fields.branch ?? "main";
        if (!branches.has(branch)) return notFound;
        const had = commits.get(branches.get(branch)!)!.files.get(path);
        if (had !== undefined && fields.sha !== blobSha(had)) return { ok: true, exitCode: 1, output: '{"message":"sha does not match","status":"409"}' };
        const text = Buffer.from(fields.content ?? "", "base64").toString("utf8");
        const sha = commit(branch, (f) => f.set(path, text), login, fields.message ?? "");
        return ok(JSON.stringify({ commit: sha }));
      }
      const at = resolve(q.get("ref") ?? undefined);
      const files = at ? commits.get(at)!.files : new Map<string, string>();
      const text = files.get(path);
      if (text === undefined) {
        const dir = path.replace(/\/+$/, "");
        const inDir = [...files.keys()].filter((p) => p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes("/"));
        // D864: folders inside are listed too, with a tree id over what they hold.
        const subs = [...new Set([...files.keys()].filter((p) => p.startsWith(`${dir}/`) && p.slice(dir.length + 1).includes("/")).map((p) => `${dir}/${p.slice(dir.length + 1).split("/")[0]}`))];
        const tree = (d: string) => createHash("sha1").update([...files.entries()].filter(([p]) => p.startsWith(`${d}/`)).map(([p, t]) => `${p} ${blobSha(t)}`).sort().join("\n")).digest("hex");
        if (inDir.length || subs.length) return ok(JSON.stringify([...inDir.map((p) => ({ path: p, name: p.split("/").pop(), type: "file", sha: blobSha(files.get(p)!) })), ...subs.map((p) => ({ path: p, name: p.split("/").pop(), type: "dir", sha: tree(p) }))]));
        return notFound;
      }
      if (jq === ".sha") return ok(`${blobSha(text)}\n`);
      // Real gh prints a string a `--jq` picks as itself, unquoted: GitHub's base64 wrapped at 60
      // columns, one line each (D891: the CODEOWNERS read once took it for JSON).
      if (jq === ".content") return ok(`${(Buffer.from(text).toString("base64").match(/.{1,60}/g) ?? []).join("\n")}\n`);
      return ok(JSON.stringify({ sha: blobSha(text), content: Buffer.from(text).toString("base64") }));
    }
    // D950: a commit's whole tree (as the auto-git jq shapes it): every file a 100644 blob, every folder a tree.
    if ((r = /^git\/trees\/([0-9a-f]{40})$/.exec(rest)) && q.get("recursive") === "1") {
      const c = commits.get(r[1]!);
      if (!c) return notFound;
      const dirs = new Set<string>();
      for (const p of c.files.keys()) for (let i = p.indexOf("/"); i > 0; i = p.indexOf("/", i + 1)) dirs.add(p.slice(0, i));
      const e = [...[...dirs].map((d) => [d, "040000", "tree", createHash("sha1").update(`tree ${d}`).digest("hex")]), ...[...c.files.entries()].map(([p, t]) => [p, "100644", "blob", blobSha(t)])];
      return ok(JSON.stringify({ t: false, e }));
    }
    // Refs.
    if ((r = /^git\/ref\/heads\/(.+)$/.exec(rest))) {
      const sha = branches.get(r[1]!.split("/").map(decodeURIComponent).join("/"));
      return sha ? ok(`${sha}\n`) : notFound;
    }
    if (rest === "git/refs" && method === "POST") {
      const b = (fields.ref ?? "").replace(/^refs\/heads\//, "");
      if (branches.has(b)) return { ok: true, exitCode: 1, output: '{"message":"Reference already exists","status":"422"}' };
      branches.set(b, fields.sha!);
      return ok("{}");
    }
    if ((r = /^git\/refs\/heads\/(.+)$/.exec(rest))) {
      const b = r[1]!.split("/").map(decodeURIComponent).join("/");
      if (method === "PATCH") {
        if (!branches.has(b)) return notFound;
        branches.set(b, fields.sha!);
        return ok("{}");
      }
      if (method === "DELETE") {
        branches.delete(b);
        return ok("");
      }
    }
    // Pull requests.
    if (rest === "pulls" && method === "GET") {
      const head = q.get("head") ?? "";
      const p = [...pulls.values()].find((x) => `${owner}:${x.branch}` === head && x.state === (q.get("state") ?? "open"));
      return ok(p ? `${p.n}\n` : "null\n");
    }
    if (rest === "pulls" && method === "POST") {
      const p: Pull = { n: ++prN, branch: fields.head!, base: fields.base!, title: fields.title ?? "", body: fields.body ?? "", state: "open", merged: false };
      pulls.set(p.n, p);
      return ok(`${p.n}\n`);
    }
    if ((r = /^pulls\/(\d+)$/.exec(rest))) {
      const p = pulls.get(Number(r[1]));
      if (!p) return notFound;
      if (method === "PATCH") {
        if (fields.title !== undefined) p.title = fields.title;
        if (fields.body !== undefined) p.body = fields.body;
        if (fields.state === "closed") p.state = "closed";
        return ok("{}");
      }
      return ok(JSON.stringify({ state: p.state, merged: p.merged, head: branches.get(p.branch) ?? "", ref: p.branch }));
    }
    if ((r = /^issues\/(\d+)\/comments$/.exec(rest)) && method === "POST") {
      comments.push({ pr: Number(r[1]), body: fields.body ?? "" });
      return ok("{}");
    }
    return notFound;
  }

  return {
    gh,
    calls,
    comments,
    pulls,
    statuses,
    branches,
    /** Every call that wrote something (POST, PUT, PATCH, DELETE). */
    writes: () => calls.filter((c) => c[1] === "-X"),
    head: () => branches.get("main")!,
    fileAt: (path: string, ref = "main") => commits.get(resolve(ref) ?? "")?.files.get(path),
    /** A commit on main that writes the file (a merged pull request, or a push). */
    write(path: string, text: string, author = "wey-gu") {
      return commit("main", (f) => f.set(path, text), author, `update ${path}`);
    },
    remove(path: string, author = "wey-gu") {
      return commit("main", (f) => f.delete(path), author, `delete ${path}`);
    },
    /** Someone else pushes a commit to a branch (Ducter's own, say). */
    push(branch: string, path: string, text: string, author = "teammate") {
      return commit(branch, (f) => f.set(path, text), author, `edit ${path}`);
    },
    /** A pull request merged: main takes its head's files in one new commit. */
    merge(pr: number, author = "teammate") {
      const p = pulls.get(pr)!;
      const head = commits.get(branches.get(p.branch)!)!;
      const sha = commit("main", (f) => {
        f.clear();
        for (const [k, v] of head.files) f.set(k, v);
      }, author, `Merge #${pr}`);
      p.state = "closed";
      p.merged = true;
      p.mergeCommit = sha;
      return sha;
    },
    close(pr: number) {
      pulls.get(pr)!.state = "closed";
    },
    /** A status someone else's home wrote on a commit. */
    status(sha: string, s: Omit<Status, "at" | "url" | "description"> & { description?: string }) {
      const list = statuses.get(sha) ?? [];
      list.unshift({ description: "", ...s, at: new Date(now()).toISOString(), url: "" });
      statuses.set(sha, list);
    },
    signOut: () => void (login = null),
    signIn: (l = "wey-gu") => void (login = l),
    /** The repository answers 404 for everything (access lost). */
    setReadable: (v: boolean) => void (readable = v),
  };
}

// D831 (design/auto.md, brief a): `ducter auto plan | apply | pull | export`.
//
// The home computes every plan, pull and export; this file reads the checkout, sends the texts,
// shows the answer and sets the exit code (design/auto.md §8). `ducter keep plan|apply|
// pull|export --all` is the same command set; `keep export <name>` and `keep adopt` stay as D829
// built them.
import {
  AUTO_DIRS,
  AUTO_EXIT,
  KEEP_SPEC_FIELD_WORDS,
  isAutoPackagePath,
  shortSha,
  specRepo,
  type AutoApplyDone,
  type AutoClientFrame,
  type AutoFieldChange,
  type AutoImportRow,
  type AutoPlanFile,
  type AutoPlanRow,
  type AutoPullFile,
  type ServerFrame,
} from "@ducter/protocol";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { connect, type Conn } from "./client.ts";
import type { T } from "./i18n.ts";
import type { Target } from "./home.ts";
import { notReached } from "./talk.ts";

interface Opts {
  t: T;
  target: Target;
  json: boolean;
  rest: string[];
  conn?: Conn;
  print?: (line: string) => void;
  /** The person's answer to the one question (a test answers for them). */
  ask?: (q: string) => Promise<boolean>;
  /** Test seam: whether this run has a real terminal (default: stdin and stdout are TTYs). */
  tty?: boolean;
  /** Test seam: git, run as `git <args>` in `cwd` (default: Bun.spawn). */
  git?: (args: string[], cwd?: string) => Promise<{ code: number; out: string }>;
  /** The folder to work from (default: process.cwd()). */
  cwd?: string;
  /** Test seams: writing and reading a file (default: node:fs). */
  writeFile?: (path: string, text: string) => void;
  readFile?: (path: string) => string | null;
  /** `export --all` (the --all flag). */
  all?: boolean;
  /** `--dir <dir>`: where the Auto files live. */
  dir?: string;
  /** `apply --prune`: end the Autos whose files were deleted. */
  prune?: boolean;
  /** `--repo owner/name`: the repository, when there is no checkout. */
  repo?: string;
  /** `export --to <dir>`: the folder each `<name>/SKILL.md` is written into. */
  to?: string;
  /** `import --plan`: say what would change, change nothing. */
  plan?: boolean;
  /** `import --force`: import from a path with changes that aren't committed. */
  force?: boolean;
  /** `ducter keep export --all`: D829/D831's `auto/<name>.md` files, as before. */
  legacy?: boolean;
  /** Test seam: what is at a path (default: node:fs). */
  stat?: (path: string) => "file" | "dir" | undefined;
  /** Test seam: the names in a folder (default: node:fs). */
  list?: (path: string) => string[];
}

/** `git <args>` in `cwd`; a failed spawn is a failed call, and the out is what git printed. */
const defaultGit = async (args: string[], cwd?: string): Promise<{ code: number; out: string }> => {
  try {
    const p = Bun.spawn(["git", ...args], { cwd: cwd ?? process.cwd(), stdout: "pipe", stderr: "ignore", stdin: "ignore" });
    const [out, code] = await Promise.all([new Response(p.stdout).text(), p.exited]);
    return { code, out: out.trim() };
  } catch {
    return { code: -1, out: "" };
  }
};

// Display width: CJK and full-width forms count 2 (design/auto.md §8's samples).
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6\u3000-\u303f]/;
function width(s: string): number {
  let n = 0;
  for (const c of s) n += WIDE.test(c) ? 2 : 1;
  return n;
}
const pad = (s: string, w: number) => s + " ".repeat(Math.max(0, w - width(s)));
const maxWidth = (cells: string[]) => cells.reduce((m, s) => Math.max(m, width(s)), 0);
/** How a plan names an Auto: a file by its name, a folder (D864) as `<name>/`. */
const baseName = (path: string) => (isAutoPackagePath(path) ? `${path.split("/").at(-2)}/` : (path.split("/").pop() ?? path));

/** What one checkout says: the top, the repository and the default branch. */
interface Where {
  root?: string;
  repo?: string;
  branch: string;
}

/** The Auto folder: `--dir`, else the first of AUTO_DIRS that exists (else the first anyway). */
function autoFolder(root: string | undefined, cwd: string, dir?: string): { rel: string; abs?: string } {
  if (dir) {
    const raw = dir.replace(/^\.\//, "").replace(/\/+$/, "");
    if (isAbsolute(dir)) return { rel: raw, abs: dir };
    return { rel: raw + "/", abs: root ? join(root, raw) : join(cwd, raw) };
  }
  if (root) for (const d of AUTO_DIRS) if (existsSync(join(root, d))) return { rel: d, abs: join(root, d) };
  return { rel: AUTO_DIRS[0], abs: root ? join(root, AUTO_DIRS[0]) : undefined };
}

/** `owner/repo` from any form git prints (`git@github.com:a/b.git`, ssh://, https://), via specRepo. */
function repoFrom(raw: string): string | undefined {
  let u = raw.trim().split("\n")[0] ?? "";
  const scp = /^[^@/\s]+@([^:/\s]+):(.+)$/.exec(u);
  if (scp) u = `https://${scp[1]}/${scp[2]}`;
  u = u.replace(/^ssh:\/\/[^@/]+@/, "https://").replace(/^git:\/\//, "https://");
  return specRepo(u);
}

/** A positional Auto: a bare name means its folder `<dir>/<name>/AUTO.md` when the checkout has one
 *  (D864), else `<dir>/<name>.md`; `auto/<name>` or `auto/<name>/` is the folder. */
const selectPath = (arg: string, dirRel: string, root?: string) => {
  const a = arg.replace(/^\.\//, "").replace(/\/+$/, "");
  if (a.includes("/")) return /\.md$/i.test(a) ? a : `${a}/AUTO.md`;
  const folder = `${dirRel}${a.replace(/\.md$/i, "")}/AUTO.md`;
  if (!a.endsWith(".md") && root && existsSync(join(root, folder))) return folder;
  return `${dirRel}${a}${a.endsWith(".md") ? "" : ".md"}`;
};

const isNothing = (act: AutoPlanRow["act"]) => act === "none" || act === "other";

/** Punctuation an input method leaves after a path (a full-width comma, a stop), never part of an Auto's file name. */
const STRAY_END = /[\uFF0C\u3002\u3001\uFF1B\uFF1A\uFF01\uFF1F\uFF09\u201D\u2019\u300B\u3011,;:]+$/u;

/** An argument that ends in stray punctuation: the punctuation and the path without it. */
export function strayEnd(arg: string): { mark: string; path: string } | undefined {
  const m = arg.match(STRAY_END);
  if (!m || m[0] === arg) return undefined;
  return { mark: m[0], path: arg.slice(0, -m[0].length) };
}

export async function cmdAuto(o: Opts): Promise<number> {
  const print = o.print ?? ((l: string) => console.log(l));
  const cwd = o.cwd ?? process.cwd();
  const git = o.git ?? defaultGit;
  const run = (args: string[], at?: string) => git(args, at ?? cwd);
  const read = o.readFile ?? ((p: string): string | null => {
    try {
      return readFileSync(p, "utf8");
    } catch {
      return null;
    }
  });
  const write = o.writeFile ?? ((p: string, text: string) => {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, text);
  });
  /** One JSON object per run in --json; the text lines have already been printed otherwise. */
  const done = (payload: Record<string, unknown>, exit: number): number => {
    if (o.json) print(JSON.stringify({ ...payload, ok: exit === AUTO_EXIT.done, exit }));
    return exit;
  };
  const t = o.t;
  const [verb, ...args] = o.rest;

  if (verb === "try") {
    if (!o.json) print(t("auto.try.soon"));
    return done({}, AUTO_EXIT.usage);
  }
  // D928: `export` writes SKILL.md files and `import` takes them in. D829's file
  // (`keep export <name>`, to stdout) and D831's `auto/<name>.md` (`keep export --all`) stay as `keep`.
  if (verb === "export" && !o.legacy) return skillExport(o, args, { print, done, read, write, run, cwd });
  if (verb === "import") return skillImport(o, args, { print, done, read, write, run, cwd });
  if (!(verb === "plan" || verb === "apply" || verb === "pull" || verb === "whoami" || (verb === "export" && o.all))) {
    if (!o.json) print(t("auto.usage"));
    return done({}, AUTO_EXIT.usage);
  }

  const where: Where = { branch: "main" };
  const top = await run(["rev-parse", "--show-toplevel"]);
  if (top.code === 0 && top.out) where.root = top.out;
  if (where.root) {
    const url = await run(["remote", "get-url", "origin"], where.root);
    const repo = url.code === 0 ? repoFrom(url.out) : undefined;
    if (repo) where.repo = repo;
    const sym = await run(["symbolic-ref", "--short", "refs/remotes/origin/HEAD"], where.root);
    const branch = sym.code === 0 ? sym.out.trim().replace(/^origin\//, "") : "";
    if (branch) where.branch = branch;
  }
  if (!where.repo && o.repo) {
    const named = repoFrom(o.repo);
    if (named) where.repo = named;
  }
  const root = where.root;
  const branch = where.branch;
  // apply is the one verb that works without a checkout, named with --repo; export --all can
  // write to --dir without one. plan and pull compare or change a working tree: they need it.
  const needsCheckout = verb === "plan" || verb === "pull" || (verb === "export" && !o.dir);
  if (verb !== "whoami" && ((!root && needsCheckout) || !where.repo)) {
    if (!o.json) print(t("auto.noCheckout"));
    return done({}, AUTO_EXIT.couldNot);
  }
  const repo = where.repo ?? "";
  const folder = autoFolder(root, cwd, o.dir);

  const c = o.conn ?? (await connect(o.target));
  if (!c) {
    if (!o.json) print(await notReached(t, o.target));
    return done({}, AUTO_EXIT.couldNot);
  }
  const answer = <K extends ServerFrame["t"]>(kind: K) =>
    c.next((x: ServerFrame): x is Extract<ServerFrame, { t: K }> => x.t === kind, 60_000);

  try {
    if (verb === "whoami") {
      c.send({ t: "auto_whoami" } satisfies AutoClientFrame);
      const p = await answer("auto_whoami_result");
      if (!p?.runsOn) {
        if (!o.json) print(t("auto.whoami.signed_out"));
        return done({}, AUTO_EXIT.couldNot);
      }
      if (!o.json) {
        print(t("auto.whoami", { value: p.runsOn }));
        print(t("auto.whoami.hint", { value: p.runsOn }));
      }
      return done({ runsOn: p.runsOn }, AUTO_EXIT.done);
    }

    if (verb === "plan") {
      const at = root!;
      // A failed fetch is fine offline: say so once and read the copy of origin/<default> there is.
      const fetched = await run(["fetch", "origin", branch], at);
      if (fetched.code !== 0 && !o.json) print(t("auto.offline", { repo, branch }));
      const headRes = await run(["rev-parse", `origin/${branch}`], at);
      const head = headRes.code === 0 ? headRes.out.trim() : "";

      const working = folder.abs ? listWorking(folder.abs, folder.rel) : [];
      const base = await listBase(run, at, branch, folder.rel);
      const picked = args.length ? args.map((a) => selectPath(a, folder.rel, root)) : [...new Set([...working, ...base])].sort();
      const files = await Promise.all(
        picked.map(async (path): Promise<AutoPlanFile> => {
          const text = read(join(at, path));
          const shown = await run(["show", `origin/${branch}:${path}`], at);
          const base = shown.code === 0 ? shown.out : null;
          return { path, text, base };
        }),
      );
      c.send({ t: "auto_plan", repo, head, files } satisfies AutoClientFrame);
      const p = await answer("auto_plan_result");
      if (!p) {
        if (!o.json) print(t("auto.failed", { reason: "no answer" }));
        return done({}, AUTO_EXIT.couldNot);
      }
      if (p.error) {
        if (!o.json) print(t("auto.failed", { reason: p.error }));
        return done({}, AUTO_EXIT.couldNot);
      }
      const exit = p.rows.some((r) => r.act === "unreadable") ? AUTO_EXIT.unreadable : AUTO_EXIT.done;
      // A file that doesn't read is named as the copy on this disk (its path, and its commit when it
      // has no uncommitted change), never confused with the version Ducter runs (2026-12-09).
      const sources: Record<string, FileSource> = {};
      if (!o.json) for (const r of p.rows) if (r.error && !r.missing && !r.ambiguous) sources[r.path] = await fileSource(run, at, r.path);
      if (!o.json) for (const line of planLines(t, p.rows, head, repo, branch, sources)) print(line);
      return done({ rows: p.rows }, exit);
    }

    if (verb === "apply") {
      // A path with an input method's punctuation after it (`auto/x.md，`) names no file: say so, and how it reads without it.
      const stray = args.map((a) => ({ a, s: strayEnd(a) })).filter((x) => x.s);
      if (stray.length) {
        if (!o.json) for (const { a, s } of stray) print(t("auto.apply.stray", { arg: a, mark: s!.mark, path: s!.path }));
        return done({ stray: stray.map((x) => x.a) }, AUTO_EXIT.couldNot);
      }
      const paths = args.map((a) => selectPath(a, folder.rel, root));
      const request: Extract<AutoClientFrame, { t: "auto_apply" }> = {
        t: "auto_apply",
        repo,
        ...(paths.length ? { paths } : {}),
        ...(o.prune ? { prune: true } : {}),
      };
      c.send(request);
      const p = await answer("auto_apply_result");
      if (!p) {
        if (!o.json) print(t("auto.failed", { reason: "no answer" }));
        return done({}, AUTO_EXIT.couldNot);
      }
      if (p.error) {
        if (!o.json) print(t("auto.failed", { reason: p.error }));
        return done({ rows: p.rows }, AUTO_EXIT.couldNot);
      }
      if (!o.json) {
        print(t("auto.apply.head", { repo, branch, commit: shortSha(p.head), n: p.rows.length, dir: folder.rel }));
        print("");
        for (const line of applyLines(t, p.rows)) print(line);
        print("");
      }
      if (p.rows.every((r) => isNothing(r.act))) {
        if (!o.json) print(t("auto.apply.nothing"));
        return done({ rows: p.rows }, AUTO_EXIT.done);
      }
      // Nothing here would apply (each file is missing or doesn't read): no Apply to ask.
      if (p.rows.every((r) => isNothing(r.act) || r.act === "unreadable")) {
        if (!o.json) print(t(p.rows.every((r) => r.missing) ? "auto.apply.noneThere" : "auto.apply.noneReads", { branch }));
        return done({ rows: p.rows }, p.rows.every((r) => r.missing) ? AUTO_EXIT.couldNot : AUTO_EXIT.unreadable);
      }
      if (!o.json) print(t("auto.apply.foot"));

      // The one Go is the person's own tap at their own terminal: a pipe or an agent's shell only
      // looks and files the asks (design/auto.md §6.1).
      const tty = o.tty ?? Boolean(process.stdin.isTTY && process.stdout.isTTY);
      if (tty) {
        const ask = o.ask ?? (await import("./keep-cmd.ts")).yes;
        if (!(await ask(t("auto.apply.ask")))) {
          if (!o.json) print(t("auto.apply.no"));
          return done({ rows: p.rows }, AUTO_EXIT.done);
        }
      }
      c.send({ ...request, go: true, head: p.head, terminal: tty });
      const d = await answer("auto_apply_result");
      if (!d) {
        if (!o.json) print(t("auto.failed", { reason: "no answer" }));
        return done({}, AUTO_EXIT.couldNot);
      }
      if (d.error) {
        if (!o.json) print(t("auto.failed", { reason: d.error }));
        return done({ rows: d.rows }, AUTO_EXIT.couldNot);
      }
      const rows = d.rows;
      if (!o.json) {
        if (!tty) print(t("auto.apply.noTerminal"));
        if (d.done) for (const line of applyDoneLines(t, d.done)) print(line);
      }
      const exit = rows.some((r) => r.act === "unreadable")
        ? AUTO_EXIT.unreadable
        : (d.done?.asks ?? 0) > 0 || rows.some((r) => r.act === "ask" || r.act === "new" || r.act === "takeover")
          ? AUTO_EXIT.waits
          : AUTO_EXIT.done;
      return done({ rows }, exit);
    }

    if (verb === "pull") {
      const at = root!;
      // Fast-forward only the default branch, only when it is checked out and clean.
      const current = await run(["rev-parse", "--abbrev-ref", "HEAD"], at);
      if (current.code === 0 && current.out.trim() === branch) {
        const st = await run(["status", "--porcelain"], at);
        if (st.code === 0 && !st.out.trim()) {
          const fetched = await run(["fetch", "origin", branch], at);
          if (fetched.code !== 0 && !o.json) print(t("auto.offline", { repo, branch }));
          const merged = await run(["merge", "--ff-only", `origin/${branch}`], at);
          if (merged.code !== 0) {
            if (!o.json) print(t("auto.pull.noFf", { branch, remote: `origin/${branch}` }));
            return done({ files: [] }, AUTO_EXIT.couldNot);
          }
          const short = await run(["rev-parse", "--short", "HEAD"], at);
          if (!o.json) print(t("auto.pull.ff", { branch, commit: short.out.trim() || branch }));
        }
      }
      const working = folder.abs ? listWorking(folder.abs, folder.rel) : [];
      const picked = args.length ? args.map((a) => selectPath(a, folder.rel, root)) : working.sort();
      const own: string[] = [];
      const clean: { path: string; text: string }[] = [];
      for (const path of picked) {
        const st = await run(["status", "--porcelain", "--", path], at);
        if (st.code === 0 && st.out.trim()) own.push(path);
        else {
          const text = read(join(at, path));
          if (text !== null) clean.push({ path, text });
        }
      }
      let result: AutoPullFile[] = [];
      if (clean.length) {
        c.send({ t: "auto_pull", repo, files: clean } satisfies AutoClientFrame);
        const p = await answer("auto_pull_result");
        if (!p) {
          if (!o.json) print(t("auto.failed", { reason: "no answer" }));
          return done({ files: [] }, AUTO_EXIT.couldNot);
        }
        if (p.error) {
          if (!o.json) print(t("auto.failed", { reason: p.error }));
          return done({ files: [] }, AUTO_EXIT.couldNot);
        }
        result = p.files;
        for (const f of result) {
          if (f.state !== "brought" || typeof f.text !== "string") continue;
          write(join(at, f.path), f.text);
        }
      }
      const names = [...picked.map(baseName), ...result.map((f) => baseName(f.path))];
      const nameW = maxWidth(names) + 3;
      if (!o.json) {
        for (const path of picked) {
          const name = baseName(path);
          const f = result.find((x) => x.path === path || baseName(x.path) === name);
          let text: string;
          if (own.includes(path)) text = t("auto.pull.own");
          else if (!f) text = t("auto.pull.same");
          else if (f.state === "brought") {
            const changes = (f.brought ?? []).map((x) => changeValue(t, x)).join(t("auto.sep"));
            text = f.pr !== undefined ? t("auto.pull.brought", { changes, pr: f.pr }) : t("auto.pull.broughtNoPr", { changes });
          } else if (f.state === "unreadable") text = unreadableText(t, f.error);
          else text = t("auto.pull.same");
          print("  " + pad(name, nameW) + text);
        }
        const pr = result.find((f) => f.state === "brought" && f.pr !== undefined)?.pr;
        print(pr !== undefined ? t("auto.pull.next", { pr }) : t("auto.pull.nextNoPr"));
      }
      const exit = result.some((f) => f.state === "unreadable")
        ? AUTO_EXIT.unreadable
        : own.length
          ? AUTO_EXIT.waits
          : AUTO_EXIT.done;
      return done({ files: result }, exit);
    }

    // export --all
    const targetDir = o.dir ? autoFolder(root, cwd, o.dir) : { rel: AUTO_DIRS[0], abs: root ? join(root, AUTO_DIRS[0]) : undefined };
    c.send({ t: "auto_export_all" } satisfies AutoClientFrame);
    const p = await answer("auto_export_all_result");
    if (!p) {
      if (!o.json) print(t("auto.failed", { reason: "no answer" }));
      return done({}, AUTO_EXIT.couldNot);
    }
    if (p.error) {
      if (!o.json) print(t("auto.failed", { reason: p.error }));
      return done({ files: [] }, AUTO_EXIT.couldNot);
    }
    const written: { path: string; title: string }[] = [];
    const shown: { path: string; title: string; wrote: boolean }[] = [];
    for (const f of p.files) {
      const display = `${targetDir.rel}${f.stem}.md`;
      const path = targetDir.abs ? join(targetDir.abs, `${f.stem}.md`) : display;
      if (read(path) !== null) {
        shown.push({ path: display, title: f.title, wrote: false });
        continue;
      }
      write(path, f.text);
      written.push({ path: display, title: f.title });
      shown.push({ path: display, title: f.title, wrote: true });
    }
    if (!o.json) {
      if (!p.files.length) print(t("auto.export.none"));
      else {
        print(t("auto.export.head", { n: written.length, dir: targetDir.rel }));
        const nameW = maxWidth(p.files.map((f) => `${f.stem}.md`)) + 3;
        for (const f of shown) print(f.wrote ? "  " + pad(baseName(f.path), nameW) + f.title : t("auto.export.skip", { file: f.path }));
        print(t("auto.export.after", { me: p.me }));
        const login = p.me.split("/")[0] ?? "";
        if (login) {
          print(t("auto.export.owners"));
          const pathW = maxWidth(written.map((f) => f.path)) + 3;
          for (const f of written) print("  " + pad(f.path, pathW) + `@${login}`);
        }
      }
    }
    return done({ files: p.files }, AUTO_EXIT.done);
  } finally {
    if (!o.conn) c.close();
  }
}

/** What cmdAuto hands the two skill verbs: its printer, exit, files and git. */
interface Kit {
  print: (line: string) => void;
  done: (payload: Record<string, unknown>, exit: number) => number;
  read: (path: string) => string | null;
  write: (path: string, text: string) => void;
  run: (args: string[], at?: string) => Promise<{ code: number; out: string }>;
  cwd: string;
}

const defaultStat = (p: string): "file" | "dir" | undefined => {
  try {
    const s = statSync(p);
    return s.isDirectory() ? "dir" : s.isFile() ? "file" : undefined;
  } catch {
    return undefined;
  }
};
const defaultList = (p: string): string[] => {
  try {
    return readdirSync(p).sort();
  } catch {
    return [];
  }
};

/**
 * D928: `ducter auto export <name>… | --all [--to <dir>]`. Each Auto as
 * `<dir>/<name>/SKILL.md` (D909). The home renders them; this writes them, one line each. The folder
 * is `--to`, else the checkout's `auto/`, else `./auto`. A file already the same is left as it is.
 */
async function skillExport(o: Opts, names: string[], k: Kit): Promise<number> {
  const t = o.t;
  if (!o.all && !names.length) {
    if (!o.json) k.print(t("auto.usage"));
    return k.done({}, AUTO_EXIT.usage);
  }
  const top = await k.run(["rev-parse", "--show-toplevel"]);
  const root = top.code === 0 && top.out ? top.out : undefined;
  const given = o.to ?? o.dir;
  const dir = given ? (isAbsolute(given) ? given : resolve(k.cwd, given)) : join(root ?? k.cwd, AUTO_DIRS[0]);
  const c = o.conn ?? (await connect(o.target));
  if (!c) {
    if (!o.json) k.print(await notReached(t, o.target));
    return k.done({}, AUTO_EXIT.couldNot);
  }
  try {
    c.send({ t: "auto_skill_export", ...(o.all ? { all: true } : { names }) } satisfies AutoClientFrame);
    const p = await c.next((x: ServerFrame): x is Extract<ServerFrame, { t: "auto_skill_export_result" }> => x.t === "auto_skill_export_result", 60_000);
    if (!p || p.error) {
      if (!o.json) k.print(t("auto.failed", { reason: p?.error ?? "no answer" }));
      return k.done({ files: [] }, AUTO_EXIT.couldNot);
    }
    const shown = p.files.map((f) => {
      const path = join(dir, f.name, "SKILL.md");
      const same = k.read(path) === f.text;
      if (!same) k.write(path, f.text);
      return { name: f.name, path, wrote: !same };
    });
    if (!o.json) {
      if (!p.files.length && !p.missing?.length) k.print(t("auto.skill.none"));
      if (p.files.length) {
        k.print(t("auto.skill.head", { dir }));
        const w = maxWidth(shown.map((f) => `${f.name}/SKILL.md`)) + 3;
        for (const f of shown) k.print("  " + pad(`${f.name}/SKILL.md`, w) + t(f.wrote ? "auto.skill.wrote" : "auto.skill.same"));
      }
      for (const m of p.missing ?? []) k.print(t("auto.skill.missing", { name: m }));
      if (shown.some((f) => f.wrote)) k.print(t("auto.skill.after"));
    }
    return k.done({ files: shown.map((f) => ({ name: f.name, path: f.path, wrote: f.wrote })), ...(p.missing?.length ? { missing: p.missing } : {}) }, p.missing?.length ? AUTO_EXIT.couldNot : AUTO_EXIT.done);
  } finally {
    if (!o.conn) c.close();
  }
}

/** An older `auto: 1` single file (D829/D831): read by `ducter auto apply`, never by import. */
const OLDER = /^---\r?\n(?:[^\n]*\n)*?(?:auto:\s*1\s*$|ducter:\s*(?:auto|keep)\/1\s*$)/m;

/**
 * D928: `ducter auto import <path>… [--plan] [--force]`. A path is a `SKILL.md`, a
 * skill's folder, or a folder of skill folders (a repository's `auto/`). A path with changes git hasn't
 * committed is refused unless --force: what runs is what was merged, never a working tree. The home
 * takes each file in (a new one asks its owner to start it; a changed one applies what does no more and
 * asks for what does more); --plan changes nothing. One line per Auto.
 */
async function skillImport(o: Opts, paths: string[], k: Kit): Promise<number> {
  const t = o.t;
  if (!paths.length) {
    if (!o.json) k.print(t("auto.usage"));
    return k.done({}, AUTO_EXIT.usage);
  }
  const stat = o.stat ?? defaultStat;
  const list = o.list ?? defaultList;
  const files: { path: string; text: string }[] = [];
  const older: string[] = [];
  for (const raw of paths) {
    const at = isAbsolute(raw) ? raw : resolve(k.cwd, raw);
    const kind = stat(at);
    if (!kind) {
      if (!o.json) k.print(t("auto.import.notThere", { path: raw }));
      return k.done({ rows: [] }, AUTO_EXIT.couldNot);
    }
    // Committed, or --force: git's own word, for the path as given (outside a checkout, nothing to check).
    if (!o.force) {
      const st = await k.run(["status", "--porcelain", "--untracked-files=all", "--", kind === "dir" ? "." : at.split("/").pop()!], kind === "dir" ? at : dirname(at));
      if (st.code === 0 && st.out.trim()) {
        if (!o.json) k.print(t("auto.import.dirty", { path: raw }));
        return k.done({ rows: [], dirty: raw }, AUTO_EXIT.couldNot);
      }
    }
    const found: string[] = [];
    if (kind === "file") found.push(at);
    else if (stat(join(at, "SKILL.md")) === "file") found.push(join(at, "SKILL.md"));
    else
      for (const n of list(at)) {
        if (stat(join(at, n, "SKILL.md")) === "file") found.push(join(at, n, "SKILL.md"));
        else if (n.endsWith(".md") && n !== "README.md" && OLDER.test(k.read(join(at, n)) ?? "")) older.push(join(at, n));
      }
    if (!found.length && !older.length) {
      if (!o.json) k.print(t("auto.import.nothing", { path: raw }));
      return k.done({ rows: [] }, AUTO_EXIT.couldNot);
    }
    for (const p of found) {
      const text = k.read(p);
      if (text !== null) files.push({ path: p, text });
    }
  }
  let rows: AutoImportRow[] = [];
  if (files.length) {
    const c = o.conn ?? (await connect(o.target));
    if (!c) {
      if (!o.json) k.print(await notReached(t, o.target));
      return k.done({ rows: [] }, AUTO_EXIT.couldNot);
    }
    try {
      c.send({ t: "auto_import", files, ...(o.plan ? { plan: true } : {}) } satisfies AutoClientFrame);
      const p = await c.next((x: ServerFrame): x is Extract<ServerFrame, { t: "auto_import_result" }> => x.t === "auto_import_result", 120_000);
      if (!p || p.error) {
        if (!o.json) k.print(t("auto.failed", { reason: p?.error ?? "no answer" }));
        return k.done({ rows: [] }, AUTO_EXIT.couldNot);
      }
      rows = p.rows;
    } finally {
      if (!o.conn) c.close();
    }
  }
  if (!o.json) {
    const nameOf = (r: AutoImportRow) => r.name ?? (r.path.endsWith("/SKILL.md") ? r.path.split("/").at(-2)! : r.path.split("/").pop()!);
    const cells = [...rows.map(nameOf), ...older.map((p) => p.split("/").pop()!)];
    const w = maxWidth(cells) + 3;
    for (const r of rows) k.print("  " + pad(nameOf(r), w) + importText(t, r, !!o.plan));
    for (const p of older) k.print("  " + pad(p.split("/").pop()!, w) + t("auto.import.older"));
    if (o.plan) k.print(t("auto.import.plan"));
  }
  const exit = rows.some((r) => r.act === "unreadable")
    ? AUTO_EXIT.unreadable
    : rows.some((r) => r.act === "new" || r.act === "asks" || r.act === "waits")
      ? AUTO_EXIT.waits
      : AUTO_EXIT.done;
  return k.done({ rows, ...(older.length ? { older } : {}) }, exit);
}

/** One Auto's line after its name: what import did, or would do. */
export function importText(t: T, r: AutoImportRow, plan: boolean): string {
  const go = r.owner ? t("auto.import.goOf", { owner: r.owner }) : t("auto.import.goMine");
  switch (r.act) {
    case "new":
      return [t(plan ? "auto.import.newPlan" : "auto.import.new", { go }), r.takesOver ? t("auto.import.takes", { title: r.takesOver }) : ""].filter(Boolean).join(" ");
    case "same":
      return t("auto.import.same");
    case "quiet":
      return t(plan ? "auto.import.quietPlan" : "auto.import.quiet");
    case "asks":
      return t(plan ? "auto.import.asksPlan" : "auto.import.asks", { what: (r.widens ?? []).join(t("auto.import.sep")), go });
    case "held":
      return t("auto.import.held");
    case "waits":
      return t("auto.import.waits", { go });
    case "plain":
      return t("auto.import.plain");
    case "elsewhere":
      return t("auto.import.elsewhere", { where: r.error ?? "" });
    case "theirs":
      // D1035: taken by no one while this Ducter can't tell who it runs for.
      return r.error ? t("auto.import.whoUnknown") : t("auto.import.theirs", { owner: r.owner ?? "" });
    case "unreadable":
      return t("auto.import.unreadable", { error: r.error ?? "" });
  }
}

/** The .md files directly in the Auto folder, minus README.md, and each folder with an AUTO.md (D864's retired form, listed so the plan says what to do with it). */
function listWorking(abs: string, rel: string): string[] {
  try {
    const out: string[] = [];
    for (const f of readdirSync(abs)) {
      if (f.endsWith(".md") && f !== "README.md") out.push(rel + f);
      else if (existsSync(join(abs, f, "AUTO.md")) && isAutoPackagePath(`${rel}${f}/AUTO.md`)) out.push(`${rel}${f}/AUTO.md`);
    }
    return out;
  } catch {
    return [];
  }
}

type Run = (a: string[], cwd?: string) => Promise<{ code: number; out: string }>;

/** The same list on the default branch (so a file deleted in the tree still appears). */
async function listBase(run: Run, root: string, branch: string, rel: string): Promise<string[]> {
  const r = await run(["ls-tree", "-r", "--name-only", `origin/${branch}`, "--", rel.replace(/\/+$/, "")], root);
  if (r.code !== 0) return [];
  const dir = rel.replace(/\/+$/, "");
  return r.out
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s.startsWith(`${dir}/`))
    .map((s) => s.slice(dir.length + 1))
    .filter((s) => (s.endsWith(".md") && s !== "README.md" && !s.includes("/")) || /^[A-Za-z0-9_-][A-Za-z0-9._-]*\/AUTO\.md$/.test(s))
    .map((s) => rel + s);
}

/** The value of one field change ("10 → 6", "1 line added"), without the field name. */
function changeValue(t: T, c: AutoFieldChange): string {
  const name = KEEP_SPEC_FIELD_WORDS[t.lang][c.field];
  const desc = fieldDesc(t, c, name);
  const cut = desc.indexOf(name) + name.length;
  return desc.slice(cut).replace(/^[:：]\s?/, "");
}

/** "line(s)" is written with its count: "1 line added", "2 lines added". */
const counted = (s: string, n: number) => s.replace("line(s)", n === 1 ? "line" : "lines");

/** A field line's description: `{field}: {from} → {to}`, or the words' lines added/removed. */
function fieldDesc(t: T, c: AutoFieldChange, name: string): string {
  if (c.lines) {
    const parts: string[] = [];
    if (c.lines.added) parts.push(counted(t("auto.field.added", { field: name, n: c.lines.added }), c.lines.added));
    if (c.lines.removed) {
      const removed = counted(t("auto.field.removed", { field: name, n: c.lines.removed }), c.lines.removed);
      // The field is named once: "instructions: 4 lines added, 4 lines removed".
      parts.push(parts.length ? removed.slice(removed.indexOf(name) + name.length).replace(/^[:：]\s?/, "") : removed);
    }
    return parts.length ? parts.join(t("auto.sep")) : counted(t("auto.field.added", { field: name, n: 0 }), 0);
  }
  return t("auto.field.change", { field: name, from: shortCell(c.from), to: shortCell(c.to) });
}

/** A value as one short line: the words' lines run together, cut with "…" past 40 columns (a Han character is two); none is "—". */
export function shortCell(v: string | undefined, cols = 40): string {
  const one = (v ?? "").replace(/\s+/g, " ").trim();
  if (!one) return "—";
  if (width(one) <= cols) return one;
  let out = "";
  for (const ch of one) {
    if (width(out + ch) > cols - 1) break;
    out += ch;
  }
  return out + "…";
}

function moveText(t: T, c: AutoFieldChange, row: AutoPlanRow): string {
  if (c.move === "narrows") return t("auto.move.narrows");
  if (c.move === "moves") return t("auto.move.moves");
  if (c.move === "neither") return t("auto.move.neither");
  if (c.move === "cant") return t("auto.move.cant");
  const login = (row.keeper ?? "").split("/")[0] ?? "";
  return row.whose === "mine" ? t("auto.move.widensHere", { login }) : t("auto.move.widens", { login });
}

function unreadableText(t: T, error?: { line?: number; message: string }): string {
  return error?.line !== undefined
    ? t("auto.act.unreadable", { line: error.line, error: error.message })
    : t("auto.act.unreadableNoLine", { error: error?.message ?? "" });
}

/** The file a plan read, as it stands on this disk: its commit when it is committed unchanged. */
export type FileSource = { commit?: string; uncommitted?: true };

async function fileSource(run: (args: string[], at?: string) => Promise<{ code: number; out: string }>, at: string, path: string): Promise<FileSource> {
  const st = await run(["status", "--porcelain", "--", path], at);
  if (st.code !== 0) return {};
  if (st.out.trim()) return { uncommitted: true };
  const log = await run(["log", "-1", "--format=%H", "--", path], at);
  const commit = log.code === 0 ? log.out.trim() : "";
  return commit ? { commit } : {};
}

/** A plan's line for a file that doesn't read: which copy (the file on this disk), and why. */
function fileUnreadableText(t: T, path: string, src: FileSource, error: { line?: number; message: string }): string {
  const file = src.uncommitted ? t("auto.plan.fileUncommitted", { path }) : src.commit ? t("auto.plan.fileAt", { path, commit: shortSha(src.commit) }) : path;
  return error.line !== undefined ? t("auto.plan.unreadableLine", { file, line: error.line, error: error.message }) : t("auto.plan.unreadable", { file, error: error.message });
}

/** One Auto's standing as the plan says it (§5.5). */
function standingText(t: T, row: AutoPlanRow): string | undefined {
  const s = row.standing;
  if (!s) return undefined;
  const login = (row.keeper ?? "").split("/")[0] ?? "";
  const fields = (list: AutoPlanRow["fields"]) => list.map((f) => KEEP_SPEC_FIELD_WORDS[t.lang][f.field]).join(t("auto.sep"));
  switch (s.kind) {
    case "asWritten":
      return undefined;
    case "changedHere":
      return s.pr !== undefined ? t("auto.st.changedHere", { pr: s.pr, fields: fields(s.fields.map((field) => ({ field, move: "narrows" as const }))) }) : t("auto.st.changedHereNoPr", { fields: fields(s.fields.map((field) => ({ field, move: "narrows" as const }))) });
    case "keptAfterClose":
      return t("auto.st.keptAfterClose", { pr: s.pr, fields: fields(s.fields.map((field) => ({ field, move: "narrows" as const }))) });
    case "foreign":
      return t("auto.st.foreign", { pr: s.pr });
    case "fileNewer":
      return s.waits === "look"
        ? t("auto.st.fileNewer.look")
        : s.waits === "go"
          ? t("auto.st.fileNewer.go", { login })
          : t("auto.st.fileNewer.notNow", { login, commit: shortSha(s.commit) });
    case "bothChanged":
      return t("auto.st.bothChanged", { fields: fields(s.fields.map((field) => ({ field, move: "narrows" as const }))) });
    case "unreadable": {
      // Only shown beside a file that reads (a row whose own file doesn't read stops earlier): the
      // copy that didn't read is an older commit, and Ducter still runs the last version that read.
      const why = s.error ? (s.line !== undefined ? t("auto.st.whyLine", { line: s.line, error: s.error }) : s.error) : t("auto.st.whyStatus");
      return s.running
        ? t("auto.st.heldBroken", { running: shortSha(s.running), commit: shortSha(s.commit), why })
        : t("auto.st.heldBrokenLast", { commit: shortSha(s.commit), why });
    }
    case "paused": {
      const why =
        s.why === "fileDeleted" ? t("auto.st.why.fileDeleted")
        : s.why === "repoUnread" ? t("auto.st.why.repoUnread")
        : s.why === "renamedHome" ? t("auto.st.why.renamedHome")
        : t("auto.st.why.person");
      return t("auto.st.paused", { why });
    }
    case "moving":
      return t("auto.st.moving", { to: s.to });
    case "quiet":
      return t("auto.st.quiet", { keeper: row.keeper ?? "", days: s.days });
    case "ended":
      return t("auto.st.ended");
  }
}

/** The plan's lines after the head: rows, their fields and what stands in the way. */
export function planLines(t: T, rows: AutoPlanRow[], head: string, repo: string, branch: string, sources?: Record<string, FileSource>): string[] {
  const out: string[] = [t("auto.plan.head", { repo, branch, commit: shortSha(head) }), ""];
  const names = rows.map((r) => baseName(r.path));
  const nameW = maxWidth(names) + 3;
  // Field lines line up on one grid across the whole plan.
  const fielded = rows.map((row) => (row.fields ?? []).map((c) => {
    const name = KEEP_SPEC_FIELD_WORDS[t.lang][c.field];
    return { desc: fieldDesc(t, c, name), value: changeValue(t, c), move: moveText(t, c, row) };
  }));
  // The description cell is the widest `field: value` cell plus the design's three spaces; every
  // row's move words then start in one column, whatever its field name's width in either language.
  // Capped, so one long value never pushes every row's move words off the screen.
  const descW = Math.min(maxWidth(fielded.flat().map((x) => x.desc)), 64) + 3;
  rows.forEach((row, i) => {
    const name = names[i]!;
    if (row.ambiguous) {
      out.push("  " + pad(name, nameW) + t("auto.whose.ambiguous", { login: row.ambiguous.login }));
      return;
    }
    if (row.act === "unreadable" || row.error) {
      const src = row.error && !row.missing ? sources?.[row.path] : undefined;
      out.push("  " + pad(name, nameW) + (src && row.error ? fileUnreadableText(t, row.path, src, row.error) : unreadableText(t, row.error)));
      return;
    }
    const keeper = row.keeper ?? "";
    const stand = standingText(t, row);
    const fields = fielded[i]!;
    const inline = row.standing?.kind === "asWritten" || (!stand && !fields.length);
    const runtimeOther = !!row.runtime && row.runtime !== "ducter";
    const whose = runtimeOther
      ? row.runtime === "none"
        ? t("auto.whose.noRuntime")
        : t("auto.whose.runtime", { runtime: row.runtime! })
      : row.whose === "mine"
        ? t("auto.whose.mine", { keeper })
        : row.whose === "other"
          ? t(inline ? "auto.whose.otherShort" : "auto.whose.other", { keeper })
          : "";
    if (inline) {
      out.push("  " + pad(name, nameW) + pad(whose, nameW) + (runtimeOther ? t("auto.act.runtime") : t("auto.act.none")));
      return;
    }
    out.push("  " + pad(name, nameW) + whose);
    if (row.codeownersMissing) out.push("    " + t("auto.codeowners"));
    if (stand) out.push("    " + stand);
    for (const f of fields) out.push(width(f.desc) + 3 > descW ? "    " + f.desc + "   " + f.move : "    " + pad(f.desc, descW) + f.move);
    // Experiment (research/277): an example the keeper gave that this change would break, one line each.
    for (const b of row.breaks ?? []) out.push("    " + t("auto.plan.breaks", { want: b.want, situation: b.situation }));
    if (row.breaks?.length && row.replayed?.capped) out.push("    " + t("auto.plan.capped", { n: row.replayed.n, rest: row.replayed.capped }));
  });
  out.push("", t("auto.plan.foot"));
  return out;
}

/**
 * D891: what the Go did, as it happened: newly bound, already following, changed by
 * their files, waiting for a Go, each bind that didn't go (with why), and the channels bound.
 */
export function applyDoneLines(t: T, d: AutoApplyDone): string[] {
  const parts: string[] = [];
  if (d.bound > 0) parts.push(t("auto.apply.doneBound", { n: d.bound }));
  if ((d.already ?? 0) > 0) parts.push(t("auto.apply.doneAlready", { n: d.already! }));
  if (d.applied > 0) parts.push(t("auto.apply.doneApplied", { n: d.applied }));
  if (d.asks > 0) parts.push(t("auto.apply.doneAsks", { n: d.asks }));
  if (d.channels?.length) parts.push(t("auto.apply.doneChannels", { channels: d.channels.join(t("auto.apply.doneList")) }));
  const lines = [parts.length ? t("auto.apply.done", { parts: parts.join(t("auto.apply.doneJoin")) }) : t("auto.apply.doneNothing")];
  for (const f of d.failed ?? []) lines.push(t("auto.apply.doneFailed", { path: f.path, error: f.error }));
  if (d.ended > 0) lines.push(t("auto.apply.ended", { n: d.ended }));
  return lines;
}

/** What apply does with each row, in the sample's three-column shape. */
function applyLines(t: T, rows: AutoPlanRow[]): string[] {
  const names = rows.map((r) => baseName(r.path));
  const nameW = maxWidth(names) + 3;
  const min = maxWidth(names) + 2;
  return rows.map((row, i) => {
    if (row.ambiguous) return "  " + pad(names[i]!, nameW) + t("auto.whose.ambiguous", { login: row.ambiguous.login });
    const keeper = row.keeper ?? "";
    const runtimeOther = !!row.runtime && row.runtime !== "ducter";
    const whose = runtimeOther
      ? row.runtime === "none"
        ? t("auto.whose.noRuntime")
        : t("auto.whose.runtime", { runtime: row.runtime! })
      : row.whose === "mine"
        ? t("auto.whose.mine", { keeper })
        : row.whose === "other"
          ? t("auto.whose.otherShort", { keeper })
          : "";
    let act: string | undefined;
    switch (row.act) {
      case "none":
        act = t("auto.act.none");
        break;
      case "bind":
      case "apply":
        act = t("auto.act.bind");
        break;
      case "new":
      case "ask":
        act = t("auto.act.new");
        break;
      case "cantMake":
        act = t("auto.act.cantMake");
        break;
      case "takeover":
        act = t("auto.act.takeover", { from: keeper });
        break;
      case "prune":
        act = t("auto.act.prune");
        break;
      case "paused":
        act = t("auto.act.paused");
        break;
      case "other":
        act = runtimeOther ? t("auto.act.runtime") : t("auto.act.other");
        break;
      case "unreadable":
        act = row.missing ? t("auto.act.missing") : unreadableText(t, row.error);
        break;
    }
    if (!act) return "  " + pad(names[i]!, nameW);
    if (!whose) return "  " + pad(names[i]!, nameW) + act;
    return "  " + pad(names[i]!, nameW) + pad(whose, Math.max(min, width(whose) + 2)) + act;
  });
}

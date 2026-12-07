// D831 (design/auto-as-code.md, brief a): `ducter auto plan | apply | pull | export`.
// The home computes every plan, pull and export; these tests use a fake git, a fake connection
// and a fake file writer, so nothing here reaches a real repository or a running Ducter.
import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AutoPlanRow, ClientFrame, ServerFrame } from "@ducter/protocol";
import { applyDoneLines, cmdAuto, planLines } from "../src/auto-cmd.ts";
import { cmdKeep } from "../src/keep-cmd.ts";
import type { Conn } from "../src/client.ts";
import { translator } from "../src/i18n.ts";

let dir = "";
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = "";
});

const FULL = "7c41e0a1234567890abcdef1234567890abcdef0";

type GitResult = { code: number; out: string };
type Handler = [(a: string) => boolean, GitResult | ((a: string) => GitResult)];

/** A git that answers from canned handlers and records every call, in order. */
function fakeGit(handlers: Handler[]) {
  const calls: string[][] = [];
  const git = async (args: string[]): Promise<GitResult> => {
    calls.push(args);
    const a = args.join(" ");
    for (const [match, answer] of handlers) if (match(a)) return typeof answer === "function" ? answer(a) : answer;
    return { code: 1, out: "" };
  };
  return { git, calls };
}

/** A socket: every frame sent is kept, and the answers come back in the order given. */
function fakeConn(results: Array<ServerFrame | undefined>) {
  const sent: ClientFrame[] = [];
  const conn = {
    send: (f: ClientFrame) => sent.push(f),
    next: async () => results.shift(),
    close: () => {},
  } as unknown as Conn;
  return { conn, sent };
}

/** A checkout with its Auto folder; `files` are the working tree's texts. */
function checkout(files: Record<string, string>, folder = "auto/") {
  dir = mkdtempSync(join(tmpdir(), "ducter-cli-auto-"));
  mkdirSync(join(dir, folder), { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, folder, name), text);
  return dir;
}

const base = (path: string, text: string): Handler => [
  (a) => a === `show origin/main:${path}`,
  { code: 0, out: text },
];

/** The three files of the samples, on origin/main. */
function flowGit(root: string, baseText: Record<string, string>) {
  return fakeGit([
    [(a) => a === "rev-parse --show-toplevel", { code: 0, out: root }],
    [(a) => a === "remote get-url origin", { code: 0, out: "git@github.com:nowledge-co/flow.git" }],
    [(a) => a === "symbolic-ref --short refs/remotes/origin/HEAD", { code: 0, out: "origin/main" }],
    [(a) => a === "fetch origin main", { code: 0, out: "" }],
    [(a) => a === "rev-parse origin/main", { code: 0, out: FULL }],
    [(a) => a === "ls-tree -r --name-only origin/main -- auto", { code: 0, out: Object.keys(baseText).join("\n") }],
    [(a) => a.startsWith("show origin/main:auto/"), (a) => ({ code: baseText[a.slice("show origin/main:".length)] ? 0 : 1, out: baseText[a.slice("show origin/main:".length)] ?? "" })],
  ]);
}

const PLAN_RESULT: ServerFrame = {
  t: "auto_plan_result",
  me: "wey-gu/hel",
  rows: [
    {
      path: "auto/pr-babysitter.md",
      title: "Nowledge Mem PR Babysitter",
      keeper: "wey-gu/hel",
      whose: "other",
      act: "other",
      fields: [
        { field: "a-day", move: "narrows", from: "10", to: "6" },
        { field: "said", move: "widens", lines: { added: 1, removed: 0 } },
      ],
    },
    {
      path: "auto/marketing-scout.md",
      keeper: "wey-gu/hel",
      whose: "mine",
      act: "none",
      fields: [],
      standing: { kind: "changedHere", pr: 12, fields: ["speaks"] },
    },
    {
      path: "auto/daily-research.md",
      keeper: "wey-gu/hel",
      whose: "other",
      act: "none",
      fields: [],
      standing: { kind: "asWritten" },
    },
  ],
};

const PLAN_EN = [
  "nowledge-co/flow: your working tree against main at 7c41e0a",
  "",
  "  pr-babysitter.md     kept by wey-gu/hel (not this computer)",
  "    max-per-day: 10 → 6          does less: applies once merged",
  "    instructions: 1 line added   does more: after the merge, waits for wey-gu to say yes",
  "  marketing-scout.md   yours, wey-gu/hel",
  "    changed in Ducter, waiting for PR #12: tells-you",
  "  daily-research.md    kept by wey-gu/hel   runs as written",
  "",
  "Nothing is applied from a working tree.",
].join("\n");

const PLAN_ZH = [
  "nowledge-co/flow：你的工作区对比 main 上的 7c41e0a",
  "",
  "  pr-babysitter.md     由 wey-gu/hel 跑（不是这台）",
  "    max-per-day（每天最多）：10 → 6   少做：合并后就生效",
  "    要做的事：多了 1 行               多做：合并后等 wey-gu 点头",
  "  marketing-scout.md   你的，wey-gu/hel",
  "    在 Ducter 里改了，等 PR #12 合并：tells-you（什么时候告诉你）",
  "  daily-research.md    由 wey-gu/hel 跑     和文件一致",
  "",
  "工作区里的改动不会生效。",
].join("\n");

const flowBase = {
  "auto/pr-babysitter.md": "---\nducter: auto/1\na-day: 10\n---\n\nWatch PRs.\n",
  "auto/marketing-scout.md": "---\nducter: auto/1\na-day: 4\n---\n\nWrite.\n",
  "auto/daily-research.md": "---\nducter: auto/1\na-day: 1\n---\n\nRead.\n",
};

/** A checkout of flow where daily-research.md was deleted in the working tree. */
function flowCheckout() {
  const root = checkout({
    "pr-babysitter.md": "---\nducter: auto/1\na-day: 6\n---\n\nWatch PRs.\n",
    "marketing-scout.md": "---\nducter: auto/1\na-day: 4\n---\n\nWrite.\n",
  });
  return { root, ...flowGit(root, flowBase) };
}

test("plan sends both texts and prints the sample, en and zh", async () => {
  const { root, git } = flowCheckout();
  const { conn, sent } = fakeConn([PLAN_RESULT]);
  const en: string[] = [];
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["plan"], conn, git, cwd: root, tty: false, print: (l) => en.push(l) })).toBe(0);
  expect(en.join("\n")).toBe(PLAN_EN);
  const frame = sent[0] as Extract<ClientFrame, { t: "auto_plan" }>;
  expect(frame.t).toBe("auto_plan");
  expect(frame).toMatchObject({ repo: "nowledge-co/flow", head: FULL });
  const daily = frame.files.find((f) => f.path === "auto/daily-research.md")!;
  expect(daily.text).toBeNull();
  expect(daily.base).toContain("a-day: 1");
  expect(frame.files.find((f) => f.path === "auto/pr-babysitter.md")!.text).toContain("a-day: 6");

  const zh: string[] = [];
  const zh2 = fakeConn([PLAN_RESULT]);
  expect(await cmdAuto({ t: translator("zh"), target: { kind: "local", port: 1 }, json: false, rest: ["plan"], conn: zh2.conn, git, cwd: root, tty: false, print: (l) => zh.push(l) })).toBe(0);
  expect(zh.join("\n")).toBe(PLAN_ZH);
});

test("plan exits 4 when a file doesn't read, 0 otherwise", async () => {
  const { root, git } = flowCheckout();
  const unreadable: ServerFrame = {
    t: "auto_plan_result",
    me: "wey-gu/hel",
    rows: [{ path: "auto/weekly.md", keeper: "wey-gu/hel", whose: "none", act: "unreadable", fields: [], error: { line: 7, message: "a-day is a whole number from 1 to 30" } }],
  };
  const out: string[] = [];
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["plan"], conn: fakeConn([unreadable]).conn, git, cwd: root, tty: false, print: (l) => out.push(l) })).toBe(4);
  expect(out).toContain("  weekly.md   line 7 doesn't read: a-day is a whole number from 1 to 30");
  const ok: ServerFrame = { t: "auto_plan_result", me: "wey-gu/hel", rows: [PLAN_RESULT.rows[2]!] };
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["plan"], conn: fakeConn([ok]).conn, git, cwd: root, tty: false, print: () => {} })).toBe(0);
});

test("apply without a TTY sends go with terminal false and never true", async () => {
  const root = checkout({ "new-one.md": "---\nducter: auto/1\n---\n" });
  const { git } = flowGit(root, {});
  const rows = [{ path: "auto/new-one.md", keeper: "wey-gu/hel", whose: "mine" as const, act: "new" as const, fields: [] }];
  const applied = { t: "auto_apply_result" as const, me: "wey-gu/hel", head: FULL, rows, done: { bound: 0, applied: 0, asks: 1, ended: 0 } };
  const { conn, sent } = fakeConn([{ t: "auto_apply_result", me: "wey-gu/hel", head: FULL, rows }, applied]);
  const out: string[] = [];
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["apply"], conn, git, cwd: root, tty: false, print: (l) => out.push(l) })).toBe(3);
  const frames = sent as Array<Extract<ClientFrame, { t: "auto_apply" }>>;
  expect(frames[0]!.go).toBeUndefined();
  expect(frames[1]!.go).toBe(true);
  expect(frames[1]!.terminal).toBe(false);
  expect(frames.every((f) => f.terminal !== true)).toBe(true);
  expect(out).toContain("Not your own terminal, so nothing was bound. The files were read once; anything for you to decide waits in Ducter.");
});

test("apply with a full-width comma after the path says so, and asks nothing", async () => {
  const root = checkout({ "mem-release.md": "---\nducter: auto/1\n---\n" });
  const { git } = flowGit(root, {});
  const { conn, sent } = fakeConn([]);
  const asked: string[] = [];
  for (const [lang, want] of [
    ["en", "There's no file called auto/mem-release.md，: the “，” at its end looks like stray punctuation from your keyboard. Did you mean: ducter auto apply auto/mem-release.md"],
    ["zh", "没有叫 auto/mem-release.md， 的文件：末尾的「，」像是输入法多打的标点。是不是要：ducter auto apply auto/mem-release.md"],
  ] as const) {
    const out: string[] = [];
    expect(await cmdAuto({ t: translator(lang), target: { kind: "local", port: 1 }, json: false, rest: ["apply", "auto/mem-release.md，"], conn, git, cwd: root, tty: true, ask: async (q) => (asked.push(q), true), print: (l) => out.push(l) })).toBe(1);
    expect(out).toEqual([want]);
  }
  expect(asked).toEqual([]);
  expect(sent).toEqual([]);
});

test("apply of a file that isn't there says so plainly and never asks Apply", async () => {
  const root = checkout({});
  const { git } = flowGit(root, {});
  const rows: AutoPlanRow[] = [{ path: "auto/nope.md", whose: "none", act: "unreadable", fields: [], missing: true, error: { message: "the file isn't on the default branch" } }];
  const { conn, sent } = fakeConn([{ t: "auto_apply_result", me: "wey-gu/hel", head: FULL, rows }]);
  const out: string[] = [];
  const asked: string[] = [];
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["apply", "auto/nope.md"], conn, git, cwd: root, tty: true, ask: async (q) => (asked.push(q), true), print: (l) => out.push(l) })).toBe(1);
  expect(out).toContain("  nope.md   no such file on the default branch");
  expect(out).toContain("Nothing to apply: there's no such file on main.");
  expect(out.join("\n")).not.toContain("Done:");
  expect(asked).toEqual([]);
  expect((sent as Array<{ go?: boolean }>).some((f) => f.go)).toBe(false);
});

test("apply at a TTY asks once, and prune goes through", async () => {
  const root = checkout({ "new-one.md": "---\nducter: auto/1\n---\n" });
  const { git } = flowGit(root, {});
  const rows = [{ path: "auto/new-one.md", keeper: "wey-gu/hel", whose: "mine" as const, act: "new" as const, fields: [] }];
  const plan = { t: "auto_apply_result" as const, me: "wey-gu/hel", head: FULL, rows };
  const done = { t: "auto_apply_result" as const, me: "wey-gu/hel", head: FULL, rows, done: { bound: 0, applied: 0, asks: 1, ended: 0 } };

  // No: nothing with go is sent.
  const no = fakeConn([plan, done]);
  const asked: string[] = [];
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["apply"], conn: no.conn, git, cwd: root, tty: true, ask: async (q) => (asked.push(q), false), print: () => {} })).toBe(0);
  expect(asked).toEqual(["Apply? [y/N]  "]);
  expect((no.sent as Array<{ go?: boolean }>).some((f) => f.go)).toBe(false);

  // Yes: the plan's head, and --prune in both frames.
  const yes = fakeConn([plan, done]);
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["apply"], prune: true, conn: yes.conn, git, cwd: root, tty: true, ask: async () => true, print: () => {} })).toBe(3);
  const frames = yes.sent as Array<Extract<ClientFrame, { t: "auto_apply" }>>;
  expect(frames[0]!.prune).toBe(true);
  expect(frames[1]).toMatchObject({ go: true, head: FULL, terminal: true, prune: true });
});

test("pull fast-forwards a clean default branch, skips own edits, writes only the brought file", async () => {
  const root = checkout({
    "pr-babysitter.md": "---\nducter: auto/1\na-day: 10\n---\n",
    "marketing-scout.md": "---\nducter: auto/1\na-day: 4\n---\n",
    "daily-research.md": "---\nducter: auto/1\na-day: 1\n---\n",
  });
  const own = "auto/daily-research.md";
  const { git, calls } = fakeGit([
    [(a) => a === "rev-parse --show-toplevel", { code: 0, out: root }],
    [(a) => a === "remote get-url origin", { code: 0, out: "git@github.com:nowledge-co/flow.git" }],
    [(a) => a === "symbolic-ref --short refs/remotes/origin/HEAD", { code: 0, out: "origin/main" }],
    [(a) => a === "rev-parse --abbrev-ref HEAD", { code: 0, out: "main" }],
    [(a) => a === "status --porcelain", { code: 0, out: "" }],
    [(a) => a === "fetch origin main", { code: 0, out: "" }],
    [(a) => a === "merge --ff-only origin/main", { code: 0, out: "Fast-forward" }],
    [(a) => a === "rev-parse --short HEAD", { code: 0, out: "7c41e0a" }],
    [(a) => a === `status --porcelain -- ${own}`, { code: 0, out: ` M ${own}` }],
  ]);
  const brought: ServerFrame = {
    t: "auto_pull_result",
    files: [
      { path: "auto/pr-babysitter.md", state: "brought", text: "---\nducter: auto/1\na-day: 6\n---\n", brought: [{ field: "a-day", move: "narrows", from: "10", to: "6" }], pr: 12 },
      { path: "auto/marketing-scout.md", state: "same" },
    ],
  };
  const { conn, sent } = fakeConn([brought]);
  const written: Array<[string, string]> = [];
  const out: string[] = [];
  expect(
    await cmdAuto({
      t: translator("en"),
      target: { kind: "local", port: 1 },
      json: false,
      rest: ["pull"],
      conn,
      git,
      cwd: root,
      tty: false,
      print: (l) => out.push(l),
      writeFile: (p, text) => written.push([p, text]),
    }),
  ).toBe(3);
  const flat = calls.map((c) => c.join(" "));
  expect(flat.indexOf("merge --ff-only origin/main")).toBeGreaterThan(-1);
  expect(flat.indexOf("merge --ff-only origin/main")).toBeLessThan(flat.indexOf(`status --porcelain -- ${own}`));
  const frame = sent[0] as Extract<ClientFrame, { t: "auto_pull" }>;
  expect(frame.t).toBe("auto_pull");
  expect(frame.files.map((f) => f.path).sort()).toEqual(["auto/marketing-scout.md", "auto/pr-babysitter.md"]);
  expect(written).toEqual([[join(root, "auto/pr-babysitter.md"), "---\nducter: auto/1\na-day: 6\n---\n"]]);
  expect(flat.some((c) => c === "add" || c.startsWith("add "))).toBe(false);
  expect(flat.some((c) => c.startsWith("commit"))).toBe(false);
  expect(out).toContain("  daily-research.md    has your own edits: left as it is");
  expect(out.at(-1)).toBe("Start a branch for your change. When it merges, PR #12 closes by itself.");
});

test("pull on a feature branch never fast-forwards", async () => {
  const root = checkout({ "pr-babysitter.md": "---\nducter: auto/1\n---\n" });
  const { git, calls } = fakeGit([
    [(a) => a === "rev-parse --show-toplevel", { code: 0, out: root }],
    [(a) => a === "remote get-url origin", { code: 0, out: "git@github.com:nowledge-co/flow.git" }],
    [(a) => a === "symbolic-ref --short refs/remotes/origin/HEAD", { code: 0, out: "origin/main" }],
    [(a) => a === "rev-parse --abbrev-ref HEAD", { code: 0, out: "feat/mine" }],
    [(a) => a === "status --porcelain", { code: 0, out: "" }],
    [(a) => a === "status --porcelain -- auto/pr-babysitter.md", { code: 0, out: "" }],
  ]);
  const { conn } = fakeConn([{ t: "auto_pull_result", files: [{ path: "auto/pr-babysitter.md", state: "same" }] }]);
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["pull"], conn, git, cwd: root, tty: false, print: () => {} })).toBe(0);
  const flat = calls.map((c) => c.join(" "));
  expect(flat.some((c) => c.startsWith("fetch "))).toBe(false);
  expect(flat.some((c) => c.startsWith("merge "))).toBe(false);
});

test("export --all writes only new files and prints CODEOWNERS lines without writing them", async () => {
  const root = checkout({}, "autos/");
  const { git } = flowGit(root, {});
  const existing = join(root, "autos/pr-babysitter.md");
  const result: ServerFrame = {
    t: "auto_export_all_result",
    me: "wey-gu/hel",
    files: [
      { stem: "pr-babysitter", title: "Nowledge Mem PR Babysitter", text: "A" },
      { stem: "marketing-scout", title: "Marketing scout", text: "B" },
    ],
  };
  const { conn } = fakeConn([result]);
  const written: Array<[string, string]> = [];
  const out: string[] = [];
  expect(
    await cmdAuto({
      t: translator("en"),
      target: { kind: "local", port: 1 },
      json: false,
      rest: ["export"],
      all: true,
      dir: "autos",
      conn,
      git,
      cwd: root,
      tty: false,
      print: (l) => out.push(l),
      readFile: (p) => (p === existing ? "already here" : null),
      writeFile: (p, text) => written.push([p, text]),
    }),
  ).toBe(0);
  expect(written).toEqual([[join(root, "autos/marketing-scout.md"), "B"]]);
  expect(out[0]).toBe("Wrote 1 files to autos/:");
  expect(out).toContain("  marketing-scout.md   Marketing scout");
  expect(out).toContain("autos/pr-babysitter.md is already there: left as it is");
  const owners = out.join("\n");
  expect(owners).toContain("add to .github/CODEOWNERS:");
  expect(owners).toContain("  autos/marketing-scout.md   @wey-gu");
  expect(owners).not.toContain("autos/pr-babysitter.md   @wey-gu");
  expect(written.some(([p]) => p.includes(".github/CODEOWNERS"))).toBe(false);
});

test("ducter keep apply routes to auto apply; keep export <name> stays as it was", async () => {
  const root = checkout({ "new-one.md": "---\nducter: auto/1\n---\n" });
  const { git } = flowGit(root, {});
  const rows = [{ path: "auto/new-one.md", keeper: "wey-gu/hel", whose: "mine" as const, act: "new" as const, fields: [] }];
  const { conn, sent } = fakeConn([
    { t: "auto_apply_result", me: "wey-gu/hel", head: FULL, rows },
    { t: "auto_apply_result", me: "wey-gu/hel", head: FULL, rows, done: { bound: 0, applied: 0, asks: 1, ended: 0 } },
  ]);
  expect(await cmdKeep({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["apply"], conn, git, cwd: root, tty: false, print: () => {} })).toBe(3);
  expect((sent[0] as { t: string }).t).toBe("auto_apply");

  const exp = fakeConn([{ t: "keep_export_result", id: "k1", text: "---\nducter: keep/1\n---\n" }]);
  const out: string[] = [];
  expect(await cmdKeep({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["export", "My", "Auto"], conn: exp.conn, print: (l) => out.push(l) })).toBe(0);
  expect(exp.sent[0]).toEqual({ t: "keep_export", keep: "My Auto" });
  expect(out.at(-1)).toBe("---\nducter: keep/1\n---");
});

test("--json prints exactly one JSON line", async () => {
  const { root, git } = flowCheckout();
  const out: string[] = [];
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: true, rest: ["plan"], conn: fakeConn([PLAN_RESULT]).conn, git, cwd: root, tty: false, print: (l) => out.push(l) })).toBe(0);
  expect(out).toHaveLength(1);
  const parsed = JSON.parse(out[0]!);
  expect(parsed.ok).toBe(true);
  expect(parsed.exit).toBe(0);
  expect(parsed.rows).toHaveLength(3);
});

test("a file run by another runtime says so in plan and apply, en and zh", async () => {
  const { root, git } = flowCheckout();
  const row: AutoPlanRow = { path: "auto/release-notes.md", keeper: "ai-now:dev-team/release-agent", runtime: "ai-now", whose: "other", act: "other", fields: [] };
  const langs = [
    { lang: "en" as const, whose: "run by ai-now", act: "not Ducter" },
    { lang: "zh" as const, whose: "由 ai-now 跑", act: "不是 Ducter" },
  ];
  for (const { lang, whose, act } of langs) {
    const plan: ServerFrame = { t: "auto_plan_result", me: "wey-gu", rows: [row] };
    const out: string[] = [];
    expect(await cmdAuto({ t: translator(lang), target: { kind: "local", port: 1 }, json: false, rest: ["plan"], conn: fakeConn([plan]).conn, git, cwd: root, tty: false, print: (l) => out.push(l) })).toBe(0);
    expect(out.join("\n")).toContain(whose);
    expect(out.join("\n")).toContain(act);

    const applied: ServerFrame = { t: "auto_apply_result", me: "wey-gu", head: FULL, rows: [row] };
    const done: string[] = [];
    expect(await cmdAuto({ t: translator(lang), target: { kind: "local", port: 1 }, json: false, rest: ["apply"], conn: fakeConn([applied]).conn, git, cwd: root, tty: false, print: (l) => done.push(l) })).toBe(0);
    expect(done.join("\n")).toContain(whose);
    expect(done.join("\n")).toContain(act);
  }
});

test("whoami prints the runs-on value and its hint, its JSON, and exits 1 when signed out", async () => {
  const git = fakeGit([]).git;
  const base = { target: { kind: "local" as const, port: 1 }, json: false, rest: ["whoami"], git, tty: false };
  const out: string[] = [];
  const { conn, sent } = fakeConn([{ t: "auto_whoami_result", runsOn: "wey-gu" }]);
  expect(await cmdAuto({ ...base, t: translator("en"), conn, print: (l) => out.push(l) })).toBe(0);
  expect(sent[0]).toEqual({ t: "auto_whoami" });
  expect(out).toEqual(["Your runs-on: wey-gu", "Put it in a file as: runs-on: wey-gu"]);

  const zh: string[] = [];
  expect(await cmdAuto({ ...base, t: translator("zh"), conn: fakeConn([{ t: "auto_whoami_result", runsOn: "wey-gu" }]).conn, print: (l) => zh.push(l) })).toBe(0);
  expect(zh).toEqual(["你的 runs-on：wey-gu", "写进文件：runs-on: wey-gu"]);

  const asJson: string[] = [];
  expect(await cmdAuto({ ...base, t: translator("en"), json: true, conn: fakeConn([{ t: "auto_whoami_result", runsOn: "wey-gu" }]).conn, print: (l) => asJson.push(l) })).toBe(0);
  expect(asJson).toHaveLength(1);
  expect(asJson[0]).toContain('"runsOn":"wey-gu"');

  const signedOut: string[] = [];
  expect(await cmdAuto({ ...base, t: translator("en"), conn: fakeConn([{ t: "auto_whoami_result", reason: "signed_out" }]).conn, print: (l) => signedOut.push(l) })).toBe(1);
  expect(signedOut).toEqual(["Not signed in to GitHub: run gh auth login first"]);
});

test("the plan says a widening change with the new field and direction words, en and zh", async () => {
  const { root, git } = flowCheckout();
  const row: AutoPlanRow = {
    path: "auto/release-notes-followup.md",
    keeper: "wey-gu",
    whose: "other",
    act: "other",
    fields: [{ field: "a-day", move: "widens", from: "6", to: "10" }],
  };
  const plan: ServerFrame = { t: "auto_plan_result", me: "wey-gu", rows: [row] };
  const en: string[] = [];
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["plan"], conn: fakeConn([plan]).conn, git, cwd: root, tty: false, print: (l) => en.push(l) })).toBe(0);
  expect(en).toContain("    max-per-day: 6 → 10   does more: after the merge, waits for wey-gu to say yes");
  const zh: string[] = [];
  expect(await cmdAuto({ t: translator("zh"), target: { kind: "local", port: 1 }, json: false, rest: ["plan"], conn: fakeConn([plan]).conn, git, cwd: root, tty: false, print: (l) => zh.push(l) })).toBe(0);
  expect(zh).toContain("    max-per-day（每天最多）：6 → 10   多做：合并后等 wey-gu 点头");
});

test("the plan stays readable: a long until is cut, its field named once, an owner never a blank arrow", () => {
  // hel, 2026-12-06: one 300-character until padded every move word past the screen's edge.
  const en = translator("en");
  const long = "对接手的 Mem PR 主动维护到可合并：逐条读取 change request、行内和普通评论，对照最新代码，缺的修改自己修、测试并推送；".repeat(3);
  const row = {
    path: "auto/pr-babysitter.md",
    whose: "mine",
    keeper: "wey-gu",
    act: "ask",
    fields: [
      { field: "said", move: "widens", lines: { added: 4, removed: 4 } },
      { field: "until", move: "widens", from: long, to: "a PR can merge\nor is stuck" },
      { field: "owner", move: "cant", to: "wey-gu" },
      { field: "agent", move: "neither", to: "codex" },
    ],
  } as unknown as AutoPlanRow;
  const lines = planLines(en, [row], "f3ea360aaaa", "nowledge-co/flow", "main");
  for (const l of lines) expect(l.length).toBeLessThan(140);
  expect(lines.some((l) => l.includes("instructions: 4 lines added,  4 lines removed"))).toBe(true);
  expect(lines.some((l) => l.includes("…") && l.includes("→ a PR can merge or is stuck"))).toBe(true);
  expect(lines.some((l) => l.includes("owner: — → wey-gu"))).toBe(true);
  expect(lines.some((l) => /agent: — → codex {3}/.test(l))).toBe(true);
});

test("plan reads a folder (D864): its binding and other files go with it, both sides, and it is named as the folder", async () => {
  dir = mkdtempSync(join(tmpdir(), "ducter-cli-auto-"));
  const root = dir;
  mkdirSync(join(root, "auto/mem-release/tools"), { recursive: true });
  writeFileSync(join(root, "auto/mem-release/AUTO.md"), "---\nauto: 1\n---\n\nRelease.\n");
  writeFileSync(join(root, "auto/mem-release/binding.md"), "---\nowner: wey-gu\npeople: /people.md\n---\n");
  writeFileSync(join(root, "auto/mem-release/tools/ledger.py"), "print(1)\n");
  writeFileSync(join(root, "people.md"), "| login |\n");
  const SHA = (c: string) => c.repeat(40);
  const { git } = fakeGit([
    [(a) => a === "rev-parse --show-toplevel", { code: 0, out: root }],
    [(a) => a === "remote get-url origin", { code: 0, out: "git@github.com:nowledge-co/flow.git" }],
    [(a) => a === "symbolic-ref --short refs/remotes/origin/HEAD", { code: 0, out: "origin/main" }],
    [(a) => a === "fetch origin main", { code: 0, out: "" }],
    [(a) => a === "rev-parse origin/main", { code: 0, out: FULL }],
    [(a) => a === "ls-tree -r --name-only origin/main -- auto", { code: 0, out: "auto/mem-release/AUTO.md\nauto/mem-release/binding.md\nauto/mem-release/tools/ledger.py" }],
    [(a) => a === "show origin/main:auto/mem-release/AUTO.md", { code: 0, out: "---\nauto: 1\n---\n\nRelease.\n" }],
    [(a) => a === "show origin/main:auto/mem-release/binding.md", { code: 0, out: "---\nowner: wey-gu\npeople: /people.md\n---\n" }],
    [(a) => a.startsWith("hash-object -- "), (a) => ({ code: 0, out: a.slice("hash-object -- ".length).split(" ").map((_, i) => SHA(String(i + 1))).join("\n") })],
    [
      (a) => a === "ls-tree -r origin/main -- auto/mem-release people.md",
      { code: 0, out: `100644 blob ${SHA("a")}\tauto/mem-release/AUTO.md\n100644 blob ${SHA("b")}\tauto/mem-release/binding.md\n100644 blob ${SHA("c")}\tauto/mem-release/tools/ledger.py\n100644 blob ${SHA("d")}\tpeople.md` },
    ],
  ]);
  const result: ServerFrame = {
    t: "auto_plan_result",
    me: "wey-gu/hel",
    rows: [{ path: "auto/mem-release/AUTO.md", title: "Mem release", keeper: "wey-gu/hel", whose: "mine", act: "change", fields: [{ field: "files", move: "widens", to: "tools/ledger.py" }] }],
  };
  const { conn, sent } = fakeConn([result]);
  const out: string[] = [];
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["plan", "mem-release"], conn, git, cwd: root, tty: false, print: (l) => out.push(l) })).toBe(0);
  const frame = sent[0] as Extract<ClientFrame, { t: "auto_plan" }>;
  const f = frame.files.find((x) => x.path === "auto/mem-release/AUTO.md")!;
  expect(f).toMatchObject({ binding: expect.stringContaining("owner: wey-gu"), bindingBase: expect.stringContaining("owner: wey-gu") });
  expect(Object.keys(f.files!).sort()).toEqual(["auto/mem-release/tools/ledger.py", "people.md"]);
  expect(f.filesBase).toEqual({ "auto/mem-release/tools/ledger.py": SHA("c"), "people.md": SHA("d") });
  expect(out.join("\n")).toContain("mem-release/");
  expect(out.join("\n")).toContain("the folder's files: tools/ledger.py");
  const zh: string[] = [];
  expect(await cmdAuto({ t: translator("zh"), target: { kind: "local", port: 1 }, json: false, rest: ["plan", "mem-release"], conn: fakeConn([result]).conn, git, cwd: root, tty: false, print: (l) => zh.push(l) })).toBe(0);
  expect(zh.join("\n")).toContain("文件夹里的文件：tools/ledger.py");
});

test("D891: apply's Done says what happened, row by row, in both languages", () => {
  const done = { bound: 1, already: 2, applied: 0, asks: 1, ended: 0, failed: [{ path: "auto/mem-release/AUTO.md", error: "the file couldn't be read at this commit" }], channels: ["#mem-release", "#ducter"] };
  expect(applyDoneLines(translator("en"), done)).toEqual([
    "Done: 1 now follow their files. 2 already followed their files. 1 wait for your Go in Ducter. Channels bound: #mem-release, #ducter.",
    "auto/mem-release/AUTO.md didn't bind: the file couldn't be read at this commit",
  ]);
  expect(applyDoneLines(translator("zh"), done)).toEqual([
    "好了：1 个现在照文件跑了。2 个本来就照文件跑。1 个在 Ducter 里等你点头。绑上的频道：#mem-release、#ducter。",
    "auto/mem-release/AUTO.md 没绑上：the file couldn't be read at this commit",
  ]);
  // hel: an Auto that already followed its file never reads "0 follow their files".
  expect(applyDoneLines(translator("en"), { bound: 0, already: 1, applied: 0, asks: 0, ended: 0 })).toEqual(["Done: 1 already followed their files."]);
  expect(applyDoneLines(translator("en"), { bound: 0, applied: 0, asks: 0, ended: 0 })).toEqual(["Done."]);
});

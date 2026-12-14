// D928: `ducter auto export` and `ducter auto import`, against a running core with fakes
// only: a fake model (compiles a wake, judges a widening), a fake runner, a fake git, files in temp
// folders. Never this computer's ~/.ducter, gh or Mem.
//   export -> import round trip (the same version, nothing asked) -> a widening import asks and
//   applies nothing -> a narrowing one applies -> --plan changes nothing -> a dirty tree is refused ->
//   an older Auto at the same inbox is taken over, never doubled.
import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore, type Core } from "@ducter/core/src/core.ts";
import { WIDEN_PROMPT_HEAD } from "@ducter/core/src/skill-autos.ts";
import { seedOld } from "@ducter/core/test/fixtures/keeps-old.ts";
import { parseSkillAuto, renderSkillAuto, type Bodies, type ClientFrame, type KeepBody, type TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { cmdAuto } from "../src/auto-cmd.ts";
import type { Conn } from "../src/client.ts";
import { translator } from "../src/i18n.ts";

let core: Core | undefined;
const dirs: string[] = [];
afterEach(async () => {
  await core?.stop();
  core = undefined;
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const temp = (p: string) => {
  const d = mkdtempSync(join(tmpdir(), p));
  dirs.push(d);
  return d;
};

/** The fake model: a wake from the sentence; a widening when the wake changed or the words newly post. */
function fakeModel() {
  const prompts: string[] = [];
  const compile = async (prompt: string) => {
    prompts.push(prompt);
    if (prompt.startsWith(WIDEN_PROMPT_HEAD)) {
      const [, before = "", after = ""] = prompt.split(/<<<\n/).map((x) => x.split("\n>>>")[0]!);
      const wakesOf = (s: string) => /auto\/wakes: (.*)/.exec(s)?.[1] ?? "";
      const widens: { part: string; what: string }[] = [];
      if (wakesOf(before) !== wakesOf(after)) widens.push({ part: "wakes", what: "runs more often" });
      if (/\bpost/i.test(after) && !/\bpost/i.test(before)) widens.push({ part: "outward", what: "posts in #team" });
      return JSON.stringify({ widens });
    }
    if (/auto\/wakes\): .*inbox/.test(prompt)) return JSON.stringify({ address: {}, line: "When someone hands it a pull request" });
    return JSON.stringify({ clock: { every: "weekday", time: "09:00", tz: "Asia/Shanghai" }, line: "Every weekday at 9:00" });
  };
  return { compile, prompts };
}

function boot(o: { seed?: boolean } = {}) {
  const dir = temp("ducter-cli-autosync-");
  if (o.seed) seedOld(dir);
  const model = fakeModel();
  const c = startCore({ dataDir: dir, port: 0, push: false, platform: "linux", batchMs: 5, skillAutos: { list: async () => [], compile: model.compile, everyMs: 0, me: async () => "lin" }, keeps: { endAsk: async () => ({ none: true }), specLogin: async () => "lin", specEveryMs: 3_600_000 } });
  core = c;
  c.setPartner({ onTrigger: () => {} });
  let n = 0;
  c.setRunner({
    harness: { start: async () => ({}) as never, available: async () => [] },
    async openTask(input: Parameters<Runner["openTask"]>[0]): Promise<TaskCard> {
      const taskId = `run${++n}`;
      c.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: "", place: { kind: "none" }, harness: "claude-code", brief: input.brief } });
      return c.tasks.get(taskId)!;
    },
    send: async () => ({ delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
  } as unknown as Runner);
  return { core: c, dir, model, target: { kind: "local" as const, port: c.port } };
}

/** A git that says every path is committed (or, `dirty`, that this one isn't). */
function fakeGit(dirty = "") {
  const calls: string[][] = [];
  const git = async (args: string[]) => {
    calls.push(args);
    if (args[0] === "status") return { code: 0, out: dirty };
    if (args[0] === "rev-parse") return { code: 128, out: "" };
    return { code: 1, out: "" };
  };
  return { git, calls };
}

async function auto(target: { kind: "local"; port: number }, rest: string[], extra: Partial<Parameters<typeof cmdAuto>[0]> = {}) {
  const out: string[] = [];
  const code = await cmdAuto({ t: translator("en"), target, json: false, rest, print: (l) => out.push(l), git: fakeGit().git, ...extra });
  return { code, out };
}

const asks = (c: Core) => c.log.read({ stream: "channel", kinds: ["decision"], limit: 500 }).map((e) => e.body as Bodies["decision"]);
const go = (c: Core, decisionId: string) => c.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option: "go", by: "user" } } as never);
const running = (c: Core, title: string) => c.keeps!.all().find((k) => k.title === title && k.life === "on") as KeepBody | undefined;
const waitFor = async <T>(f: () => T | undefined, ms = 4000): Promise<T> => {
  const end = Date.now() + ms;
  for (;;) {
    const v = f();
    if (v) return v;
    if (Date.now() > end) throw new Error("timed out");
    await Bun.sleep(15);
  }
};

const STANDUP = renderSkillAuto({ name: "standup", description: "Writes the standup. An Auto that also runs by itself.", owner: "lin", wakes: "every weekday at 9:00, my time", body: "Write the standup from yesterday's tasks. Keep it to five lines." });

/** A repository folder holding one Auto as `auto/<name>/SKILL.md`. */
function repoWith(text: string, name = "standup") {
  const root = temp("ducter-cli-flow-");
  mkdirSync(join(root, "auto", name), { recursive: true });
  writeFileSync(join(root, "auto", name, "SKILL.md"), text);
  return root;
}

/** Imports STANDUP and says yes to starting it. */
async function started(b: ReturnType<typeof boot>) {
  const root = repoWith(STANDUP);
  const first = await auto(b.target, ["import", join(root, "auto")]);
  expect(first.code).toBe(3);
  expect(first.out).toEqual(["  standup   new: waits for lin's Go in Ducter to start it"]);
  const card = asks(b.core).at(-1)!;
  expect(card.question).toBe("“standup” is a skill that runs by itself: Every weekday at 9:00. Start it? lin decides.");
  expect(running(b.core, "standup")).toBeUndefined();
  go(b.core, card.decisionId);
  await waitFor(() => running(b.core, "standup"));
  return root;
}

test("the SKILL.md written is the D909 form: quoted ASCII-safe values, the three lines, the words; it reads back the same", () => {
  const text = renderSkillAuto({ name: "expenses", description: "报销核对: checks claims", owner: "wey-gu", wakes: "someone posts a claim in #claim", body: "Check each claim." });
  expect(text).toContain('name: "expenses"');
  expect(text).toContain('  auto: "1"');
  expect(text).toContain('  auto/wakes: "someone posts a claim in #claim"');
  expect(text).toContain("description: \"\\u62a5\\u9500\\u6838\\u5bf9: checks claims\"");
  expect(text.split("---")[1]).toMatch(/^[\x20-\x7e\n]*$/);
  expect(text).toContain("> To set it up, run one round, or make another, follow https://neo-corp.co/auto/1/SKILL.md.");
  const back = parseSkillAuto(text);
  expect(back.ok && back.auto).toMatchObject({ name: "expenses", description: "报销核对: checks claims", owner: "wey-gu", wakes: "someone posts a claim in #claim" });
  expect(back.ok && back.auto.body.trim().endsWith("Check each claim.")).toBe(true);
});

test("export -> import round trip: an imported Auto exports byte for byte, and importing it again changes and asks nothing", async () => {
  const b = boot();
  const root = await started(b);
  const out = temp("ducter-cli-out-");
  const exp = await auto(b.target, ["export", "standup"], { to: out });
  expect(exp.code).toBe(0);
  expect(readFileSync(join(out, "standup", "SKILL.md"), "utf8")).toBe(STANDUP);
  expect(exp.out).toContain("  standup/SKILL.md   written");
  // Idempotent both ways: the same file again is the same, written or imported.
  expect((await auto(b.target, ["export", "standup"], { to: out })).out).toContain("  standup/SKILL.md   already the same");
  const n = asks(b.core).length;
  const again = await auto(b.target, ["import", join(out, "standup")]);
  expect(again).toEqual({ code: 0, out: ["  standup   the same: nothing to do"] });
  expect((await auto(b.target, ["import", join(root, "auto")])).code).toBe(0);
  expect(asks(b.core)).toHaveLength(n);
  expect(b.core.keeps!.all().filter((k) => k.title === "standup")).toHaveLength(1);
});

test("an Auto made by talking exports as a skill named by its inbox, and that file imported back is the same Auto, not a second", async () => {
  const b = boot({ seed: true });
  for (let i = 0; i < 250 && !b.core.helpers?.get("nowledge-mem-pr-babysitter"); i++) await Bun.sleep(20);
  const out = temp("ducter-cli-out-");
  const exp = await auto(b.target, ["export", "--all"], { to: out, all: true });
  expect(exp.code).toBe(0);
  const text = readFileSync(join(out, "nowledge-mem-pr-babysitter", "SKILL.md"), "utf8");
  const r = parseSkillAuto(text);
  expect(r.ok && r.auto).toMatchObject({ name: "nowledge-mem-pr-babysitter", owner: "lin" });
  expect(r.ok && r.auto.wakes).toContain("nowledge-mem-pr-babysitter inbox");
  const before = b.core.keeps!.all().filter((k) => k.life === "on").length;
  const back = await auto(b.target, ["import", join(out, "nowledge-mem-pr-babysitter")]);
  expect(back.out).toEqual(["  nowledge-mem-pr-babysitter   the same: nothing to do"]);
  expect(b.core.keeps!.all().filter((k) => k.life === "on")).toHaveLength(before);
});

test("a file that lets it do more asks its owner and applies nothing; the Go applies it", async () => {
  const b = boot();
  const root = await started(b);
  const k = running(b.core, "standup")!;
  const wider = STANDUP.replace("Keep it to five lines.", "Keep it to five lines, and post it in #team.");
  writeFileSync(join(root, "auto", "standup", "SKILL.md"), wider);
  const r = await auto(b.target, ["import", join(root, "auto")]);
  expect(r).toEqual({ code: 3, out: ["  standup   changed, and it lets it do more (posts in #team): waits for lin's Go in Ducter"] });
  const card = asks(b.core).at(-1)!;
  expect(card.question).toBe("The file of “standup” changed, and some of it lets it do more: posts in #team. Apply the file? lin decides.");
  expect(card).toMatchObject({ goLabel: "Apply the file", holdLabel: "Not now", defaultOption: "hold" });
  expect(running(b.core, "standup")!.said).not.toContain("#team");
  // Imported again before the Go: it waits, and nothing new is asked.
  expect((await auto(b.target, ["import", join(root, "auto")])).out).toEqual(["  standup   waits for lin's Go in Ducter"]);
  expect(asks(b.core).filter((a) => a.question.startsWith("The file of"))).toHaveLength(1);
  go(b.core, card.decisionId);
  await waitFor(() => (running(b.core, "standup")?.said.includes("#team") ? true : undefined));
  expect(running(b.core, "standup")!.keepId).toBe(k.keepId);
});

test("a file that only narrows or rewords applies at once, asking nothing", async () => {
  const b = boot();
  const root = await started(b);
  const n = asks(b.core).length;
  writeFileSync(join(root, "auto", "standup", "SKILL.md"), STANDUP.replace(" Keep it to five lines.", " Keep it to three lines."));
  const r = await auto(b.target, ["import", join(root, "auto", "standup", "SKILL.md")]);
  expect(r).toEqual({ code: 0, out: ["  standup   changed, and it does no more than before: applied"] });
  expect(running(b.core, "standup")!.said).toContain("three lines");
  expect(asks(b.core)).toHaveLength(n);
});

test("--plan says what importing would do and changes nothing", async () => {
  const b = boot();
  const root = repoWith(STANDUP);
  const plan = await auto(b.target, ["import", join(root, "auto")], { plan: true });
  expect(plan).toEqual({ code: 3, out: ["  standup   new: would wait for lin's Go in Ducter to start it", "Nothing was changed: this is what importing would do."] });
  expect(existsSync(join(b.dir, "autos", "standup"))).toBe(false);
  expect(asks(b.core)).toHaveLength(0);

  const root2 = await started(b);
  const n = asks(b.core).length;
  writeFileSync(join(root2, "auto", "standup", "SKILL.md"), STANDUP.replace("Keep it to five lines.", "Post it in #team."));
  const p2 = await auto(b.target, ["import", join(root2, "auto")], { plan: true });
  expect(p2.out[0]).toBe("  standup   changed, and it lets it do more (posts in #team): would wait for lin's Go in Ducter");
  expect(asks(b.core)).toHaveLength(n);
  expect(readFileSync(join(b.dir, "autos", "standup", "SKILL.md"), "utf8")).toBe(STANDUP);
  expect(running(b.core, "standup")!.said).not.toContain("#team");
});

test("a path with changes git hasn't committed is refused, and nothing reaches the home; --force takes it", async () => {
  const root = repoWith(STANDUP);
  const sent: ClientFrame[] = [];
  const conn = { send: (f: ClientFrame) => sent.push(f), next: async () => ({ t: "auto_import_result", rows: [{ path: "x", name: "standup", act: "new", owner: "lin" }] }), close: () => {} } as unknown as Conn;
  const dirty = fakeGit(" M standup/SKILL.md");
  const out: string[] = [];
  const code = await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["import", join(root, "auto")], conn, git: dirty.git, print: (l) => out.push(l) });
  expect(code).toBe(1);
  expect(out).toEqual([`${join(root, "auto")} has changes that aren't committed, so nothing was imported. Commit them first, or add --force.`]);
  expect(sent).toHaveLength(0);
  expect(dirty.calls[0]).toEqual(["status", "--porcelain", "--untracked-files=all", "--", "."]);
  expect(await cmdAuto({ t: translator("en"), target: { kind: "local", port: 1 }, json: false, rest: ["import", join(root, "auto")], conn, git: dirty.git, force: true, print: () => {} })).toBe(3);
  expect(sent).toHaveLength(1);
});

test("an older auto: 1 file beside the skills is named, never imported; a skill at a running Auto's inbox takes it over on the Go", async () => {
  const b = boot({ seed: true });
  for (let i = 0; i < 250 && !b.core.helpers?.get("nowledge-mem-pr-babysitter"); i++) await Bun.sleep(20);
  const old = running(b.core, "Nowledge Mem PR Babysitter") ?? b.core.keeps!.all().find((k) => k.life === "on" && k.from.kind === "helper")!;
  const skill = renderSkillAuto({ name: "nowledge-mem-pr-babysitter", description: "Keeps a pull request moving. An Auto that also runs by itself.", owner: "lin", wakes: "someone hands it a pull request at the nowledge-mem-pr-babysitter inbox", body: "Keep it moving; never merge." });
  const root = repoWith(skill, "nowledge-mem-pr-babysitter");
  writeFileSync(join(root, "auto", "pr-babysitter.md"), "---\nauto: 1\ntitle: Nowledge Mem PR Babysitter\n---\n\nWatch PRs.\n");
  const r = await auto(b.target, ["import", join(root, "auto")]);
  expect(r.out).toEqual([
    `  nowledge-mem-pr-babysitter   new: waits for lin's Go in Ducter to start it It takes over the running “${old.title}”.`,
    "  pr-babysitter.md             older form (auto: 1): ducter auto apply keeps it running",
  ]);
  const card = asks(b.core).at(-1)!;
  expect(card.question).toContain(`It takes over the running “${old.title}”.`);
  go(b.core, card.decisionId);
  await waitFor(() => running(b.core, "nowledge-mem-pr-babysitter"));
  await waitFor(() => (b.core.keeps!.get(old.keepId)?.life !== "on" ? true : undefined));
  expect(b.core.keeps!.all().filter((k) => k.life === "on" && k.from.kind === "helper")).toHaveLength(1);
});

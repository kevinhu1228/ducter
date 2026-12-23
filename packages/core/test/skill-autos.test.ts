// D910: an Auto written as a skill, read end to end on a home with fakes only
// (a fake runner, a fake compile model, files in a temp folder; no network, no real Mem, no gh).
//   found where skills live -> auto/wakes compiled by the prompt -> one plain line and a Go ->
//   an Auto runs (a clock, an address with its channel, a watch) -> cached by version ->
//   only the words changed: taken quietly -> the wake changed: asked again -> the daily cap.
import { afterEach, expect, test } from "bun:test";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { AUTO_DAILY_CAP, AUTO_WATCH_FLOOR_MS, KEEP_SAID_MAX, type Bodies, type KeepBody, type TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { startCore } from "../src/core.ts";
import { WIDEN_PROMPT_HEAD, skillAutoBrief, wakePrompt, type SkillAutoState } from "../src/skill-autos.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const EX = join(import.meta.dir, "..", "..", "..", "examples", "autos");
const skill = (name: string, wakes: string | undefined, body: string) =>
  `---\nname: ${name}\ndescription: ${name} for tests.\nmetadata:\n  auto: "1"\n  auto/owner: lin\n${wakes ? `  auto/wakes: ${wakes}\n` : ""}---\n> This skill is an Auto (neo-corp auto/1).\n\n${body}\n`;

/** The fake model: the sentence decides the answer, as a real one would read it. */
function fakeModel() {
  const prompts: string[] = [];
  const compile = async (prompt: string) => {
    prompts.push(prompt);
    // The widening judge (D928): a changed wake does more; a new outward step (posting) does more.
    if (prompt.startsWith(WIDEN_PROMPT_HEAD)) {
      const [, before = "", after = ""] = prompt.split(/<<<\n/).map((x) => x.split("\n>>>")[0]!);
      const wakesOf = (s: string) => /auto\/wakes: (.*)/.exec(s)?.[1] ?? "";
      const widens: { part: string; what: string }[] = [];
      if (wakesOf(before) !== wakesOf(after)) widens.push({ part: "wakes", what: "runs at a new time" });
      if (/\bpost/i.test(after) && !/\bpost/i.test(before)) widens.push({ part: "outward", what: "posts in the channel" });
      return JSON.stringify({ widens });
    }
    const wakes = /When it runs \(auto\/wakes\): (.*)/.exec(prompt)?.[1] ?? "";
    if (wakes.includes("every new post")) return JSON.stringify({ address: { channel: "#claim", every: true }, line: "When anyone posts in #claim" });
    if (wakes.includes("#release")) return 'Here: {"address": {"channel": "#release"}, "line": "When someone asks for a release in #release"}';
    if (wakes.includes("maintainer")) return JSON.stringify({ watch: { condition: "maintainer comments on my PRs", argv: ["gh", "api", "notifications"], key: ["id"], everyMinutes: 30, judge: "Does any of these comments ask for a code change, a test or a reply?", window: { from: "09:00", to: "22:00" } }, line: "Every 30 minutes from 9:00 to 22:00, only for comments that ask for something" });
    if (wakes.includes("review")) return JSON.stringify({ watch: { condition: "my review is requested", argv: ["gh", "pr", "list", "--repo", "nowledge-co/mem", "--search", "review-requested:@me", "--json", "number,headRefOid"], key: ["number", "headRefOid"], everyMinutes: 1 }, line: "When your review is requested, looked at every 5 minutes" });
    if (wakes.includes("Friday")) return JSON.stringify({ clock: { every: "week", days: [5], time: "17:00", tz: "Asia/Shanghai" }, line: "Every Friday at 17:00" });
    return JSON.stringify({ clock: { every: "weekday", time: "09:00", tz: "Asia/Shanghai" }, line: "Every weekday at 9:00" });
  };
  return { compile, prompts };
}

function boot(paths: string[], model: ReturnType<typeof fakeModel>, dataDir?: string, me?: string) {
  const t = dataDir ? { dir: dataDir, cleanup: () => {} } : tempDir();
  // #579: a file's words become its round's brief by code, so this fake is never what a skill's edit
  // relies on (it is there so no test reaches a real model through the wiring).
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, skillAutos: { list: async () => paths, compile: model.compile, everyMs: 30, ...(me ? { me: async () => me } : {}) }, keeps: { endAsk: async () => ({ none: true }), briefAsk: async (w) => w.brief }, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }], kind: async () => "laptop" } });
  core.setPartner({ onTrigger: () => {} });
  let n = 0;
  core.setRunner({
    harness: { start: async () => ({}) as never, available: async () => [] },
    async openTask(input: Parameters<Runner["openTask"]>[0]): Promise<TaskCard> {
      const taskId = `run${++n}`;
      core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: "", place: { kind: "none" }, harness: "claude-code", brief: input.brief } });
      core.tasks.setState(taskId, "working", "hot");
      return core.tasks.get(taskId)!;
    },
    send: async () => ({ delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
  } as unknown as Runner);
  stops.push(async () => {
    await core.stop();
    t.cleanup();
  });
  return core;
}

const waitFor = async <T>(f: () => T | undefined, ms = 4000): Promise<T> => {
  const end = Date.now() + ms;
  for (;;) {
    const v = f();
    if (v) return v;
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 15));
  }
};
const asks = (core: ReturnType<typeof boot>) => core.log.read({ stream: "channel", kinds: ["decision"], limit: 500 }).map((e) => e.body as Bodies["decision"]);
const go = (core: ReturnType<typeof boot>, decisionId: string, option: "go" | "hold" = "go") => core.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option, by: "user" } } as never);
const keepTitled = (core: ReturnType<typeof boot>, title: string) => core.keeps!.all().find((k) => k.title === title && k.life === "on") as KeepBody | undefined;

test("found where skills live: the owner sees one plain line and a Go, nothing runs before it; then a clock and an address with its channel", async () => {
  const t = tempDir();
  stops.push(() => t.cleanup());
  mkdirSync(join(t.dir, "standup"));
  mkdirSync(join(t.dir, "notes"));
  mkdirSync(join(t.dir, "mem-release"));
  writeFileSync(join(t.dir, "standup", "SKILL.md"), skill("standup", "every weekday at 9:00, my time", "Write the standup from yesterday's tasks."));
  writeFileSync(join(t.dir, "notes", "SKILL.md"), "---\nname: notes\ndescription: A plain skill.\n---\nTake notes.\n");
  copyFileSync(join(EX, "mem-release", "SKILL.md"), join(t.dir, "mem-release", "SKILL.md"));
  const model = fakeModel();
  const core = boot([join(t.dir, "standup", "SKILL.md"), join(t.dir, "notes", "SKILL.md"), join(t.dir, "mem-release", "SKILL.md")], model);
  const cards = await waitFor(() => (asks(core).length === 2 ? asks(core) : undefined));
  // A plain skill is never asked about or compiled.
  expect(model.prompts).toHaveLength(2);
  expect(cards.map((c) => c.question).sort()).toEqual(["“mem-release” is a skill that runs by itself: When someone asks for a release in #release. Start it? wey-gu decides.", "“standup” is a skill that runs by itself: Every weekday at 9:00. Start it? lin decides."]);
  expect(cards[0]).toMatchObject({ goLabel: "Start", holdLabel: "Not now", defaultOption: "hold" });
  expect(core.keeps!.all()).toHaveLength(0);

  for (const c of cards) go(core, c.decisionId);
  const standup = await waitFor(() => keepTitled(core, "standup"));
  const release = await waitFor(() => keepTitled(core, "mem-release"));
  expect(standup.from.kind).toBe("routine");
  expect(standup.said).toBe("> This skill is an Auto (neo-corp auto/1).\n\nWrite the standup from yesterday's tasks.");
  expect(release.from.kind).toBe("helper");
  // The round's words carry the one rule before the skill's own words.
  const r = core.work.routines.get((standup.from as { routineId: string }).routineId)!;
  expect(r.trigger).toMatchObject({ kind: "time", every: "weekday", time: "09:00" });
  expect(r.brief).toContain("What the words below describe is approved.");
  expect(r.brief).toContain("lin (its owner)");
  expect(r.brief).toContain("Write the standup from yesterday's tasks.");
});

test("cached by version: a look again compiles nothing; only the words changed is taken quietly; a changed wake is asked again, and Not now holds that version", async () => {
  const t = tempDir();
  stops.push(() => t.cleanup());
  mkdirSync(join(t.dir, "weekly"));
  const path = join(t.dir, "weekly", "SKILL.md");
  writeFileSync(path, skill("weekly", "every weekday at 9:00", "Say what changed."));
  const model = fakeModel();
  const core = boot([path], model);
  const first = await waitFor(() => asks(core)[0]);
  go(core, first.decisionId);
  const k = await waitFor(() => keepTitled(core, "weekly"));
  await new Promise((r) => setTimeout(r, 150));
  expect(model.prompts).toHaveLength(1);

  writeFileSync(path, skill("weekly", "every weekday at 9:00", "Say what changed, in three lines."));
  await waitFor(() => (keepTitled(core, "weekly")?.said.includes("three lines") ? true : undefined));
  expect(asks(core)).toHaveLength(1);
  expect(model.prompts).toHaveLength(2);

  writeFileSync(path, skill("weekly", "every Friday at 17:00", "Say what changed, in three lines."));
  const again = await waitFor(() => asks(core)[1]);
  expect(again.question).toBe("“weekly” changed when it runs: Every Friday at 17:00. Go by the new one? lin decides.");
  go(core, again.decisionId, "hold");
  await new Promise((r) => setTimeout(r, 150));
  // Not now: the old one keeps running, and the same version is never asked again.
  expect(keepTitled(core, "weekly")?.keepId).toBe(k.keepId);
  expect(asks(core)).toHaveLength(2);
});

test("a watch is held to the 5-minute floor, and a clock or watch Auto runs at most the daily cap", async () => {
  const t = tempDir();
  stops.push(() => t.cleanup());
  mkdirSync(join(t.dir, "mem-pr-review"));
  const path = join(t.dir, "mem-pr-review", "SKILL.md");
  copyFileSync(join(EX, "mem-pr-review", "SKILL.md"), path);
  const model = fakeModel();
  const core = boot([path], model);
  go(core, (await waitFor(() => asks(core)[0])).decisionId);
  const k = await waitFor(() => keepTitled(core, "mem-pr-review"));
  const routineId = (k.from as { routineId: string }).routineId;
  const r = core.work.routines.get(routineId)!;
  expect(r.trigger).toMatchObject({ kind: "condition", everyMs: AUTO_WATCH_FLOOR_MS, watch: { argv: ["gh", "pr", "list", "--repo", "nowledge-co/mem", "--search", "review-requested:@me", "--json", "number,headRefOid"], key: ["number", "headRefOid"] } });
  for (let i = 0; i < AUTO_DAILY_CAP + 2; i++) core.work.routines.runNow(routineId);
  await new Promise((r) => setTimeout(r, 300));
  const runs = core.log.read({ stream: `routine:${routineId}`, kinds: ["routine_run"], limit: 500 }).map((e) => e.body as Bodies["routine_run"]);
  expect(runs.filter((x) => x.reason === "daily_cap").length).toBeGreaterThan(0);
  expect(runs.filter((x) => x.state === "started").length).toBeLessThanOrEqual(AUTO_DAILY_CAP);
});

test("D954 (#582): a watch Auto carries its judge and its hours to the routine, the hours in the owner's zone", async () => {
  const t = tempDir();
  stops.push(() => t.cleanup());
  mkdirSync(join(t.dir, "pr-feedback"));
  const path = join(t.dir, "pr-feedback", "SKILL.md");
  writeFileSync(path, skill("pr-feedback", "watch maintainer comments every 30 minutes between 09:00 and 22:00, wake only when one asks for changes or a test", "Read the comment and do what it asks."));
  const model = fakeModel();
  const core = boot([path], model);
  go(core, (await waitFor(() => asks(core)[0])).decisionId);
  const k = await waitFor(() => keepTitled(core, "pr-feedback"));
  const r = core.work.routines.get((k.from as { routineId: string }).routineId)!;
  expect(r.trigger).toMatchObject({ kind: "condition", judge: "Does any of these comments ask for a code change, a test or a reply?", window: { from: "09:00", to: "22:00" }, watch: { argv: ["gh", "api", "notifications"], key: ["id"] } });
  expect(typeof (r.trigger as { window?: { tz?: string } }).window?.tz).toBe("string");
  // The watch it arms carries both.
  const w = core.waiters.views().find((v) => v.routineId === r.routineId);
  expect(w).toMatchObject({ kind: "change", judge: expect.any(String), window: { from: "09:00", to: "22:00" } });
  // The prompt offers the judge and the window as the watch's own.
  expect(model.prompts[0]).toContain('"judge"');
  expect(model.prompts[0]).toContain('"window"');
});

test("the prompt carries the sentence, the zone and the reply language; the brief puts the rule first", () => {
  const a = { name: "standup", owner: "lin", wakes: "every weekday at 9:00", body: "Write it." };
  const p = wakePrompt(a, "Asia/Shanghai", "zh");
  expect(p).toContain("When it runs (auto/wakes): every weekday at 9:00");
  expect(p).toContain("Asia/Shanghai");
  expect(p).toContain("in Chinese");
  expect(skillAutoBrief(a, "/x/standup/SKILL.md").startsWith("This is a round of an Auto")).toBe(true);
});

// D930: by default an Auto wakes only on what is addressed to it; a wake that says to
// read every new post keeps that door, and the owner reads so in the one line before it starts.
test("a wake that reads every new post in a channel says so in the start line, and its address reads every post", async () => {
  const t = tempDir();
  stops.push(() => t.cleanup());
  mkdirSync(join(t.dir, "claims"));
  mkdirSync(join(t.dir, "release"));
  writeFileSync(join(t.dir, "claims", "SKILL.md"), skill("claims", '"every new post in #claim"', "Check each claim."));
  writeFileSync(join(t.dir, "release", "SKILL.md"), skill("release", '"when someone asks me in #release"', "Cut the release."));
  const model = fakeModel();
  const core = boot([join(t.dir, "claims", "SKILL.md"), join(t.dir, "release", "SKILL.md")], model);
  const cards = await waitFor(() => (asks(core).length === 2 ? asks(core) : undefined));
  expect(model.prompts[0]).toContain('"every": true only when the sentence says to read every new post there');
  expect(cards.map((c) => c.question).sort()).toEqual([
    "“claims” is a skill that runs by itself: When anyone posts in #claim. Start it? It reads every new post in #claim, not only the ones addressed to it. lin decides.",
    "“release” is a skill that runs by itself: When someone asks for a release in #release. Start it? lin decides.",
  ]);
  for (const c of cards) go(core, c.decisionId);
  await waitFor(() => keepTitled(core, "claims"));
  await waitFor(() => keepTitled(core, "release"));
  const hs = core.helpers.list();
  expect(hs.find((h) => h.name === "claims")).toMatchObject({ channel: "#claim", every: true });
  expect(hs.find((h) => h.name === "release")!.every).toBeUndefined();
});

// #579: a file's changed words reach the round's brief whole. A SKILL.md over KEEP_SAID_MAX used to be
// refused by the words guard (a returned ok:false) while the version was still marked running, so both
// the Keep's words and its brief stayed old and the edit vanished.
const autoFile = (name: string, body: string, wakes = "every weekday at 9:00") =>
  `---\nname: ${name}\ndescription: ${name} for tests.\nmetadata:\n  auto: "1"\n  auto/owner: lin\n  auto/wakes: ${wakes}\n---\n${body}\n`;

/** A body of exactly 6,600 characters whose one changing word sits after character 6,200. */
const longBody = (tail: string) => {
  const at = 6200;
  const prefix = ("Write the weekly release notes from the merged pull requests. ").repeat(120).slice(0, at);
  const marker = `\n\n${tail}\n\n`;
  const rest = "Report what changed to the owner at the end.".repeat(40).slice(0, 6600 - at - marker.length);
  return prefix + marker + rest;
};

const storeOf = (dir: string): SkillAutoState[] => (JSON.parse(readFileSync(join(dir, "skill-autos.json"), "utf8")) as { autos?: SkillAutoState[] }).autos ?? [];

test("#579: a 6,600-character body changed after 6,200: the round's brief holds the new text whole, the words clip at 6,000, and the version runs", async () => {
  const t = tempDir();
  stops.push(() => t.cleanup());
  mkdirSync(join(t.dir, "long"));
  const path = join(t.dir, "long", "SKILL.md");
  const first = autoFile("long", longBody("ALPHA-VERSION"));
  writeFileSync(path, first);
  const model = fakeModel();
  const core = boot([path], model, t.dir);
  const card = await waitFor(() => asks(core)[0]);
  go(core, card.decisionId);
  const k = await waitFor(() => keepTitled(core, "long"));
  expect(k.said).toBe(longBody("ALPHA-VERSION"));
  const routineId = (k.from as { routineId: string }).routineId;
  expect(core.work.routines.get(routineId)!.brief).toContain("ALPHA-VERSION");

  const second = autoFile("long", longBody("OMEGA-VERSION"));
  writeFileSync(path, second);
  const edited = await waitFor(() => {
    const now = keepTitled(core, "long");
    return now && now.said !== first.trim() && now.said.length === KEEP_SAID_MAX ? now : undefined;
  });
  const r = core.work.routines.get(routineId)!;
  // The full text, never clipped: the changed word after 6,200 is in the round's brief.
  expect(r.brief).toContain("OMEGA-VERSION");
  expect(r.brief).not.toContain("ALPHA-VERSION");
  expect(edited.said).toHaveLength(KEEP_SAID_MAX);
  expect(edited.said).not.toContain("OMEGA-VERSION");
  // The version runs: the store took the new text with no error.
  const st = storeOf(t.dir).find((x) => x.path === path)!;
  expect(st.error).toBeUndefined();
  expect(st.runsText).toBe(second);
  // D1009: the clipped words are the file unchanged, so export gives the file whole, never the clip.
  const out = await core.skillAutos.exportFiles(["long"]);
  expect(out.files.map((f) => f.text)).toEqual([second]);
});

test("#579: a refused words change keeps the old version running and records why", async () => {
  const t = tempDir();
  stops.push(() => t.cleanup());
  mkdirSync(join(t.dir, "refused"));
  const path = join(t.dir, "refused", "SKILL.md");
  const first = skill("refused", "every weekday at 9:00", "Say what changed.");
  writeFileSync(path, first);
  const model = fakeModel();
  const core = boot([path], model, t.dir);
  go(core, (await waitFor(() => asks(core)[0])).decisionId);
  const k = await waitFor(() => keepTitled(core, "refused"));
  const before = storeOf(t.dir).find((x) => x.path === path)!;
  expect(before.runsText).toBe(first);
  const routineId = (k.from as { routineId: string }).routineId;
  const oldBrief = core.work.routines.get(routineId)!.brief;

  // The same wake, but no words: the code guard refuses an empty `said`.
  writeFileSync(path, autoFile("refused", ""));
  const failed = await waitFor(() => storeOf(t.dir).find((x) => x.path === path && x.error));
  expect(failed.runsText).toBe(first);
  expect(failed.runs).toBe(before.runs);
  expect(keepTitled(core, "refused")!.said).toBe(k.said);
  expect(core.work.routines.get(routineId)!.brief).toBe(oldBrief);

  // A later good version still applies: a refusal holds that one version, never the Auto.
  const good = autoFile("refused", "Say what changed, in three lines.");
  writeFileSync(path, good);
  const edited = await waitFor(() => {
    const now = keepTitled(core, "refused");
    return now?.said.includes("three lines") ? now : undefined;
  });
  expect(edited.said).toContain("three lines");
  const after = storeOf(t.dir).find((x) => x.path === path)!;
  expect(after.error).toBeUndefined();
  expect(after.runsText).toBe(good);
});

test("D1011: an Auto someone else owns is theirs to run: never started here, its owner's runs here as before", async () => {
  const model = fakeModel();
  const core = boot([], model, undefined, "Lin");
  const mine = { path: "/flow/auto/standup/SKILL.md", text: skill("standup", "every weekday at 9:00, my time", "Write the standup.") };
  const theirs = { path: "/flow/auto/digest/SKILL.md", text: skill("digest", "every weekday at 9:00, my time", "Write the digest.").replace("auto/owner: lin", "auto/owner: alice") };
  const plan = await core.skillAutos.importFiles([mine, theirs], true);
  expect(plan.map((r) => [r.name, r.act])).toEqual([["standup", "new"], ["digest", "theirs"]]);
  const rows = await core.skillAutos.importFiles([mine, theirs]);
  expect(rows.find((r) => r.name === "digest")).toMatchObject({ act: "theirs", owner: "alice" });
  // Only the person's own asks for a Start; nothing of alice's waits on this computer.
  const cards = await waitFor(() => (asks(core).length ? asks(core) : undefined));
  expect(cards).toHaveLength(1);
  expect(cards[0]!.question).not.toContain("alice");
});

// D1035: the keeper's auto-sync imports every folder of a shared repository; a colleague's Auto
// must not land on the keeper's computer, and a Ducter that can't tell whose it is takes none.
test("D1035: an import from a shared repository copies only this person's own Autos; unknown whose, it takes none", async () => {
  const t = tempDir();
  stops.push(() => t.cleanup());
  const theirs = { path: "/flow/auto/digest/SKILL.md", text: skill("digest", "every weekday at 9:00, my time", "Write the digest.").replace("auto/owner: lin", "auto/owner: alice") };
  const mine = { path: "/flow/auto/standup/SKILL.md", text: skill("standup", "every weekday at 9:00, my time", "Write the standup.") };
  const core = boot([], fakeModel(), t.dir, "Lin");
  const rows = await core.skillAutos.importFiles([theirs, mine]);
  expect(rows.map((r) => [r.name, r.act])).toEqual([["digest", "theirs"], ["standup", "new"]]);
  expect(existsSync(join(t.dir, "autos", "digest"))).toBe(false);
  expect(existsSync(join(t.dir, "autos", "standup", "SKILL.md"))).toBe(true);
  // Who this Ducter runs for is unknown (no GitHub sign-in): nothing from the repository is taken, and it says why.
  const u = tempDir();
  stops.push(() => u.cleanup());
  const blind = boot([], fakeModel(), u.dir);
  const none = await blind.skillAutos.importFiles([mine]);
  expect(none[0]).toMatchObject({ name: "standup", act: "theirs" });
  expect(none[0]!.error).toContain("ducter git login");
  expect(existsSync(join(u.dir, "autos", "standup"))).toBe(false);
});


test("D1025: a Start that takes over an older Auto keeps what its owner's runtime held for it: computer, agent, pushes", async () => {
  const t = tempDir();
  stops.push(() => t.cleanup());
  mkdirSync(join(t.dir, "mem-release"));
  copyFileSync(join(EX, "mem-release", "SKILL.md"), join(t.dir, "mem-release", "SKILL.md"));
  const model = fakeModel();
  const core = boot([join(t.dir, "mem-release", "SKILL.md")], model);
  // The older one at the same inbox, with the settings this Ducter held for it.
  const old = await core.keeps!.make({ title: "Mem release", said: "Cut releases asked for in #release.", brief: "Cut releases asked for in #release.", wake: { address: true }, inbox: "mem-release" });
  if (!old.ok) throw new Error(old.error);
  const PUSH = ["nowledge-co/mem refs/heads/release/*", "nowledge-co/mem refs/tags/v0.*"];
  core.keeps!.setRuntime(old.keep.keepId, { where: "Macbook Pro M3", agent: "codex", push: PUSH, needs: ["github", "mem"] });
  const card = await waitFor(() => asks(core)[0]);
  go(core, card.decisionId);
  const made = await waitFor(() => core.keeps!.all().find((k) => k.life === "on" && k.keepId !== old.keep.keepId));
  // The same mailbox goes on: colleagues' Bridge address is unchanged, and it is never stopped.
  expect(made.from).toEqual(old.keep.from);
  expect(core.helpers.get((old.keep.from as { helperId: string }).helperId)?.state).toBe("on");
  expect(core.keeps!.get(old.keep.keepId)!.life).toBe("stopped");
  expect(made.runtime).toEqual({ where: "Macbook Pro M3", agent: "codex", push: PUSH, needs: ["github", "mem"] });
});

test("D1025: an inbox Auto with no file: its computer and agent are changed on its page and held as its runtime settings", async () => {
  const model = fakeModel();
  const core = boot([], model);
  const k = await core.keeps!.make({ title: "PR babysitter", said: "Keep handed PRs mergeable.", brief: "Keep handed PRs mergeable.", wake: { address: true }, inbox: "pr-babysitter" });
  if (!k.ok) throw new Error(k.error);
  const r = await core.keeps!.change(k.keep.keepId, { agent: "codex" });
  expect(r.ok).toBe(true);
  expect(core.keeps!.get(k.keep.keepId)!.runtime).toEqual({ agent: "codex" });
  const back = await core.keeps!.change(k.keep.keepId, { agent: "auto" });
  expect(back.ok).toBe(true);
  expect(core.keeps!.get(k.keep.keepId)!.runtime).toBeUndefined();
});

// D910: a SKILL.md read as an Auto, and what a wake compiles into, guarded by code.
import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AUTO_DAILY_CAP, AUTO_WATCH_FLOOR_MS, compiledWakeOf, firingsPerDay, parseSkillAuto, skillAutoRule } from "../src/skill-auto.ts";

const EX = join(import.meta.dir, "..", "..", "..", "examples", "autos");

test("every example in examples/autos reads as an Auto with an owner and a wake", () => {
  const names = readdirSync(EX).filter((n) => !n.includes("."));
  expect(names.sort()).toEqual(["access-requests", "expense-check", "mem-pr-review", "mem-release", "pr-babysitter"]);
  for (const n of names) {
    const r = parseSkillAuto(readFileSync(join(EX, n, "SKILL.md"), "utf8"));
    expect({ n, ok: r.ok }).toEqual({ n, ok: true });
    if (!r.ok) continue;
    expect(r.auto.name).toBe(n);
    expect(r.auto.owner).toBeTruthy();
    expect(r.auto.wakes).toBeTruthy();
    // The three lines at the top come first in the body, and point at the method page.
    expect(r.auto.body.startsWith("> This skill is an Auto (neo-corp auto/1).")).toBe(true);
    expect(r.auto.body).toContain("https://neo-corp.co/auto/1/SKILL.md");
  }
});

test("a skill without metadata.auto is a skill; an older auto: 1 file is not a SKILL.md Auto", () => {
  expect(parseSkillAuto("---\nname: notes\ndescription: Takes notes.\n---\nTake notes.\n")).toEqual({ ok: false, notAuto: true });
  expect(parseSkillAuto("---\nauto: 1\ntitle: Old\n---\nWords.\n")).toEqual({ ok: false, notAuto: true });
  expect(parseSkillAuto("no front matter")).toEqual({ ok: false, notAuto: true });
});

test("the metadata map is read as strings, quoted or not; a wrong version or a missing name says why", () => {
  const r = parseSkillAuto("---\nname: daily\ndescription: >\n  Says the day.\n  Twice.\nmetadata:\n  auto: '1'\n  auto/owner: \"lin\"\n  auto/wakes: every weekday at 9:00 # local time\n---\nSay the day.\n");
  expect(r).toEqual({ ok: true, auto: { name: "daily", description: "Says the day. Twice.", owner: "lin", wakes: "every weekday at 9:00", body: "Say the day.\n" } });
  // A channel's # inside quotes is the channel; unquoted, YAML reads it as a comment.
  const ch = parseSkillAuto('---\nname: r\nmetadata:\n  auto: "1"\n  auto/wakes: "a release asked for in #release"\n---\n');
  expect(ch.ok && ch.auto.wakes).toBe("a release asked for in #release");
  const rel = parseSkillAuto(readFileSync(join(EX, "mem-release", "SKILL.md"), "utf8"));
  expect(rel.ok && rel.auto.wakes).toContain("in #release");
  // Absent wakes: it runs only when asked.
  const asked = parseSkillAuto("---\nname: x\nmetadata:\n  auto: \"1\"\n---\nDo.\n");
  expect(asked.ok && asked.auto.wakes).toBeUndefined();
  expect(parseSkillAuto("---\nname: x\nmetadata:\n  auto: \"2\"\n---\n")).toMatchObject({ ok: false, error: expect.stringContaining('"2"') });
  expect(parseSkillAuto("---\nmetadata:\n  auto: \"1\"\n---\n")).toMatchObject({ ok: false, error: "a skill needs its name" });
});

test("a compiled wake: a clock, an address with its channel, a watch held to the floor", () => {
  expect(compiledWakeOf({ clock: { every: "weekday", time: "09:00", tz: "Asia/Shanghai" }, line: "Every weekday at 9:00" })).toEqual({ wake: { clock: { kind: "time", every: "weekday", time: "09:00", zone: "personal", tz: "Asia/Shanghai" }, line: "Every weekday at 9:00" } });
  expect(compiledWakeOf({ address: { channel: "#release" }, line: "When someone asks in #release" })).toEqual({ wake: { address: { channel: "#release" }, line: "When someone asks in #release" } });
  // D-PENDING-ADDRESSED: reading every new post is only ever a plain `true`; anything else is the default.
  expect(compiledWakeOf({ address: { channel: "#claim", every: true }, line: "Every post in #claim" })).toEqual({ wake: { address: { channel: "#claim", every: true }, line: "Every post in #claim" } });
  expect(compiledWakeOf({ address: { channel: "#claim", every: "yes" }, line: "x" })).toEqual({ wake: { address: { channel: "#claim" }, line: "x" } });
  const w = compiledWakeOf({ watch: { condition: "review requested", argv: ["gh", "search", "prs"], key: ["number", "headRefOid"], everyMinutes: 1 }, line: "When your review is requested" });
  expect("wake" in w && w.wake.watch).toEqual({ condition: "review requested", argv: ["gh", "search", "prs"], key: ["number", "headRefOid"], everyMs: AUTO_WATCH_FLOOR_MS });
});

test("code refuses what it can't run: no line, no kind, a watch with no command, a watch beside a clock, a clock past the daily cap", () => {
  expect(compiledWakeOf({ clock: { every: "day", time: "09:00" } })).toEqual({ error: "no line for the owner" });
  expect(compiledWakeOf({ line: "x" })).toMatchObject({ error: expect.stringContaining("no time") });
  expect(compiledWakeOf({ watch: { argv: [] }, line: "x" })).toMatchObject({ error: expect.stringContaining("command") });
  expect(compiledWakeOf({ watch: { argv: ["gh"] }, clock: { every: "day", time: "09:00" }, line: "x" })).toMatchObject({ error: expect.stringContaining("stands alone") });
  const often = { kind: "time" as const, every: "minutes" as const, minutes: 5, time: "00:00", zone: "personal" as const, tz: "UTC" };
  expect(firingsPerDay(often)).toBe(288);
  expect(firingsPerDay({ ...often, every: "hours", hours: 1 })).toBe(24);
  expect(firingsPerDay({ ...often, every: "day" })).toBe(1);
  expect(compiledWakeOf({ clock: { every: "minutes", minutes: 5, time: "00:00" }, line: "x" })).toMatchObject({ error: expect.stringContaining(String(AUTO_DAILY_CAP)) });
});

test("the one rule names who is asked, and where", () => {
  expect(skillAutoRule("wey-gu")).toContain("wey-gu (its owner)");
  expect(skillAutoRule("wey-gu")).toContain("in the place this round was woken");
  expect(skillAutoRule(undefined)).toContain("the person who keeps this Auto");
});

// D829 (research/266), D-PENDING (design/auto-as-code.md): the auto/1 file: read strictly (an
// unknown field, a field this kind of Auto doesn't have, a value outside the ranges keeps.change
// checks, anything shaped like a secret: refused with its line), printed so it reads back equal,
// and a new file's change sorted into what applies at once and what waits for the keeper's Go.
// `patchSpecText` changes only the named fields' lines, byte for byte elsewhere.
import { describe, expect, test } from "bun:test";
import { AUTO_SPEC_COMMENT, AUTO_SPEC_V1, diffKeepSpec, homeSlug, keeperOf, parseKeepSpec, patchSpecText, renderKeepSpec, specPath, specRepo, type KeepSpec } from "../src/keep-spec.ts";

const BABYSITTER: KeepSpec = {
  title: "Nowledge Mem PR Babysitter",
  run: "perItem",
  said: "做一个 Codex 的 loop agent，叫 Nowledge Mem PR babysitter，放在 Nowledge Bridge 里：我的 agent 把 PR 交给它，它修 CI 和评审意见，一直跟到能合并，再通过 Bridge 回话。",
  keeper: "wey-gu/hel",
  address: "Nowledge Mem PR Babysitter",
  aDay: 10,
  speaks: "When a PR can merge, or when I'm needed.",
  needs: ["github"],
};
const WEEKLY: KeepSpec = { version: "keep/1", title: "周报", run: "fresh", said: "Draft the weekly report from last week's merged PRs.", at: { every: "week", days: [1], time: "09:00", zone: "personal" }, agent: "codex", where: "auto" };
const REVIEW: KeepSpec = { version: "keep/1", title: "持续评审 nowledge-co，并处理 100gle 分给你的待办", run: "same", said: "每 45 分钟 review 一轮 nowledge-co 的 PR，并处理 100gle 分给你的待办；评审先写成草稿，发之前问我。\n\n以后只发 /lgtm", every: 45, until: "#10932 合并", limits: "每轮最多 10 个", agent: "claude-code", where: "local" };

const file = (front: string, body = "Each PR: fix CI, push, follow until it can merge.") => `---
${front}
---

${body}
`;
const HELPER_FRONT = "ducter: keep/1\ntitle: Babysitter\nrun: per-item\naddress: Babysitter";
const refused = (text: string) => {
  const r = parseKeepSpec(text);
  expect(r.ok).toBe(false);
  return r as { ok: false; error: string; line?: number };
};

describe("auto/1 and keep/1: export and parse round-trip", () => {
  for (const [name, spec] of [["the PR babysitter (a helper)", BABYSITTER], ["a routine on the clock", WEEKLY], ["a task in rounds", REVIEW]] as const)
    test(name, () => {
      const text = renderKeepSpec(spec);
      const back = parseKeepSpec(text);
      expect(back).toEqual({ ok: true, spec });
      // Printed again, the same bytes: a file that round-trips is stable in a diff.
      expect(renderKeepSpec((back as { spec: KeepSpec }).spec)).toBe(text);
    });

  test("auto/1 reads; keep/1 reads as itself, with its version kept", () => {
    const auto = parseKeepSpec(file("ducter: auto/1\ntitle: B\nrun: per-item\nkeeper: wey-gu/hel\naddress: B"));
    expect(auto).toEqual({ ok: true, spec: { title: "B", run: "perItem", said: "Each PR: fix CI, push, follow until it can merge.", keeper: "wey-gu/hel", address: "B" } });
    const keep1 = parseKeepSpec(file("ducter: keep/1\ntitle: B\nrun: per-item\nkeeper: hel\naddress: B"));
    expect(keep1).toEqual({ ok: true, spec: { version: "keep/1", title: "B", run: "perItem", said: "Each PR: fix CI, push, follow until it can merge.", keeper: "hel", address: "B" } });
  });

  test("render writes auto/1 (or keep/1) and the comment, byte-stable", () => {
    const spec: KeepSpec = { title: "T", run: "perItem", said: "s", keeper: "wey-gu/hel", address: "A" };
    const text = renderKeepSpec(spec);
    expect(text).toContain(`ducter: ${AUTO_SPEC_V1}\n${AUTO_SPEC_COMMENT}\ntitle:`);
    expect(parseKeepSpec(text)).toEqual({ ok: true, spec });
    expect(renderKeepSpec((parseKeepSpec(text) as { spec: KeepSpec }).spec)).toBe(text);
    const old = renderKeepSpec({ ...spec, version: "keep/1" });
    expect(old).toContain("ducter: keep/1");
    expect(parseKeepSpec(old)).toEqual({ ok: true, spec: { ...spec, version: "keep/1" } });
  });

  test("values that YAML would read otherwise are quoted, and read back the same", () => {
    const spec: KeepSpec = { title: "yes", run: "same", said: "x", keeper: "wey-gu/hel", every: 60, until: "#123: merged, then stop", speaks: "- only: when \"asked\" # really", limits: "10" };
    const text = renderKeepSpec(spec);
    expect(text).toContain('title: "yes"');
    expect(text).toContain('limits: "10"');
    expect(parseKeepSpec(text)).toEqual({ ok: true, spec });
  });

  test("a world time keeps its zone; hours and month have their numbers", () => {
    for (const at of [
      { every: "hours", hours: 2, time: "08:30", zone: "world", tz: "Asia/Shanghai" },
      { every: "month", dayOfMonth: 15, time: "10:00", zone: "personal" },
    ] as const) {
      const spec: KeepSpec = { title: "t", run: "fresh", said: "s", keeper: "wey-gu/hel", at: { ...at } };
      expect(parseKeepSpec(renderKeepSpec(spec))).toEqual({ ok: true, spec });
    }
  });

  test("hand-written YAML: a block list, single quotes, comments, CRLF", () => {
    const r = parseKeepSpec("---\r\nducter: keep/1   # the schema\r\ntitle: 'It''s mine'\r\nrun: per-item\r\naddress: Mine\r\nneeds:\r\n  - github\r\n  - key:OPENAI_API_KEY\r\n---\r\nWords.\r\n");
    expect(r).toEqual({ ok: true, spec: { version: "keep/1", title: "It's mine", run: "perItem", said: "Words.", address: "Mine", needs: ["github", "key:OPENAI_API_KEY"] } });
  });

  test("keeperOf for both versions, and a computer's name as a slug", () => {
    expect(keeperOf({ ...BABYSITTER })).toEqual({ login: "wey-gu", home: "hel" });
    expect(keeperOf({ ...BABYSITTER, keeper: "wey-gu" })).toEqual({ login: "wey-gu" });
    expect(keeperOf({ ...BABYSITTER, version: "keep/1", keeper: "hel" })).toEqual({ home: "hel" });
    expect(homeSlug("Wey's MacBook Pro")).toBe("wey-s-macbook-pro");
    expect(homeSlug("  --Hel--  ")).toBe("hel");
    expect(homeSlug("长".repeat(80))).toBe("");
    expect(homeSlug("a".repeat(70)).length).toBe(63);
  });
});

describe("auto/1: refused, with the line", () => {
  test("keeper is required and is a login, optionally / a computer", () => {
    const noKeeper = refused(file("ducter: auto/1\ntitle: B\nrun: per-item\naddress: B"));
    expect(noKeeper).toMatchObject({ error: "keeper is <github-login>/<computer>, like wey-gu/hel", line: 2 });
    const bad = refused(file("ducter: auto/1\ntitle: B\nrun: per-item\nkeeper: wey gu\naddress: B"));
    expect(bad).toMatchObject({ error: "keeper is <github-login>/<computer>, like wey-gu/hel", line: 5 });
    expect(refused(file("ducter: auto/1\ntitle: B\nrun: per-item\nkeeper: wey-gu/HEL\naddress: B")).line).toBe(5);
    // keep/1's own rule stays: a bare computer name, shown and not checked.
    expect(parseKeepSpec(file("ducter: keep/1\ntitle: B\nrun: per-item\nkeeper: any old name\naddress: B"))).toMatchObject({ ok: true });
  });

  test("an unknown field, and a field this kind of Auto doesn't have", () => {
    expect(refused(file("ducter: auto/1\ntitle: B\nrun: per-item\nkeeper: wey-gu/hel\naddress: B\neffect: merge"))).toMatchObject({ error: "effect isn't a field of a Keep", line: 7 });
    expect(refused(file("ducter: auto/1\ntitle: B\nrun: per-item\nkeeper: wey-gu/hel\naddress: B\nevery: 45m"))).toMatchObject({ error: "every isn't a field of a per-item Keep", line: 7 });
    expect(refused(file("ducter: auto/1\ntitle: R\nrun: same\nkeeper: wey-gu/hel\nevery: 45m\naddress: X"))).toMatchObject({ line: 7 });
    expect(refused(file("ducter: auto/1\ntitle: B\nrun: per-item\nkeeper: wey-gu/hel\naddress: B\nnested:\n  a: b")).error).toContain("isn't a field");
  });

  test("values outside the ranges keeps.change checks", () => {
    expect(refused(file(`${HELPER_FRONT}\na-day: 31`))).toMatchObject({ error: "a-day is a whole number from 1 to 30", line: 6 });
    expect(refused(file(`${HELPER_FRONT}\na-day: 0`)).line).toBe(6);
    expect(refused(file(`${HELPER_FRONT}\na-day: "10"`)).line).toBe(6);
    expect(refused(file("ducter: keep/1\ntitle: R\nrun: same\nevery: 2m")).error).toContain("5m to 7d");
    expect(refused(file("ducter: keep/1\ntitle: R\nrun: same\nevery: 8d")).error).toContain("5m to 7d");
    expect(refused(file(`ducter: keep/1\ntitle: ${"长".repeat(49)}\nrun: per-item\naddress: A`))).toMatchObject({ error: "title is at most 48 characters", line: 3 });
    expect(refused(file(`${HELPER_FRONT}\nspeaks: ${"x".repeat(201)}`)).error).toContain("200");
    expect(refused(file(HELPER_FRONT, "x".repeat(2001))).error).toContain("2000");
    expect(refused(file("ducter: keep/1\ntitle: W\nrun: fresh\nat:\n  every: week\n  time: \"25:00\"")).error).toContain("time");
    expect(refused(file("ducter: keep/1\ntitle: W\nrun: fresh\nat:\n  every: week\n  days: [7]\n  time: \"09:00\"")).error).toContain("0 (Sunday) to 6");
    expect(refused(file("ducter: keep/1\ntitle: R\nrun: same\nevery: 45m\nagent: auto")).error).toContain("one agent");
  });

  test("a secret is never written in the file: it is named under needs", () => {
    const token = ["gh", "p_", "a1B2".repeat(9)].join(""); // built here, so no key-shaped literal sits in the repository
    expect(refused(file(`${HELPER_FRONT}\nspeaks: use ${token}`))).toMatchObject({ line: 6 });
    expect(refused(file(HELPER_FRONT, `token: ${"a1b2C3d4".repeat(3)}`)).error).toContain("secret");
    expect(refused(file(`${HELPER_FRONT}\nneeds: [github, "a b"]`)).error).toContain("never its value");
  });

  test("its shape: the version first, the --- lines, one value per field, no tabs, nothing twice, words under it", () => {
    expect(refused("ducter: keep/1\n").line).toBe(1);
    expect(refused(file(HELPER_FRONT.replace("keep/1", "keep/2"))).error).toContain("keep/1");
    expect(refused(file(`${HELPER_FRONT}\ntitle: Again`))).toMatchObject({ error: "title is said twice", line: 6 });
    expect(refused(file(`${HELPER_FRONT}\nspeaks:\tnow`)).error).toContain("tab");
    expect(refused(file(`${HELPER_FRONT}\nspeaks: [a, b]`)).error).toContain("one value");
    expect(refused(file(`${HELPER_FRONT}\nspeaks: &anchor x`)).error).toContain("plain values");
    expect(refused(file(HELPER_FRONT, "")).error).toContain("can't be empty");
    expect(refused(file("ducter: keep/1\ntitle: X\nrun: often")).error).toContain("run is one of");
  });
});

describe("auto/1: what a new file changes, and whether it widens", () => {
  test("a lower cap narrows and applies; a higher one, new words or another agent widen", () => {
    const lower = diffKeepSpec(BABYSITTER, { ...BABYSITTER, aDay: 5 });
    expect(lower.fields).toEqual([{ field: "a-day", move: "narrows" }]);
    expect(lower.change).toEqual({ cap: 5 });
    expect(diffKeepSpec(BABYSITTER, { ...BABYSITTER, aDay: 20 }).fields).toEqual([{ field: "a-day", move: "widens" }]);
    expect(diffKeepSpec(BABYSITTER, { ...BABYSITTER, said: "Merge it yourself." }).fields).toEqual([{ field: "said", move: "widens" }]);
    expect(diffKeepSpec(BABYSITTER, { ...BABYSITTER, address: "Other" }).fields).toEqual([{ field: "address", move: "widens" }]);
    expect(diffKeepSpec(BABYSITTER, { ...BABYSITTER, needs: ["github", "slack"] }).fields).toEqual([{ field: "needs", move: "widens" }]);
    expect(diffKeepSpec(BABYSITTER, { ...BABYSITTER, needs: [] }).fields).toEqual([{ field: "needs", move: "narrows" }]);
    expect(diffKeepSpec(REVIEW, { ...REVIEW, every: 30 }).fields).toEqual([{ field: "every", move: "widens" }]);
    expect(diffKeepSpec(REVIEW, { ...REVIEW, every: 60 }).fields).toEqual([{ field: "every", move: "narrows" }]);
    expect(diffKeepSpec(REVIEW, { ...REVIEW, agent: "codex" }).fields).toEqual([{ field: "agent", move: "widens" }]);
    expect(diffKeepSpec(REVIEW, { ...REVIEW, title: "Review" }).fields).toEqual([{ field: "title", move: "narrows" }]);
    expect(diffKeepSpec(REVIEW, REVIEW).fields).toEqual([]);
    // Its kind can't change by file.
    expect(diffKeepSpec(REVIEW, { ...WEEKLY, version: undefined }).fields).toContainEqual({ field: "run", move: "cant" });
  });

  test("a repository and a path", () => {
    expect(specRepo("https://github.com/nowledge-co/mem.git")).toBe("nowledge-co/mem");
    expect(specRepo("not a repo")).toBeUndefined();
    expect(specPath("./.ducter/auto/pr-babysitter.md")).toBe(".ducter/auto/pr-babysitter.md");
    expect(specPath("../x.md")).toBeUndefined();
    expect(specPath(".ducter/auto/x.yml")).toBeUndefined();
  });
});

describe("patchSpecText: only the named fields move", () => {
  const helper = [
    "---",
    "ducter: auto/1",
    AUTO_SPEC_COMMENT,
    "title: Babysitter",
    "run: per-item",
    "keeper: wey-gu/hel",
    "address: Babysitter",
    "a-day: 10 # ten a day",
    "---",
    "",
    "Each PR: fix CI.",
    "",
  ].join("\n");
  const weekly = [
    "---",
    "ducter: auto/1",
    AUTO_SPEC_COMMENT,
    "title: Weekly",
    "run: fresh",
    "keeper: wey-gu/hel",
    "at:",
    "  every: week",
    "  days: [1]",
    '  time: "09:00"',
    "  zone: personal",
    "limits: only CI",
    "needs:",
    "  - github",
    "  - slack",
    "---",
    "",
    "Words.",
    "",
  ].join("\n");
  const spec = (text: string) => (parseKeepSpec(text) as { ok: true; spec: KeepSpec }).spec;

  test("a cap change keeps the trailing comment and every other byte", () => {
    const out = patchSpecText(helper, { ...spec(helper), aDay: 6 }, ["a-day"]);
    expect(out).toBe(helper.replace("a-day: 10 # ten a day", "a-day: 6 # ten a day"));
    expect(parseKeepSpec(out)).toEqual({ ok: true, spec: { ...spec(helper), aDay: 6 } });
  });

  test("a new until lands after the nearest earlier field in render order", () => {
    const out = patchSpecText(helper, { ...spec(helper), until: "#12 merges" }, ["until"]);
    const lines = out.split("\n");
    expect(lines.indexOf("a-day: 10 # ten a day") + 1).toBe(lines.indexOf('until: "#12 merges"'));
    expect(out).toContain("a-day: 10 # ten a day");
    expect(parseKeepSpec(out)).toEqual({ ok: true, spec: { ...spec(helper), until: "#12 merges" } });
  });

  test("removing limits removes only its line", () => {
    const want = spec(weekly);
    delete want.limits;
    const out = patchSpecText(weekly, want, ["limits"]);
    expect(out).toBe(weekly.replace("limits: only CI\n", ""));
    expect(parseKeepSpec(out)).toEqual({ ok: true, spec: want });
  });

  test("a said change replaces only the words below the rules", () => {
    const out = patchSpecText(helper, { ...spec(helper), said: "Stop commenting /test." }, ["said"]);
    expect(out.slice(0, out.indexOf("---\n\n") + 5)).toBe(helper.slice(0, helper.indexOf("---\n\n") + 5));
    expect(out.endsWith("---\n\nStop commenting /test.\n")).toBe(true);
    expect(parseKeepSpec(out)).toEqual({ ok: true, spec: { ...spec(helper), said: "Stop commenting /test." } });
  });

  test("an at: block and a block list needs: patch whole", () => {
    const want: KeepSpec = { ...spec(weekly), at: { every: "week", days: [2, 4], time: "10:30", zone: "world", tz: "Asia/Shanghai" }, needs: ["github", "mail"] };
    const out = patchSpecText(weekly, want, ["at", "needs"]);
    expect(out).toContain("  days: [2, 4]");
    expect(out).not.toContain("days: [1]");
    expect(out).toContain('  time: "10:30"');
    expect(out).toContain("  tz: Asia/Shanghai");
    expect(out).toContain("needs: [github, mail]");
    expect(out).not.toContain("  - slack");
    expect(parseKeepSpec(out)).toEqual({ ok: true, spec: want });
  });

  test("the ducter line and comments are never touched", () => {
    const out = patchSpecText(helper, { ...spec(helper), title: "Other" }, ["title", "ducter"]);
    expect(out).toContain("ducter: auto/1");
    expect(out).toContain(AUTO_SPEC_COMMENT);
    expect(out).toContain("title: Other");
  });
});

// D864 (design/flow-repo/neo-corp/auto/spec/1.md §1): an Auto read as a folder, AUTO.md and the
// team's binding.md, beside the one-file form it replaces. Pure: texts in, a spec out.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AUTO_BINDING_HEAD, autoBindingPaths, autoPackageWords, diffKeepSpec, isAutoPackagePath, parseAutoFile, parseAutoPackage, parseKeepSpec, patchAutoPackage, specPath } from "../src/keep-spec.ts";
import { autoStem } from "../src/auto.ts";

const EXAMPLE = join(import.meta.dir, "../../../design/flow-repo/neo-corp/auto/example/auto/expense-check");
const exampleAuto = readFileSync(join(EXAMPLE, "AUTO.md"), "utf8");
const exampleBinding = readFileSync(join(EXAMPLE, "binding.md"), "utf8");
const PATH = "auto/expense-check/AUTO.md";

const AUTO = `---
auto: 1
title: Mem release
inbox: mem-release
policy: policy.md
until: GA delivered and read back, or withheld
tells-you: when a release waits on {release-approver}, when it ships
never:
  - write the words of release notes
needs:
  release-approver: who may say yes to the plan and to publishing (logins)
  repo: the repository released
---

Only the owner named in binding.md can make this do more.
To use it yourself: copy this folder to auto/<name>/ without its binding.md, then write your own binding.md as front matter: owner (your login), records (where records go, never inside this folder), each of \`needs\`. Nothing runs before your own yes.
Kept with the neo-corp-auto skill: read it before you run, schedule, install, copy or change this folder.

Each request mailed to this inbox is one release of {repo}. Reply with the plan; wait for a {release-approver}'s ok.
`;
const BINDING = `---
owner: wey-gu
records: mem:e4565ef2-36f9-4548-9be3-407ee1b02699
people: /people.md
release-approver: [wey-gu, kai, lin]
repo: nowledge-co/mem
inbox-from: "slack #release (C0BQZJ7HU87)"
per-day: 5
never:
  - tag on a Friday
ducter: {agent: codex}
---

Ours. Not shared.
`;
const pkg = "auto/mem-release/AUTO.md";

describe("an Auto as a folder (D864)", () => {
  test("paths: AUTO.md in a folder is a package; its stem is the folder's name", () => {
    expect(isAutoPackagePath("auto/expense-check/AUTO.md")).toBe(true);
    expect(isAutoPackagePath(".ducter/auto/x/AUTO.md")).toBe(true);
    expect(isAutoPackagePath("auto/expense-check.md")).toBe(false);
    expect(isAutoPackagePath("auto/tables/people.md")).toBe(false);
    expect(autoStem("auto/expense-check/AUTO.md")).toBe("expense-check");
    expect(autoStem("auto/expense-check.md")).toBe("expense-check");
    expect(specPath("auto/pr-babysitter")).toBe("auto/pr-babysitter/AUTO.md");
    expect(specPath("auto/pr-babysitter/")).toBe("auto/pr-babysitter/AUTO.md");
    expect(specPath("auto/x.yml")).toBeUndefined();
  });

  test("the spec's own example reads: owner and records from the binding, policy in the folder, each need's value", () => {
    const r = parseAutoPackage(PATH, exampleAuto, exampleBinding);
    if (!r.ok) throw new Error(r.error);
    expect(r.spec).toMatchObject({ title: "Expense check", run: "fresh", owner: "mia", records: "records/expense-check", policy: ["auto/expense-check/policy.md"] });
    expect(r.spec.at).toMatchObject({ every: "week", days: [1], time: "09:07", zone: "world", tz: "Asia/Shanghai" });
    expect(r.spec.package).toMatchObject({ dir: "auto/expense-check", ducter: false, values: [{ name: "approver", value: "lin" }, { name: "receipts", value: "/receipts" }] });
    // No ducter: map, so no Ducter keeps it.
    expect(r.spec.keeper).toBeUndefined();
    // The fixed lines are not words a round needs; the binding's values are said once under the words.
    expect(r.spec.said).not.toContain("Only the owner named");
    expect(r.spec.said).toContain(`${AUTO_BINDING_HEAD}\n- owner: mia`);
    expect(r.spec.said).toContain("- {approver}: lin");
    expect(autoPackageWords(r.spec.said).startsWith("Each wake, take every receipt in {receipts}")).toBe(true);
  });

  test("a full binding: the ducter map, per-day, added never, inbox-from, people", () => {
    const r = parseAutoPackage(pkg, AUTO, BINDING, { "auto/mem-release/policy.md": "a".repeat(40) });
    if (!r.ok) throw new Error(r.error);
    expect(r.spec).toMatchObject({ run: "perItem", address: "mem-release", aDay: 5, agent: "codex", keeper: "wey-gu", owner: "wey-gu", needs: ["release-approver", "repo"] });
    expect(r.spec.limits).toBe("write the words of release notes\ntag on a Friday");
    expect(r.spec.package).toMatchObject({ people: "people.md", inboxFrom: ["slack #release (C0BQZJ7HU87)"], ducter: true });
    expect(r.spec.said).toContain("- {release-approver}: wey-gu, kai, lin");
    expect(autoBindingPaths(BINDING)).toEqual({ people: "people.md" });
    expect(parseAutoFile(pkg, AUTO, BINDING).ok).toBe(true);
  });

  test("a binding's own policy and when replace the folder's; runs-on in the ducter map names a second Ducter", () => {
    const b = BINDING.replace("per-day: 5\n", "per-day: 5\npolicy: /rules/release.md\n").replace("ducter: {agent: codex}", "ducter:\n  agent: codex\n  runs-on: wey-gu/work");
    const r = parseAutoPackage(pkg, AUTO, b);
    if (!r.ok) throw new Error(r.error);
    expect(r.spec.policy).toEqual(["rules/release.md"]);
    expect(r.spec.keeper).toBe("wey-gu/work");
    const memPolicy = parseAutoPackage(pkg, AUTO, BINDING.replace("per-day: 5\n", "per-day: 5\npolicy: mem:abc123@4\n"));
    expect(memPolicy.ok && memPolicy.spec.policy).toEqual(["mem:abc123@4"]);
  });

  test("refusals name their file and line", () => {
    expect(parseAutoPackage(pkg, AUTO.replace("inbox: mem-release\n", "inbox: mem-release\nowner: wey-gu\n"), BINDING)).toMatchObject({ ok: false, error: expect.stringContaining("owner belongs in binding.md"), line: 5 });
    expect(parseAutoPackage(pkg, AUTO.replace("inbox: mem-release\n", "inbox: mem-release\nrecords: mem:x\n"), BINDING)).toMatchObject({ ok: false, error: expect.stringContaining("records belongs in binding.md") });
    expect(parseAutoPackage(pkg, AUTO.replace("inbox: mem-release\n", "inbox: mem-release\nruns-on: wey-gu\n"), BINDING)).toMatchObject({ ok: false, error: expect.stringContaining("ducter: map") });
    expect(parseAutoPackage(pkg, AUTO.replace("inbox: mem-release\n", "inbox: mem-release\naccounts: [github]\n"), BINDING)).toMatchObject({ ok: false, error: expect.stringContaining("needs") });
    expect(parseAutoPackage(pkg, AUTO, null)).toMatchObject({ ok: false, error: expect.stringContaining("not installed here") });
    expect(parseAutoPackage(pkg, AUTO, BINDING.replace("repo: nowledge-co/mem\n", ""))).toMatchObject({ ok: false, error: expect.stringContaining("binding.md: binding.md gives no value for repo") });
    expect(parseAutoPackage(pkg, AUTO, BINDING.replace("owner: wey-gu\n", ""))).toMatchObject({ ok: false, error: expect.stringContaining("owner is the login") });
    expect(parseAutoPackage(pkg, AUTO, BINDING.replace("repo: nowledge-co/mem\n", "repo: nowledge-co/mem\nrepos: x\n"))).toMatchObject({ ok: false, error: "binding.md line 7: repos isn't one of AUTO.md's needs or a key of binding.md" });
    expect(parseAutoPackage(pkg, AUTO, BINDING.replace("records: mem:e4565ef2-36f9-4548-9be3-407ee1b02699", "records: /auto/mem-release/records"))).toMatchObject({ ok: false, error: expect.stringContaining("records go outside") });
    expect(parseAutoPackage(pkg, AUTO.replace("policy: policy.md", "policy: ../access/policy.md"), BINDING)).toMatchObject({ ok: false, error: expect.stringContaining("policy is a file in this folder") });
    expect(parseAutoPackage(pkg, AUTO, BINDING.replace("per-day: 5", "per-day: 500"))).toMatchObject({ ok: false, error: expect.stringMatching(/^binding\.md line 8: max-per-day/) });
  });

  test("the plan names a value's change as binding.md, the words as instructions, another file as the folder's files", () => {
    const a = parseAutoPackage(pkg, AUTO, BINDING, { "auto/mem-release/tools/ledger.py": "1".repeat(40) });
    const b = parseAutoPackage(pkg, AUTO, BINDING.replace("[wey-gu, kai, lin]", "[wey-gu, kai, lin, mia]"), { "auto/mem-release/tools/ledger.py": "2".repeat(40) });
    if (!a.ok || !b.ok) throw new Error("reads");
    const d = diffKeepSpec(a.spec, b.spec);
    expect(d.fields).toEqual([
      { field: "binding", move: "widens" },
      { field: "files", move: "widens" },
    ]);
    // The new words still carry the value to the round.
    expect(d.change.said).toContain("mia");
    const words = parseAutoPackage(pkg, AUTO.replace("Reply with the plan;", "Reply with the plan in one message;"), BINDING);
    expect(words.ok && diffKeepSpec(a.spec, words.spec).fields.map((f) => f.field)).toEqual(["said"]);
  });

  test("the one-file form still reads exactly as before", () => {
    const one = `---\nauto: 1\ntitle: PR babysitter\nowner: wey-gu\nruns-on: wey-gu\ninbox: pr-babysitter\n---\n\nWatch it.\n`;
    expect(parseKeepSpec(one)).toMatchObject({ ok: true, spec: { owner: "wey-gu", keeper: "wey-gu", address: "pr-babysitter" } });
    expect(parseAutoFile("auto/pr-babysitter.md", one)).toEqual(parseKeepSpec(one));
    // Moving it to a folder with the same records is no change to them.
    const withRecords = parseKeepSpec(one.replace("inbox: pr-babysitter\n", "inbox: mem-release\nrecords: mem:e4565ef2-36f9-4548-9be3-407ee1b02699\n"));
    const folder = parseAutoPackage(pkg, AUTO, BINDING);
    if (!withRecords.ok || !folder.ok) throw new Error("reads");
    expect(diffKeepSpec(withRecords.spec, folder.spec).fields.find((f) => f.field === "records")).toBeUndefined();
  });

  test("a change made in Ducter goes back into the file it lives in, nothing of the team's into AUTO.md", () => {
    const r = parseAutoPackage(pkg, AUTO, BINDING);
    if (!r.ok) throw new Error(r.error);
    const want = { ...r.spec, aDay: 3, agent: "claude-code", where: "hel", until: "GA read back", said: r.spec.said.replace("Reply with the plan;", "Reply with the plan, short;"), limits: "write the words of release notes\nmerge anything" };
    const out = patchAutoPackage(pkg, AUTO, BINDING, want, ["a-day", "agent", "where", "until", "said", "limits"]);
    // AUTO.md: the words (fixed lines kept), until, its own never; never a value from the binding.
    expect(out.auto).toContain("Only the owner named in binding.md can make this do more.");
    expect(out.auto).toContain("Reply with the plan, short;");
    expect(out.auto).toContain("until: GA read back");
    expect(out.auto).toContain("  - merge anything");
    expect(out.auto).not.toContain(AUTO_BINDING_HEAD);
    expect(out.auto).not.toContain("kai");
    expect(out.auto).not.toContain("tag on a Friday");
    // binding.md: per-day, the map opened into lines, the never item the keeper dropped is gone.
    expect(out.binding).toContain("per-day: 3");
    expect(out.binding).toContain("ducter:\n  agent: claude-code\n  computer: hel");
    expect(out.binding).not.toContain("tag on a Friday");
    const back = parseAutoPackage(pkg, out.auto, out.binding);
    if (!back.ok) throw new Error(back.error);
    expect(back.spec).toMatchObject({ aDay: 3, agent: "claude-code", where: "hel", until: "GA read back", limits: "write the words of release notes\nmerge anything" });
    expect(back.spec.said).toBe(want.said);
  });
});

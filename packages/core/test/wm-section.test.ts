// D-PENDING-WMSECTION: Ducter's own section of the person's Working Memory, over a fake nmem (never the
// real one): titles only, opt-in, once in the morning and after a needs-you change (debounced), never
// when nothing changed, written again when Mem's regeneration dropped it, a closing line on off, and
// the switch held off when the installed nmem has no `working-memory patch`.
import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { OnHand, TaskCard } from "@ducter/protocol";
import type { NmemCall } from "../src/bridge-link.ts";
import { FakeClock } from "../src/clock.ts";
import { createWorkingMemory } from "../src/working-memory.ts";
import { closingBody, createWmSection, DEBOUNCE_MS, hasSection, patchSupported, sectionBody, sectionLines, titleOf, WM_HEADING, WRITES_PER_DAY, wmFacts, type WmFacts } from "../src/wm-section.ts";

/** nmem 0.10.131's `working-memory patch --help` (the flags Ducter uses, trimmed). */
const PATCH_HELP = "Update a single WM section without affecting the rest\n\nUsage: nmem working-memory patch [OPTIONS] --heading <HEADING>\n\nOptions:\n      --heading <HEADING>  Section heading to target (e.g. '## Focus Areas')\n      --content <CONTENT>  Replace the section body with this markdown text\n      --append <APPEND_TEXT>\n      --stdin\n";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function fakeNmem(o: { help?: string | null; fail?: boolean } = {}) {
  const calls: string[][] = [];
  const run: NmemCall = async (args) => {
    calls.push(args);
    if (args.includes("--help")) return o.help === null ? { code: 2, out: "", err: "error: unrecognized subcommand 'patch'" } : { code: 0, out: o.help ?? PATCH_HELP, err: "" };
    if (args[0] === "working-memory" && args[1] === "patch") return o.fail ? { code: 1, out: "", err: "offline" } : { code: 0, out: "{}", err: "" };
    return { code: 1, out: "", err: "unexpected" };
  };
  const patches = () => calls.filter((c) => c[1] === "patch" && !c.includes("--help"));
  return { run, calls, patches };
}

const settle = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

function rig(o: { help?: string | null; fail?: boolean; on?: boolean; start?: string; facts?: WmFacts; dir?: string } = {}) {
  const dir = o.dir ?? mkdtempSync(join(tmpdir(), "wm-section-"));
  if (!o.dir) dirs.push(dir);
  const clock = new FakeClock(Date.parse(o.start ?? "2026-12-08T01:00:00Z")); // 09:00 in Shanghai
  const nmem = fakeNmem(o);
  const state = { on: o.on ?? false, mem: true, facts: o.facts ?? ({ name: "Ada", needs: ["Review the migration PR"], running: ["Draft the Q1 plan"], finished: [] } as WmFacts) };
  const wm = createWmSection({
    dataDir: dir,
    run: nmem.run,
    memOn: () => state.mem,
    switchOn: () => state.on,
    facts: () => state.facts,
    space: () => "Work",
    now: () => clock.now(),
    zone: () => "Asia/Shanghai",
    setTimeout: (fn, ms) => clock.setTimeout(fn, ms),
    clearTimeout: (h) => clock.clearTimeout(h),
  });
  return { dir, clock, nmem, state, wm };
}

describe("the section's words", () => {
  test("titles only, at most four a line, no paths; a time line naming who writes it", () => {
    const body = sectionBody({ name: "Ada", needs: ["Review **the** PR\nnow", "Pick a flight"], running: ["A", "B", "C", "D", "E", "F"], finished: ["Fix login in /Users/weyl/dev/ducter/app.ts"] }, "2026-12-08 09:00 (Asia/Shanghai)");
    const lines = body.split("\n");
    expect(lines[0]).toBe("Written by Ducter (the person's AI partner, Ada) at 2026-12-08 09:00 (Asia/Shanghai): the tasks it is carrying, by title only. Ask the person, or Ducter, for more.");
    expect(lines[1]).toBe('- Needs the person (2): "Review the PR now", "Pick a flight"');
    expect(lines[2]).toBe('- In progress (6): "A", "B", "C", "D", and 2 more');
    expect(lines[3]).toBe('- Finished in the last day (1): "Fix login in"');
    expect(lines.length).toBeLessThanOrEqual(8);
    expect(body).not.toContain("/Users/");
  });
  test("nothing on: one plain line; the key moves only when the lines do", () => {
    const empty = sectionLines({ name: "Ada", needs: [], running: [], finished: [] });
    expect(empty.lines).toEqual(["- Nothing in progress and nothing waiting on the person."]);
    const a = sectionLines({ name: "Ada", needs: ["X"], running: ["Y"], finished: [] });
    expect(sectionLines({ name: "Ada", needs: ["X"], running: ["Y"], finished: [] }).key).toBe(a.key);
    expect(sectionLines({ name: "Ada", needs: ["X"], running: ["Z"], finished: [] }).needsKey).toBe(a.needsKey);
    expect(sectionLines({ name: "Ada", needs: ["X"], running: ["Z"], finished: [] }).key).not.toBe(a.key);
  });
  test("a title is one quoted line, clipped", () => {
    expect(titleOf('Say "hi"')).toBe(`"Say 'hi'"`);
    expect(titleOf("x".repeat(200)).length).toBeLessThanOrEqual(82);
    expect(titleOf("   ")).toBe("");
  });
  test("the heading is found as its own line; the help offers --heading and --content", () => {
    expect(hasSection(`# Working Memory -- 2026-12-08\n\n## Focus Areas\n...\n${WM_HEADING}\nWritten by Ducter`)).toBe(true);
    expect(hasSection("## Ducter notes\n## Focus Areas")).toBe(false);
    expect(patchSupported(PATCH_HELP)).toBe(true);
    expect(patchSupported("Usage: nmem working-memory [read|edit]")).toBe(false);
    expect(closingBody("x")).toContain("stopped updating");
  });
});

describe("wmFacts: this partner's tasks from the board's truth", () => {
  const card = (taskId: string, title: string, persona = "default") => ({ taskId, title, persona }) as unknown as TaskCard;
  test("needs, in progress (working and waiting), finished in the last day; another partner's left out", () => {
    const now = Date.parse("2026-12-08T01:00:00Z");
    const o = {
      tasks: [card("t1", "Review the PR"), card("t2", "Draft the plan"), card("t3", "Wait on checks"), card("t4", "Fixed login"), card("t5", "Old one"), card("t6", "Other's task", "p2")],
      truth: {
        needsYou: [{ state: "needs_you", taskId: "t1" }, { state: "needs_you", decisionId: "d1", persona: "default" }, { state: "needs_you", taskId: "t6" }],
        working: [{ state: "working", taskId: "t2" }],
        waiting: [{ state: "waiting", taskId: "t3" }],
        stopped: [],
        done: [{ state: "done", taskId: "t4", since: "2026-12-07T22:00:00Z" }, { state: "done", taskId: "t5", since: "2026-12-05T22:00:00Z" }],
        failed: [],
        asOf: 1,
        at: "",
      },
    } as unknown as Pick<OnHand, "tasks" | "truth" | "keeps">;
    const f = wmFacts(o, { name: "Ada", mine: (p) => !p || p === "default" }, now);
    expect(f.needs).toEqual(["Review the PR", "a question in the conversation with Ducter"]);
    expect(f.running).toEqual(["Draft the plan", "Wait on checks"]);
    expect(f.finished).toEqual(["Fixed login"]);
  });
});

describe("createWmSection over a fake nmem", () => {
  test("off by default: nothing is read or written, whatever happens", async () => {
    const r = rig();
    r.wm.settingsMoved();
    r.wm.poke();
    r.clock.advance(DEBOUNCE_MS * 3);
    await r.wm.tick();
    r.wm.sawWorkingMemory("# Working Memory", "2026-12-08");
    await settle();
    expect(r.nmem.patches()).toEqual([]);
  });

  test("turned on: written at once, only its own heading, in the persona's Space", async () => {
    const r = rig();
    r.wm.settingsMoved(); // Mem answers; switch still off
    await settle();
    r.state.on = true;
    r.wm.settingsMoved();
    await settle();
    const p = r.nmem.patches();
    expect(p.length).toBe(1);
    expect(p[0]!.slice(0, 4)).toEqual(["working-memory", "patch", "--heading", "## Ducter"]);
    expect(p[0]![4]).toBe("--content");
    expect(p[0]![5]).toContain('- Needs the person (1): "Review the migration PR"');
    expect(p[0]!.slice(6)).toEqual(["--space", "Work"]);
    expect(r.nmem.calls.some((c) => c[1] === "edit")).toBe(false);
    expect(r.wm.at()).toBeDefined();
  });

  test("a needs-you change is written once after the debounce; a change elsewhere is not; nothing changed is never written", async () => {
    const r = rig({ on: true });
    r.wm.settingsMoved();
    await settle();
    const first = r.nmem.patches().length; // the resume write (nothing written before)
    expect(first).toBe(1);
    // In progress moves: not a needs-you change, no write.
    r.state.facts = { ...r.state.facts, running: ["Draft the Q1 plan", "Clean the inbox"] };
    r.wm.poke();
    r.clock.advance(DEBOUNCE_MS);
    await settle();
    expect(r.nmem.patches().length).toBe(first);
    // A burst of needs-you changes: one write.
    r.state.facts = { ...r.state.facts, needs: ["Review the migration PR", "Pick a flight"] };
    r.wm.poke();
    r.wm.poke();
    r.wm.poke();
    r.clock.advance(DEBOUNCE_MS - 1);
    await settle();
    expect(r.nmem.patches().length).toBe(first);
    r.clock.advance(1);
    await settle();
    expect(r.nmem.patches().length).toBe(first + 1);
    expect(r.nmem.patches().at(-1)![5]).toContain('"Clean the inbox"');
    // Poked again with nothing changed: no write.
    r.wm.poke();
    r.clock.advance(DEBOUNCE_MS);
    await settle();
    expect(r.nmem.patches().length).toBe(first + 1);
  });

  test("at most WRITES_PER_DAY automatic writes a day", async () => {
    const r = rig({ on: true });
    r.wm.settingsMoved();
    await settle();
    for (let i = 0; i < WRITES_PER_DAY + 3; i++) {
      r.state.facts = { ...r.state.facts, needs: [`Ask ${i}`] };
      r.wm.poke();
      r.clock.advance(DEBOUNCE_MS);
      await settle();
    }
    expect(r.nmem.patches().length).toBe(WRITES_PER_DAY);
  });

  test("the morning: written once at 07:00 when the lines moved overnight, skipped when they didn't", async () => {
    const r = rig({ on: true, start: "2026-12-07T14:00:00Z" }); // 22:00 in Shanghai
    r.wm.settingsMoved();
    await settle();
    expect(r.nmem.patches().length).toBe(1);
    r.state.facts = { ...r.state.facts, running: [], finished: ["Draft the Q1 plan"] };
    r.clock.advance(8 * 3600_000); // 06:00
    await r.wm.tick();
    await settle();
    expect(r.nmem.patches().length).toBe(1);
    r.clock.advance(3600_000); // 07:00
    await r.wm.tick();
    await settle();
    expect(r.nmem.patches().length).toBe(2);
    expect(r.nmem.patches()[1]![5]).toContain('- Finished in the last day (1): "Draft the Q1 plan"');
    await r.wm.tick();
    await settle();
    expect(r.nmem.patches().length).toBe(2);
    // The next morning with nothing changed: no write.
    r.clock.advance(24 * 3600_000);
    await r.wm.tick();
    await settle();
    expect(r.nmem.patches().length).toBe(2);
  });

  test("Mem's regeneration dropped the section: written again once for that date; present: left alone", async () => {
    const r = rig({ on: true });
    r.wm.settingsMoved();
    await settle();
    expect(r.nmem.patches().length).toBe(1);
    r.wm.sawWorkingMemory(`# Working Memory -- 2026-12-08\n## Focus Areas\n${WM_HEADING}\nWritten by Ducter`, "2026-12-08");
    await settle();
    expect(r.nmem.patches().length).toBe(1);
    r.wm.sawWorkingMemory("# Working Memory -- 2026-12-09\n## Focus Areas\n- HawDB", "2026-12-09");
    await settle();
    expect(r.nmem.patches().length).toBe(2);
    r.wm.sawWorkingMemory("# Working Memory -- 2026-12-09\n## Focus Areas\n- HawDB", "2026-12-09");
    await settle();
    expect(r.nmem.patches().length).toBe(2);
  });

  test("turned off: one closing line, then nothing more", async () => {
    const r = rig({ on: true });
    r.wm.settingsMoved();
    await settle();
    r.state.on = false;
    r.wm.settingsMoved();
    await settle();
    const p = r.nmem.patches();
    expect(p.length).toBe(2);
    expect(p[1]![5]).toContain("Ducter stopped updating this section");
    r.state.facts = { ...r.state.facts, needs: ["New"] };
    r.wm.poke();
    r.clock.advance(DEBOUNCE_MS);
    await r.wm.tick();
    await settle();
    expect(r.nmem.patches().length).toBe(2);
    expect(r.wm.at()).toBeUndefined();
  });

  test("an nmem without `working-memory patch`: said as old_nmem, never written", async () => {
    const r = rig({ help: null });
    r.wm.settingsMoved();
    await settle();
    expect(r.wm.cant()).toBe("old_nmem");
    r.state.on = true;
    r.wm.settingsMoved();
    await settle();
    expect(r.nmem.patches()).toEqual([]);
  });

  test("Mem away: nothing kept as written, so the next trigger tries again; a restart reads what was written", async () => {
    const r = rig({ on: true, fail: true });
    r.wm.settingsMoved();
    await settle();
    expect(r.nmem.patches().length).toBe(1);
    expect(r.wm.at()).toBeUndefined();
    const ok = rig({ on: true });
    ok.wm.settingsMoved();
    await settle();
    expect(ok.nmem.patches().length).toBe(1);
    // The same home again (same data folder), nothing changed: no write at start.
    ok.wm.stop();
    const again = rig({ on: true, dir: ok.dir });
    again.wm.settingsMoved();
    await settle();
    expect(again.nmem.patches().length).toBe(0);
    expect(again.wm.at()).toBeDefined();
  });
});

describe("the Working Memory read tells the section what Mem holds", () => {
  test("each read's Markdown and date go to the hook", async () => {
    const seen: [string | undefined, string | undefined][] = [];
    const run: NmemCall = async () => ({ code: 0, out: JSON.stringify({ exists: true, content: "# Working Memory -- 2026-12-08\n## Ducter\nx", parsed: { focus_areas: [{ name: "HawDB" }] }, date: "2026-12-08" }), err: "" });
    const wm = createWorkingMemory({ run, on: () => true, read: (c, d) => seen.push([c, d]), today: () => "2026-12-08" });
    await wm.refresh();
    expect(seen).toEqual([["# Working Memory -- 2026-12-08\n## Ducter\nx", "2026-12-08"]]);
  });
});

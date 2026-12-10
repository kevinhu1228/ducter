// D890 (design/auto-ready.md): 准备好了吗 / Ready check. A fake runner, a fake clock and a
// real Log: what code guards (the read-only open, the time cap, the answer's shape, said once, the
// held round, the fix's Go and the check after it). The model's judging is the fake runner's words.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { KeepBody, KeepSpec, TaskCard } from "@ducter/protocol";
import { parseReadyAnswer, READY_CHECK_MS } from "@ducter/protocol";
import { READY_LATE_MS } from "../src/auto-ready.ts";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import { bothGates, createAutoReadies } from "../src/auto-ready.ts";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { tempDir } from "./helpers.ts";
import { CASES as READY_CASES, MEM_RELEASE_FILE, RECORDS } from "../eval/ready-provided/cases.ts";

let cleanup: (() => void) | undefined;
afterEach(() => (cleanup?.(), (cleanup = undefined)));

const KEEP: KeepBody = {
  keepId: "keep_rel",
  title: "Mem release",
  said: "Build and publish the release on haswell; the Windows build runs over ssh build-win.",
  from: { kind: "routine", routineId: "r1" },
  run: "fresh",
  wakes: [{ kind: "at", words: "daily 09:00" }],
  life: "on",
  createdAt: "2026-12-01T00:00:00Z",
  made: { by: "you", at: "2026-12-01T00:00:00Z" } as KeepBody["made"],
  spec: { repo: "acme/flow", path: "auto/release.md", sha: "blob1", at: "2026-12-01T00:00:00Z" },
};
const SPEC: KeepSpec = { title: "Mem release", run: "fresh", said: KEEP.said, where: "w1", agent: "codex" };

const ANSWER = [
  "I tried each need.",
  "```ready",
  JSON.stringify({
    needs: [
      { computer: "haswell", need: "gh signed in", ok: true },
      { computer: "haswell", need: "pnpm", ok: false, saw: "pnpm: command not found", fix: "me", line: "npm install -g pnpm", where: "haswell" },
      { computer: "build-win", need: "SSH to build-win", ok: false, saw: "asks for a browser sign-in", fix: "you", line: "ssh build-win exit", where: "haswell" },
    ],
    elsewhere: [],
  }),
  "```",
].join("\n");

function world(o: { answer?: string; keep?: Partial<KeepBody>; spec?: KeepSpec } = {}) {
  const t = tempDir();
  cleanup = t.cleanup;
  const clock = new FakeClock(Date.parse("2026-12-07T08:00:00Z"));
  const log: LogStore = openLog({ path: join(t.dir, "log.sqlite"), persona: "p", clock });
  const opened: Array<Record<string, unknown>> = [];
  const interrupted: string[] = [];
  const lines: string[] = [];
  const active = new Set<string>();
  let n = 0;
  const keep = { ...KEEP, ...o.keep };
  const spec = o.spec ?? SPEC;
  const ready = createAutoReadies({
    dataDir: t.dir,
    log,
    keeps: {
      get: (id) => (id === keep.keepId ? keep : undefined),
      all: () => [keep],
      specOf: () => ({ ok: true, spec }),
      fileLine: (_id, f) => void lines.push(String((f as { note?: string }).note ?? "")),
      ofTask: (id) => (id === "round_1" ? { id: keep.keepId, name: keep.title } : undefined),
    },
    runner: () => ({
      openTask: async (input) => {
        opened.push(input as unknown as Record<string, unknown>);
        const taskId = `t${++n}`;
        active.add(taskId);
        return { taskId } as TaskCard;
      },
      interrupt: async (id) => void interrupted.push(id),
    }),
    computers: () => [
      { id: "local", name: "home-mac" },
      { id: "w1", name: "haswell" },
    ],
    taskActive: (id) => active.has(id),
    persona: () => "p",
    lang: () => "en",
    judge: () => async () => ({ text: '{"environment": true}' }),
    clock,
  });
  /** The check task says its words, then reports. */
  const answers = async (taskId: string, text = o.answer ?? ANSWER) => {
    log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "assistant", text } } as never);
    active.delete(taskId);
    log.append({ stream: `task:${taskId}`, origin: "task", kind: "report", body: { taskId, state: "done", summary: "checked", questions: [], evidence: [] } } as never);
    await new Promise((r) => setTimeout(r, 5));
  };
  /** A worker's order (hel, 2026-12-07): the report and the turn's end first, its last words after. */
  const answersLate = async (taskId: string, text = o.answer ?? ANSWER) => {
    log.append({ stream: `task:${taskId}`, origin: "task", kind: "report", body: { taskId, state: "done", summary: "checked", questions: [], evidence: [] } } as never);
    active.delete(taskId);
    log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_state", body: { taskId, state: "done" } } as never);
    await new Promise((r) => setTimeout(r, 5));
    log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "assistant", text } } as never);
    await new Promise((r) => setTimeout(r, 5));
  };
  return { ready, opened, interrupted, lines, log, clock, answers, answersLate, keep };
}

test("a check opens read-only on the Auto's computer with its agent, and reads the answer's shape", async () => {
  const w = world();
  const r = await w.ready.check("keep_rel", "asked");
  expect(r.started).toBe(true);
  expect(w.ready.of("keep_rel")?.state).toBe("checking");
  expect(w.opened[0]).toMatchObject({ readyCheck: true, unattended: true, harness: "codex", place: { kind: "none", device: "w1" }, title: "Is “Mem release” ready" });
  const brief = String(w.opened[0]!.brief);
  expect(brief).toContain("<auto>");
  expect(brief).toContain("Never install, clone, write");
  // The live misses on hel: a tool off a `su` shell's PATH, a folder a round appends into that isn't there.
  expect(brief).toContain("not on that shell's PATH");
  expect(brief).toContain("A missing folder is missing");
  expect(brief).toContain("You run on haswell. Ducter's other computers: home-mac.");
  // A second ask while it runs starts nothing.
  expect((await w.ready.check("keep_rel", "asked")).started).toBe(false);
  await w.answers("t1");
  const now = w.ready.of("keep_rel")!;
  expect(now.state).toBe("missing");
  expect(now.needs.map((x) => [x.need, x.ok, x.fix?.by])).toEqual([
    ["pnpm", false, "me"],
    ["SSH to build-win", false, "you"],
    ["gh signed in", true, undefined],
  ]);
  // The computer's card: both missing needs are reached from haswell (build-win isn't one of Ducter's).
  expect(w.ready.notReadyOn("w1")).toEqual([{ keepId: "keep_rel", title: "Mem release", n: 2 }]);
  expect(w.ready.notReadyOn("local")).toEqual([]);
});

test("an answer without the block is a check that couldn't finish, never a guess", async () => {
  const w = world({ answer: "All good I think." });
  await w.ready.check("keep_rel", "asked");
  await w.answers("t1");
  // Its last words may still come: it waits a little for them, then says it couldn't finish.
  expect(w.ready.of("keep_rel")?.state).toBe("checking");
  w.clock.advance(READY_LATE_MS + 1);
  await new Promise((r) => setTimeout(r, 5));
  expect(w.ready.of("keep_rel")).toMatchObject({ state: "failed", error: "the check didn't say what it found" });
});

test("the time cap stops a check that runs too long", async () => {
  const w = world();
  await w.ready.check("keep_rel", "asked");
  w.clock.advance(READY_CHECK_MS + 1);
  await new Promise((r) => setTimeout(r, 5));
  expect(w.interrupted).toEqual(["t1"]);
  expect(w.ready.of("keep_rel")?.state).toBe("failed");
});

test("a round of an Auto that isn't ready is held, said once per check; ready lets it go", async () => {
  const w = world();
  expect(w.ready.gate("keep_rel")).toBeUndefined();
  await w.ready.check("keep_rel", "file");
  await w.answers("t1");
  const g = w.ready.gate("keep_rel")!;
  expect(await g()).toEqual({ go: false });
  expect(await w.ready.gate("keep_rel")!()).toEqual({ go: false });
  expect(w.lines).toEqual(["“Mem release” skipped this round: its last check found 2 things missing, each listed on its page. Once they're there, check again and it carries on."]);
  // The D854 gate after it is asked only when this one lets the round go.
  let asked = 0;
  const after = async () => (asked++, { go: true as const, input: "x" });
  expect(await bothGates(w.ready.gate("keep_rel"), after)!()).toEqual({ go: false });
  expect(asked).toBe(0);
  await w.ready.check("keep_rel", "asked");
  await w.answers("t2", "```ready\n" + JSON.stringify({ needs: [{ computer: "haswell", need: "pnpm", ok: true }] }) + "\n```");
  expect(w.ready.of("keep_rel")?.state).toBe("ready");
  expect(w.ready.gate("keep_rel")).toBeUndefined();
});

test("the same missing need is told once: a second check that finds it again says nothing new", async () => {
  const w = world();
  const notes = () => w.log.read({ stream: "channel", kinds: ["job_status"], limit: 100 }).map((e) => String((e.body as { text?: string }).text)).filter((x) => x.startsWith("The Ready check of"));
  await w.ready.check("keep_rel", "file");
  await w.answers("t1");
  await w.ready.check("keep_rel", "file");
  await w.answers("t2");
  const said = notes();
  expect(said[0]).toContain("found 2 new things");
  expect(said[1]).toContain("found nothing new to tell. Say nothing");
});

test("Go on I can do it opens a fix task on that computer, then checks again when it ends", async () => {
  const w = world();
  await w.ready.check("keep_rel", "file");
  await w.answers("t1");
  expect((await w.ready.fix("keep_rel", "build-win")).ok).toBe(false);
  expect(await w.ready.fix("keep_rel", "haswell")).toEqual({ ok: true });
  expect(w.opened[1]).toMatchObject({ place: { kind: "none", device: "w1" }, harness: "codex" });
  expect(w.opened[1]!.readyCheck).toBeUndefined();
  expect(String(w.opened[1]!.brief)).toContain("npm install -g pnpm");
  expect(w.ready.of("keep_rel")?.fixing).toEqual(["haswell"]);
  w.log.append({ stream: "task:t2", origin: "task", kind: "report", body: { taskId: "t2", state: "done", summary: "installed pnpm", questions: [], evidence: [] } } as never);
  await new Promise((r) => setTimeout(r, 5));
  expect(w.opened[2]).toMatchObject({ readyCheck: true });
  expect(w.ready.of("keep_rel")?.state).toBe("checking");
});

test("a round that failed on its computer starts a check (the cheap model's reading), at most once in six hours", async () => {
  const w = world();
  w.log.append({ stream: "task:round_1", origin: "task", kind: "report", body: { taskId: "round_1", state: "failed", summary: "pnpm: command not found", questions: [], evidence: [] } } as never);
  await new Promise((r) => setTimeout(r, 5));
  expect(w.opened.length).toBe(1);
  expect(w.ready.of("keep_rel")).toMatchObject({ state: "checking", why: "failed" });
  await w.answers("t1");
  w.log.append({ stream: "task:round_1", origin: "task", kind: "report", body: { taskId: "round_1", state: "failed", summary: "pnpm: command not found", questions: [], evidence: [] } } as never);
  await new Promise((r) => setTimeout(r, 5));
  expect(w.opened.length).toBe(1);
});

test("the sweep checks a bound Auto once per file blob", async () => {
  const w = world();
  await w.ready.sweep();
  expect(w.ready.of("keep_rel")?.why).toBe("made");
  await w.answers("t1");
  await w.ready.sweep();
  expect(w.opened.length).toBe(1);
  w.keep.spec = { ...w.keep.spec!, sha: "blob2" };
  await w.ready.sweep();
  expect(w.opened.length).toBe(2);
  expect(w.ready.of("keep_rel")?.why).toBe("file");
});

test("the answer's shape: cut, capped, a fix nobody named is the person's", () => {
  const a = parseReadyAnswer("```ready\n" + JSON.stringify({ needs: [{ computer: "a", need: "x", ok: false }, { need: "no computer", ok: true }, { computer: "b", need: "y".repeat(500), ok: true }], elsewhere: ["mac", "mac"] }) + "\n```")!;
  expect(a.needs.length).toBe(2);
  expect(a.needs[0]!.fix).toEqual({ by: "you" });
  expect(a.needs[1]!.need.length).toBe(160);
  expect(a.elsewhere).toEqual(["mac"]);
  expect(parseReadyAnswer("no block here")).toBeUndefined();
});

// D926: hel, 2026-12-07. mem-release's check fanned out to haswell and the M3; both
// sent their ```ready block seconds after their report, and only the home's findings were kept.
const HOME_FIRST = ["```ready", JSON.stringify({ needs: [{ computer: "home-mac", need: "signed in to the code host", ok: true }], elsewhere: ["haswell"] }), "```"].join("\n");
const ON_HASWELL = [
  "```ready",
  JSON.stringify({ needs: [{ computer: "haswell", need: "nmem, which tools/ledger/ledger.py calls", ok: false, saw: "nmem: command not found", fix: "me", line: "install Mem's command line in Ducter's tools folder", where: "haswell" }], elsewhere: [] }),
  "```",
].join("\n");

test("a worker's block that comes after its report still counts: haswell's missing nmem reaches the card", async () => {
  const w = world({ spec: { ...SPEC, where: undefined } });
  await w.ready.check("keep_rel", "asked");
  expect(w.opened[0]).toMatchObject({ place: { kind: "none", device: "local" } });
  await w.answersLate("t1", HOME_FIRST);
  // The home's words named haswell: the same check runs there.
  expect(w.opened[1]).toMatchObject({ place: { kind: "none", device: "w1" } });
  await w.answersLate("t2", ON_HASWELL);
  const now = w.ready.of("keep_rel")!;
  expect(now.state).toBe("missing");
  expect(now.needs.filter((n) => !n.ok)).toEqual([{ computer: "haswell", need: "nmem, which tools/ledger/ledger.py calls", ok: false, saw: "nmem: command not found", fix: { by: "me", line: "install Mem's command line in Ducter's tools folder", where: "haswell" } }]);
  expect(w.ready.notReadyOn("w1")).toEqual([{ keepId: "keep_rel", title: "Mem release", n: 1 }]);
});

test("an inbox Auto is checked first on the computer its file names, by name; the brief follows its scripts one step in", async () => {
  // A helper's rules carry no computer or agent; its applied file's do, and its items and its check run there with it (D927).
  const w = world({ keep: { from: { kind: "helper", helperId: "mem-release" }, run: "perItem", wakes: [{ kind: "arrives" }], spec: { ...KEEP.spec!, where: "haswell", agent: "codex" } }, spec: { title: "Mem release", run: "perItem", said: "Add it to the table: `python3 tools/ledger/ledger.py append`.", address: "mem-release" } });
  await w.ready.check("keep_rel", "asked");
  expect(w.opened[0]).toMatchObject({ place: { kind: "none", device: "w1" }, harness: "codex" });
  const brief = String(w.opened[0]!.brief);
  expect(brief).toContain("You run on haswell.");
  expect(brief).toContain("computer: haswell");
  expect(brief).toContain("Follow what its words run one step in");
  expect(brief).toContain("needs nmem there, not only python3");
  expect(brief).toContain("never a user account on a computer");
});

// D935: hel 2026-12-08, mem-release's check listed 13 missing needs, most of them
// things Ducter provides. The brief now says what this runtime gives every round, from the real state;
// the fixture is that check's needs with the author's reading (packages/core/eval/ready-provided runs
// them through a model). Here: every false need has its fact in the brief, and nothing in the brief
// waves away a real one.
test("the check is told what Ducter gives every round: each false need of hel's 13 has its fact, no real one is waved away", async () => {
  const w = world({
    keep: { from: { kind: "helper", helperId: "mem-release" }, run: "perItem", wakes: [{ kind: "arrives" }], said: MEM_RELEASE_FILE, spec: { ...KEEP.spec!, where: "haswell", agent: "codex", neo: { owner: "wey-gu", records: `mem:${RECORDS}` } } },
    spec: { title: "Mem release", run: "perItem", said: MEM_RELEASE_FILE, address: "mem-release" },
  });
  await w.ready.check("keep_rel", "asked");
  const brief = String(w.opened[0]!.brief);
  const provided = brief.slice(brief.indexOf("What Ducter gives every round"), brief.indexOf("How to check:"));
  expect(provided.length).toBeGreaterThan(200);
  for (const c of READY_CASES.filter((x) => x.truth === "false")) expect([c.need, provided.includes(c.ground!)]).toEqual([c.need, true]);
  // The facts are this Auto's: its inbox, its own records folder (listable by this check), the home by name.
  expect(provided).toContain('its inbox "mem-release"');
  expect(provided).toContain(`records folder ${RECORDS}`);
  expect(provided).toContain("through Ducter on home-mac");
  // A real need stays the agent's to find: nothing provided speaks of SSH, an agent's sign-in, or a 403 being fine.
  for (const word of ["ssh", "SSH", "agy", "sign-in", "signed in"]) expect([word, provided.includes(word)]).toEqual([word, false]);
  expect(provided).toContain('Any other call answers 403 "not for tasks"');
  // Writability is never a need; a folder that isn't there still is.
  expect(brief).toContain("whether something can be written can't be tried here and is never a need");
  expect(brief).toContain("A missing folder is missing");
  // D-PENDING-READYTOOLS: the gate a file runs its items through is never waved away; only its pin is.
  expect(provided).toContain("The gate command itself is a need like any tool");
  expect(provided).not.toContain("start each item through a gate command");
  expect(brief).toContain("`command -v <name>` in the shell a round gets there");
});

test("an Auto that takes no work at an inbox, with no records folder, is told neither", async () => {
  const w = world();
  await w.ready.check("keep_rel", "asked");
  const brief = String(w.opened[0]!.brief);
  expect(brief).toContain("What Ducter gives every round");
  expect(brief).not.toContain("Work reaches each round through Ducter");
  expect(brief).toContain("this Auto's file names no records folder");
  expect(w.ready.checkOf("t1")).toBe("keep_rel");
  expect(w.ready.checkOf("round_1")).toBeUndefined();
});

// D942: mem-release's live run, 2026-12-09. Each check found about one new missing thing (a
// download's 403, then agy off PATH, then Docker buildx, then the policy's relative paths, then a
// Windows batch ssh), so the person pressed Check again five times, minutes each. One check now walks
// every step of the file and the documents it links, on every computer they name, past a missing need,
// and lists a need that waits on another with `after`.
test("one check walks everything: every step of the file and its linked documents, on every computer, past a missing need", async () => {
  const w = world();
  await w.ready.check("keep_rel", "asked");
  const brief = String(w.opened[0]!.brief);
  const how = brief.slice(brief.indexOf("How to check:"));
  // Where the file lives, so a relative path in it (release/policy.md) resolves.
  expect(brief).toContain("It is auto/release.md in the repository acme/flow: a path it names (a policy, a runbook, a script) is relative to that file's folder");
  expect(how).toContain("One check finds everything it can");
  expect(how).toContain("never only up to the first thing missing");
  expect(how).toContain("then every document it links or names that a round follows (a policy, an SOP, a runbook");
  expect(how).toContain("each step of each, start to end, is a step a round takes");
  expect(how).toContain("on every computer the file and those documents name");
  expect(how).toContain("A missing one never ends the walk");
  expect(how).toContain("Never leave a need out because an earlier one failed");
  expect(how).toContain('with "after" naming the need it waits on');
  // The walk fits the time cap; a batch ssh to Windows is tried as the step runs it.
  expect(how).toContain(`fits in ${READY_CHECK_MS / 60_000} minutes`);
  expect(how).toContain("on Windows runs in cmd or PowerShell");
  expect(how).toContain("Ducter groups them by computer and by who fixes it");
  // The example block parses, its waiting need included.
  const example = how.slice(how.indexOf("```ready"));
  expect(parseReadyAnswer(example)!.needs.find((n) => n.after)).toMatchObject({ need: "docker on lab-pc", after: "SSH to lab-pc", fix: { by: "me" } });
  // D935's rules stay: what is provided is never a need, and writability never is.
  expect(brief).toContain("What Ducter gives every round");
  expect(brief).toContain("whether something can be written can't be tried here and is never a need");
});

test("a file with no repository says nothing of where it lives", async () => {
  const w = world({ keep: { spec: undefined } });
  await w.ready.check("keep_rel", "asked");
  expect(String(w.opened[0]!.brief)).not.toContain("in the repository");
});

const WALKED = [
  "```ready",
  JSON.stringify({
    needs: [
      { computer: "haswell", need: "Docker buildx", ok: false, saw: "等下载修好后才能试", after: "the rc download", fix: "me", line: "brew install docker-buildx", where: "haswell" },
      { computer: "haswell", need: "the rc download", ok: false, saw: "HTTP 403", fix: "you", line: "gh auth refresh -s read:packages", where: "haswell" },
      { computer: "haswell", need: "agy on PATH", ok: false, saw: "agy: command not found", fix: "me", line: "ln -s /opt/agy/bin/agy ~/.local/bin/agy", where: "haswell" },
      { computer: "build-win", need: "SSH to build-win", ok: false, saw: "timed out", fix: "you", line: "ssh build-win exit", where: "haswell" },
      { computer: "haswell", need: "gh signed in", ok: true },
    ],
    elsewhere: [],
  }),
  "```",
].join("\n");

test("a need that waits on another is kept, after the ones it can wait on, and the partner hears what it waits on", async () => {
  const w = world({ answer: WALKED });
  await w.ready.check("keep_rel", "file");
  await w.answers("t1");
  const now = w.ready.of("keep_rel")!;
  expect(now.state).toBe("missing");
  expect(now.needs.map((n) => [n.computer, n.need, n.after])).toEqual([
    ["haswell", "the rc download", undefined],
    ["haswell", "agy on PATH", undefined],
    ["build-win", "SSH to build-win", undefined],
    ["haswell", "Docker buildx", "the rc download"],
    ["haswell", "gh signed in", undefined],
  ]);
  // All four missing needs in one check, said to the partner once, the waiting one with what it waits on.
  const note = w.log.read({ stream: "channel", kinds: ["job_status"], limit: 100 }).map((e) => String((e.body as { text?: string }).text)).find((x) => x.startsWith("The Ready check of"))!;
  expect(note).toContain("found 4 new things");
  expect(note).toContain("Docker buildx on haswell (Ducter can do it, after the rc download)");
  // Ducter's fix on haswell carries both of its needs; the waiting one says what it waits on.
  expect(await w.ready.fix("keep_rel", "haswell")).toEqual({ ok: true });
  const fix = String(w.opened[1]!.brief);
  expect(fix).toContain("agy on PATH");
  expect(fix).toContain('Docker buildx (it saw: 等下载修好后才能试); the fix it proposed: brew install docker-buildx; it waits on "the rc download"');
});

test("after is cut, and dropped when it names the need itself or is on a need that is there", () => {
  const a = parseReadyAnswer(
    "```ready\n" +
      JSON.stringify({ needs: [{ computer: "a", need: "x", ok: false, after: "y".repeat(400) }, { computer: "a", need: "z", ok: false, after: "Z" }, { computer: "a", need: "w", ok: true, after: "x" }] }) +
      "\n```",
  )!;
  expect(a.needs[0]!.after!.length).toBe(160);
  expect(a.needs[1]!.after).toBeUndefined();
  expect(a.needs[2]!.after).toBeUndefined();
});

// D-PENDING-READYTOOLS (hel 2026-12-10, task ig2cumi2): mem-release's file starts each item through
// `neo-corp-gate run auto/mem-release.md -- <agent>`; its check said nothing new, then the run stopped
// on `neo-corp-gate not found` on the Mac. The model names the commands; code guards where the check
// runs (the round's computer) and that a command it found missing holds the round.
test("a gate command missing from the round's PATH is a not-ready line, and the round is held", async () => {
  const GATE = [
    "```ready",
    JSON.stringify({
      needs: [
        { computer: "haswell", need: "gh signed in", ok: true },
        { computer: "haswell", need: "neo-corp-gate on the round's PATH", ok: false, saw: "zsh -lc: command -v neo-corp-gate: not found; it is in ~/dev/neo-corp/bin", fix: "you", line: "ln -s ~/dev/neo-corp/bin/neo-corp-gate ~/.local/bin/neo-corp-gate", where: "haswell" },
      ],
      elsewhere: [],
    }),
    "```",
  ].join("\n");
  const w = world({ answer: GATE, keep: { said: MEM_RELEASE_FILE, spec: { ...KEEP.spec!, where: "haswell", agent: "codex" } } });
  await w.ready.check("keep_rel", "applied");
  // Where a round runs: the file's computer, never the home.
  expect(w.opened[0]).toMatchObject({ place: { kind: "none", device: "w1" } });
  expect(String(w.opened[0]!.brief)).toContain("The gate command itself is a need like any tool");
  await w.answers("t1");
  const now = w.ready.of("keep_rel")!;
  expect(now.state).toBe("missing");
  expect(now.needs.find((n) => !n.ok)).toMatchObject({ computer: "haswell", fix: { by: "you", line: "ln -s ~/dev/neo-corp/bin/neo-corp-gate ~/.local/bin/neo-corp-gate" } });
  expect(await w.ready.gate("keep_rel")!()).toEqual({ go: false });
  // The partner hears it once, as new; never "nothing new to tell".
  const notes = w.log.read({ stream: "channel", kinds: ["job_status"], limit: 50 }).map((e) => String((e.body as { text?: string }).text ?? ""));
  expect(notes.some((t) => t.includes("neo-corp-gate on the round's PATH on haswell (only the user)"))).toBe(true);
  expect(notes.some((t) => t.includes("found nothing new to tell"))).toBe(false);
});

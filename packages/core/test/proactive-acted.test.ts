// D-PENDING (research/271 §4.2): what changed since I acted. Ducter told the organiser "Saturday
// 3pm" and put Saturday on the calendar; the venue moves it to Sunday. All on fakes: Done for you's
// items are fixtures, the cheapest model is recorded (never called), the clock is the rig's.
import { afterEach, expect, test } from "bun:test";
import { actedCandidates, actedChanged, actedFacts, actedStager, doneForYou, freshActed, type ActedAsk, type ActedExtract, type ActedItem, type ActedStep, type RawActedRecord } from "../src/proactive/acted.ts";
import { openLedger, type Fact } from "../src/proactive/ledger.ts";
import { detect } from "../src/proactive/detect.ts";
import { MORNING, ZONE } from "./fixtures/inbox.ts";
import { tempDir } from "./helpers.ts";
import { rig, type Rig } from "./proactive-rig.ts";

const DAY = 86_400_000;
const dirs: { cleanup: () => void }[] = [];
const rigs: Rig[] = [];
afterEach(() => {
  rigs.splice(0).forEach((r) => r.stop());
  dirs.splice(0).forEach((d) => d.cleanup());
});
const ledgerIn = () => {
  const t = tempDir();
  dirs.push(t);
  return { ledger: openLedger(t.dir), dir: t.dir };
};
const ctx = { lang: "zh" as const, today: "2026-11-10", zone: ZONE };
const iso = (ms: number) => new Date(ms).toISOString();

// Tuesday 11-10 07:00 in Shanghai. Sunday (two days ago): Ducter sent the organiser "Saturday 3pm"
// and put the meetup on the calendar for Saturday 11-14.
const SENT_AT = iso(MORNING - 2 * DAY);
const MAIL: ActedItem = {
  id: "e10",
  kind: "mail",
  at: SENT_AT,
  to: "lin@agibar.example",
  line: "周六下午三点可以",
  ref: { connectionId: "conn_oo", service: "gmail", thread: "th_meetup" },
  text: "Subject: Re: AGI Bar meetup\n周六下午三点可以，到时见。",
  send: { connectionId: "conn_oo", action: "gmail.send_message", textField: "body", input: { to: "lin@agibar.example", subject: "Re: AGI Bar meetup", body: "周六下午三点可以，到时见。", threadId: "th_meetup" } },
};
const CAL: ActedItem = {
  id: "e11",
  kind: "calendar",
  at: SENT_AT,
  line: "AGI Bar meetup",
  ref: { connectionId: "conn_cal", service: "googlecalendar" },
  cal: { change: "create", title: "AGI Bar meetup", start: "2026-11-14T15:00:00+08:00", end: "2026-11-14T17:00:00+08:00", where: "AGI Bar" },
};
/** The recorded extraction: what the sent mail asserted. */
const extract: ActedExtract = async (items) => ({ facts: items.filter((i) => i.id === "e10").map((i) => ({ item: i.id, name: "AGI Bar meetup", day: "2026-11-14", time: "15:00", place: "AGI Bar" })), tokens: 420 });
/** The venue's later mail, as triage would have noted it. */
const venue = (day: string, at = iso(MORNING - 12 * 3_600_000)) => ({ ref: { connectionId: "conn_oo", service: "gmail", id: `m_venue_${day}`, thread: "th_venue" }, label: "AGI Bar meetup: new date", sender: "AGI Bar", at, type: "plan" as const, name: "AGI Bar meetup", day, time: "15:00", place: "AGI Bar", src: "mail" as const });

/** A recorded check: the records it returns, built from the ids it was shown. */
const recorded = (make: (shown: { acted: Fact[]; newer: Fact[] }[]) => RawActedRecord[], tokens = 900) => {
  const calls: number[] = [];
  const ask: ActedAsk = async (groups) => {
    calls.push(groups.length);
    return { records: make(groups.map((g) => ({ acted: g.acted, newer: g.newer }))), tokens };
  };
  return { ask, calls };
};
const moved = recorded((gs) =>
  gs.flatMap((g) =>
    g.acted.map((a) =>
      a.ref.id === "e11"
        ? { acted: a.id, by: g.newer.map((f) => f.id), why: "聚会改到周日（11/15）下午三点了，日历上还是周六。", next: "move_event" }
        : { acted: a.id, by: g.newer.map((f) => f.id), why: "你跟 Lin 说的是周六，现在改到周日了。", next: "correct", draft: "更正一下：聚会改到周日（11/15）下午三点，到时见。" },
    ),
  ),
);

async function seeded(o: { now?: number; day?: string } = {}) {
  const { ledger } = ledgerIn();
  const now = o.now ?? MORNING;
  await actedFacts({ ledger, items: [MAIL, CAL], extract, ctx, now });
  ledger.add([venue(o.day ?? "2026-11-15")]);
  return { ledger, now };
}

test("an action's facts: a calendar change from its own fields, a sent mail read once by the model", async () => {
  const { ledger } = ledgerIn();
  let reads = 0;
  const counted: ActedExtract = async (items, c) => {
    reads++;
    return extract(items, c);
  };
  const r = await actedFacts({ ledger, items: [MAIL, CAL], extract: counted, ctx, now: MORNING });
  expect(r.tokens).toBe(420);
  const acted = ledger.all().filter((f) => f.source === "acted");
  expect(acted.map((f) => (f.type === "plan" ? [f.ref.id, f.day, f.time, f.src] : []))).toEqual([
    ["e11", "2026-11-14", "15:00", "calendar"],
    ["e10", "2026-11-14", "15:00", "mail"],
  ]);
  // Never a body: the ledger keeps the typed fields only.
  expect(JSON.stringify(ledger.all())).not.toContain("到时见");
  // Read once: the next pass reads nothing again, and a reopened ledger remembers (findings.json).
  await actedFacts({ ledger, items: [MAIL, CAL], extract: counted, ctx, now: MORNING + 3_600_000 });
  expect(reads).toBe(1);
  ledger.reload();
  expect(ledger.actedMark("e10")?.facts.length).toBe(1);
  // The detectors never join Ducter's own word as a source's (its Saturday beside the venue's Sunday is not a mismatch).
  ledger.add([venue("2026-11-15")]);
  expect(detect(ledger, { now: MORNING, zone: ZONE }).filter((c) => c.facts.some((id) => acted.some((a) => a.id === id)))).toEqual([]);
});

test("the meetup moved: one 我替你做的有变 offer naming Sunday, with a move step and a correction step", async () => {
  const { ledger, now } = await seeded();
  const st = freshActed("2026-11-10");
  const r = await actedChanged({ facts: ledger.all(), items: [MAIL, CAL], ctx, now, st, ask: moved.ask });
  expect(r.records.map((x) => x.next).sort()).toEqual(["correct", "move_event"]);
  const cs = actedCandidates(r.records, now, ZONE);
  expect(cs).toHaveLength(1);
  const c = cs[0]!;
  expect(c.kind).toBe("acted_changed");
  expect(c.urgent).toBe(false); // Saturday is four days away: an offer
  expect(c.words.zh).toContain("周日");
  expect(c.words.zh).not.toMatch(/读|看了|邮件里/); // never what it read
  expect(c.step?.goLabel).toEqual({ zh: "改日历，补一封更正", en: "Move it and send a correction" });
  expect(c.acted.steps.map((s) => s.next).sort()).toEqual(["correct", "move_event"]);
  expect(c.acted.steps.find((s) => s.next === "move_event")?.to).toEqual({ day: "2026-11-15", time: "15:00", place: "AGI Bar" });
  expect(c.acted.steps.find((s) => s.next === "correct")?.draft).toContain("周日");
  expect(r.tokens).toBe(900);
  expect(st.runs).toBe(1);
});

test("a later mail that only repeats the same date: the model says nothing, and the same group is never asked again", async () => {
  const { ledger, now } = await seeded({ day: "2026-11-14" });
  const quiet = recorded(() => []);
  const st = freshActed("2026-11-10");
  const r = await actedChanged({ facts: ledger.all(), items: [MAIL, CAL], ctx, now, st, ask: quiet.ask });
  expect(r.records).toEqual([]);
  const again = await actedChanged({ facts: ledger.all(), items: [MAIL, CAL], ctx, now: now + 3_600_000, st, ask: quiet.ask });
  expect(again.skipped).toBe("nothing_new");
  expect(quiet.calls).toEqual([1]);
});

test("a record citing an id it wasn't shown is dropped", async () => {
  const { ledger, now } = await seeded();
  const made = recorded((gs) => [{ acted: gs[0]!.acted[0]!.id, by: ["f_madeup"], why: "改到周日了。", next: "tell" }, { acted: "f_other", by: gs[0]!.newer.map((f) => f.id), why: "改到周日了。", next: "tell" }]);
  const r = await actedChanged({ facts: ledger.all(), items: [MAIL, CAL], ctx, now, st: freshActed("2026-11-10"), ask: made.ask });
  expect(r.records).toEqual([]);
  expect(r.dropped.unknown_fact).toBe(2);
});

test("the same action is never found twice", async () => {
  const { ledger, now } = await seeded();
  const st = freshActed("2026-11-10");
  const first = await actedChanged({ facts: ledger.all(), items: [MAIL, CAL], ctx, now, st, ask: moved.ask });
  expect(first.records).toHaveLength(2);
  // A second word from the venue later the same day: the actions already found are not asked about again.
  ledger.add([venue("2026-11-15", iso(now + 3_600_000))]);
  const calls = moved.calls.length;
  const second = await actedChanged({ facts: ledger.all(), items: [MAIL, CAL], ctx, now: now + 2 * 3_600_000, st, ask: moved.ask });
  expect(second.records).toEqual([]);
  expect(moved.calls.length).toBe(calls);
  // And a model that names one again anyway is held by code: one finding per action.
  const st2 = { ...freshActed("2026-11-10"), seen: { e10: now, e11: now } };
  const third = await actedChanged({ facts: ledger.all(), items: [MAIL, CAL], ctx, now, st: st2, ask: moved.ask });
  expect(third.skipped).toBe("nothing_new");
});

test("a send the person made themselves (not in Done for you) is never watched", async () => {
  const { ledger } = ledgerIn();
  // Their own sent mail, read from their mailbox like any other: no acted fact, nothing to check.
  ledger.add([{ ...venue("2026-11-14"), ref: { connectionId: "conn_oo", service: "gmail", id: "m_own", thread: "th_meetup" }, sender: "Wey", at: SENT_AT }, venue("2026-11-15")]);
  const check = recorded(() => [{ acted: "f_x", by: [], why: "改了。", next: "tell" }]);
  const r = await actedChanged({ facts: ledger.all(), items: [], ctx, now: MORNING, st: freshActed("2026-11-10"), ask: check.ask });
  expect(r.records).toEqual([]);
  expect(check.calls).toEqual([]);
  // An acted fact whose item left Done for you (the Log no longer holds it) is not watched either.
  await actedFacts({ ledger, items: [CAL], ctx, now: MORNING });
  const gone = await actedChanged({ facts: ledger.all(), items: [], ctx, now: MORNING, st: freshActed("2026-11-10"), ask: check.ask });
  expect(gone.records).toEqual([]);
  expect(check.calls).toEqual([]);
});

test("the event tomorrow is urgent; next week it is an offer", async () => {
  const friday = MORNING + 3 * DAY; // Friday 11-13: Saturday is tomorrow
  const a = await seeded({ now: friday });
  const ra = await actedChanged({ facts: a.ledger.all(), items: [MAIL, CAL], ctx: { ...ctx, today: "2026-11-13" }, now: friday, st: freshActed("2026-11-13"), ask: moved.ask });
  expect(actedCandidates(ra.records, friday, ZONE)[0]?.urgent).toBe(true);
  const b = await seeded({ day: "2026-11-22" });
  const lastWeek = MORNING - 6 * DAY;
  const items = [{ ...MAIL, at: iso(lastWeek) }, { ...CAL, at: iso(lastWeek), cal: { ...CAL.cal!, start: "2026-11-21T15:00:00+08:00", end: "2026-11-21T17:00:00+08:00" } }];
  const { ledger } = ledgerIn();
  await actedFacts({ ledger, items, extract: async () => ({ facts: [{ item: "e10", name: "AGI Bar meetup", day: "2026-11-21", time: "15:00" }], tokens: 0 }), ctx, now: MORNING });
  ledger.add([venue("2026-11-22")]);
  const rb = await actedChanged({ facts: ledger.all(), items, ctx, now: MORNING, st: freshActed("2026-11-10"), ask: moved.ask });
  expect(rb.records.length).toBe(2);
  expect(actedCandidates(rb.records, MORNING, ZONE)[0]?.urgent).toBe(false);
  void b;
});

test("in the engine: found on a pass, said as an offer in the morning note, its Go stages the move and the correction as cards", async () => {
  const went: ActedStep[][] = [];
  const r = rig({ mode: "useful", acted: { items: () => [MAIL, CAL], extract, ask: moved.ask, go: async (steps) => void went.push(steps) } });
  rigs.push(r);
  r.p.ledger.add([venue("2026-11-15")]);
  expect(await r.p.actedNow()).toBe(1);
  // Done for you's facts and the check count against the day's caps (two runs: the read and the check).
  await r.advance(3_600_000 + 2 * 60_000); // the morning note (08:00)
  const n = r.notes().map((e) => e.body).find((b) => b.rung === "morning" && !b.quiet)!;
  const f = n.finds.find((x) => x.kind === "acted_changed")!;
  expect(f).toBeDefined();
  expect(f.offer).toBe(true);
  expect(f.text).toContain("周日");
  expect(f.goLabel).toBe("改日历，补一封更正");
  // "Anything for me?" lists it too.
  expect(r.p.noticed().items.some((i) => i.kind === "acted_changed")).toBe(true);
  r.decisions.decide(f.decisionId!, "go");
  await r.settle();
  expect(went).toHaveLength(1);
  expect(went[0]!.map((s) => s.next).sort()).toEqual(["correct", "move_event"]);
  expect(r.opened).toHaveLength(0); // never a task
  // Never found twice: another pass finds nothing new.
  expect(await r.p.actedNow()).toBe(0);
});

test("Done for you as the check reads it, and the stager's cards", async () => {
  const { openLog } = await import("../src/log.ts");
  const { FakeClock } = await import("../src/clock.ts");
  const t = tempDir();
  dirs.push(t);
  const clock = new FakeClock(MORNING);
  const log = openLog({ path: `${t.dir}/ducter.db`, persona: "default", clock });
  const cal = { kind: "create" as const, title: "AGI Bar meetup", calendar: "", start: "2026-11-14T15:00:00+08:00", end: "2026-11-14T17:00:00+08:00", notify: [], where: "AGI Bar" };
  log.append({ stream: "channel", origin: "partner", kind: "decision", body: { decisionId: "d_cal", question: "q", goLabel: "g", defaultOption: "hold", reversible: false, cal } });
  const ev1 = log.append({ stream: "channel", origin: "system", kind: "connection_call", body: { callId: "c1", connectionId: "conn_oo", connection: "Gmail", action: "gmail.send_message", op: "write", state: "done", input: MAIL.send!.input, summary: "sent" } });
  const ev2 = log.append({ stream: "channel", origin: "system", kind: "connection_call", body: { callId: "c2", connectionId: "conn_cal", connection: "Google Calendar", action: "googlecalendar.create_event", op: "write", state: "done", decisionId: "d_cal", input: { calendarId: "primary", event: {} } } });
  const did = { query: () => ({ items: [
    { id: `e${ev1.seq}`, kind: "sent" as const, sub: "mail" as const, at: ev1.ts, to: "lin@agibar.example", who: { by: "you" as const } },
    { id: `e${ev2.seq}`, kind: "changed" as const, sub: "calendar" as const, cal: "create" as const, at: ev2.ts, line: "AGI Bar meetup", who: { by: "you" as const } },
    { id: "e999", kind: "sent" as const, sub: "agent" as const, at: ev2.ts, who: { by: "you" as const } },
  ] }) };
  const items = doneForYou(did, log)(MORNING - 30 * DAY);
  expect(items.map((i) => [i.kind, i.ref.connectionId])).toEqual([["mail", "conn_oo"], ["calendar", "conn_cal"]]);
  expect(items[0]!.text).toContain("周六下午三点");
  expect(items[0]!.ref.thread).toBe("th_meetup");
  expect(items[1]!.cal).toMatchObject({ change: "create", title: "AGI Bar meetup", start: cal.start, where: "AGI Bar" });

  const proposed: unknown[] = [];
  const stagedWrites: unknown[] = [];
  const go = actedStager({
    calendar: {
      events: async () => ({ events: [{ ref: "c_abc", title: "AGI Bar meetup", start: cal.start, end: cal.end, calendar: "" }] }),
      propose: async (p, decisionId) => (proposed.push({ p, decisionId }), { ok: true, cal: { ...cal, kind: "move" }, write: { connection: "Google Calendar", action: "googlecalendar.patch_event" }, goLabel: { zh: "改到周日", en: "Move it" }, question: { zh: "改到周日？", en: "Move it?" } }),
    },
    connections: { stage: (connection, action, input, decisionId) => (stagedWrites.push({ connection, action, input, decisionId }), { ok: true, write: { connection: "Gmail", action } }) },
    log,
    newId: (() => {
      let i = 0;
      return () => `d_t${++i}`;
    })(),
  });
  await go([{ next: "move_event", item: { ...items[1]!, cal: { ...items[1]!.cal! } }, to: { day: "2026-11-15", time: "15:00" } }, { next: "correct", item: items[0]!, draft: "更正：改到周日下午三点。" }], { findId: "find_x", lang: "zh" });
  expect(proposed).toEqual([{ p: { change: "move", ref: "c_abc", start: "2026-11-15T15:00" }, decisionId: "d_t1" }]);
  expect(stagedWrites).toEqual([{ connection: "conn_oo", action: "gmail.send_message", input: { ...MAIL.send!.input, body: "更正：改到周日下午三点。" }, decisionId: "d_t2" }]);
  const cards = log.read({ kinds: ["decision"] }).map((e) => e.body as { decisionId: string; defaultOption: string; question: string });
  expect(cards.filter((c) => c.decisionId.startsWith("d_t")).map((c) => [c.decisionId, c.defaultOption])).toEqual([["d_t1", "hold"], ["d_t2", "hold"]]);
  expect(cards.find((c) => c.decisionId === "d_t2")?.question).toContain("更正：改到周日下午三点。");
  log.close();
});

test("an all-day event Ducter made: the move is said plainly (move it in your calendar), never a failed card", async () => {
  const { openLog } = await import("../src/log.ts");
  const { FakeClock } = await import("../src/clock.ts");
  const t = tempDir();
  dirs.push(t);
  const log = openLog({ path: `${t.dir}/ducter.db`, persona: "default", clock: new FakeClock(MORNING) });
  const proposed: unknown[] = [];
  const go = actedStager({
    calendar: { events: async () => ({ events: [] }), propose: async (p) => (proposed.push(p), { ok: false, error: "not called" }) },
    connections: { stage: () => ({ ok: false, error: "not called" }) },
    log,
    newId: () => "d_allday",
  });
  const item: ActedItem = { ...CAL, cal: { change: "create", title: "家庭聚餐", start: "2026-11-14", end: "2026-11-15", allDay: true } };
  await go([{ next: "move_event", item, to: { day: "2026-11-15" } }], { findId: "find_y", lang: "zh" });
  await go([{ next: "move_event", item, to: { day: "2026-11-15" } }], { findId: "find_y", lang: "en" });
  expect(proposed).toEqual([]);
  expect(log.read({ kinds: ["decision"] })).toEqual([]);
  const said = log.read({ kinds: ["ai_msg"] }).map((e) => (e.body as { text: string }).text);
  expect(said).toEqual(["全天的事，挪日子要你在日历里改：「家庭聚餐」现在是 2026-11-15。", "An all-day event: move it in your calendar. “家庭聚餐” is now on 2026-11-15."]);
  log.close();
});

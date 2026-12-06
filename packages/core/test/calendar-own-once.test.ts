// D834 (research/271 §4.3): one event per fact. An event Ducter made is marked `yours` on the
// agenda; a create for the same thing on the same day is refused with its ref and the move to
// make instead; `again: true` is the only way to a second, separate event. Another person's event
// with the same title is not Ducter's and is never refused.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { fakeOoCalendar, type FakeOoEvent } from "./fake-oo-calendar.ts";

let core: Core | undefined;
let dir = "";
afterEach(async () => {
  await core?.stop();
  core = undefined;
  rmSync(dir, { recursive: true, force: true });
});

const DAY = 86_400_000;
const title = "Rust × AI Meetup";

async function boot(events: FakeOoEvent[]) {
  dir = mkdtempSync(join(tmpdir(), "ducter-cal-own-"));
  const day = new Date(Date.now() + 8 * DAY).toISOString().slice(0, 10);
  const oo = fakeOoCalendar({ day, events });
  core = startCore({ dataDir: dir, port: 0, push: false, ooSource: oo.source });
  core.setPartner({ onTrigger() {} });
  expect((await core.connections.addFromOo()).ok).toBe(true);
  return { oo, day, c: core };
}

/** The log line a real calendar create left: Done for you's item is read from it. */
function seedMade(c: Core, ev: FakeOoEvent) {
  c.log.append({
    stream: "channel",
    origin: "partner",
    kind: "connection_call",
    body: {
      callId: `seed_${ev.id}`,
      connectionId: c.connections.view()[0]!.id,
      connection: "Google Calendar",
      action: "googlecalendar.create_event",
      op: "write",
      state: "done",
      input: { event: { summary: ev.title, start: ev.allDay ? { date: ev.start } : { dateTime: ev.start } } },
      summary: ev.title,
    },
  });
}

async function go(decisionId: string, cal: Bodies["decision"]["cal"], write: { connection: string; action: string }) {
  const c = core!;
  c.log.append({ stream: "channel", origin: "partner", kind: "decision", body: { decisionId, question: "Add?", goLabel: "Add", defaultOption: "hold", reversible: false, cal, write } });
  c.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option: "go", by: "user", write } });
  for (let i = 0; i < 80 && !c.log.read({ stream: "channel", kinds: ["connection_call"], limit: 100 }).some((e) => { const b = e.body as Bodies["connection_call"]; return b.decisionId === decisionId && b.state === "done"; }); i++) await Bun.sleep(10);
}

test("Ducter's own all-day event is yours; a create for the same thing is refused with its ref and the move; the move leaves one event", async () => {
  const events: FakeOoEvent[] = [{ id: "e-rust", title, start: "2026-12-12", allDay: true, where: "Kong Office" }];
  const { oo, day, c } = await boot(events);
  events[0]!.start = day; // the fixture's day, so the event and the create share it
  seedMade(c, events[0]!);

  const g = await c.calendar.glance(day, day);
  const mine = g.days[0]!.events.find((e) => e.title === title)!;
  expect(mine.yours).toBe(true);
  expect(oo.runs.some((r) => r.action === "create_event")).toBe(false);

  // The partner judges it the same thing by its ref, even when the title it writes differs.
  const same = await c.calendar.propose({ change: "create", title: "Rust meetup, confirmed", start: `${day}T15:00`, minutes: 60, same: mine.ref }, "d_same");
  expect(same.ok).toBe(false);
  if (!same.ok) {
    expect(same.error).toContain(mine.ref);
    expect(same.error).toContain("change=move");
  }

  // The fact check: the same normalised title on the same day.
  const dup = await c.calendar.propose({ change: "create", title, start: `${day}T15:00`, minutes: 60 }, "d_dup");
  expect(dup.ok).toBe(false);
  if (!dup.ok) {
    expect(dup.error).toContain(mine.ref);
    expect(dup.error).toContain("change=move");
  }
  expect(oo.runs.some((r) => r.action === "create_event")).toBe(false);

  // The move it said to make: one event, now at 15:00 (in the fake's own zone).
  const mv = await c.calendar.propose({ change: "move", ref: mine.ref, start: `${day}T15:00` }, "d_move");
  expect(mv.ok).toBe(true);
  if (!mv.ok) return;
  // An all-day event given its hour: the card and the event are timed, the usual length, never the whole day.
  expect(mv.cal.allDay).toBeUndefined();
  expect(Date.parse(mv.cal.end) - Date.parse(mv.cal.start)).toBe(30 * 60_000);
  await go("d_move", mv.cal, mv.write);
  expect(events.filter((e) => e.title === title)).toHaveLength(1);
  expect(events.find((e) => e.title === title)!.start).toContain("T15:00");
  expect(events.find((e) => e.title === title)!.allDay).toBeUndefined();
  expect(oo.runs.some((r) => r.action === "create_event")).toBe(false);

  // Only `again: true` makes a second, separate event.
  const second = await c.calendar.propose({ change: "create", title, start: `${day}T16:00`, minutes: 30, again: true }, "d_again");
  expect(second.ok).toBe(true);
  if (!second.ok) return;
  await go("d_again", second.cal, second.write);
  expect(events.filter((e) => e.title === title)).toHaveLength(2);
});

test("another person's event with the same title is not refused: it is not one Ducter made", async () => {
  const day = new Date(Date.now() + 8 * DAY).toISOString().slice(0, 10);
  const events: FakeOoEvent[] = [{ id: "e-board", title: "Board offsite", start: `${day}T10:00`, with: ["ana@example.com"] }];
  const { c } = await boot(events);
  // No Done for you calendar create: the event is someone else's.
  const r = await c.calendar.propose({ change: "create", title: "Board offsite", start: `${day}T15:00`, minutes: 60 }, "d_other");
  expect(r.ok).toBe(true);
});

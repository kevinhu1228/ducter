// D222: an in-process oo (OoSource with its own OoCli) holding Gmail and two Google Calendar
// accounts, answering from the two-account fixture (fake-calendar.ts) moved to a chosen day.
// For the partner eval, the tool-budget test and the fingerprint: never the user's real oo.
import type { OoSource } from "../src/connections.ts";
import type { OoCli } from "../src/oo-link.ts";
import { twoAccounts, HOME, WORK, type CalFixture } from "./fake-calendar.ts";

const FIXTURE_DAY = "2026-11-18";
const DAY = 86_400_000;

/** The fixture with every date moved so that its Wednesday is `day` (YYYY-MM-DD). */
export function fixtureOn(day: string): CalFixture {
  const delta = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${FIXTURE_DAY}T00:00:00Z`)) / DAY);
  const json = JSON.stringify(twoAccounts()).replace(/\b(20\d\d-\d\d-\d\d)(?=[T"])/g, (d) => new Date(Date.parse(`${d}T00:00:00Z`) + delta * DAY).toISOString().slice(0, 10));
  return JSON.parse(json) as CalFixture;
}

const ACTIONS = ["list_calendars", "list_events", "get_event", "create_event", "patch_event", "delete_event", "free_busy_query"];

/** One event the caller serves instead of the fixture's: the personal-agent pack's own calendar. */
export interface FakeOoEvent {
  id: string;
  title: string;
  /** YYYY-MM-DD for an all-day event, else an ISO date-time. */
  start: string;
  end?: string;
  allDay?: true;
  where?: string;
  /** Email addresses, as an invitation's guests. */
  with?: string[];
  byDucter?: true;
}


const nextDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + DAY).toISOString().slice(0, 10);

/**
 * `listFails`: list_calendars fails as OOMOL Hosted refused the calendar tool's reads on hel
 * (2026-11-12, a Gmail app id for a calendar action), so the calendar tool can't read; other
 * actions still answer, as the generic connection tools did there.
 *
 * `events`: research 271 (gap-0): serve these on the person's main calendar instead of the
 * fixture's, and keep them live: create_event, patch_event and delete_event change this very
 * array, so the caller grades the calendar the Go left behind.
 */
export function fakeOoCalendar(o: { day: string; calendar?: boolean; listFails?: boolean; events?: FakeOoEvent[] }) {
  const fx = fixtureOn(o.day);
  const runs: { service: string; action: string; input: Record<string, unknown>; connection?: string }[] = [];
  const conn = (label: string) => label.replace(/[@.]/g, "-");
  const life = o.events;
  // Without `events`, what a Go creates on the main calendar is kept beside the fixture's, so a
  // later read sees the event Ducter made (D834: the next create for it is refused as a move).
  const kept: FakeOoEvent[] = [];
  const rawOf = (e: FakeOoEvent): Record<string, unknown> => ({
    id: e.id,
    iCalUID: `${e.id}@google.com`,
    status: "confirmed",
    summary: e.title,
    htmlLink: `https://www.google.com/calendar/event?eid=${e.id}`,
    ...(e.where ? { location: e.where } : {}),
    ...(e.with?.length ? { attendees: e.with.map((email) => ({ email })) } : {}),
    start: e.allDay ? { date: e.start } : { dateTime: e.start, timeZone: "Asia/Shanghai" },
    end: e.allDay ? { date: e.end ?? nextDay(e.start) } : { dateTime: e.end ?? new Date(Date.parse(e.start) + 3_600_000).toISOString(), timeZone: "Asia/Shanghai" },
  });
  // A write's event fields back into the live list: an all-day date, else its date-time.
  const whenOf = (w: unknown): { at: string; allDay: boolean } | undefined => {
    const x = w as { date?: unknown; dateTime?: unknown } | undefined;
    if (typeof x?.date === "string") return { at: x.date, allDay: true };
    if (typeof x?.dateTime === "string") return { at: x.dateTime, allDay: false };
    return undefined;
  };
  let made = 0;
  const cli: OoCli = {
    async signedIn() {
      return true;
    },
    async services() {
      return [
        { service: "gmail", title: "Gmail", connections: [{ name: conn(HOME), label: HOME, default: true }] },
        ...(o.calendar === false
          ? []
          : [{ service: "googlecalendar", title: "Google Calendar", connections: [{ name: conn(HOME), label: HOME, default: true }, { name: conn(WORK), label: WORK, default: false }] }]),
      ];
    },
    async search(text) {
      const svc = /gmail|mail/i.test(text) ? "gmail" : "googlecalendar";
      return svc === "gmail" ? [{ service: "gmail", name: "search_threads", description: "Search Gmail threads." }] : ACTIONS.map((name) => ({ service: "googlecalendar", name, description: name.replace(/_/g, " ") }));
    },
    async schemas(ids) {
      return ids.map((id) => ({ service: id.split(".")[0]!, name: id.split(".")[1]!, inputSchema: { type: "object", properties: {} } }));
    },
    async run(service, action, input, connection) {
      runs.push({ service, action, input, ...(connection ? { connection } : {}) });
      if (o.listFails && action === "list_calendars")
        return { isError: true, data: { errorCode: "invalid_input", message: "app service does not match requested service" } };
      const acc = connection === conn(WORK) ? WORK : HOME;
      if (service === "gmail") return { isError: false, data: { threads: [] } };
      if (action === "list_calendars") return { isError: false, data: { items: fx.calendars[acc] ?? [] } };
      const onMain = acc === HOME && String(input.calendarId ?? "primary") === "primary";
      if (action === "list_events") {
        const cid = String(input.calendarId ?? "primary");
        const lo = Date.parse(String(input.timeMin ?? "1970-01-01T00:00:00Z"));
        const hi = Date.parse(String(input.timeMax ?? "2100-01-01T00:00:00Z"));
        const items = (life && onMain ? life.map(rawOf) : [...(fx.events[`${acc}|${cid}`] ?? []), ...(onMain ? kept.map(rawOf) : [])]).filter((e) => {
          const s = e.start as { dateTime?: string; date?: string };
          const t = Date.parse(s.dateTime ?? `${s.date}T00:00:00Z`);
          return t < hi && t >= lo - DAY;
        });
        return { isError: false, data: { kind: "calendar#events", items } };
      }
      if (action === "create_event" && onMain) {
        const list = life ?? kept;
        const ev = (input.event ?? {}) as { summary?: unknown; start?: unknown; end?: unknown; location?: unknown };
        const start = whenOf(ev.start);
        if (!start) return { isError: true, data: { errorCode: "invalid_input", message: "create_event needs an event start" } };
        const end = whenOf(ev.end) ?? (start.allDay ? { at: nextDay(start.at), allDay: true } : { at: new Date(Date.parse(start.at) + 3_600_000).toISOString(), allDay: false });
        const id = `e-made-${++made}`;
        list.push({ id, title: String(ev.summary ?? ""), start: start.at, end: end.at, ...(start.allDay ? { allDay: true as const } : {}), ...(typeof ev.location === "string" ? { where: ev.location } : {}) });
        return { isError: false, data: { id, status: "confirmed", htmlLink: `https://www.google.com/calendar/event?eid=${id}` } };
      }
      if (action === "patch_event" && onMain && (life || kept.some((x) => x.id === String(input.eventId)))) {
        const e = (life ?? kept).find((x) => x.id === String(input.eventId));
        if (!e) return { isError: true, data: { errorCode: "not_found", message: "no event with that id" } };
        const ev = (input.event ?? {}) as { summary?: unknown; start?: unknown; end?: unknown; location?: unknown };
        if (typeof ev.summary === "string") e.title = ev.summary;
        const start = whenOf(ev.start);
        if (start) {
          e.start = start.at;
          if (start.allDay) e.allDay = true;
          else delete e.allDay;
        }
        const end = whenOf(ev.end);
        if (end) e.end = end.at;
        if (typeof ev.location === "string") e.where = ev.location;
        return { isError: false, data: { id: e.id, status: "confirmed", htmlLink: `https://www.google.com/calendar/event?eid=${e.id}` } };
      }
      if (action === "delete_event" && onMain && (life || kept.some((x) => x.id === String(input.eventId)))) {
        const list = life ?? kept;
        const i = list.findIndex((x) => x.id === String(input.eventId));
        if (i >= 0) list.splice(i, 1);
        return { isError: false, data: {} };
      }
      if (action === "create_event" || action === "patch_event") return { isError: false, data: { id: "new1", status: "confirmed", htmlLink: "https://www.google.com/calendar/event?eid=bmV3MQ" } };
      if (action === "delete_event") return { isError: false, data: {} };
      return { isError: true, data: { error: { code: "oo", message: `The connector action metadata request returned HTTP 404.` } } };
    },
  };
  const source: OoSource = {
    cli,
    detect: () => ({ installed: true, account: true }),
    read: () => undefined,
  };
  return { source, runs };
}

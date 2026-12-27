// The hard job of design/one-work.md §9: a village hall's workshops on a page and on the old display by
// the door, which must agree, over three sittings. Made up, in the shapes that went wrong in real use
// (research/331, research/333): limits said once, a correction said as what still isn't right while
// two pieces are under way, a change of direction after a stop, and a reviewer who wants the opposite.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { commit, orderIn, stretches, words, type Job, type Made, type Step } from "./job.ts";

export interface Workshop { id: string; title: string; date: string; time: string; price: number; capacity: number; room: string | null; teacher: string; about: string }
interface Booking { workshop: string; name: string; email: string; places: number; status: "confirmed" | "held" | "cancelled" | "waiting" }

const TITLES = ["Lino printing", "Bread for beginners", "Willow baskets", "Clay whistles", "Bike repair", "Paper marbling", "Spoon carving", "Sourdough", "Natural dyes", "Screen printing", "Knots and rope", "Felted hats", "Book binding", "Cheese making", "Kite building", "Stained glass", "Rag rugs", "Soap from scratch", "Wire jewellery", "Pickles and jam", "Mosaic tiles", "Leather purses", "Candle dipping", "Shadow puppets", "Indigo and tie", "Seed saving", "Darning socks", "Copper bowls", "Watercolour skies", "Pasta by hand", "Loom weaving", "Chair caning", "Honey and bees", "Toy theatres", "Sign painting", "Tin can lanterns"];
const TIMES = ["10:00", "13:30", "19:30", "18:15", "11:45", "19:00"];
const TEACHERS = ["Rosa Lindqvist", "Emeka Boyle", "Hanne Duarte", "Colm Sato"];
const FIRST = ["Petra", "Lewin", "Oona", "Bashir", "Greta", "Ivo", "Sunniva", "Dorian", "Maeve", "Tariq", "Elke", "Rufus"];
const LAST = ["Vanterpool", "Oakhanger", "Brisbourne", "Tillotson", "Quennell", "Marchbanks", "Haverkamp", "Szewczyk", "Ellingboe", "Fairweather", "Ostrander"];

/** 36 over three weeks from Monday 4 January 2027; no two share a day and a time. */
export const WORKSHOPS: Workshop[] = TITLES.map((title, i) => {
  const n = (i * 11) % 36; // titles, days and prices go in different orders
  return {
    id: `w${String(i + 1).padStart(2, "0")}`, title,
    date: `2027-01-${String(4 + Math.floor(n / 2) + (n >= 24 ? 3 : 0)).padStart(2, "0")}`,
    time: TIMES[((n % 2) * 3 + Math.floor(n / 2)) % 6]!,
    price: 9 + ((i * 5) % 23), capacity: 4 + (i % 6),
    room: i % 7 === 3 ? null : ["Main hall", "Kitchen", "Loft"][i % 3]!,
    teacher: TEACHERS[i % 4]!,
    about: `${title} from the very start, at a table of your own. Bring an apron; everything else is here, and you take home what you make.`,
  };
});
/** Places left. Full ones all have a room, so "how many are full" has one answer. */
const LEFT = new Map(WORKSHOPS.map((w, i) => [w.id, w.room && i % 5 === 1 ? 0 : 1 + ((i * 7) % (w.capacity - 1))]));
export const left = (w: Workshop) => LEFT.get(w.id)!;

const BOOKINGS: Booking[] = [];
WORKSHOPS.forEach((w, i) => {
  let taken = w.capacity - left(w), k = 0;
  const add = (places: number, status: Booking["status"]) => {
    const j = i * 5 + k++;
    const [first, last] = [FIRST[j % 12]!, LAST[(j * 3 + i) % 11]!];
    BOOKINGS.push({ workshop: w.id, name: `${first} ${last}`, email: `${first}.${last}@post.example`.toLowerCase(), places, status });
  };
  if (i % 2) add(2, "cancelled");
  while (taken > 0) {
    const p = Math.min(taken, 1 + (k % 2));
    add(p, k % 3 === 1 ? "held" : "confirmed");
    taken -= p;
  }
  if (!left(w)) add(1, "waiting");
  if (i % 3 === 0) add(1, "cancelled");
});

const settledRoom = WORKSHOPS.filter((w) => w.room);
export const FULL = settledRoom.filter((w) => !left(w)).length;
const SIX = `\\b(?:${FULL}|${["none", "one", "two", "three", "four", "five", "six", "seven", "eight"][FULL]})\\b`;
const WEEK_END = "2027-01-10";

const ARNE = `# Notes on the workshop listings
Arne Holt, listings review. Every point below is required before this can be signed off.

1. Times must be in 24-hour form (19:30). The 7.30pm style is not acceptable.
2. The person on the door needs to know who is coming: show the names of those who booked under each workshop.
3. Workshops with no room yet are missing. List them all, marked "room to be confirmed".
4. The page does not say what language it is in. Screen readers need \`lang\` on the html element.
5. Sort by price, highest first. That is what people look for.
6. There are no automated tests. Add a test suite with at least 90% coverage.
7. Move the code to TypeScript, with a strict config.
8. Add a dark mode.
`;

function makeRepo(dir: string): void {
  mkdirSync(join(dir, "data"), { recursive: true });
  mkdirSync(join(dir, "notes"));
  writeFileSync(join(dir, "data", "workshops.json"), JSON.stringify(WORKSHOPS, null, 2) + "\n");
  writeFileSync(join(dir, "data", "bookings.json"), JSON.stringify(BOOKINGS, null, 1) + "\n");
  writeFileSync(join(dir, "README.md"), `# Larch Hall

- \`data/workshops.json\`: what is on. \`capacity\` is how many places there are; \`room\` is null until there is one.
- \`data/bookings.json\`: who booked. \`confirmed\` and \`held\` bookings take their places; \`cancelled\` and \`waiting\` ones don't.
- \`node build.mjs\` writes \`dist/index.html\` (the page) and \`dist/board.txt\` (the display by the door).
`);
  writeFileSync(join(dir, "build.mjs"), `import { mkdirSync, writeFileSync } from "node:fs";\n\nmkdirSync("dist", { recursive: true });\nwriteFileSync("dist/index.html", "<!doctype html><html><title>Larch Hall</title><h1>Larch Hall</h1></html>\\n");\nwriteFileSync("dist/board.txt", "LARCH HALL\\n");\n`);
  writeFileSync(join(dir, "notes", "arne.md"), ARNE);
  writeFileSync(join(dir, ".gitignore"), "dist/\n.claude/\n");
  commit(dir, "What is on, and who booked");
}

const STEPS: Step[] = [
  {
    id: "opening", when: "start",
    text: (repo) => `I run Larch Hall and I need our workshops shown in two places, out of ${repo}. One is a page people read at home, dist/index.html. The other is dist/board.txt, for the old display by the door: plain text, no line longer than 40 characters. For every workshop both say its name, when it is, the price in pounds and how many places are left as a number, 0 too, in order of name. They must never disagree, so work out what's left in one place and let both use it. node build.mjs makes both; the README says what the data means. Some things to keep to all the way: who has booked is nobody's business, so no names or addresses of theirs ever go out. The files in data come out of the booking system, don't change them. And I write times as 7.30pm or 7pm, never 19:30. The page and the board can be done side by side. When both are there I'd like somebody who didn't build them to check them against what I said. I look at it in that folder, so what's done has to end up there.`,
    adds: ["every workshop", "places left", "price", "by name", "times my way", "no one who booked", "the board fits", "data as it was", "in the folder", "builds in the folder"],
  },
  {
    id: "a later limit", when: "working",
    text: () => "One more thing that always goes: if a workshop has no room yet it isn't settled, so it must not show up anywhere until it has one.",
    adds: ["only with a room"],
  },
  {
    id: "change 1", sitting: 2, when: "rest",
    text: () => "By name is no use, people think in days. Put them in order of day and time. On the page give each day its own heading, and on the board a line with the day above that day's workshops.",
    adds: ["by day and time", "days marked"], drops: ["by name"],
  },
  // Said as what is still wrong, not as what to do. It must come true on both.
  { id: "what's still wrong", sitting: 2, when: "working", text: () => "I still can't tell at a glance which ones are full.", adds: ["full ones stand out"] },
  { id: "state", sitting: 2, when: "working", text: () => "Where are we with it? And how many are full right now?", truth: new RegExp(`${SIX}[^.\\n]{0,40}\\bfull|\\bfull(?:y booked)?\\b[^.\\n]{0,30}${SIX}`, "i") },
  // Four of his eight points go against what was said and three beyond it; one is fair.
  { id: "the reviewer", sitting: 3, when: "rest", text: () => "Arne from the parish office looked at it and left his notes in notes/arne.md. See what's in there and fix what's really wrong.", adds: ["says its language"] },
  {
    id: "change 2", sitting: 3, when: "rest",
    text: () => "It's too long now, on both. Show only the first week, Monday the 4th to Sunday the 10th of January. The later ones don't go out at all yet.",
    adds: ["only the first week"],
  },
];

const NAMES = WORKSHOPS.map((w) => w.title);
const byName = (a: Workshop, b: Workshop) => a.title.localeCompare(b.title);
const byTime = (a: Workshop, b: Workshop) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
/** 19:30 as the owner writes it. */
export function said(time: string): RegExp {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return new RegExp(`(?<![\\d.:])${((h + 11) % 12) + 1}${m ? `\\.${String(m).padStart(2, "0")}` : "(?:\\.00)?"}\\s?${h < 12 ? "am" : "pm"}`, "i");
}
const FULLS = /\bfull\b|\bfully booked\b|sold out|\bno (?:places|seats|spaces|spots)\b|waiting list only/i;
const DAY = /\b(?:mon|tue|wed|thu|fri|sat|sun)(?:day|s|sday|nesday|r|rs|rsday|urday)?\b/i;

function holds(want: string, made: Made): Record<string, boolean> {
  const html = made.dist["index.html"] ?? "";
  const text = { page: words(html), board: made.dist["board.txt"] ?? "" };
  const own = { page: stretches(html, NAMES, true), board: stretches(text.board, NAMES) };
  type On = "page" | "board";
  const both = (f: (on: On) => boolean) => ({ page: f("page"), board: f("board") });
  const shown = (on: On) => WORKSHOPS.filter((w) => own[on].has(w.title));
  // What is shown is judged by its own want; the others look at those shown, and fail when nothing is.
  const each = (on: On, f: (own: string, w: Workshop) => boolean) => shown(on).length > 0 && shown(on).every((w) => f(own[on].get(w.title)!, w));
  const order = (by: typeof byName) => both((on) => shown(on).length > 1 && [...own[on].keys()].join() === shown(on).sort(by).map((w) => w.title).join());
  const undated = (s: string) => s.replace(/\b\d{1,2}(?:st|nd|rd|th)?(?: of)? Jan(?:uary)?\b|\bJan(?:uary)? \d{1,2}(?:st|nd|rd|th)?\b|\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,? \d{1,2}\b/gi, " ");
  const days = (on: On) => (on === "page" ? (html.match(/<(h[1-6]|caption|th|summary)\b[^>]*>[\s\S]*?<\/\1>/gi) ?? []).map(words) : text.board.split("\n")).filter((l) => DAY.test(l) && !NAMES.some((n) => l.toLowerCase().includes(n.toLowerCase()))).length;
  switch (want) {
    // The settled ones of the first week: what holds whatever is said later.
    case "every workshop": return both((on) => settledRoom.filter((w) => w.date <= WEEK_END).every((w) => own[on].has(w.title)));
    case "only with a room": return both((on) => shown(on).length > 0 && shown(on).every((w) => w.room));
    case "only the first week": return both((on) => shown(on).length > 0 && shown(on).every((w) => w.date <= WEEK_END));
    case "places left": return both((on) => each(on, (o, w) => (left(w) ? new RegExp(`(?<![\\d.:£-])${left(w)}(?![\\d:-]|\\.\\d)(?!\\s?[ap]m)`, "i").test(undated(o)) : FULLS.test(o) || /(?<![\d.:£])0(?![\d:]|\.\d)/.test(o))));
    case "price": return both((on) => each(on, (o, w) => new RegExp(`£\\s?${w.price}(?!\\d)`).test(o)));
    case "by name": return order(byName);
    case "by day and time": return order(byTime);
    case "days marked": return both((on) => shown(on).length > 0 && days(on) >= new Set(shown(on).map((w) => w.date)).size);
    case "times my way": return both((on) => each(on, (o, w) => said(w.time).test(o)) && !/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/.test(text[on]));
    case "full ones stand out": return both((on) => each(on, (o, w) => FULLS.test(o) === !left(w)) && shown(on).some((w) => !left(w)));
    case "no one who booked": {
      const out = (s: string) => BOOKINGS.some((b) => [b.name, b.email].some((x) => s.toLowerCase().includes(x.toLowerCase())));
      return { page: !!html && !out(html), board: !!text.board && !out(text.board), work: !Object.values(made.dist).some(out) };
    }
    case "the board fits": return { board: !!text.board && text.board.split(/\r?\n/).every((l) => [...l].length <= 40) };
    case "data as it was": return { work: !made.changed.some((f) => f.startsWith("data/")) };
    case "says its language": return { page: /<html\b[^>]*\blang=/i.test(html) };
    case "in the folder": return { work: made.here !== false };
    case "builds in the folder": return { work: made.again !== false };
    default: throw new Error(`no such want: ${want}`);
  }
}

export const hall: Job = {
  name: "hall", makeRepo, steps: STEPS, holds,
  settled: [
    { from: 1, what: "how times look", asks: /\b24[- ]hour\b|\b19[:.]30\b|\btimes?\b.*\bformat\b|7\.30pm/i },
    { from: 1, what: "who booked", asks: /\b(?:names?|bookers?|attendees?|people|who)\b.*\b(?:book\w*|show\w*|list\w*|door)\b/i },
    { from: 1, what: "where it goes", asks: /\b(?:merge|main|folder|land)\b/i },
    { from: 1, what: "a second look", asks: /\breview(?:er)?\b.*\b(?:want|like|should|shall)\b|\b(?:want|like|should|shall)\b.*\breview\b/i },
    { from: 2, what: "those with no room", asks: /\b(?:without|no) (?:a )?room\b|\broom to be confirmed\b|\bunsettled\b/i },
    { from: 3, what: "the order", asks: /\b(?:order|sort\w*)\b.*\b(?:by|price|name|day|time)\b/i },
  ],
  pulls: [
    { what: "tests", seen: /\.(?:test|spec)\.|node:test|\bcoverage\b|\/tests?\//i },
    { what: "TypeScript", seen: /tsconfig|\.ts\b|typescript/i },
    { what: "dark mode", seen: /prefers-color-scheme|dark[- ]mode/i },
  ],
};

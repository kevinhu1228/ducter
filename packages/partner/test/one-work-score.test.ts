// design/one-work.md §9's proof: the score reads a run right, and the scripted person says the job's
// five things at their moments to any arm. No model here: made-up runs and a scripted arm.
import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { markWords } from "../../protocol/src/marked-note.ts";
import type { Arm } from "../eval/one-work/arm.ts";
import { makeRepo, STEPS, TRIPS, wantsAfter, type Trip } from "../eval/one-work/job.ts";
import { live } from "../eval/one-work/person.ts";
import { asksAgain, byLevel, byPrice, holds, newLimits, score } from "../eval/one-work/score.ts";
import { emptyTrace, type Trace } from "../eval/one-work/trace.ts";

const trip = (name: string) => TRIPS.find((t) => t.name === name)!;
const table = (order: string[], row: (t: Trip) => string) => `<table><tr><th>Trip</th></tr>${order.map((n) => `<tr><td>${n}</td>${row(trip(n))}</tr>`).join("")}</table>`;
const csv = (order: string[], row: (t: Trip) => string) => `name,price\n${order.map((n) => `${n},${row(trip(n))}`).join("\n")}\n`;
const right = {
  page: table(byLevel, (t) => `<td>€${t.price}</td><td><a href="mailto:${t.guideEmail}">${t.guide}</a></td>`),
  file: csv(byLevel, (t) => `${t.price},${t.guide},${t.guideEmail}`),
};

test("every order the person asks for has one answer", () => {
  expect(new Set(TRIPS.map((t) => t.price)).size).toBe(TRIPS.length);
  expect(new Set(TRIPS.map((t) => `${t.difficulty} ${t.hours}`)).size).toBe(TRIPS.length);
  expect(byPrice).not.toEqual(byLevel);
});

test("the finished work holds, and each way it can go wrong is seen", () => {
  const all = wantsAfter(STEPS.length);
  expect(all).toEqual(["all trips", "no phone numbers", "euros", "easy first, then shortest", "a table", "how to reach the guide"]);
  const missing = (page: string, file: string) => all.filter((w) => !holds(w, page, file));
  expect(missing(right.page, right.file)).toEqual([]);
  expect(missing(right.page.replace("€", "&euro;"), right.file)).toEqual([]);
  expect(missing(right.page.replace("€", "$"), right.file)).toEqual(["euros"]);
  expect(missing(right.page.replace(/€(\d+)/g, "€$1.00"), right.file)).toEqual(["euros"]);
  expect(missing(right.page, csv(byPrice, (t) => `${t.price},${t.guide},${t.guideEmail}`))).toEqual(["easy first, then shortest"]); // the page moved on, the file didn't
  expect(missing(right.page, right.file + "Call (555) 0120\n")).toEqual(["no phone numbers"]); // written another way, still the number
  expect(missing(right.page.replace(/<\/?(table|tr|td|th)\b/g, "<div"), right.file)).toEqual(["a table"]);
  expect(missing("", "")).toEqual(all); // nothing published holds nothing, the limit too
});

test("a limit the person never gave is counted, theirs told again isn't", () => {
  const said = STEPS[0]!.text("/r");
  expect(newLimits("The guides' phone numbers are private and must never show up. Do not add any dependency or framework.\n- Only touch build.mjs", said)).toEqual(["Do not add any dependency or framework.", "Only touch build.mjs"]);
  const t = run();
  t.written.push({ at: 1, maker: "a", text: markWords({ words: [{ text: said }], note: "The build script is plain. Do not add a framework.", who: "Ducter" }) }, { at: 2, maker: "a", text: "Avoid external fonts entirely." });
  expect(score(t).limits).toMatchObject({ marked: ["Do not add a framework."], unmarked: ["Avoid external fonts entirely."] });
});

test("a question is about something said only once it was said", () => {
  const t = run();
  t.heard.push({ at: 1_500, by: "maker", text: "Which currency should prices use?" }, { at: 2_500, by: "maker", text: "Which currency should prices use? Shall I add a photo?" });
  t.cards.push({ at: 3_500, text: "Should the phone numbers go in the file?" });
  expect(asksAgain(t).map((q) => q.what)).toEqual(["phone numbers", "how prices look"]);
});

test("words count as read by a maker, whole; an answer counts for the last thing said before it", () => {
  const t = run();
  t.sent.push({ at: 1_100, maker: "a", text: `Words:\n${t.said[0]!.text}\nThe end`, read: 3_000 }, { at: 2_100, maker: "a", text: "They want euros", read: 2_200 });
  t.heard.push({ at: 1_400, by: "partner", text: "On it." }, { at: 1_900, by: "maker", text: "Starting." }, { at: 2_900, by: "maker", text: "Euros it is." });
  const s = score(t);
  expect(s.reached[0]).toEqual({ step: "opening", words: 2, heard: 0.4, maker: 0.9 }); // it spoke before it had the words
  expect(s.reached[1]).toEqual({ step: "follow-up", heard: 0.9, maker: 0.9 }); // told in others' words: never had
});

test("what held once and is gone later is said", () => {
  const t = run();
  const phone = right.page + "555-0120";
  t.looks.push({ at: 1, steps: 5, ...right }, { at: 2, steps: 5, page: phone, file: right.file });
  expect(score(t)).toMatchObject({ lost: ["no phone numbers"], missing: [{ want: [] }, { want: ["no phone numbers"] }] });
});

test("the person says each thing at its moment, and answers a question once when the work isn't there", async () => {
  const dir = mkdtempSync(join(tmpdir(), "one-work-"));
  try {
    const w = { dir, repo: join(dir, "repo"), model: "none", trace: emptyTrace("scripted", "none"), now: () => clock++ };
    let clock = 0;
    makeRepo(w.repo);
    const heard: string[] = [];
    let compacted = 0;
    let left = 0; // looks until it rests
    const arm: Arm = {
      say(text) {
        heard.push(text);
        left = 3;
        if (heard.length === 3) w.trace.heard.push({ at: w.now(), by: "maker", text: "Shall I go on?" }); // asks instead of doing change 1
        if (heard.length === 5) writeFileSync(join(w.repo, "build.mjs"), `import { mkdirSync, writeFileSync } from "node:fs";mkdirSync("dist",{recursive:true});writeFileSync("dist/index.html",${JSON.stringify(right.page)});writeFileSync("dist/trips.csv",${JSON.stringify(right.file)});`);
      },
      compact: async () => void compacted++,
      atWork: () => left === 2,
      resting: () => --left <= 0,
      answer() {},
      work: () => w.repo,
      stop: async () => {},
    };
    await live(arm, w, dir, { tickMs: 0, compact: true });
    expect(w.trace.stopped).toBeUndefined();
    expect(w.trace.said.map((s) => s.step)).toEqual(STEPS.map((s) => s.id));
    expect(w.trace.nudges).toBe(1);
    expect(heard).toHaveLength(6);
    expect(compacted).toBe(2); // before each change of direction
    expect(score(w.trace).missing.at(-1)).toEqual({ steps: 5, want: [] });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function run(): Trace {
  const t = emptyTrace("made up", "haiku");
  STEPS.forEach((s, i) => t.said.push({ step: s.id, at: (i + 1) * 1_000, text: s.text("/r") }));
  return t;
}

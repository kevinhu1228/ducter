// D1181: a task that takes over another's work starts with what the person typed into that one.
import { expect, test } from "bun:test";
import type { LogEvent, TaskCard } from "@ducter/protocol";
import { markWords } from "../../protocol/src/marked-note.ts";
import { CARRIED_CHARS, carriedWords } from "../src/carried-words.ts";

function world() {
  const events: LogEvent[] = [];
  const cards = new Map<string, TaskCard>();
  let seq = 0;
  const add = (id: string, kind: string, body: object) => events.push({ seq: ++seq, ts: `2026-12-25T08:${String(seq % 60).padStart(2, "0")}:00.000Z`, persona: "p", stream: `task:${id}`, origin: "system", kind, body } as never);
  const open = (id: string, title: string, o: { persona?: string; replaces?: string } = {}) => {
    cards.set(id, { taskId: id, title, persona: o.persona ?? "p", attention: "done" } as TaskCard);
    add(id, "task_open", { taskId: id, title, brief: "…", ...(o.replaces ? { replaces: o.replaces } : {}) });
  };
  const say = (id: string, text: string, from = "user") => add(id, "task_event", { taskId: id, role: "user", from, text, ...(from === "partner" ? { conversation: true } : {}) });
  const src = {
    tasks: { get: (id: string) => cards.get(id) },
    log: { read: (o: { stream?: string; kinds?: string[] }) => events.filter((e) => e.stream === o.stream && (!o.kinds || o.kinds.includes(e.kind))) },
  };
  return { open, say, add, words: (brief: string, replaces?: string) => carriedWords(src, "p", brief, replaces) };
}

test("every line the person typed there comes, word for word; Ducter's and the task's own words don't", () => {
  const w = world();
  w.open("rsch1234", "Study the app");
  for (let i = 1; i <= 10; i++) w.say("rsch1234", `Constraint ${i}: fully native, no web view.`);
  w.say("rsch1234", "The user would like a table.", "partner");
  w.add("rsch1234", "report", { taskId: "rsch1234", state: "done", summary: "Plan written to plan.md" });
  const out = w.words("Build the app.", "rsch1234");
  for (let i = 1; i <= 10; i++) expect(out).toContain(`> Constraint ${i}: fully native`);
  expect(out.indexOf("Constraint 1:")).toBeLessThan(out.indexOf("Constraint 10:"));
  expect(out).not.toContain("would like a table");
  expect(out).toContain("not the user's): Plan written to plan.md");
  expect(out).toContain('log_read stream "task:rsch1234"');
});

test("a task the brief names counts too, and so does what the replaced one had replaced", () => {
  const w = world();
  w.open("first111", "First try");
  w.say("first111", "Search covers my notes only.");
  w.open("secnd222", "Second try", { replaces: "first111" });
  w.open("other333", "Someone else's", { persona: "q" });
  w.say("other333", "Private to q.");
  expect(w.words("Go on.", "secnd222")).toContain("> Search covers my notes only.");
  expect(w.words("Read what first111 found.")).toContain("> Search covers my notes only.");
  expect(w.words("Read what other333 found.")).toBe("");
  expect(w.words("Tidy the readme for v2.")).toBe("");
});

test("not said twice, keys hidden, and past the room the newest stay and it says so", () => {
  const w = world();
  w.open("long4444", "Long one");
  w.say("long4444", "Already in the brief.");
  w.say("long4444", "use token=ghp_abcdefghijklmnopqrstuvwxyz0123456789 for it");
  const out = w.words("Already in the brief.", "long4444");
  expect(out).not.toContain("> Already in the brief.");
  expect(out).not.toContain("ghp_abcdefghijklmnopqrstuvwxyz0123456789");
  for (let i = 0; i < 40; i++) w.say("long4444", `line ${i} ${"x".repeat(900)}`);
  const long = w.words("Go.", "long4444");
  expect(long.length).toBeLessThan(CARRIED_CHARS + 2500);
  expect(long).toContain("line 39 ");
  expect(long).toMatch(/\d+ earlier of their lines aren't here/);
});

// D1198: what they said to the partner reached the task whole; it goes along when another task takes over,
// and the partner's own note never comes as theirs. D1197: ids are three words now, with no digit in them.
test("words passed on to the old task come too, its notes don't; a three-word id is found", () => {
  const w = world();
  w.open("calm-otter-lamp", "Water calendar");
  w.say("calm-otter-lamp", markWords({ who: "Ducter", words: [{ text: "Show weekends too." }], note: "Leave the week page alone." }), "partner");
  const out = w.words("Carry on what calm-otter-lamp made.");
  expect(out).toContain("> Show weekends too.");
  expect(out).not.toContain("week page alone");
  expect(w.words("A well-known-thing in the readme.")).toBe("");
});

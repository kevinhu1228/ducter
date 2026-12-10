// D-PENDING-DECIDEPORT (research/299): the decision port, its two backends, the Jev client against
// fixtures shaped from TypeSafe's documented wire, the person's key kept apart, and the mention read.
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { createDecide, jevBackend, jevQuestion, modelBackend, type DecideBackend, type DecideQuestion } from "../src/decide.ts";
import { createJev, JevError, jevKeyStore, parseJevResponse } from "../src/jev.ts";
import { createMentionRead, mentionQuestion, MENTION_QUESTION_ID, type TeammateMention } from "../src/mention-read.ts";
import { doorQuestion } from "../src/channel-door.ts";

const fixture = (name: string) => JSON.parse(readFileSync(join(import.meta.dir, "fixtures", "jev", name), "utf8")) as Record<string, unknown>;

const Q: DecideQuestion = {
  door: "mention",
  id: "mention.test",
  question: "Which Auto does this hand work to?",
  system: "answer {\"pick\": ...}",
  state: "the message",
  options: [
    { id: "k_exp", says: "an expense claim" },
    { id: "none", says: "nothing for an Auto" },
    { id: "partner", says: "unsure" },
  ],
  fallback: "partner",
};
const backend = (id: DecideBackend["id"], read: DecideBackend["read"]): DecideBackend => ({ id, read });
const rig = (b: DecideBackend | undefined, o: { budget?: number; timeoutMs?: number } = {}) => {
  const reads: Bodies["decide_read"][] = [];
  let now = 1_800_000_000_000;
  const decide = createDecide({ backend: () => b, now: () => (now += 5), log: (x) => reads.push(x), ...(o.timeoutMs ? { timeoutMs: o.timeoutMs } : {}), ...(o.budget !== undefined ? { budget: { mention: o.budget } } : {}) });
  return { decide, reads };
};

test("a confident pick is taken and logged: door, backend, question, pick, p, time; never the words", async () => {
  const { decide, reads } = rig(backend("jev", async () => ({ pick: "none", p: 0.96, model: "jev-1.14.0" })));
  expect(await decide({ ...Q, state: "secret words 报销" })).toMatchObject({ pick: "none", p: 0.96, backend: "jev" });
  expect(reads).toEqual([{ door: "mention", backend: "jev", model: "jev-1.14.0", question: "mention.test", options: ["k_exp", "none", "partner"], pick: "none", said: "none", p: 0.96, ms: expect.any(Number) }]);
  expect(JSON.stringify(reads)).not.toContain("secret");
});

test("every failure falls back to what the door did before: off, error, timeout, other, low, budget", async () => {
  const off = rig(undefined);
  expect(await off.decide(Q)).toMatchObject({ pick: "partner", fell: "off", backend: "none" });

  const err = rig(backend("model", async () => Promise.reject(new Error("no agent"))));
  expect(await err.decide(Q)).toMatchObject({ pick: "partner", fell: "error" });

  const slow = rig(backend("jev", (_q, signal) => new Promise((_, no) => signal.addEventListener("abort", () => no(new Error("aborted"))))), { timeoutMs: 20 });
  expect(await slow.decide(Q)).toMatchObject({ pick: "partner", fell: "timeout" });

  // An answer that isn't one of the options (a model naming a sender, saying "approve") is "other".
  const other = rig(backend("model", async () => ({ pick: "approve" })));
  expect(await other.decide(Q)).toMatchObject({ pick: "partner", fell: "other", said: "approve" });
  expect(other.reads[0]).toMatchObject({ pick: "partner", said: "approve", fell: "other" });

  const low = rig(backend("jev", async () => ({ pick: "none", p: 0.55 })));
  expect(await low.decide(Q)).toMatchObject({ pick: "partner", fell: "low", said: "none", p: 0.55 });
  // The fallback itself needs no confidence.
  const lowFallback = rig(backend("jev", async () => ({ pick: "partner", p: 0.4 })));
  expect((await lowFallback.decide(Q)).fell).toBeUndefined();

  let calls = 0;
  const spent = rig(backend("model", async () => (calls++, { pick: "none" })), { budget: 2 });
  for (let i = 0; i < 3; i++) await spent.decide(Q);
  expect(calls).toBe(2);
  expect(spent.reads.map((r) => r.fell ?? r.pick)).toEqual(["none", "none", "budget"]);
});

test("the cheapest model: its question's own instructions, two tries at one JSON pick, no probability", async () => {
  const seen: { door: string; system: string; prompts: string[] }[] = [];
  const b = modelBackend((door, system) => {
    const me = { door, system, prompts: [] as string[] };
    seen.push(me);
    return async (prompt) => (me.prompts.push(prompt), { text: me.prompts.length === 1 ? "let me think" : '```json\n{"pick": "k_exp", "why": "a receipt"}\n```' });
  }, () => "claude-haiku-5-5");
  const { decide, reads } = rig(b);
  expect(await decide(Q)).toMatchObject({ pick: "k_exp", backend: "model", model: "claude-haiku-5-5" });
  expect(seen).toHaveLength(1);
  expect(seen[0]).toMatchObject({ door: "mention", system: Q.system });
  expect(seen[0]!.prompts[0]).toBe("the message");
  expect(seen[0]!.prompts[1]).toContain("could not be read as JSON");
  expect(reads[0]!.p).toBeUndefined();
  // The same question's instructions reuse one ask.
  await decide(Q);
  expect(seen).toHaveLength(1);
});

test("Jev: the question goes as one choice, positively worded, each option its own criterion", async () => {
  expect(jevQuestion(Q)).toEqual({ type: "choice", instructions: Q.question, criteria: { k_exp: "an expense claim", none: "nothing for an Auto", partner: "unsure" } });
  const door = doorQuestion({ auto: "报销核对", about: "报销单", channel: "#claim", who: "kai", text: "谢谢", files: [] });
  expect(door.fallback).toBe("work");
  expect(Object.keys(jevQuestion(door).criteria)).toEqual(["work", "not"]);
  // Positively worded (the Mem team's lesson: Jev answers the instruction, not a contradicting criterion).
  expect(door.question).not.toMatch(/\b(not|never|no)\b/i);
});

test("Jev's client: the documented wire, the person's key as a Bearer, the answers read strictly", async () => {
  const sent: { url: string; init: RequestInit }[] = [];
  const reply = (status: number, body: unknown, headers: Record<string, string> = {}) => async (url: string | URL | Request, init?: RequestInit) => (sent.push({ url: String(url), init: init! }), new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } }));
  const jev = createJev({ key: () => "ts-test-not-a-real-key", fetch: reply(200, fixture("choice-ok.json")) as typeof fetch });
  const r = await jevBackend(jev).read(Q, new AbortController().signal);
  expect(r).toEqual({ pick: "none", p: 0.962, model: "jev-1.14.0" });
  expect(sent[0]!.url).toBe("https://api.typesafe.ai/v1/systemone");
  expect((sent[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer ts-test-not-a-real-key");
  const body = JSON.parse(String(sent[0]!.init.body));
  expect(body).toEqual({ model: "jev-latest", state: "the message", questions: { pick: jevQuestion(Q) } });

  // A noul answer is one number, no confidence.
  expect(parseJevResponse(fixture("noul-ok.json"), { work: { type: "noul", instructions: "Is it work?" } }).answers.work).toEqual({ type: "noul", noul: 0.98 });
  // A choice naming an option never asked is refused, never guessed at.
  expect(() => parseJevResponse(fixture("choice-unknown.json"), { pick: jevQuestion(Q) })).toThrow(JevError);
  // Errors by status: the key, a malformed question, the rate (with Retry-After).
  for (const [status, why, body, headers] of [
    [401, "key", { detail: "unauthorized" }, {}],
    [422, "invalid", fixture("error-422.json"), {}],
    [429, "rate", { detail: "slow down" }, { "retry-after": "2" }],
    [503, "server", {}, {}],
  ] as const) {
    const e = await createJev({ key: () => "k", fetch: reply(status, body, headers) as typeof fetch })
      .ask({ state: "s", questions: { pick: jevQuestion(Q) } })
      .catch((x: unknown) => x);
    expect(e).toBeInstanceOf(JevError);
    expect((e as JevError).why).toBe(why);
    if (status === 429) expect((e as JevError).retryAfterMs).toBe(2000);
    // Never the key in what a log line would show.
    expect(String((e as Error).message)).not.toContain("Bearer");
  }
  // No key: no call at all.
  let called = false;
  const none = await createJev({ key: () => undefined, fetch: (async () => ((called = true), new Response("{}"))) as unknown as typeof fetch }).ask({ state: "s", questions: { pick: jevQuestion(Q) } }).catch((x: unknown) => x);
  expect((none as JevError).why).toBe("key");
  expect(called).toBe(false);
  // Over 255 options is refused before sending (the vendor answers 400).
  const many = { type: "choice" as const, criteria: Object.fromEntries(Array.from({ length: 256 }, (_, i) => [`o${i}`, "x"])) };
  expect(await createJev({ key: () => "k", fetch: reply(200, {}) as typeof fetch }).ask({ state: "s", questions: { pick: many } }).catch((x: JevError) => x.why)).toBe("invalid");
});

test("a low Jev pick falls back through the port (the fixture's 0.59 is under the door's 0.8)", async () => {
  const jev = createJev({ key: () => "k", fetch: (async () => new Response(JSON.stringify(fixture("choice-low.json")), { status: 200 })) as unknown as typeof fetch });
  const { decide } = rig(jevBackend(jev));
  const q = doorQuestion({ auto: "报销核对", about: "报销单", channel: "#claim", who: "kai", text: "收到", files: [] });
  expect(await decide(q)).toMatchObject({ pick: "work", fell: "low", said: "not", p: 0.59 });
});

test("the person's key: its own 0600 file, never settings.json; cleared by an empty paste", () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-jevkey-"));
  try {
    const k = jevKeyStore(dir);
    expect(k.has()).toBe(false);
    k.set("  ts-test-not-a-real-key  ");
    expect(k.get()).toBe("ts-test-not-a-real-key");
    expect(statSync(join(dir, "decide", "jev.key")).mode & 0o777).toBe(0o600);
    expect(jevKeyStore(dir).get()).toBe("ts-test-not-a-real-key");
    k.set("");
    expect(k.has()).toBe(false);
    expect(jevKeyStore(dir).has()).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const M: TeammateMention = { kind: "slack", chat: "C1", thread: "1.1", who: "Mia", whoId: "UMIA", text: "上周出差的打车费，票据在这", messageId: "1.1", app: "Slack", partner: "Ducter" };
const AUTOS = [
  { id: "k_exp", title: "报销核对", about: "报销单：打车、餐费、住宿" },
  { id: "k_rel", title: "Mem release", about: "cuts a release when asked" },
];

test("the mention read: no Autos is silence with no read; none is silence; one Auto is the hand-off ask; anything else the partner", async () => {
  const picks: string[] = [];
  const handed: string[] = [];
  const mk = (pick: string | Error, autos = AUTOS, handOk = true) => {
    const { decide, reads } = rig(backend("model", async () => (pick instanceof Error ? Promise.reject(pick) : (picks.push(pick), { pick }))));
    return { read: createMentionRead({ decide, autos: () => autos, hand: async (id) => (handed.push(id), handOk) }), reads };
  };
  const none = mk("none", []);
  expect(await none.read(M)).toBe("none");
  expect(none.reads).toEqual([]);
  expect(picks).toEqual([]);
  expect(await mk("none").read(M)).toBe("none");
  expect(await mk("k_exp").read(M)).toBe("handed");
  expect(handed).toEqual(["k_exp"]);
  expect(await mk("partner").read(M)).toBe("partner");
  expect(await mk(new Error("down")).read(M)).toBe("partner");
  // A pick that isn't a listed Auto (a model naming the sender's boss) is the partner's.
  expect(await mk("UBOSS").read(M)).toBe("partner");
  // The hand-off couldn't be made: the partner's turn, as before.
  expect(await mk("k_exp", AUTOS, false).read(M)).toBe("partner");
  // The question: the Autos by id, then none and partner; partner is the fallback.
  const q = mentionQuestion(M, AUTOS);
  expect(q.options.map((o) => o.id)).toEqual(["k_exp", "k_rel", "none", "partner"]);
  expect(q).toMatchObject({ door: "mention", id: MENTION_QUESTION_ID, fallback: "partner", chat: "slack" });
  expect(q.state).toContain('"""@Ducter 上周出差的打车费，票据在这"""');
  expect(q.state).toContain("from Mia (a teammate, not the person)");
});

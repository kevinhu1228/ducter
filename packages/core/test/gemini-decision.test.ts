// Issue #906, D1158: Gemini Decision client, bijective safe option-key mapping,
// key store isolation, backward-compatible settings transitions, and loopback sandbox round-trip.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { doorQuestion } from "../src/channel-door.ts";
import { startCore } from "../src/core.ts";
import { createDecide, geminiDecisionBackend, geminiDecisionQuestion, type DecideQuestion } from "../src/decide.ts";
import { createGeminiDecision, GEMINI_DECISION_MODEL, GeminiDecisionError, geminiDecisionKeyStore, parseGeminiDecisionResponse, validateGeminiDecisionQuestions } from "../src/gemini-decision.ts";
import { jevKeyStore } from "../src/jev.ts";
import { routeQuestion } from "../src/route-read.ts";
import { SETTINGS_FILE } from "../src/settings.ts";
import { threadAnswerQuestion } from "../src/thread-answer.ts";

const fixture = (name: string) => JSON.parse(readFileSync(join(import.meta.dir, "fixtures", "gemini-decision", name), "utf8")) as Record<string, unknown>;

const stops: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  while (stops.length) await stops.pop()!();
});

const tempDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-gemini-decide-"));
  stops.push(() => {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    } catch {
      /* on Windows a brief SQLite lock release is swept by scripts/test/tmp.ts */
    }
  });
  return dir;
};

const Q: DecideQuestion = {
  door: "mention",
  id: "mention.test",
  question: "Which Auto does this hand work to?",
  system: 'answer {"pick": ...}',
  state: "the message",
  options: [
    { id: "k_exp", says: "an expense claim" },
    { id: "none", says: "nothing for an Auto" },
    { id: "partner", says: "unsure" },
  ],
  fallback: "partner",
};

test("Gemini Decision client: documented wire, x-goog-api-key header, strict answer parsing and error mapping", async () => {
  const sent: { url: string; init: RequestInit }[] = [];
  const reply = (status: number, body: unknown, headers: Record<string, string> = {}) => async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), init: init! });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
  };

  const client = createGeminiDecision({ key: () => "AIza-test-not-a-real-key", fetch: reply(200, fixture("choice-ok.json")) as typeof fetch });
  const r = await geminiDecisionBackend(client).read(Q, new AbortController().signal);
  expect(r).toEqual({ pick: "none", p: 0.972, model: GEMINI_DECISION_MODEL });
  expect(sent[0]!.url).toBe("https://generativelanguage.googleapis.com/v1beta/decisions");
  expect((sent[0]!.init.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIza-test-not-a-real-key");
  const body = JSON.parse(String(sent[0]!.init.body));
  expect(body).toEqual({ model: "gemini-decision-2", input: "the message", questions: { pick: geminiDecisionQuestion(Q).question } });

  // The response Google's own CLI is tested on, beside a question of another kind we didn't ask.
  const theirs = parseGeminiDecisionResponse(fixture("google-cli-choice.json"), { route: { type: "choice", instructions: "Which queue should handle this request?", criteria: { billing: "Invoices or refunds", technical: "Bugs or outages", other: "Anything else" } } });
  expect(theirs.answers).toEqual({ route: { type: "choice", choice: "technical", confidence: 0.91, probabilities: { billing: 0.03, technical: 0.91, other: 0.06 } } });

  // The words count nothing but input; the answer names no model of its own, so the asked one is logged.
  const parsed = parseGeminiDecisionResponse(fixture("choice-ok.json"), { pick: geminiDecisionQuestion(Q).question });
  expect(parsed.model).toBeUndefined();
  expect(parsed.usage).toEqual({ total_tokens: 412, total_input_tokens: 412, total_output_tokens: 0 });

  // Unknown option or prototype property name is refused.
  expect(() => parseGeminiDecisionResponse(fixture("choice-unknown.json"), { pick: geminiDecisionQuestion(Q).question })).toThrow(GeminiDecisionError);
  expect(() => parseGeminiDecisionResponse({ answers: { pick: { type: "choice", choice: "toString" } } }, { pick: geminiDecisionQuestion(Q).question })).toThrow(GeminiDecisionError);

  // Validation guards: only a choice, of 2..255 options and safe keys.
  expect(() => validateGeminiDecisionQuestions({ q: { type: "noul", instructions: "ok" } } as never)).toThrow(GeminiDecisionError);
  expect(() => validateGeminiDecisionQuestions({ q: { type: "choice", instructions: "ok", criteria: { only: "one" } } })).toThrow(GeminiDecisionError);
  expect(() => validateGeminiDecisionQuestions({ q: { type: "choice", instructions: "ok", criteria: { "auto:1": "bad", ok: "good" } } })).toThrow(GeminiDecisionError);
  const many = { type: "choice" as const, instructions: "pick", criteria: Object.fromEntries(Array.from({ length: 256 }, (_, i) => [`o${i}`, "x"])) };
  expect(await createGeminiDecision({ key: () => "k", fetch: reply(200, {}) as typeof fetch }).ask({ input: "s", questions: { pick: many } }).catch((x: GeminiDecisionError) => x.why)).toBe("invalid");

  // Status mapping: Google returns 400 with "API key not valid" for invalid keys.
  for (const [status, why, resBody, headers] of [
    [400, "key", fixture("error-400-key.json"), {}],
    [400, "invalid", fixture("error-400-invalid.json"), {}],
    [400, "blocked", fixture("error-400-blocked.json"), {}],
    [200, "blocked", fixture("blocked.json"), {}],
    [401, "key", fixture("error-401-key.json"), {}],
    [403, "key", { error: { message: "forbidden" } }, {}],
    [422, "invalid", { error: { message: "unprocessable" } }, {}],
    [429, "rate", fixture("error-429.json"), { "retry-after": "3" }],
    [503, "server", {}, {}],
  ] as const) {
    const e = await createGeminiDecision({ key: () => "AIza-secret", fetch: reply(status, resBody, headers) as typeof fetch })
      .ask({ input: "secret body", questions: { pick: geminiDecisionQuestion(Q).question } })
      .catch((x: unknown) => x);
    expect(e).toBeInstanceOf(GeminiDecisionError);
    expect((e as GeminiDecisionError).why).toBe(why);
    if (status === 429) expect((e as GeminiDecisionError).retryAfterMs).toBe(3000);
    expect(String((e as Error).message)).not.toContain("AIza-secret");
    expect(String((e as Error).message)).not.toContain("secret body");
  }

  // Missing key: no network call at all.
  let called = false;
  const noKey = await createGeminiDecision({ key: () => undefined, fetch: (async () => ((called = true), new Response("{}"))) as unknown as typeof fetch })
    .ask({ input: "s", questions: { pick: geminiDecisionQuestion(Q).question } })
    .catch((x: unknown) => x);
  expect((noKey as GeminiDecisionError).why).toBe("key");
  expect(called).toBe(false);
});

test("bijective safe option-key mapping handles route-read colons, collisions, and hostile IDs", async () => {
  // Real route-read question carries `auto:<id>` keys.
  const rq = routeQuestion(
    { kind: "slack", text: "报销单帮我看一下", current: "main" },
    [
      { id: "main", name: "Ducter", about: "everything", autos: [{ id: "k_exp", title: "报销核对", about: "报销单" }] },
      { id: "home", name: "小家", about: "家务", autos: [] },
    ],
  );
  const { question, reverse } = geminiDecisionQuestion(rq);
  const keys = Object.keys(question.criteria);
  expect(keys.every((k) => /^[A-Za-z0-9_-]{1,64}$/.test(k))).toBe(true);
  const autoKey = [...reverse.entries()].find(([, orig]) => orig === "auto:k_exp")?.[0];
  expect(autoKey).toBeDefined();
  expect(autoKey).not.toContain(":");

  // Round-trip through backend restores exact original `auto:k_exp` option ID.
  const client = createGeminiDecision({
    key: () => "k",
    fetch: (async () =>
      new Response(JSON.stringify({ answers: { pick: { type: "choice", choice: autoKey, probabilities: { [autoKey!]: 0.94 }, confidence: 0.94 } } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch,
  });
  const reads: Bodies["decide_read"][] = [];
  const decide = createDecide({ backend: () => geminiDecisionBackend(client), now: () => 1_800_000_000_000, log: (b) => reads.push(b) });
  const res = await decide(rq);
  expect(res).toMatchObject({ pick: "auto:k_exp", backend: "gemini", p: 0.94, model: GEMINI_DECISION_MODEL });
  expect(reads[0]).toMatchObject({ door: "route", backend: "gemini", pick: "auto:k_exp" });
  expect(JSON.stringify(reads)).not.toContain("报销单帮我看一下");

  // Adversarial collision: existing option literally named `opt_0`, plus prototype names and spaces.
  const hostile: DecideQuestion = {
    ...Q,
    options: [
      { id: "opt_0", says: "already uses opt_0" },
      { id: "auto:colon", says: "contains colon" },
      { id: "toString", says: "prototype property" },
      { id: "has space", says: "contains space" },
    ],
    fallback: "opt_0",
  };
  const mapped = geminiDecisionQuestion(hostile);
  expect(Object.keys(mapped.question.criteria)).toEqual(["opt_0", "opt_1", "opt_2", "opt_3"]);
  expect(mapped.reverse.get("opt_0")).toBe("opt_0");
  expect(mapped.reverse.get("opt_1")).toBe("auto:colon");
  expect(mapped.reverse.get("opt_2")).toBe("toString");
  expect(mapped.reverse.get("opt_3")).toBe("has space");

  // Fewer than 2 options: falls back safely through createDecide without throwing or calling network.
  let netCalls = 0;
  const singleClient = createGeminiDecision({ key: () => "k", fetch: (async () => ((netCalls += 1), new Response("{}"))) as unknown as typeof fetch });
  const d2 = createDecide({ backend: () => geminiDecisionBackend(singleClient), now: () => 0 });
  expect(await d2({ ...Q, options: [{ id: "only", says: "one" }], fallback: "only" })).toMatchObject({ pick: "only", fell: "error", backend: "gemini" });
  expect(netCalls).toBe(0);
});

test("words Google's policy refuses are their own reason in the Log, and the door does what it did before", async () => {
  for (const [status, name] of [[200, "blocked.json"], [400, "error-400-blocked.json"]] as const) {
    const client = createGeminiDecision({ key: () => "k", fetch: (async () => new Response(JSON.stringify(fixture(name)), { status })) as unknown as typeof fetch });
    const reads: Bodies["decide_read"][] = [];
    const decide = createDecide({ backend: () => geminiDecisionBackend(client), now: () => 0, log: (b) => reads.push(b) });
    expect(await decide(Q)).toMatchObject({ pick: "partner", fell: "blocked", backend: "gemini" });
    expect(reads.map((x) => x.fell)).toEqual(["blocked"]);
  }
  // A malformed question or a bad key stays an error, not a refusal.
  const bad = createGeminiDecision({ key: () => "k", fetch: (async () => new Response(JSON.stringify(fixture("error-400-invalid.json")), { status: 400 })) as unknown as typeof fetch });
  expect(await createDecide({ backend: () => geminiDecisionBackend(bad), now: () => 0 })(Q)).toMatchObject({ pick: "partner", fell: "error" });
});

test("low confidence falls back on door (0.8) and thread answer (0.85) floors", async () => {
  const lowClient = createGeminiDecision({ key: () => "k", fetch: (async () => new Response(JSON.stringify(fixture("choice-low.json")), { status: 200 })) as unknown as typeof fetch });
  const decide = createDecide({ backend: () => geminiDecisionBackend(lowClient), now: () => 0 });
  const dq = doorQuestion({ auto: "报销核对", about: "报销单", channel: "#claim", who: "kai", text: "收到", files: [] });
  expect(await decide(dq)).toMatchObject({ pick: "work", fell: "low", said: "not", p: 0.59, backend: "gemini" });

  const ansClient = createGeminiDecision({
    key: () => "k",
    fetch: (async () =>
      new Response(JSON.stringify({ answers: { pick: { type: "choice", choice: "go", probabilities: { go: 0.8, not: 0.2 }, confidence: 0.8 } } }), { status: 200 })) as unknown as typeof fetch,
  });
  const decideAns = createDecide({ backend: () => geminiDecisionBackend(ansClient), now: () => 0 });
  const aq = threadAnswerQuestion({ id: "d1", taskId: "t1", question: "Open the fix PR?", goLabel: "Open PR" } as Bodies["decision"], "looks good");
  expect(await decideAns(aq)).toMatchObject({ pick: "not", fell: "low", said: "go", p: 0.8, backend: "gemini" });
});

test("key store: dedicated file in decide/gemini.key, never settings.json, ignores GEMINI_API_KEY env", () => {
  const dir = tempDir();
  const prevEnv = process.env.GEMINI_API_KEY;
  stops.push(() => void (prevEnv === undefined ? delete process.env.GEMINI_API_KEY : (process.env.GEMINI_API_KEY = prevEnv)));
  process.env.GEMINI_API_KEY = "AIza-env-should-be-ignored";

  const store = geminiDecisionKeyStore(dir);
  expect(store.has()).toBe(false);
  expect(store.get()).toBeUndefined();

  store.set("  AIza-test-not-a-real-key  ");
  expect(store.has()).toBe(true);
  expect(store.get()).toBe("AIza-test-not-a-real-key");
  if (process.platform !== "win32") expect(statSync(join(dir, "decide", "gemini.key")).mode & 0o777).toBe(0o600);
  expect(geminiDecisionKeyStore(dir).get()).toBe("AIza-test-not-a-real-key");

  store.set("");
  expect(store.has()).toBe(false);
  expect(geminiDecisionKeyStore(dir).has()).toBe(false);
});

test("settings: backward-compatible legacy Jev, non-destructive missing-key fallback, and Gemini switching", async () => {
  const dir = tempDir();
  const wasGate = process.env.DUCTER_DECIDE_JEV;
  stops.push(() => void (wasGate === undefined ? delete process.env.DUCTER_DECIDE_JEV : (process.env.DUCTER_DECIDE_JEV = wasGate)));
  delete process.env.DUCTER_DECIDE_JEV;

  // 1. Seed legacy settings.json (`decide: { jev: true }`) + Jev key; an older client still reads `jev` and `key`.
  jevKeyStore(dir).set("ts-legacy-key");
  writeFileSync(join(dir, SETTINGS_FILE), JSON.stringify({ decide: { jev: true } }, null, 2));
  const core1 = startCore({ dataDir: dir, port: 0, batchMs: 5 });
  stops.push(() => core1.stop());
  expect(core1.settings.decideBackend()).toBe("jev");
  expect(core1.settings.decideJev()).toBe(true);
  expect(core1.settings.get().decide).toEqual({ jev: true, key: true, backend: "jev", offered: true });

  // 2. Switching to Gemini requires a key first.
  core1.settings.set({ decide: { backend: "gemini" } });
  expect(core1.settings.decideBackend()).toBe("jev");

  // 3. Atomic patch sets key and switches backend to Gemini; key never leaks to settings view, settings.json, or Log.
  const GKEY = "AIza-test-gemini-key-0000";
  core1.settings.set({ decide: { geminiKey: GKEY, backend: "gemini" } });
  expect(core1.settings.decideBackend()).toBe("gemini");
  expect(core1.settings.decideJev()).toBe(false);
  expect(core1.settings.geminiDecideKey()).toBe(GKEY);
  expect(core1.settings.get().decide).toEqual({ jev: false, key: true, backend: "gemini", geminiKey: true, offered: true });
  expect(JSON.stringify(core1.settings.get())).not.toContain(GKEY);
  expect(readFileSync(join(dir, SETTINGS_FILE), "utf8")).not.toContain(GKEY);
  expect(JSON.stringify(core1.log.read({ limit: 1000 }))).not.toContain(GKEY);

  // 4. Legacy `jev: false` patch does NOT disable active Gemini backend.
  core1.settings.set({ decide: { jev: false } });
  expect(core1.settings.decideBackend()).toBe("gemini");

  // 5. Legacy `jev: true` switches back to Jev cleanly.
  core1.settings.set({ decide: { jev: true } });
  expect(core1.settings.decideBackend()).toBe("jev");
  expect(core1.settings.decideJev()).toBe(true);

  // 6. Switch back to Gemini, then clear key -> reverts to "model".
  core1.settings.set({ decide: { backend: "gemini" } });
  expect(core1.settings.decideBackend()).toBe("gemini");
  core1.settings.set({ decide: { geminiKey: "" } });
  expect(core1.settings.decideBackend()).toBe("model");
  expect(core1.settings.geminiDecideKey()).toBeUndefined();
  await core1.stop();

  // 7. Non-destructive read when disk says backend: "gemini" but gemini.key was removed externally.
  const rawOnDisk = JSON.stringify({ decide: { jev: false, backend: "gemini" } }, null, 2);
  writeFileSync(join(dir, SETTINGS_FILE), rawOnDisk);
  const core2 = startCore({ dataDir: dir, port: 0, batchMs: 5 });
  stops.push(() => core2.stop());
  expect(core2.settings.decideBackend()).toBe("model");
  expect(readFileSync(join(dir, SETTINGS_FILE), "utf8")).toBe(rawOnDisk);
});

test("settings: a saved key never switches by itself, and a cleared one only turns off its own backend", async () => {
  const wasGate = process.env.DUCTER_DECIDE_JEV;
  stops.push(() => void (wasGate === undefined ? delete process.env.DUCTER_DECIDE_JEV : (process.env.DUCTER_DECIDE_JEV = wasGate)));
  process.env.DUCTER_DECIDE_JEV = "1";
  // What the file says, the keys kept, the patch, who makes the calls after it.
  const J = "ts-not-a-real-key";
  const G = "gemini-not-a-real-key";
  for (const [file, keys, patch, after] of [
    // Nothing is picked by saving a key, not even when an old file still names a backend whose key was lost.
    [{}, "", { geminiKey: G }, "model"],
    [{ jev: true }, "", { key: J }, "model"],
    [{ jev: false, backend: "gemini" }, "", { geminiKey: G }, "model"],
    // Clearing one key leaves the other in use, and clearing the one in use goes back to the person's model.
    [{ jev: false, backend: "gemini" }, "jg", { key: "" }, "gemini"],
    [{ jev: true }, "jg", { geminiKey: "" }, "jev"],
    [{ jev: true }, "jg", { key: "" }, "model"],
    [{ jev: false, backend: "gemini" }, "jg", { geminiKey: "" }, "model"],
    // An older client sends only `jev`: false turns Jev off and leaves Gemini alone.
    [{ jev: true }, "j", { jev: false }, "model"],
    [{ jev: false, backend: "gemini" }, "jg", { jev: false }, "gemini"],
    [{ jev: false, backend: "gemini" }, "jg", { jev: true }, "jev"],
    [{ jev: false, backend: "gemini" }, "g", { jev: true }, "gemini"],
    // A key and its pick in one patch; a pick with no key changes nothing; `backend` wins over `jev`.
    [{ jev: true }, "j", { geminiKey: G, backend: "gemini" }, "gemini"],
    [{ jev: true }, "j", { backend: "gemini" }, "jev"],
    [{ jev: true }, "jg", { backend: "gemini", jev: true }, "gemini"],
    [{ jev: true }, "jg", { backend: "gemini", geminiKey: "" }, "jev"],
    [{ jev: false, backend: "gemini" }, "g", { backend: "model" }, "model"],
    [{ jev: true }, "j", { backend: "someone-else" as never }, "jev"],
  ] as const) {
    const dir = tempDir();
    if (keys.includes("j")) jevKeyStore(dir).set(J);
    if (keys.includes("g")) geminiDecisionKeyStore(dir).set(G);
    writeFileSync(join(dir, SETTINGS_FILE), JSON.stringify({ decide: file }));
    const core = startCore({ dataDir: dir, port: 0, batchMs: 5 });
    core.settings.set({ decide: patch });
    const said = JSON.stringify([file, keys, patch]);
    expect([said, core.settings.decideBackend()]).toEqual([said, after]);
    expect(core.settings.get().decide).toMatchObject({ jev: after === "jev", backend: after });
    // Saved as it stands: a key pasted later finds nothing waiting for it.
    core.settings.set({ decide: { key: J, geminiKey: G } });
    expect([said, core.settings.decideBackend()]).toEqual([said, after]);
    await core.stop();
  }
});

test("loopback: a local HTTP /v1beta/decisions + core restart recovery", async () => {
  const dir = tempDir();
  const seenHeaders: string[] = [];
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      if (new URL(req.url).pathname !== "/v1beta/decisions" || req.method !== "POST") return new Response("not found", { status: 404 });
      seenHeaders.push(req.headers.get("x-goog-api-key") ?? "");
      const body = (await req.json()) as { model: string; input: string; questions: { pick: { criteria: Record<string, string> } } };
      const pickKey = Object.keys(body.questions.pick.criteria).includes("none") ? "none" : Object.keys(body.questions.pick.criteria)[0]!;
      return Response.json({
        answers: { pick: { type: "choice", choice: pickKey, probabilities: { [pickKey]: 0.96 }, confidence: 0.96 } },
        usage: { total_tokens: 95, total_input_tokens: 95, total_output_tokens: 0 },
      });
    },
  });
  stops.push(() => server.stop(true));

  const base = `http://127.0.0.1:${server.port}`;
  const GKEY = "AIza-loopback-sandbox-key";

  // Round 1: configure via real core settings, execute live HTTP call, verify Log.
  const core1 = startCore({ dataDir: dir, port: 0, batchMs: 5 });
  stops.push(() => core1.stop());
  core1.settings.set({ decide: { geminiKey: GKEY, backend: "gemini" } });
  const decide1 = createDecide({
    backend: () => geminiDecisionBackend(createGeminiDecision({ key: () => core1.settings.geminiDecideKey(), base })),
    now: () => Date.now(),
    log: (b) => void core1.log.append({ stream: "looks", origin: "system", kind: "decide_read", body: b }),
  });
  const r1 = await decide1(Q);
  expect(r1).toMatchObject({ pick: "none", backend: "gemini", p: 0.96, model: GEMINI_DECISION_MODEL });
  await core1.stop();

  // Round 2: restart fresh core on the same dataDir -> persisted key, backend, and Log survive.
  const core2 = startCore({ dataDir: dir, port: 0, batchMs: 5 });
  stops.push(() => core2.stop());
  expect(core2.settings.decideBackend()).toBe("gemini");
  expect(core2.settings.geminiDecideKey()).toBe(GKEY);
  const decide2 = createDecide({
    backend: () => geminiDecisionBackend(createGeminiDecision({ key: () => core2.settings.geminiDecideKey(), base })),
    now: () => Date.now(),
    log: (b) => void core2.log.append({ stream: "looks", origin: "system", kind: "decide_read", body: b }),
  });
  const r2 = await decide2(Q);
  expect(r2).toMatchObject({ pick: "none", backend: "gemini", p: 0.96 });

  const logged = core2.log.read({ stream: "looks", kinds: ["decide_read"], limit: 10 }).map((e) => e.body as Bodies["decide_read"]);
  expect(logged).toHaveLength(2);
  expect(logged.every((x) => x.backend === "gemini" && x.pick === "none")).toBe(true);
  expect(seenHeaders).toEqual([GKEY, GKEY]);
  expect(JSON.stringify(logged)).not.toContain(GKEY);
});

test("the eval a contributor runs with their own key: cost said first, real reads through the port, a limit waited out, no key in what it prints or writes", async () => {
  const KEY = "gemini-eval-not-a-real-key";
  let calls = 0;
  let refuse = false;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      if (refuse) return Response.json(fixture("error-400-key.json"), { status: 400 });
      if (++calls === 1) return Response.json(fixture("error-429.json"), { status: 429, headers: { "retry-after": "0.05" } });
      const { questions } = (await req.json()) as { questions: { pick: { criteria: Record<string, string> } } };
      const ids = Object.keys(questions.pick.criteria).sort();
      return Response.json({ answers: { pick: { type: "choice", choice: ids[0], probabilities: Object.fromEntries(ids.map((k, i) => [k, i ? 0.02 : 0.96])), confidence: 0.96 } }, usage: { total_input_tokens: 300, input_tokens_by_modality: [{ modality: "text", tokens: 300 }], total_output_tokens: 0, total_tokens: 300 } });
    },
  });
  stops.push(() => server.stop(true));
  const out = tempDir();
  const run = async (...args: string[]) => {
    const p = Bun.spawn([process.execPath, join(import.meta.dir, "../../partner/eval/exp-routing.ts"), "--via", "port", "--backend", "gemini", ...args], {
      env: { ...process.env, GEMINI_API_KEY: KEY, DUCTER_GEMINI_DECISION_BASE: `http://127.0.0.1:${server.port}`, EXP_ROUTING_OUT: out },
      stdout: "pipe",
      stderr: "pipe",
    });
    const text = (await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()])).join("\n");
    return { code: await p.exited, text };
  };
  // More reads than places: each holds one place, and none waits for a second until its time is up.
  const r = await run("--e", "e1", "--repeat", "1", "--limit", "8", "--concurrency", "2");
  expect([r.code, r.text]).toEqual([0, expect.stringContaining("Fell back through the port: 0 (none)")]);
  expect(r.text.indexOf("on a paid key")).toBeLessThan(r.text.indexOf("# research/299"));
  expect(r.text).toContain("8 reads on gemini-decision-2");
  expect(r.text).toContain("Failed calls: GeminiDecision: rate (429) × 1.");
  expect(r.text).toContain("Input tokens per read: 300.");
  const written = readdirSync(out).map((f) => readFileSync(join(out, f), "utf8"));
  expect(written).toHaveLength(2);
  for (const x of [r.text, ...written]) expect(x).not.toContain(KEY);
  // A refused key stops at once and says so, without the key.
  refuse = true;
  const bad = await run("--e", "e2", "--repeat", "1", "--limit", "8", "--concurrency", "2");
  expect(bad.code).toBe(1);
  expect(bad.text).toContain("Gemini refused the key");
  expect(bad.text).not.toContain(KEY);
  expect(readdirSync(out)).toHaveLength(2);
}, 30_000);

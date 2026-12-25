// A client for Google's Gemini Decisions API, an opt-in typed backend for the decision port beside
// TypeSafe's Jev (issue #906, D969, D1158). The wire, as Google documents it (beta, read 2026-12-26 at
// https://aistudio.google.com/api-reference/decisions and /docs/decisions; its own clients agree: js-genai
// src/gaos/models/decisions, gemini-api-cli tests/contract/decide_test.go):
//
//   POST {base}/v1beta/decisions   x-goog-api-key: <the person's own key>
//   { "model": "gemini-decision-2", "input": <text>, "questions": { "<name>":
//     { "type": "choice", "instructions": "...", "criteria": { "<option>": "<what it means>" } } } }
//   -> { "answers": { "<name>": { "type": "choice", "choice": "<option>",
//       "probabilities": { "<option>": 0.98, ... }, "confidence": 0.99 } },
//     "usage": { "total_tokens": n, "total_input_tokens": n, "total_output_tokens": 0 } }
//   A blocked input: { "prompt_feedback": { "block_reason": "safety" | ... }, "answers": {} }, or HTTP 400
//   with error.code "safety", "blocklist", ... (the two pages differ; both are read).
//   400 (API key invalid) / 401 / 403: the key; other 400 / 422: a malformed question; 429: the rate.
//
// The API also has `noul` and `score` questions; no door asks one, so only `choice` (2 to 255 options)
// is here. It writes no text. No live call has been made from Ducter: a preview.
// The key is the person's own, pasted in Settings and kept in its own file; this file never reads any
// other credential (no env var, no keys.env) and never logs the key or the words.
import { decideKeyStore, type DecideKeyStore } from "./decide-key.ts";

export const GEMINI_DECISION_BASE = "https://generativelanguage.googleapis.com";
/** Google's newer one: its page says more accurate and faster than gemini-decision-1 at the same price, and
 *  every example in the guide asks it. DUCTER_GEMINI_DECISION_MODEL pins the other for a comparison. */
export const GEMINI_DECISION_MODEL = "gemini-decision-2";
/** As Jev's; past this the port falls back to the door's old behaviour. Not measured from Ducter yet. */
export const GEMINI_DECISION_TIMEOUT_MS = 3_000;
/** Clipped well inside the context limit, matching Jev's bound for CJK-heavy messages. */
export const GEMINI_DECISION_INPUT_CHARS = 24_000;

const SAFE_KEY = /^[A-Za-z0-9_-]{1,64}$/;
/** Error codes of an HTTP 400 that says the input was refused, not malformed: docs/decisions names the
 *  first five, Google's own CLI (gemini-api-cli, decide_retry.go) reads all seven the same way. */
const BLOCKED_CODES = new Set(["safety", "prohibited_content", "blocklist", "image_safety", "content_blocked", "jailbreak", "model_armor"]);
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export interface GeminiDecisionQuestion {
  type: "choice";
  instructions: string;
  criteria: Record<string, string>;
}
export interface GeminiDecisionAnswer {
  type: "choice";
  choice: string;
  probabilities?: Record<string, number>;
  confidence?: number;
}

export interface GeminiDecisionResponse {
  model?: string;
  answers: Record<string, GeminiDecisionAnswer>;
  usage?: { total_tokens?: number; total_input_tokens?: number; total_output_tokens?: number };
}

export interface GeminiDecisionClient {
  ask(req: { input: string; questions: Record<string, GeminiDecisionQuestion> }, signal?: AbortSignal): Promise<GeminiDecisionResponse>;
}

/** Why a call failed, in words safe for a log line (never the key, never the input). */
export class GeminiDecisionError extends Error {
  constructor(
    readonly why: "key" | "invalid" | "blocked" | "rate" | "server" | "network" | "shape",
    readonly status?: number,
    readonly retryAfterMs?: number,
  ) {
    super(`GeminiDecision: ${why}${status ? ` (${status})` : ""}`);
  }
}

export function validateGeminiDecisionQuestions(qs: Record<string, GeminiDecisionQuestion>): void {
  const names = Object.keys(qs);
  if (!names.length || names.length > 1000) throw new GeminiDecisionError("invalid");
  for (const n of names) {
    if (!SAFE_KEY.test(n)) throw new GeminiDecisionError("invalid");
    const q = qs[n]!;
    if (typeof q.instructions !== "string" || !q.instructions.trim()) throw new GeminiDecisionError("invalid");
    if (q.type !== "choice" || !q.criteria || typeof q.criteria !== "object" || Array.isArray(q.criteria)) throw new GeminiDecisionError("invalid");
    const keys = Object.keys(q.criteria);
    if (keys.length < 2 || keys.length > 255) throw new GeminiDecisionError("invalid");
    for (const k of keys) if (!SAFE_KEY.test(k) || typeof q.criteria[k] !== "string") throw new GeminiDecisionError("invalid");
  }
}

/** Reads the answers, refusing anything outside the documented shape (no guessing at a pick). */
export function parseGeminiDecisionResponse(j: unknown, asked: Record<string, GeminiDecisionQuestion>, fallbackModel?: string): GeminiDecisionResponse {
  if (!j || typeof j !== "object") throw new GeminiDecisionError("shape");
  const o = j as { model?: unknown; answers?: unknown; usage?: unknown; prompt_feedback?: { block_reason?: unknown } | null };
  // The input policy refused the words: nothing was judged and the answers are empty.
  if (o.prompt_feedback?.block_reason) throw new GeminiDecisionError("blocked");
  if (!o.answers || typeof o.answers !== "object" || Array.isArray(o.answers)) throw new GeminiDecisionError("shape");
  const rawAnswers = o.answers as Record<string, unknown>;
  const answers: Record<string, GeminiDecisionAnswer> = {};
  const num01 = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1;
  for (const [name, q] of Object.entries(asked)) {
    if (!hasOwn(rawAnswers, name)) throw new GeminiDecisionError("shape");
    const a = rawAnswers[name] as Record<string, unknown> | undefined;
    if (!a || typeof a !== "object" || Array.isArray(a)) throw new GeminiDecisionError("shape");
    if (typeof a.choice !== "string" || !hasOwn(q.criteria, a.choice)) throw new GeminiDecisionError("shape");
    const probs =
      a.probabilities && typeof a.probabilities === "object" && !Array.isArray(a.probabilities)
        ? Object.fromEntries(Object.entries(a.probabilities as Record<string, unknown>).filter(([k, v]) => hasOwn(q.criteria, k) && num01(v)) as [string, number][])
        : undefined;
    answers[name] = {
      type: "choice",
      choice: a.choice,
      ...(probs && Object.keys(probs).length ? { probabilities: probs } : {}),
      ...(num01(a.confidence) ? { confidence: a.confidence } : {}),
    };
  }
  const u = o.usage as { total_tokens?: unknown; total_input_tokens?: unknown; total_output_tokens?: unknown } | undefined;
  const usage =
    u && typeof u === "object" && !Array.isArray(u)
      ? {
          ...(typeof u.total_tokens === "number" && Number.isFinite(u.total_tokens) ? { total_tokens: u.total_tokens } : {}),
          ...(typeof u.total_input_tokens === "number" && Number.isFinite(u.total_input_tokens) ? { total_input_tokens: u.total_input_tokens } : {}),
          ...(typeof u.total_output_tokens === "number" && Number.isFinite(u.total_output_tokens) ? { total_output_tokens: u.total_output_tokens } : {}),
        }
      : undefined;
  const model = typeof o.model === "string" && o.model.trim() ? o.model : fallbackModel;
  return { ...(model ? { model } : {}), answers, ...(usage && Object.keys(usage).length ? { usage } : {}) };
}

export function createGeminiDecision(o: { key: () => string | undefined; base?: string; model?: string; fetch?: typeof fetch }): GeminiDecisionClient {
  const f = o.fetch ?? fetch;
  return {
    async ask(req, signal) {
      const key = o.key()?.trim();
      if (!key) throw new GeminiDecisionError("key");
      validateGeminiDecisionQuestions(req.questions);
      const model = o.model ?? GEMINI_DECISION_MODEL;
      let res: Response;
      try {
        res = await f(`${(o.base ?? GEMINI_DECISION_BASE).replace(/\/+$/, "")}/v1beta/decisions`, {
          method: "POST",
          headers: { "x-goog-api-key": key, "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ model, input: req.input.slice(0, GEMINI_DECISION_INPUT_CHARS), questions: req.questions }),
          ...(signal ? { signal } : {}),
        });
      } catch {
        throw new GeminiDecisionError("network");
      }
      if (res.status === 401 || res.status === 403) throw new GeminiDecisionError("key", res.status);
      if (res.status === 400) {
        // Google returns HTTP 400 with "API key not valid" for invalid keys (see api-key.ts).
        const text = await res.text().catch(() => "");
        let msg = text;
        let code: unknown;
        try {
          const parsed = JSON.parse(text) as { error?: { message?: unknown; code?: unknown }; message?: unknown };
          code = parsed?.error?.code;
          msg = String(parsed?.error?.message ?? parsed?.message ?? text);
        } catch {
          /* plain text body */
        }
        if (typeof code === "string" && BLOCKED_CODES.has(code)) throw new GeminiDecisionError("blocked", 400);
        if (/api[ _-]?key/i.test(msg)) throw new GeminiDecisionError("key", 400);
        throw new GeminiDecisionError("invalid", 400);
      }
      if (res.status === 422) throw new GeminiDecisionError("invalid", 422);
      if (res.status === 429) {
        const s = Number(res.headers.get("retry-after"));
        throw new GeminiDecisionError("rate", 429, Number.isFinite(s) && s > 0 ? s * 1000 : undefined);
      }
      if (!res.ok) throw new GeminiDecisionError("server", res.status);
      let j: unknown;
      try {
        j = await res.json();
      } catch {
        throw new GeminiDecisionError("shape", res.status);
      }
      return parseGeminiDecisionResponse(j, req.questions, model);
    },
  };
}

// ---------- the person's own key, kept on the home ----------

/** D1158: the store both typed backends share (decide-key.ts), at <home>/decide/gemini.key. */
export const geminiDecisionKeyStore = (dir: string): DecideKeyStore => decideKeyStore(dir, "gemini");

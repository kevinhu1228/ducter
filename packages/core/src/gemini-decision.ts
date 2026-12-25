// A client for Google's Gemini Decisions API (gemini-decision-1), an opt-in typed backend for the
// decision port alongside TypeSafe's Jev (issue #906, D969). The wire, as documented at
// https://ai.google.dev/api/decisions:
//
//   POST {base}/v1beta/decisions   x-goog-api-key: <the person's own key>
//   { "model": "gemini-decision-1", "input": <text>, "questions": { "<name>":
//     { "type": "choice", "instructions": "...", "criteria": { "<option>": "<what it means>" } }
//     | { "type": "noul", "instructions": "..." }
//     | { "type": "score", "instructions": "...", "criteria": { "<level>": "<what it means>" } } } }
//   -> { "answers": { "<name>": { "type": "choice", "choice": "<option>",
//       "probabilities": { "<option>": 0.98, ... }, "confidence": 0.99 }
//       | { "type": "noul", "noul": 0.99, "confidence": 0.99 }
//       | { "type": "score", "score": 2.4, "probabilities": { ... }, "confidence": 0.8 } },
//     "usage": { "total_tokens": n, "total_input_tokens": n, "total_output_tokens": 0 } }
//   400 (API key invalid) / 401 / 403: the key; other 400 / 422: malformed question; 429: rate.
//
// It generates zero output tokens and evaluates in one pass (~150-250 ms). A choice takes 2 to 255
// options; keys in `questions` and `criteria` are safe identifier slugs ([A-Za-z0-9_-]{1,64}).
// The key is the person's own, kept in its own 0600 file in the home's data folder; this file never
// reads any other credential (no env var, no keys.env) and never logs the key or the message words.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const GEMINI_DECISION_BASE = "https://generativelanguage.googleapis.com";
export const GEMINI_DECISION_MODEL = "gemini-decision-1";
/** Single-pass prefill (~150-250 ms); past this the port falls back to the door's old behaviour. */
export const GEMINI_DECISION_TIMEOUT_MS = 3_000;
/** Clipped well inside the context limit, matching Jev's bound for CJK-heavy messages. */
export const GEMINI_DECISION_INPUT_CHARS = 24_000;

const SAFE_KEY = /^[A-Za-z0-9_-]{1,64}$/;
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export type GeminiDecisionQuestion =
  | { type: "choice"; instructions: string; criteria: Record<string, string> }
  | { type: "noul"; instructions: string }
  | { type: "score"; instructions: string; criteria: Record<string, string> };

export type GeminiDecisionAnswer =
  | { type: "choice"; choice: string; probabilities?: Record<string, number>; confidence?: number }
  | { type: "noul"; noul: number; confidence?: number }
  | { type: "score"; score: number; probabilities?: Record<string, number>; confidence?: number };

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
    readonly why: "key" | "invalid" | "rate" | "server" | "network" | "shape",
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
    if (q.type === "choice" || q.type === "score") {
      if (!q.criteria || typeof q.criteria !== "object" || Array.isArray(q.criteria)) throw new GeminiDecisionError("invalid");
      const keys = Object.keys(q.criteria);
      if (keys.length < 2 || keys.length > 255) throw new GeminiDecisionError("invalid");
      for (const k of keys) {
        if (!SAFE_KEY.test(k) || typeof q.criteria[k] !== "string") throw new GeminiDecisionError("invalid");
      }
    } else if (q.type === "noul") {
      if ("criteria" in q && (q as { criteria?: unknown }).criteria !== undefined) throw new GeminiDecisionError("invalid");
    } else {
      throw new GeminiDecisionError("invalid");
    }
  }
}

/** Reads the answers, refusing anything outside the documented shape (no guessing at a pick). */
export function parseGeminiDecisionResponse(j: unknown, asked: Record<string, GeminiDecisionQuestion>, fallbackModel?: string): GeminiDecisionResponse {
  if (!j || typeof j !== "object") throw new GeminiDecisionError("shape");
  const o = j as { model?: unknown; answers?: unknown; usage?: unknown };
  if (!o.answers || typeof o.answers !== "object" || Array.isArray(o.answers)) throw new GeminiDecisionError("shape");
  const rawAnswers = o.answers as Record<string, unknown>;
  const answers: Record<string, GeminiDecisionAnswer> = {};
  const num01 = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1;
  for (const [name, q] of Object.entries(asked)) {
    if (!hasOwn(rawAnswers, name)) throw new GeminiDecisionError("shape");
    const a = rawAnswers[name] as Record<string, unknown> | undefined;
    if (!a || typeof a !== "object" || Array.isArray(a)) throw new GeminiDecisionError("shape");
    if (q.type === "choice") {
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
    } else if (q.type === "noul") {
      if (!num01(a.noul)) throw new GeminiDecisionError("shape");
      answers[name] = {
        type: "noul",
        noul: a.noul,
        ...(num01(a.confidence) ? { confidence: a.confidence } : {}),
      };
    } else {
      if (typeof a.score !== "number" || !Number.isFinite(a.score)) throw new GeminiDecisionError("shape");
      const probs =
        a.probabilities && typeof a.probabilities === "object" && !Array.isArray(a.probabilities)
          ? Object.fromEntries(Object.entries(a.probabilities as Record<string, unknown>).filter(([k, v]) => hasOwn(q.criteria, k) && num01(v)) as [string, number][])
          : undefined;
      answers[name] = {
        type: "score",
        score: a.score,
        ...(probs && Object.keys(probs).length ? { probabilities: probs } : {}),
        ...(num01(a.confidence) ? { confidence: a.confidence } : {}),
      };
    }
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
        try {
          const parsed = JSON.parse(text) as { error?: { message?: unknown }; message?: unknown };
          msg = String(parsed?.error?.message ?? parsed?.message ?? text);
        } catch {
          /* plain text body */
        }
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

/**
 * The key the person provided for Gemini Decision, in its own file (0600) in the home's data
 * folder: never in settings.json, the Log or a frame. Nothing else is read for it: no environment
 * variable, no other tool's credentials.
 */
export function geminiDecisionKeyStore(dir: string): { get(): string | undefined; set(key: string | undefined): void; has(): boolean } {
  const file = join(dir, "decide", "gemini.key");
  let cached: string | undefined | null = null;
  const get = () => {
    if (cached !== null) return cached;
    try {
      cached = existsSync(file) ? readFileSync(file, "utf8").trim() || undefined : undefined;
    } catch {
      cached = undefined;
    }
    return cached;
  };
  return {
    get,
    has: () => !!get(),
    set(key) {
      const k = key?.trim();
      if (!k) {
        rmSync(file, { force: true });
        cached = undefined;
        return;
      }
      mkdirSync(join(dir, "decide"), { recursive: true, mode: 0o700 });
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, `${k}\n`, { mode: 0o600 });
      chmodSync(tmp, 0o600);
      renameSync(tmp, file);
      cached = k;
    },
  };
}

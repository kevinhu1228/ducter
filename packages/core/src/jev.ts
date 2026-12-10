// D-PENDING-DECIDEPORT: a client for TypeSafe AI's System One API (Jev), the decision port's opt-in
// backend. The wire, as the vendor documents it (research/299 §0; the Databricks serving page and the
// Nowledge Mem team's notes from its production use since 2026-09-28):
//
//   POST {base}/v1/systemone   Authorization: Bearer <the person's own key>
//   { "model": "jev-latest", "state": <text>, "questions": { "<name>": { "type": "choice" | "noul" | "score",
//     "instructions": "...", "criteria": { "<option>": "<what it means>" } | { "true": "...", "false": "..." } | ["level", ...] } } }
//   → { "model": "jev-1.x", "answers": { "<name>": { "type": "choice", "choice": "<option>",
//       "probabilities": { "<option>": 0.97, ... }, "confidence": 0.97 } | { "type": "noul", "noul": 0.98 }
//       | { "type": "score", "score": 2.4, "legend": {...}, "probabilities": [...], "confidence": 0.8 } },
//     "usage": { "input_tokens": n, "output_tokens": 0 } }
//   422: { "detail": [...] } (a malformed question); 401/403: the key; 429: the rate (Retry-After).
//
// It generates no text and is evaluated in one pass, 70–500 ms. A choice takes 1 to 255 options, a
// score 1 to 10 levels; the state at most 32k tokens (Chinese is about one token a character).
// The key is the person's own, pasted in Settings and kept in its own file; this file never reads
// any other credential and never logs the key or the words.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const JEV_BASE = "https://api.typesafe.ai";
export const JEV_MODEL = "jev-latest";
/** The vendor says 70–500 ms; past this the port falls back to the door's old behaviour. */
export const JEV_TIMEOUT_MS = 3_000;
/** The state is clipped well inside the 32k-token limit, counting a character as a token (CJK). */
export const JEV_STATE_CHARS = 24_000;

export type JevQuestion =
  | { type: "choice"; instructions?: string; criteria: Record<string, string | null> }
  | { type: "noul"; instructions?: string; criteria?: { true?: string; false?: string } }
  | { type: "score"; instructions?: string; criteria: string[] };
export type JevAnswer =
  | { type: "choice"; choice: string; probabilities?: Record<string, number>; confidence?: number }
  | { type: "noul"; noul: number }
  | { type: "score"; score: number; legend?: Record<string, string>; probabilities?: number[]; confidence?: number };
export interface JevResponse {
  model?: string;
  answers: Record<string, JevAnswer>;
  usage?: { input_tokens?: number; output_tokens?: number };
}
export interface JevClient {
  ask(req: { state: string; questions: Record<string, JevQuestion> }, signal?: AbortSignal): Promise<JevResponse>;
}

/** Why a call failed, in words safe for a log line (never the key, never the state). */
export class JevError extends Error {
  constructor(
    readonly why: "key" | "invalid" | "rate" | "server" | "network" | "shape",
    readonly status?: number,
    readonly retryAfterMs?: number,
  ) {
    super(`Jev: ${why}${status ? ` (${status})` : ""}`);
  }
}

export function validateJevQuestions(qs: Record<string, JevQuestion>): void {
  const names = Object.keys(qs);
  if (!names.length) throw new JevError("invalid");
  for (const n of names) {
    const q = qs[n]!;
    if (q.type === "choice") {
      const k = Object.keys(q.criteria ?? {}).length;
      if (k < 1 || k > 255) throw new JevError("invalid");
    } else if (q.type === "score") {
      if (!Array.isArray(q.criteria) || q.criteria.length < 1 || q.criteria.length > 10) throw new JevError("invalid");
    } else if (q.type === "noul") {
      if (!q.instructions && !q.criteria?.true && !q.criteria?.false) throw new JevError("invalid");
    } else throw new JevError("invalid");
  }
}

/** Reads the answers, refusing anything that isn't the documented shape (no guessing at a pick). */
export function parseJevResponse(j: unknown, asked: Record<string, JevQuestion>): JevResponse {
  if (!j || typeof j !== "object") throw new JevError("shape");
  const o = j as { model?: unknown; answers?: unknown; usage?: unknown };
  if (!o.answers || typeof o.answers !== "object") throw new JevError("shape");
  const answers: Record<string, JevAnswer> = {};
  for (const [name, q] of Object.entries(asked)) {
    const a = (o.answers as Record<string, unknown>)[name] as Record<string, unknown> | undefined;
    if (!a || typeof a !== "object") throw new JevError("shape");
    const num = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1;
    if (q.type === "choice") {
      if (typeof a.choice !== "string" || !(a.choice in q.criteria)) throw new JevError("shape");
      const probs = a.probabilities && typeof a.probabilities === "object" && !Array.isArray(a.probabilities) ? Object.fromEntries(Object.entries(a.probabilities as Record<string, unknown>).filter(([, v]) => num(v)) as [string, number][]) : undefined;
      answers[name] = { type: "choice", choice: a.choice, ...(probs ? { probabilities: probs } : {}), ...(num(a.confidence) ? { confidence: a.confidence as number } : {}) };
    } else if (q.type === "noul") {
      if (!num(a.noul)) throw new JevError("shape");
      answers[name] = { type: "noul", noul: a.noul as number };
    } else {
      if (typeof a.score !== "number" || !Number.isFinite(a.score)) throw new JevError("shape");
      answers[name] = { type: "score", score: a.score, ...(num(a.confidence) ? { confidence: a.confidence as number } : {}) };
    }
  }
  const u = o.usage as { input_tokens?: unknown; output_tokens?: unknown } | undefined;
  return { ...(typeof o.model === "string" ? { model: o.model } : {}), answers, ...(u && typeof u === "object" ? { usage: { ...(typeof u.input_tokens === "number" ? { input_tokens: u.input_tokens } : {}), ...(typeof u.output_tokens === "number" ? { output_tokens: u.output_tokens } : {}) } } : {}) };
}

export function createJev(o: { key: () => string | undefined; base?: string; model?: string; fetch?: typeof fetch }): JevClient {
  const f = o.fetch ?? fetch;
  return {
    async ask(req, signal) {
      const key = o.key()?.trim();
      if (!key) throw new JevError("key");
      validateJevQuestions(req.questions);
      let res: Response;
      try {
        res = await f(`${(o.base ?? JEV_BASE).replace(/\/+$/, "")}/v1/systemone`, {
          method: "POST",
          headers: { authorization: `Bearer ${key}`, "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ model: o.model ?? JEV_MODEL, state: req.state.slice(0, JEV_STATE_CHARS), questions: req.questions }),
          ...(signal ? { signal } : {}),
        });
      } catch {
        throw new JevError("network");
      }
      if (res.status === 401 || res.status === 403) throw new JevError("key", res.status);
      if (res.status === 422 || res.status === 400) throw new JevError("invalid", res.status);
      if (res.status === 429) {
        const s = Number(res.headers.get("retry-after"));
        throw new JevError("rate", 429, Number.isFinite(s) && s > 0 ? s * 1000 : undefined);
      }
      if (!res.ok) throw new JevError("server", res.status);
      let j: unknown;
      try {
        j = await res.json();
      } catch {
        throw new JevError("shape", res.status);
      }
      return parseJevResponse(j, req.questions);
    },
  };
}

// ---------- the person's own key, kept on the home ----------

/**
 * The key the person pasted in Settings, in its own file (0600) in the home's data folder: never in
 * settings.json, the Log or a frame. Nothing else is read for it: no environment variable, no other
 * tool's credentials.
 */
export function jevKeyStore(dir: string): { get(): string | undefined; set(key: string | undefined): void; has(): boolean } {
  const file = join(dir, "decide", "jev.key");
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

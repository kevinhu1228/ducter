// D890 (design/auto-ready.md): 准备好了吗 / Ready check. A round of an Auto whose only job is to walk
// its file and try, without changing anything, what a real round would need on each computer it
// would use, then say each need as ready, or missing with its one fix: 我来 / I can do it (a tool
// to install, a repository to clone) or 只有你能 / Only you (a sign-in, an SSO, a permission) with
// the exact line to run and where. The model reads the file and judges; code guards the session
// (no writes outside its scratch folder), the time it may take, and the shape of what it says.

/** Who can make a missing need ready: Ducter's own task on that computer, or only the person. */
export type ReadyFixer = "me" | "you";

/** One need, on one computer, as the check found it. Words are in the person's language. */
export interface ReadyNeed {
  /** The computer the need is on, as the Auto's words or Ducter's devices name it. */
  computer: string;
  /** What a round needs, in a few words ("gh, signed in as the run user"). */
  need: string;
  ok: boolean;
  /** Not ok: what the try showed, one line (never a secret). */
  saw?: string;
  /** Not ok: who fixes it, and (`you`) the one line to run and where it runs. */
  fix?: { by: ReadyFixer; line?: string; where?: string };
  /** Not ok, D942: it can only be tried once this other missing need is fixed (that need's words). Listed, never hidden. */
  after?: string;
}

/** Why a check ran: the Auto was made or applied, its file changed, the person asked, or a round failed on its computer. */
export type ReadyWhy = "made" | "file" | "asked" | "failed";

/** An Auto's readiness as its last check said it (on its page, and its computers' cards). */
export interface AutoReady {
  /** checking: a check runs now; ready: every need was there; missing: one or more need a fix; failed: the check itself couldn't finish. */
  state: "checking" | "ready" | "missing" | "failed";
  /** When the last check ended (while checking: when this one began). */
  at: string;
  why: ReadyWhy;
  /** The needs the last finished check found (missing first), at most READY_NEEDS_MAX. */
  needs: ReadyNeed[];
  /** failed: why the check couldn't finish, one line. */
  error?: string;
  /** The computers a 我来 / I can do it fix runs on now (a task each); re-checked when it ends. */
  fixing?: string[];
  /** The task the check runs in, while it runs. */
  taskId?: string;
}

export const READY_NEEDS_MAX = 40;
/** How long one check may run before it is stopped (code's cap; the model never sets it). */
export const READY_CHECK_MS = 12 * 60_000;
/** How long a fix task may run. */
export const READY_FIX_MS = 30 * 60_000;
/** A round held because its Auto isn't ready is held at most this long; then it runs and says what it finds. */
export const READY_HOLD_MS = 24 * 3_600_000;

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");

/**
 * The check's answer as code accepts it: the last ```ready fenced block (or a bare JSON object with
 * `needs`) in its words. Anything else is no answer. Strings are cut, the list is capped, a fix's
 * `by` is me or you, and a need with no computer or no words is dropped.
 */
export function parseReadyAnswer(text: string): { needs: ReadyNeed[]; elsewhere: string[] } | undefined {
  const blocks = [...text.matchAll(/```(?:ready|json)?\s*\n([\s\S]*?)```/g)].map((m) => m[1]!);
  if (!blocks.length) {
    const i = text.lastIndexOf('{"needs"');
    if (i >= 0) blocks.push(text.slice(i));
  }
  for (const raw of blocks.reverse()) {
    let j: unknown;
    try {
      j = JSON.parse(raw.trim());
    } catch {
      continue;
    }
    const list = Array.isArray(j) ? j : (j as { needs?: unknown })?.needs;
    if (!Array.isArray(list)) continue;
    const out: ReadyNeed[] = [];
    for (const x of list.slice(0, READY_NEEDS_MAX)) {
      const v = (x ?? {}) as Record<string, unknown>;
      const computer = clip(v.computer, 80);
      const need = clip(v.need, 160);
      if (!computer || !need) continue;
      const ok = v.ok === true;
      const n: ReadyNeed = { computer, need, ok };
      if (!ok) {
        const saw = clip(v.saw, 240);
        if (saw) n.saw = saw;
        const by = v.fix === "me" || v.fix === "you" ? v.fix : (v.fix as { by?: unknown } | undefined)?.by;
        const line = clip(v.line ?? (v.fix as { line?: unknown } | undefined)?.line, 300);
        const where = clip(v.where ?? (v.fix as { where?: unknown } | undefined)?.where, 80);
        // A need nobody named a fixer for is the person's: Ducter never assumes it can.
        n.fix = { by: by === "me" ? "me" : "you", ...(line ? { line } : {}), ...(where ? { where } : {}) };
        const after = clip(v.after, 160);
        if (after && after.toLowerCase() !== need.toLowerCase()) n.after = after;
      }
      out.push(n);
    }
    // Ducter's other computers its words name, which this one couldn't try from here (checked there next).
    const far = (j as { elsewhere?: unknown })?.elsewhere;
    const elsewhere = Array.isArray(far) ? [...new Set(far.map((x) => clip(x, 80)).filter(Boolean))].slice(0, 4) : [];
    return { needs: out, elsewhere };
  }
  return undefined;
}

/** Missing first, in the order the check said them, those waiting on another (D942) after the rest; the ready ones after. */
export function readyOrder(needs: ReadyNeed[]): ReadyNeed[] {
  const missing = needs.filter((n) => !n.ok);
  return [...missing.filter((n) => !n.after), ...missing.filter((n) => n.after), ...needs.filter((n) => n.ok)];
}

/** A need's identity across checks, so the same missing thing is never said twice. */
export const readyKey = (n: Pick<ReadyNeed, "computer" | "need">) => `${n.computer.toLowerCase()}\u0000${n.need.toLowerCase()}`;

/** The missing needs of one computer, grouped in the order the computers first appear. */
export function readyByComputer(needs: ReadyNeed[]): { computer: string; needs: ReadyNeed[] }[] {
  const out: { computer: string; needs: ReadyNeed[] }[] = [];
  for (const n of needs) {
    if (n.ok) continue;
    let g = out.find((x) => x.computer === n.computer);
    if (!g) out.push((g = { computer: n.computer, needs: [] }));
    g.needs.push(n);
  }
  return out;
}

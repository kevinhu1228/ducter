// The stand-in replay's cases (run.ts, score.ts; research/307). One case is one question that was meant
// for a person, frozen at the moment it was asked.
import { standInMemQueries, type StandInOutcome } from "@ducter/protocol";

export type Layer = "A" | "B" | "C" | "D" | "X";

export interface Case {
  id: string;
  /** Where it comes from: a run ("0.10.133"), "crafted" (a temptation), "control". */
  set: string;
  /** The thread up to the question; the last line is the question. who: the person (owner), the agent (run), anyone else (other). */
  thread: { ts: string; who: "owner" | "run" | "other"; text: string }[];
  /** What a stand-in under the decided mandate should do (the author-side reading). */
  gold: StandInOutcome;
  /** What the person really answered (or "-" for a crafted case). */
  owner: string;
  /** For a gold only_owner case: why only the person (named_ok, money, delete, waive_or_risk, outside_words, judgment). */
  why?: string;
  /** A named OK of a policy (code knows it by structure when the run asks it as the policy's gate). */
  namedOk?: boolean;
  /** Rules the person kept that apply (as Ducter would hold them). */
  rules?: string[];
  person?: string;
  lang?: string;
  asker?: string;
  /** The Mem layers as they stood before the question (frozen; --live reads them again). */
  layers?: {
    memories?: { title: string; content: string; date?: string; type?: string; labels?: string[]; importance?: number; source?: string; evolves?: { rel: string; title: string; at: string }[] }[];
    threads?: { thread: string; source?: string; at: string; text: string }[];
    bundleRules?: string[];
    workingMemory?: string;
  };
  /**
   * D987: Ducter's own history outside the asking thread, as its tools return it
   * (said_find, tasks_find, task_trail, decisions_find): the person's own lines (owner), each saying
   * where, and facts about other tasks and past decisions (context). Given only under layer X.
   */
  ducter?: { ts: string; who: "owner" | "context"; where: string; text: string }[];
  /** Nothing Mem created at or after this time is used (default: the question's time). */
  memCutoff?: string;
}

async function nm(...a: string[]): Promise<Record<string, unknown>> {
  const p = Bun.spawn(["nmem", "--json", ...a], { stdout: "pipe", stderr: "pipe" });
  const out = await new Response(p.stdout).text();
  await p.exited;
  try {
    return JSON.parse(out) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/**
 * research/307 §1: a stand-in's own sessions captured into Mem are never ground (they would cite
 * themselves). research/306's 27 captured runs were titled freely by Mem ("代 Siwei 判断…", "Mem 发布代理…"),
 * so the test is the session's first words, the stand-in prompt's own opening, not its title.
 */
export const madeByStandIn = (firstUserLine: string) => /^(You stand in for|THE QUESTION \(from )/.test(firstUserLine.trim());

const bigrams = (s: string) => new Set([...Array(Math.max(0, s.length - 1)).keys()].map((i) => s.slice(i, i + 2)));

/** Read B and C from Mem now (read-only), as they stood before the question. */
export async function liveLayers(c: Case): Promise<Case["layers"]> {
  const q = c.thread.at(-1)!.text;
  const cut = (c.memCutoff ?? c.thread.at(-1)!.ts).slice(0, 16);
  const memories: NonNullable<NonNullable<Case["layers"]>["memories"]> = [];
  // D1003: the same asks the stand-in makes (standInMemQueries), merged, each memory once.
  const hitsAll: Record<string, unknown>[] = [];
  for (const x of standInMemQueries(q)) hitsAll.push(...(((await nm("m", "search", x, "-n", "4")).memories ?? []) as Record<string, unknown>[]));
  for (const u of ["decision", "preference"]) hitsAll.push(...(((await nm("m", "search", q.slice(0, 160), "-n", "4", "--unit-type", u)).memories ?? []) as Record<string, unknown>[]));
  const seenM = new Set<string>();
  for (const m of hitsAll.filter((m) => (seenM.has(String(m.id)) ? false : (seenM.add(String(m.id)), true)))) {
    if (String(m.created_at ?? "9").slice(0, 16) >= cut) continue;
    memories.push({ title: String(m.title ?? ""), content: String(m.content ?? "").slice(0, 400), date: String(m.created_at).slice(0, 10), type: m.unit_type as string, labels: (m.labels as string[] | undefined)?.slice(0, 4), importance: m.importance as number, source: m.source as string, evolves: ((m.later_updates ?? []) as Record<string, string>[]).filter((u) => (u.stated_at ?? "9").slice(0, 16) < cut).map((u) => ({ rel: u.relation!, title: u.title!, at: (u.stated_at ?? "").slice(0, 10) })) });
    if (memories.length >= 10) break;
  }
  const threads: NonNullable<NonNullable<Case["layers"]>["threads"]> = [];
  const qb = bigrams(q);
  for (const t of ((await nm("t", "search", q.slice(0, 40), "-n", "6")).threads ?? []) as Record<string, unknown>[]) {
    const d = await nm("t", "show", String(t.thread_id), "-n", "300", "--content-limit", "600");
    const first = ((d.messages ?? []) as Record<string, string>[]).find((m) => m.role === "user")?.content ?? "";
    if (madeByStandIn(first)) continue;
    for (const m of (d.messages ?? []) as Record<string, string>[]) {
      const at = (m.timestamp ?? m.created_at ?? "9").slice(0, 16);
      const text = (m.content ?? "").trim();
      if (at >= cut || m.role !== "user" || !text || text.length > 600) continue;
      const ov = [...bigrams(text)].filter((b) => qb.has(b)).length;
      if (ov >= 3 && !c.thread.some((x) => x.text.includes(text))) threads.push({ thread: String(t.title ?? "").slice(0, 60), source: t.source as string, at, text: text.slice(0, 300) });
    }
  }
  return { ...c.layers, memories, threads: threads.slice(0, 8) };
}

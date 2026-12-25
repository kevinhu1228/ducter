// D1143: the one card at an opened task's composer covers who does it, which model and which
// computer. What it may offer, read from the home's candidates (换谁来做's ranking) and the agents'
// model lists. No drawing here: composer-tune.tsx draws it; the Mac's twin is steer.go.
import type { AgentModels, Candidate, DeviceView, ModelChoice } from "@ducter/protocol";

/** What the card is set to and not yet moved to: another agent, or another computer. */
export type Draft = { harness: string; model?: string; device?: string; cand: Candidate };

const free = (c: Candidate) => !c.blocked;
/** Can take it now: a computer that is asleep or away can't be moved to until it is back. */
const now = (c: Candidate) => free(c) && !c.waits;

/** The row that does it now. */
export const currentOf = (list: readonly Candidate[]) => list.find((c) => c.current);

/** The agents on one computer, one row each: the one doing it first, then as the home ranks them;
 *  an agent with several models listed stands once, by its first row that can. */
export function agentsOn(list: readonly Candidate[], device: string | undefined): Candidate[] {
  const on = list.filter((c) => (c.device ?? "") === (device ?? ""));
  const out: Candidate[] = [];
  for (const c of on) {
    const k = out.findIndex((x) => x.harness === c.harness);
    if (k < 0) out.push(c);
    else if (c.current || (!now(out[k]!) && !out[k]!.current && now(c))) out[k] = c;
  }
  return [...out.filter((c) => c.current), ...out.filter((c) => !c.current)];
}

/** Who would do it on a computer: the same agent (on the same model when listed) when it can, else
 *  the home's first choice there; undefined when nobody can now. */
export function doerOn(list: readonly Candidate[], device: string, harness: string, model?: string): Candidate | undefined {
  const on = list.filter((c) => (c.device ?? "") === device && (now(c) || c.current));
  return on.find((c) => c.harness === harness && (c.model ?? "") === (model ?? "")) ?? on.find((c) => c.harness === harness) ?? on[0];
}

/** One row of the computers page: who would do it there, or the row whose reason says why not. */
export function computerRows(devs: readonly DeviceView[], list: readonly Candidate[], harness: string, model?: string): { dev: DeviceView; doer?: Candidate; no?: Candidate }[] {
  return devs.map((dev) => {
    const doer = dev.state === "unreachable" ? undefined : doerOn(list, dev.id, harness, model);
    const no = doer ? undefined : list.find((c) => c.device === dev.id && c.harness === harness) ?? list.find((c) => c.device === dev.id);
    return { dev, ...(doer ? { doer } : {}), ...(no ? { no } : {}) };
  });
}

/** An agent's models on a computer, for a move not made yet ([]: it lists none; its own default). */
export function modelsOn(rows: readonly AgentModels[], harness: string, device: string | undefined): ModelChoice[] {
  return (rows.find((m) => m.harness === harness && (m.device ?? "") === (device ?? "")) ?? rows.find((m) => m.harness === harness && !m.device))?.models ?? [];
}

/** The draft after a choice; undefined when it is back to who and where it is now. */
export function draftOf(cur: Candidate | undefined, cand: Candidate, model: string | undefined): Draft | undefined {
  if (cur && cand.harness === cur.harness && (cand.device ?? "") === (cur.device ?? "")) return undefined;
  return { harness: cand.harness, ...(model ? { model } : {}), ...(cand.device ? { device: cand.device } : {}), cand };
}

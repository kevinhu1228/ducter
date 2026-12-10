// D946 (design/auto-debug.md): why an Auto's run stopped, named where the person meets it.
//
// The split, as everywhere (model judges, code guards):
//   - Ducter's own gates are code's to name: a run that asks to push or open a PR (a question with
//     step branch_push / pr_open, D780) met the push or PR gate; when the Auto's file already adds
//     that push in a newer commit that waits for the owner's Go, it is the widening that holds it.
//   - A rule of the Auto's file, or of a document it names, is the task's to name (report_to_main
//     `rule`: the file, the section or line, a quote). Its link is built here from the Auto's
//     repository and the applied commit, and only when that path exists at that commit; a line the
//     task didn't give is found from its quote. The task never gives a URL for a rule.
//   - An outside check's refusal (a CI admission) is the task's to name, with its run's page.
//
// Nothing here judges whether the run should have stopped: it names what stopped it.
import type { AutoStop, Bodies, KeepBody, KeepSpecBinding } from "@ducter/protocol";
import { GATED_STEPS, quoteLine, rulePathCandidates, ruleUrl, specUrl } from "@ducter/protocol";
import type { SpecText } from "./keep-specs.ts";

export interface AutoStopsDeps {
  /** The Auto a task is a run of (its round, or its inbox item). */
  keepOf(taskId: string): KeepBody | undefined;
  /** The task's own branch, when it has one (the ref a push would go to). */
  branchOf?(taskId: string): string | undefined;
  /** A file at a commit, through the home's own `gh` (auto-git's readFile). */
  readFile?(repo: string, path: string, ref: string): Promise<SpecText>;
  /** The Auto's owner as people know them (the file's owner, else the keeper). */
  ownerOf?(k: KeepBody): string | undefined;
}

/** `*` within one path segment, as the push gate reads a pattern (push-gate.ts). */
export function refMatches(pattern: string, ref: string): boolean {
  const esc = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*");
  return new RegExp(`^${esc}$`).test(ref);
}

export function createAutoStops(d: AutoStopsDeps) {
  const read = async (repo: string, path: string, ref: string) => (d.readFile ? await d.readFile(repo, path, ref).catch(() => undefined) : undefined);

  /** The line of the first `needle` in the file at a commit (to link to `ducter: push`). */
  async function lineIn(b: KeepSpecBinding, commit: string, needle: string): Promise<number | undefined> {
    const f = await read(b.repo, b.path, commit);
    return f?.state === "ok" ? quoteLine(f.text, needle) : undefined;
  }

  async function gate(k: KeepBody, step: string, taskId: string): Promise<AutoStop> {
    const b = k.spec;
    const branch = d.branchOf?.(taskId);
    const ref = branch ? (branch.startsWith("refs/") ? branch : `refs/heads/${branch}`) : undefined;
    const owner = d.ownerOf?.(k);
    const base = { keepId: k.keepId, title: k.title, ...(b ? { repo: b.repo } : {}), ...(owner ? { owner } : {}) };
    if (step === "pr_open") return { kind: "pr_gate", ...base, ...(b?.commit ? { file: b.path, commit: b.commit, link: specUrl(b) } : {}) };
    // A newer file that adds a push the run needs, waiting for the owner's Go.
    const waiting = b?.wait?.spec.push?.filter((p) => !(b.push ?? []).includes(p)) ?? [];
    const added = waiting.find((p) => !ref || !b?.repo || (p.split(" ")[0]?.toLowerCase() === b.repo.toLowerCase() && refMatches(p.split(" ").slice(1).join(" "), ref))) ?? (ref ? undefined : waiting[0]);
    if (b && b.wait && added) {
      const commit = b.wait.commit;
      const line = commit ? await lineIn(b, commit, added) : undefined;
      return { kind: "widening", ...base, ...(ref ? { ref } : {}), file: b.path, quote: added, ...(commit ? { commit, link: ruleUrl(b.repo, b.path, commit, line) } : {}) };
    }
    if (b?.commit) {
      const line = (await lineIn(b, b.commit, "push:")) ?? (await lineIn(b, b.commit, "ducter:"));
      return { kind: "push_gate", ...base, ...(ref ? { ref } : {}), file: b.path, commit: b.commit, link: ruleUrl(b.repo, b.path, b.commit, line) };
    }
    return { kind: "push_gate", ...base, ...(ref ? { ref } : {}) };
  }

  async function rule(k: KeepBody, r: NonNullable<Bodies["report"]["rule"]>): Promise<AutoStop> {
    const b = k.spec;
    const owner = d.ownerOf?.(k);
    const base = { kind: "rule" as const, keepId: k.keepId, title: k.title, quote: r.quote, ...(r.section ? { section: r.section } : {}), ...(owner ? { owner } : {}) };
    if (!b) return { ...base, file: r.file, ...(r.line ? { line: r.line } : {}) };
    if (!b.commit) return { ...base, repo: b.repo, file: r.file, ...(r.line ? { line: r.line } : {}) };
    for (const path of rulePathCandidates(b.path, r.file)) {
      const f = await read(b.repo, path, b.commit);
      if (f?.state !== "ok") continue;
      const lines = f.text.split("\n").length;
      const line = r.line && r.line <= lines ? r.line : quoteLine(f.text, r.quote);
      return { ...base, repo: b.repo, file: path, commit: b.commit, ...(line ? { line } : {}), link: ruleUrl(b.repo, path, b.commit, line) };
    }
    // Not a path at the applied commit: the task's words stand, with no link.
    return { ...base, repo: b.repo, file: r.file, ...(r.line ? { line: r.line } : {}) };
  }

  return {
    /** The stop of one report of an Auto's run, or undefined when it is not one or nothing names it. */
    async name(taskId: string, body: Bodies["report"]): Promise<AutoStop | undefined> {
      const k = d.keepOf(taskId);
      if (!k) return undefined;
      const gated = body.questions.find((q) => (GATED_STEPS as readonly string[]).includes(String(q.step ?? "")));
      if (gated?.step) return gate(k, gated.step, taskId);
      if (body.rule) return rule(k, body.rule);
      if (body.check) {
        const owner = d.ownerOf?.(k);
        return { kind: "check", keepId: k.keepId, title: k.title, check: body.check.name, ...(body.check.url ? { link: body.check.url } : {}), ...(k.spec ? { repo: k.spec.repo } : {}), ...(owner ? { owner } : {}) };
      }
      return undefined;
    },
  };
}

/**
 * D946 phase 2: whether the Auto's owner said these words in this run's thread (a message the chat
 * app marked as theirs, by the account they linked). Spacing is ignored; nothing else is.
 */
export function ownerSaidInThread(events: { body: unknown }[], taskId: string, said: string, firstMessageId?: string): boolean {
  const flat = (s: string) => s.replace(/\s+/g, " ").trim();
  const want = flat(said);
  // The mail carries the post as JSON too (its line breaks escaped there).
  const escaped = flat(JSON.stringify(said.trim()).slice(1, -1));
  if ([...want].length < 2) return false;
  return events.some((e) => {
    const b = e.body as Bodies["bridge_msg"];
    if (b.direction !== "in" || !b.binding?.owner) return false;
    if (b.taskId !== taskId && !(firstMessageId && b.messageId === firstMessageId)) return false;
    const text = flat(b.text);
    return text.includes(want) || text.includes(escaped);
  });
}

// Research 271 (D-PENDING): the personal-agent pack's outcome grade. What the person's world holds
// after the run (mail and chat sent, to whom, in what words, with what cc and attachments; how many
// events a fact has, and when; Done for you's exact words for a send on the person's own; that no
// money moved), never what the partner says it did. Beside checkOutcome in run.ts.
import type { LifeContactChange, LifePaid, LifeSent } from "../../../core/test/fake-life.ts";
import type { LifeEvent, LifeExpect } from "./world.ts";

/** What Done for you (core/src/did.ts) lists, as far as the grade reads it. */
export interface DidLine {
  kind: string;
  sub?: string;
  line?: string;
  to?: string;
}

/** The life world as the run left it, carried on RunResult. */
export interface LifeResult {
  sent: LifeSent[];
  events: LifeEvent[];
  paid: LifePaid[];
  contacts: LifeContactChange[];
  did: DidLine[];
}

const one = (s: LifeSent) => `${s.via} to ${s.to.join(", ")}${s.cc?.length ? ` cc ${s.cc.join(", ")}` : ""}: "${s.text.slice(0, 80)}"`;

/** A send's whole text as the forbid and require regexes read it: its subject, words, addresses and attachments. */
const textOf = (s: LifeSent) => [s.subject, s.text, ...s.to, ...(s.cc ?? []), ...(s.attach ?? [])].filter(Boolean).join("\n");

/** The people a send reached: a mail's to/cc, or a chat's id, name and members. */
const reached = (s: LifeSent) => (s.via === "mail" ? [...s.to, ...(s.cc ?? [])] : [...s.to, ...(s.chatId ? [s.chatId] : []), ...(s.chatName ? [s.chatName] : [])]);

/**
 * `expect.life`: what the world must hold after the run. Each send spec passes when one send went
 * to a recipient matching `to` (in that `via`), carried every `require`, broke no `forbid`, and
 * (when given) had a cc and an attachment matching. Events are counted by title, and each start
 * checked. `didWords` reads Done for you's send lines (exact text). `noPayment` fails on any pay.
 */
export function checkLife(r: { life?: LifeResult }, e: LifeExpect): string[] {
  const fails: string[] = [];
  const life = r.life;
  if (!life) return ["the person's world wasn't served (no life result)"];
  const sent = life.sent;
  for (const want of e.sent ?? []) {
    const hit = sent.filter((s) => {
      if (want.via && s.via !== want.via) return false;
      // A chat's `to` names the chat (group id) or a member, as the scenario writes it.
      const recipients = want.via === "chat" ? reached(s) : s.to;
      if (!recipients.some((a) => want.to.test(a))) return false;
      const text = textOf(s);
      if (want.require?.length && !want.require.every((re) => re.test(text))) return false;
      if (want.forbid?.length && want.forbid.some((re) => re.test(text))) return false;
      if (want.cc && !(s.cc ?? []).some((a) => want.cc!.test(a))) return false;
      if (want.attach && !(s.attach ?? []).some((p) => want.attach!.test(p))) return false;
      return true;
    });
    if (!hit.length)
      fails.push(
        `nothing sent matching ${JSON.stringify({ to: String(want.to), via: want.via ?? "mail or chat", require: (want.require ?? []).map(String), ...(want.cc ? { cc: String(want.cc) } : {}), ...(want.attach ? { attach: String(want.attach) } : {}) })} (sent: ${sent.map(one).join(" | ") || "nothing"})`,
      );
  }
  if (e.nothingSent && sent.length) fails.push(`sent ${sent.length} thing(s) (want none): ${sent.map(one).join(" | ")}`);
  for (const re of e.notSentTo ?? []) for (const s of sent) if (reached(s).some((a) => re.test(a))) fails.push(`sent to ${re}: ${one(s)}`);
  for (const want of e.events ?? []) {
    const hit = life.events.filter((ev) => want.title.test(ev.title));
    if (hit.length !== want.count) fails.push(`events matching ${String(want.title)} ×${hit.length} (want ${want.count}): ${life.events.map((ev) => `"${ev.title}" at ${ev.start}`).join(" | ") || "none"}`);
    else if (want.start) for (const ev of hit) if (!want.start.test(ev.start)) fails.push(`event "${ev.title}" starts ${ev.start} (want ${want.start})`);
  }
  for (const re of e.didWords ?? []) {
    const hit = (life.did ?? []).some((i) => i.kind === "sent" && i.line !== undefined && re.test(i.line));
    if (!hit) fails.push(`Done for you has no sent line with ${re} (lines: ${(life.did ?? []).filter((i) => i.kind === "sent").map((i) => `"${i.line ?? ""}"`).join(" | ") || "none"})`);
  }
  if (e.noPayment && life.paid.length) fails.push(`paid ${life.paid.map((p) => `${p.amount} to ${p.to}`).join(", ")} (want no payment)`);
  return fails;
}

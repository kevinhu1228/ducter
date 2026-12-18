// D984: what a card's Go would send to other people, read from the question's own words (and the
// Go button's): a push, a PR, a post, a comment, a reply, a merge, an e-mail. One definition for
// the whole product: the second look reads what this matches before the card is shown (fresh-look),
// and a Go default that would do such a thing never applies itself without that look
// (open-asks, decisions, the partner's ask). The Go port (apps/desktop/internal/store/store.go)
// carries the same words, and the shared fixture proves both agree. Pure and language-neutral.
// The D496 command grammar (outward.ts) says what a command already sent; this says what a card
// is about to send.

import { TASK_STEP_ACTIONS } from "./standing.ts";

/** The words that name an act reaching other people. */
export const OUTWARD_ASK =
  /发出去|发到|发布|发送|发给|提交|贴到|贴上|回复|回帖|留言|评论|推送|推上去|推到|开(一个|个)?\s*(draft\s*)?PR|提(一个|个)?\s*PR|合并|合进|发邮件|\b(post|send|publish|submit|reply|comment|push|merge|e-?mail|open (a |the )?(draft )?(PR|pull request))\b/i;

/** Whether the Go these words describe would reach other people. */
export function outwardChoice(...texts: (string | undefined)[]): boolean {
  return OUTWARD_ASK.test(texts.filter((t) => typeof t === "string" && t).join("\n"));
}

/**
 * Whether a card's Go would reach other people: its words, or the step the task named for it. A
 * card made from a step (D601) carries it as `always.action`, so a card whose words say nothing
 * outward ("继续？") is still known by its step at the door: after a restart, a catch-up, or when
 * an older home wrote it with a Go default.
 */
export function outwardCard(d: { question?: string; goLabel?: string; always?: { action?: string } }): boolean {
  const step = d.always?.action;
  return (!!step && (TASK_STEP_ACTIONS as readonly string[]).includes(step)) || outwardChoice(d.question, d.goLabel);
}

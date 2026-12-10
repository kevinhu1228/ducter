// An outward effect is said done only with what the outside system gave back (D-PENDING-READBACK).
//
// Ducter pushes, opens PRs, posts reviews and comments, closes issues, sends through accounts and
// chat apps. Each of those is logged done, told to a task or to the partner, and listed in Done for
// you only with a ref the far side gave back: a PR's or comment's link, the commit the remote now
// holds, the service's own id for what it made. A branch name, gh's words or "exit 0" are what
// Ducter asked for, not what happened (hel 2026-12-10, task e3hcw6by: a pushed branch was logged
// as the opened PR, twice).

/** A link the service gave back (`https://…`). */
const LINK = /^https?:\/\/\S+$/;
/** A commit as git gave it back (7 to 64 hex: abbreviated, SHA-1 or SHA-256). */
const SHA = /^[0-9a-f]{7,64}$/;
/** A PR's own link (`https://…/pull/<n>`). */
const PR = /^https?:\/\/\S+\/pull\/\d+\/?$/;

/** The ref, when it is one read back from outside (a link or a commit); else undefined. */
export function readBack(ref: string | undefined): string | undefined {
  const r = ref?.trim();
  return r && (LINK.test(r) || SHA.test(r)) ? r : undefined;
}

/** A PR's link as GitHub gave it back; a branch name is never a PR. */
export function prLink(ref: string | undefined): string | undefined {
  const r = ref?.trim();
  return r && PR.test(r) ? r : undefined;
}

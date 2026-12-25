// #881: a failed task opened again as another one. The Log keeps the new task's id in the state's
// reason (core replaces.ts); every client says it in its own words, the older English line included.

export const replacedReason = (taskId: string) => `replaces:${taskId}`;

/** The task that took its place, when that is what the reason says. */
export const replacedBy = (reason: string | undefined): string | undefined => /^(?:replaces:|opened again as )([A-Za-z0-9_-]+)$/.exec(reason ?? "")?.[1];

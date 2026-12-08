// D480: a Nowledge Mem Space chosen in place (design/bridge.md "The mailbox's Space, chosen in place").
// D560 retired the agent-mailbox look that served it (and D-PENDING-BRIDGEFU the old apps' message);
// the choice is kept for the partner's own Space (D646). Nowledge Mem's Bridge needs an explicit
// Space and never picks one silently (its passive `nmem --json bridge setup` lists `candidates[{id,label,kind,readers,write_default}]`
// and says "suggested entries are hints, not a choice"). So Ducter shows the person's real Spaces,
// recommends one (the Space its partner already listens in) and the person's one tap chooses.
// Never typed, never chosen for them.

/** One Space a mailbox can be opened in, as Mem's passive setup lists it. */
export interface MailboxSpace {
  /** Mem's exact Space id (what `--space-id` takes). */
  id: string;
  /** Mem's own label ("Only me", "Everyone", "dev team"). */
  label: string;
  /** Mem's kind: personal, team, commons, default (another kind is kept as Mem says it). */
  kind: string;
  /** How many members can read it, when Mem says (Only me: 1). */
  readers?: number;
  /** The partner itself listens in this Space (its own Bridge connection is there). */
  partner?: true;
}

const KIND_ORDER: Record<string, number> = { personal: 0, team: 1, default: 2, commons: 3 };

/**
 * Mem's passive setup answer read into the choice: its candidates, the partner's own Space marked,
 * the recommendation (the partner's Space; else Mem's personal Space, the one only the person reads),
 * and an order that puts the recommendation first and the widest audiences last. Facts from Mem's
 * fields only: nothing is read from a label's words.
 */
export function mailboxChoice(setup: unknown, partnerSpace?: string): { spaces: MailboxSpace[]; recommend?: string } {
  const raw = (setup as { candidates?: unknown } | undefined)?.candidates;
  const list = Array.isArray(raw) ? raw : [];
  const spaces: MailboxSpace[] = [];
  for (const c of list) {
    const o = c as Record<string, unknown>;
    if (typeof o?.id !== "string" || !o.id) continue;
    const readers = typeof o.readers === "number" && Number.isFinite(o.readers) ? { readers: o.readers } : {};
    spaces.push({ id: o.id, label: typeof o.label === "string" && o.label.trim() ? o.label.trim() : o.id, kind: typeof o.kind === "string" ? o.kind : "team", ...readers, ...(partnerSpace && o.id === partnerSpace ? { partner: true as const } : {}) });
  }
  const recommend = spaces.find((s) => s.partner)?.id ?? spaces.find((s) => s.kind === "personal")?.id;
  const rank = (s: MailboxSpace) => (s.id === recommend ? -1 : (KIND_ORDER[s.kind] ?? 2));
  const sorted = spaces.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map((x) => x.s);
  return { spaces: sorted, ...(recommend ? { recommend } : {}) };
}

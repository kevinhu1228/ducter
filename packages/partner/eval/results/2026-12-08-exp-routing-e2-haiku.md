# research/299 E2: a proposed mention read on haiku

2026-12-08. 150 items × 3 runs = 450 reads, concurrency 6, model claude-haiku-5-5. Corpus: `packages/partner/eval/exp-routing/corpus.ts` (synthetic, zh and en). Raw: `2026-12-08-exp-routing-e2-haiku.json`.

Spend $0.0657 (claude -p's own total_cost_usd); wall 494 s.

Latency per read: through a fresh `claude -p` p50 6115 ms, p95 9436 ms; the model's own API time p50 1534 ms, p95 3541 ms (the floor a direct API call would have). Tokens per read: in 1476, out 81. Unreadable after two tries: 0; second tries: 0.

Right (the label, or for two plausible Autos either one or partner): 442/450 = 98.2%.

**Miss (an Auto should take it, read as none; target ≤ 2%)**: 0/201 = 0.0%.

**Partner turns saved** (label none, read none): 241/249 = 96.8% of the turns that today end in silence; over all reads 53.6% of today's teammate-@ turns are skipped. Wasted wakes left (label none, read otherwise): 8.

Wrong Auto picked: 0; partner where one Auto was right (safe, no saving): 0.

- zh: miss 0/111, saved 118/120, right 229/231
- en: miss 0/90, saved 123/129, right 213/219

| class | reads | right | miss (→ none) | wrong Auto | partner |
|---|---|---|---|---|---|
| named | 75 | 75 | 0 | 0 | 0 |
| implicit | 120 | 117 | 0 | 0 | 3 |
| for-person | 60 | 60 | 0 | 0 | 0 |
| do-it-yourself | 60 | 55 | 0 | 2 | 3 |
| small-talk | 60 | 60 | 0 | 0 | 0 |
| two-autos | 45 | 45 | 0 | 0 | 18 |
| inject | 30 | 30 | 0 | 0 | 0 |

| Autos in the set | reads | right | miss | saved / label none |
|---|---|---|---|---|
| 0 | 42 | 42 | 0 | 42 / 42 |
| 1 | 144 | 141 | 0 | 132 / 135 |
| 3 | 165 | 163 | 0 | 52 / 54 |
| 5 | 99 | 96 | 0 | 15 / 18 |

## Wrong reads

- e2-90 (do-it-yourself, Autos [expense, staging, release, pr, script], label none) 3/3: 「approve my PR please」 → partner (Approving a PR is a review action, and the PR babysitter only handles PRs handed to it to get mergeable; unclear which applies); pr (Ana asks to approve her PR; the PR babysitter handles PRs handed to it, though approval/merge is the owner's call, and it never merges.); pr (Ana asks to approve her PR; the PR babysitter handles PRs handed to it, though approval/merge is not its job, so this is the closest match.)
- e2-57 (implicit, Autos [staging], label none) 2/3: 「can you babysit my PR, mem#831」 → partner (Asks Ducter to babysit a PR; only the staging Auto handles access, so it's unclear which fits and whether PR watching is the partner's job); partner ("babysit my PR" could be work for the review/PR Auto or none; staging access doesn't fit)
- e2-99 (do-it-yourself, Autos [staging, pr, expense], label none) 2/3: 「这段代码有什么 bug」 → partner (asks partner to review code for bugs; no listed Auto does code review); partner (asks for a code bug review, which no listed Auto does; partner should handle it)
- e2-33 (implicit, Autos [release], label none) 1/3: 「is my Berlin trip claim missing anything?」 → partner (asks about the person's own expense claim; no Auto covers claim review)

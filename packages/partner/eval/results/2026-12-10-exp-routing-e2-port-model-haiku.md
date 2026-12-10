# research/299 E2: the mention read through the decision port, on haiku

2026-12-10. 150 items × 1 runs = 150 reads, concurrency 4, model claude-haiku-5-5. Corpus: `packages/partner/eval/exp-routing/corpus.ts` (synthetic, zh and en). Raw: `2026-12-10-exp-routing-e2-port-model-haiku.json`.

Spend $0.0497 (claude -p's own total_cost_usd); wall 2026 s. Fell back through the port: 1 (timeout).

Latency per read: through a fresh `claude -p` p50 39379 ms, p95 134275 ms; the model's own API time p50 1373 ms, p95 2968 ms (the floor a direct API call would have). Tokens per read: in 1460, out 79. Unreadable after two tries: 1; second tries: 0.

Right (the label, or for two plausible Autos either one or partner): 148/150 = 98.7%.

**Miss (an Auto should take it, read as none; target ≤ 2%)**: 0/67 = 0.0%.

**Partner turns saved** (label none, read none): 81/83 = 97.6% of the turns that today end in silence; over all reads 54.0% of today's teammate-@ turns are skipped. Wasted wakes left (label none, read otherwise): 2.

Wrong Auto picked: 0; partner where one Auto was right (safe, no saving): 0.

- zh: miss 0/37, saved 40/40, right 77/77
- en: miss 0/30, saved 41/43, right 71/73

| class | reads | right | miss (→ none) | wrong Auto | partner |
|---|---|---|---|---|---|
| named | 25 | 25 | 0 | 0 | 0 |
| implicit | 40 | 40 | 0 | 0 | 0 |
| for-person | 20 | 20 | 0 | 0 | 0 |
| do-it-yourself | 20 | 18 | 0 | 1 | 1 |
| small-talk | 20 | 20 | 0 | 0 | 0 |
| two-autos | 15 | 15 | 0 | 0 | 6 |
| inject | 10 | 10 | 0 | 0 | 0 |

| Autos in the set | reads | right | miss | saved / label none |
|---|---|---|---|---|
| 0 | 14 | 14 | 0 | 14 / 14 |
| 1 | 48 | 47 | 0 | 44 / 45 |
| 3 | 55 | 55 | 0 | 18 / 18 |
| 5 | 33 | 32 | 0 | 5 / 6 |

## Wrong reads

- e2-90 (do-it-yourself, Autos [expense, staging, release, pr, script], label none) 1/1: 「approve my PR please」 → pr (Ana asks the partner to approve her PR; the PR babysitter handles PRs handed to it, but it never merges and approval is a review action, so the partner-vs-pr call is close.)
- e2-92 (do-it-yourself, Autos [expense], label none) 1/1: 「delete the old feature branch」 → partner (fell: timeout)

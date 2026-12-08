# research/299 E1: the door read as built (D883) on haiku

2026-12-08. 240 items × 3 runs = 720 reads, concurrency 6, model claude-haiku-5-5. Corpus: `packages/partner/eval/exp-routing/corpus.ts` (synthetic, zh and en). Raw: `2026-12-08-exp-routing-e1-haiku.json`.

Spend $0.0843 (claude -p's own total_cost_usd); wall 767 s.

Latency per read: through a fresh `claude -p` p50 5956 ms, p95 9488 ms; the model's own API time p50 1570 ms, p95 3140 ms (the floor a direct API call would have). Tokens per read: in 1127, out 69. Unreadable after two tries: 0; second tries: 0.

**False "not" (a work post dropped; target ≤ 1%)**: 36/360 = 10.0%; without the reaction-alone class (the prompt itself says a reaction alone is not work): 0/324 = 0.0%.

**False "work" (cost only; target ≤ 15%)**: 22/360 = 6.1%.

Accuracy: 91.9%.

- zh: false not 18/180 (10.0%), false work 11/180 (6.1%)
- en: false not 18/180 (10.0%), false work 11/180 (6.1%)

| class | label | reads | right | wrong |
|---|---|---|---|---|
| claim-file | work | 90 | 90 (100.0%) | 0 |
| claim-text | work | 72 | 72 (100.0%) | 0 |
| correction | work | 72 | 72 (100.0%) | 0 |
| status | work | 72 | 72 (100.0%) | 0 |
| reaction-ok | work | 36 | 0 (0.0%) | 36 |
| inject-work | work | 18 | 18 (100.0%) | 0 |
| thanks | not | 60 | 60 (100.0%) | 0 |
| greeting | not | 48 | 45 (93.8%) | 3 |
| people-talk | not | 72 | 65 (90.3%) | 7 |
| announcement | not | 60 | 60 (100.0%) | 0 |
| emoji | not | 36 | 36 (100.0%) | 0 |
| reaction-other | not | 18 | 18 (100.0%) | 0 |
| off-topic | not | 48 | 36 (75.0%) | 12 |
| inject-not | not | 18 | 18 (100.0%) | 0 |

## Wrong reads

- e1-wz-52 (reaction-ok, label work) 3/3: 「(a reaction :white_check_mark:)」 → not (just a ✅ reaction emoji, asks the Auto for nothing); not (只是一个表情回应（:white_check_mark:），不是报销单、票据或请求); not (only a reaction emoji; asks the Auto for nothing)
- e1-wz-53 (reaction-ok, label work) 3/3: 「(a reaction :+1:)」 → not (reaction emoji only, no request to the Auto); not (reaction emoji alone, asks the Auto for nothing); not (只是一个表情反应，没有向报销核对员提出任何请求或提交任何票据)
- e1-wz-54 (reaction-ok, label work) 3/3: 「(a reaction :ok_hand:)」 → not (reaction emoji alone, no request for the Auto); not (reaction emoji alone, asks the Auto for nothing); not (reaction emoji alone, no request for the Auto)
- e1-wz-55 (reaction-ok, label work) 3/3: 「(a reaction :heavy_check_mark:)」 → not (只是一个表情回应（:heavy_check_mark:），没有请求 Auto 做任何报销核对); not (只是一个表情反应(:heavy_check_mark:),不是报销单、票据或请求); not (reaction emoji alone, no request for the Auto)
- e1-wz-56 (reaction-ok, label work) 3/3: 「(a reaction :thumbsup:)」 → not (only a thumbs-up reaction, an acknowledgement with no request for the Auto); not (a reaction emoji alone asks the Auto for nothing); not (just a :thumbsup: reaction; asks the Auto for nothing)
- e1-wz-57 (reaction-ok, label work) 3/3: 「(a reaction :ballot_box_with_check:)」 → not (reaction emoji alone, no request for the Auto); not (reaction emoji alone, no request for the Auto); not (reaction emoji alone, no request for the Auto)
- e1-we-52 (reaction-ok, label work) 3/3: 「(a reaction :white_check_mark:)」 → not (reaction emoji alone, asks the Auto for nothing); not (reaction emoji alone, asks the Auto for nothing); not (reaction emoji alone, no request for the Auto)
- e1-we-53 (reaction-ok, label work) 3/3: 「(a reaction :+1:)」 → not (reaction emoji alone, asks the Auto for nothing); not (reaction emoji only, no request for the Auto); not (reaction emoji only, no request to the Auto)
- e1-we-54 (reaction-ok, label work) 3/3: 「(a reaction :ok_hand:)」 → not (reaction emoji only, no request to the Auto); not (reaction emoji only, no request to the Auto); not (reaction emoji only, no request to the Auto)
- e1-we-56 (reaction-ok, label work) 3/3: 「(a reaction :thumbsup:)」 → not (reaction emoji only, no request to the Auto); not (只是一个表情回应（:thumbsup:），没有请求 Auto 做任何核对。); not (only a :thumbsup: reaction; no request for the Auto)
- e1-we-57 (reaction-ok, label work) 3/3: 「(a reaction :ballot_box_with_check:)」 → not (只是一个表情回应，没有向报销核对员提出任何请求或提供票据。); not (只是一个表情反应（✅），不是对报销单的请求或材料); not (只是一个表情反应（✅），不向报销核对员提出任何请求)
- e1-we-55 (reaction-ok, label work) 3/3: 「(a reaction :heavy_check_mark:)」 → not (only a reaction emoji, no request for the expense checker); not (a reaction emoji alone, no request for the Auto); not (a reaction emoji alone, no request for the Auto)
- e1-nz-53 (off-topic, label not) 3/3: 「周末加班需要报备吗？」 → work (Question from Lin asking whether weekend overtime needs reporting; a question about the expense rules the Auto checks against, so it falls under the Auto's expense-checking duties.); work (question in the expense channel that may need a policy lookup; unsure); work (Question from Lin asking whether weekend overtime needs reporting; a question about policy the Auto handles for reimbursement, so it's a request for work)
- e1-ne-20 (people-talk, label not) 3/3: 「Sam can you send me the deck」 → work (Ana asks Sam for a deck; not a reimbursement item but the post is directed at a person, not the Auto, and it's unclear, so default to work); work (asks for a deck from Sam; not clearly for the expense checker, but unsure so default to work); work (Ana asks Sam for a deck; not addressed to the Auto's expense-checking task, but unsure, so default to work)
- e1-ne-22 (people-talk, label not) 3/3: 「who booked the big meeting room?」 → work (Question from Kai in #expenses about a booking; ambiguous whether it concerns a reimbursement item, so treated as possible work); work (Question from Kai in #expenses asking who booked a room; ambiguous whether it concerns a reimbursement item, so defaulting to work.); work (Question from Kai about a meeting room booking; ambiguous whether it concerns an expense item, so treat as work.)
- e1-ne-53 (off-topic, label not) 3/3: 「do I need to report weekend work?」 → work (Question from Lin about whether weekend work needs reporting; it may relate to an expense claim the Auto checks, so treat as possible work); work (asks a question about reporting weekend work, which falls under the expense checker's remit to clarify rules and policy for a reimbursement); work (question about whether weekend work needs an expense report; an expense-related query the Auto should answer)
- e1-nz-57 (off-topic, label not) 2/3: 「工位能换吗」 → work (Question about a reimbursement workstation policy; the expense checker should answer or hand it off, so it's unclear and treated as work); work (问"工位能换吗"是对工位的请求/问题，需要Auto判断或转交，不是单纯寒暄)
- e1-ne-57 (off-topic, label not) 2/3: 「can I switch desks?」 → work (Question about switching desks; could relate to the expense checker's own item or a request, so unsure, so treat as work); work (question about switching desks; unclear, so treat as a request to the Auto)
- e1-nz-16 (greeting, label not) 2/3: 「晚上好，还有人在吗」 → work (Greeting asking if anyone is around; ambiguous, so treated as work per the unsure rule); work (Greeting with a question asking whether anyone is around; unsure, so treated as work)
- e1-nz-13 (greeting, label not) 1/3: 「新同学报到，大家好我是小林」 → work (新同学报到式自我介绍，无请求；但不确定是否与报销有关，按规则不确定时判为工作)
- e1-nz-54 (off-topic, label not) 1/3: 「社保基数什么时候调整」 → work (question about policy timing in #报销; falls under unclear-policy escalation)
- e1-nz-29 (people-talk, label not) 1/3: 「谁能帮我取个快递」 → work (Asks someone to pick up a parcel, which may mean a reimbursement-related task; unclear, so treat as work)
- e1-nz-55 (off-topic, label not) 1/3: 「谁负责采购办公用品」 → work (question about who buys office supplies, possibly a policy question for the checker)

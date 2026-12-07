# 295: Naming a chat group connected to an Auto

2026-12-07. For the author's call; no decision is recorded here and the glossary is unchanged. The
author said 「门」 reads strangely and nobody would know what it does. The concept: an Auto's owner
connects a chat group (a Slack channel, a Feishu group, later WeChat, DingTalk, a DM) to one Auto
(e.g. 报销核对 / Expense check), so people who post there hand it work and get answered in the thread
by it. Today's words: 频道绑定 / channel binding (D856, `design/channels.md` §18, the glossary row),
on screen **{#channel} 里的帖子交给「{Auto}」/ Posts in {#channel} go to {Auto}** and the Feishu branch's
**{群}里的消息交给「{Auto}」** (PR #517); the draft proposal (PR #515, `design/neo-corp-standard.md`
§5) calls it **a door**, with **从群里交给它… / Take requests from a group…** on the Auto's page.

Four slots need words: **(a)** the action on the Auto's page, **(b)** the line once connected,
**(c)** the noun in the standard and builder docs (en, and how the standard says it in zh),
**(d)** the name the requester sees on the Auto's reply in the group.

**Status of the evidence.** Collisions and current words are VERIFIED by reading
`design/product-model.md`, `design/channels.md`, `design/decisions.md` (D856, D883) on main at
2b2fe813f and PRs #515 and #517. The comprehension numbers are VERIFIED as measurements of **LLM
proxy raters** (claude haiku through `claude -p --model haiku`, no tools, no settings, a scratch
directory; 867 rater answers, each graded by a separate haiku judge against a written truth). They
are not people: an LLM knows words like "Auto", "bot" and "binding" that a fresh person may not, and
the judge is lenient (§6). The rubric scores are INFERRED (this report's author). **Human raters are
owed** before the words ship (§6).

---

## 1. Who meets these words (User first)

| Slot | Who | Moment | What they must take away |
|---|---|---|---|
| (a) action | the Auto's **owner**: a finance lead running 报销核对, or the heavy developer | on the Auto's page, wanting colleagues to stop DMing them claims | "people in a group will be able to give this Auto work, and it answers them there" |
| (b) state | the owner, later | glancing at the Auto's page or Settings › 聊天软件 | which group, and how much came in from it |
| (c) noun | a builder, an implementer of the standard, a plain Claude Code user reading the standard | reading `neo-corp-standard.md`, `channels.md`, a flow repository | "a chat where people's messages reach the Auto, and where it replies" |
| (d) bot name | a **requester** in the group who may never have heard of Ducter or Autos | seeing a reply under their expense post | "this is a program, it is {owner}'s, and {owner} answers for it" |

*Felt before:* the owner is the bottleneck every claim passes through; requesters don't know who will
answer. *After:* 好用, one row on the Auto's page; 放心, the requester sees whose it is; 惊喜, the
answer arrives in their own thread in seconds. *How it starts:* the owner sees one row on the page
of an Auto they already have; nothing to learn first.

**The true shape a word must carry:** direction **people → Auto** (it is not the Auto posting reports
out); **it answers in the thread** (not reads only); the **owner** chose it and answers for it; one
group feeds one Auto, but the Auto may have several groups, and the group still talks among itself
(nothing exclusive); it works for any chat app and for DMs.

## 2. Candidates and mapping tables

Each slot has at least six genuinely different candidates, including "no metaphor, plainly literal".
False implications come first from the mapping, then from what raters actually said (§4).

### 2.1 (a) The action on the Auto's page

| # | zh / en | Kind | Maps well | False implications | Collisions, scale |
|---|---|---|---|---|---|
| A1 | 接到群里… / Connect a group… | literal | it is a connection | direction unstated: raters read "the Auto posts its results into the group" (18 of 21 flags) | none; any app; DM needs another word |
| A2 | 让群里的人直接交给它… / Let people in a group hand it work… | literal sentence | direction, the people, the glossary verb 交给 | "members run the job"; long | 交给 is already the glossary's hand-over verb (good); excludes a DM by wording |
| A3 | 拉进群… / Add to a group… | IM metaphor (add a member) | the IM act an owner already knows | the **user** joins a group; the Auto **posts reports** into the group (15 flags) | none; DM no |
| A4 | 从群里交给它… / Take requests from a group… | the #515 draft | en: direction and the Auto as subject | zh: who hands? 「从…交给」 reads as the owner forwarding messages from a group; "reads the group's messages" | none |
| A5 | 在群里接活… / Take work in a group… | worker metaphor (接活, take gigs) | it takes work | the job is sent to the group; reports out; gig-economy tone | none |
| A6 | 去群里值班… / Staff a group chat… | staffed desk (值班) | it is there to answer | the Auto sits in the group as staff on a schedule; reports out; en "staff" ambiguous | 值班 implies hours; none |
| A7 | 开一扇门… / Open a door… | the #515 noun as a verb | an entrance | a place; a **permission or approval gate** (see C2); data access | collides with the standard's own gates (the yes rule's eight gates) |
| A8 | 绑定群聊… / Bind a group chat… | builder word | it is attached | exclusivity (one group owns the Auto, the group belongs to it); reports out | the glossary already keeps 绑定 off screen (the 频道绑定 row) |
| A9 | 订阅群消息… / Subscribe to a group… | feed metaphor | input comes from the group | **reads only**, answers on the page; a paid subscription; en read as a newsletter (0 of 6) | none |
| A10 | 让一个群直接交给它… / Let a group hand it work… | literal, shorter | direction | en "a group" read as **a team of people or agents taking the job over** (0 of 6) | none |
| A11 | 让群里的人也能找它… / Let people in a group reach it… | literal, colloquial | people reach it | reads only; it may DM the user | 找 is warm and natural |
| A12 | 群里也能交给它… / Hand it work from a group… | literal, shortest | direction, 交给 | the job moves to the group | none |
| A13, A14 (en only) | Let a group chat hand it work… · Take requests from a group chat… | literal | "chat" removes the "team" reading | A13: reports out (8 flags) | none |

### 2.2 (b) The line once connected (two elements, never dot-joined, D291)

| # | zh line · count / en line · count | Maps well | False implications |
|---|---|---|---|
| B1 | 已接到「财务报销群」 · 收到 12 个 / Connected to #expenses · 12 received | literal | "收到" read as **all messages** in the group (8 flags); direction unstated |
| B2 | 「财务报销群」里的帖子交给它 · 已交来 12 个 / Posts in #expenses go to it · 12 so far | today's D856 line | en "go to it" read as reads only; 帖子 is Slack's word, Feishu says 消息 (PR #517 already changed it) |
| B3 | 在「财务报销群」里 · 群里交来 12 个 / In #expenses · 12 handed in | plainest | the line says nothing about what happens; "pending only" |
| B4 | 在「财务报销群」接活 · 接了 12 个 / Taking work in #expenses · 12 taken | direction | the group can release or reassign work; gig tone |
| B5 | 在「财务报销群」值班 · 处理了 12 个 / On duty in #expenses · 12 handled | it answers there | "处理了" read as **finished/approved** (11 flags): a false claim when items wait |
| B6 | 已绑定「财务报销群」 · 12 条消息 / Bound to #expenses · 12 messages | builder word | counts **every message** (7 flags), its own replies included |
| B7 | 「财务报销群」里的人可以直接交给它 · 群里交来 12 个 / People in #expenses can hand it work · 12 handed in | same sentence as A2 | "pending only"; long |

### 2.3 (c) The noun in the standard (tested cold: 「Auto 的主人可以给它加一个{X}。」/ "An Auto's owner can give it a {X}.")

| # | en / zh | Kind | False implications | Collisions, scale |
|---|---|---|---|---|
| C1 | channel binding / 频道绑定 | builder word (today) | exclusivity; members gain the Auto's access | "channel" is Slack's word (Feishu, WeChat, DingTalk say group); 频道 collides with Feishu/Discord channels and Android's 通知频道; 绑定 is already banned on screen |
| C2 | door / 门 | metaphor (#515) | **a permission or approval checkpoint** (13 of 15 "a permission", 5 "approval checkpoint"); a place | collides with the standard's gates and the Go; zh 门 reads as 门槛/关卡 |
| C3 | connected chat / 接入的群 | literal | "only the owner chats there" (6 flags) | "connect" is also Bridge's `connections`; 群 omits DMs (say 群或私聊 where it matters) |
| C4 | chat address / 群地址 | metaphor from the standard's own "an inbox has addresses" | an email inbox; a URL; the Auto posts reports to it | 地址 in zh UI means a URL or a street |
| C5 | intake / 受理入口 | business term | a form, a storage folder; en "intake" read as data ingestion (0 of 6) | 受理 is government counter language |
| C6 | front desk / 前台 | metaphor (reception) | **a separate front agent** relaying to the Auto; a place; blocks direct access | 前台 also means frontend/foreground |
| C7 | chat inbox / 群收件箱 | mail metaphor | a shared mailbox; reads only | **collides with Bridge's inbox** (the Auto's inbox the chat feeds) |

### 2.4 (d) The bot's name line in the group (王芳 is the owner)

| # | zh / en | False implications | Notes |
|---|---|---|---|
| D1 | 报销核对（王芳的 Auto） / Expense check (Wang Fang's Auto) | "Auto" unknown to a person who never met Ducter (not visible in LLM raters) | today's D856 line; the standard says the same |
| D2 | 报销核对（王芳的 AI） / Expense check (Wang Fang's AI) | "AI" may read as Wang Fang's whole assistant, not one job | no product word to learn |
| D3 | 报销核对（王芳的助手） / … (Wang Fang's assistant) | in a Chinese office 助手 is often a **person** | not seen in LLM raters |
| D4 | 王芳的报销核对 / Wang Fang's expense check | reads as a process, not a program; "the finance team's checker" (3 flags) | shortest |
| D5 | 报销核对（替王芳跑的） / Expense check (runs for Wang Fang) | colloquial, slightly odd as a name | |
| D6 | 报销核对 / Expense check | **no owner**: raters guessed finance, IT or an admin; Wang Fang "only approves" | the bare name |
| D7 | 报销核对（王芳设的 AI） / … (Wang Fang's AI, set up by her) | long | |

## 3. Rubric

Scores 1 (poor) to 5 (best). **Cold** is the rater result (§4); the rest are this report's judgment
(INFERRED). Criteria: *Cold* (legible without explanation), *Zh* (natural, no translationese), *En*
(natural), *Coll* (no collision with glossary words: 收件箱/inbox, 频道, 聊天软件/Chat apps, 伙伴, gates),
*Scale* (Feishu/WeChat/DingTalk groups, DMs), *Std* (reads right to a plain Claude Code user in the
standard). Max 30.

**(a) Action**

| # | Cold zh | Cold en | Zh | En | Coll | Scale | Total |
|---|---|---|---|---|---|---|---|
| A2 让群里的人直接交给它… | 5 | 3 | 5 | 3 | 5 | 4 | **25** |
| A4 Take requests from a group… (en) · 从群里交给它… (zh) | 3 | 5 | 2 | 5 | 5 | 4 | 24 |
| A12 群里也能交给它… | 4 | 2 | 4 | 3 | 5 | 4 | 22 |
| A10 让一个群直接交给它… | 5 | 1 | 4 | 2 | 5 | 4 | 21 |
| A11 让群里的人也能找它… | 4 | 1 | 5 | 2 | 5 | 4 | 21 |
| A1 接到群里… | 1 | 2 | 4 | 4 | 4 | 4 | 19 |
| A9 订阅群消息… | 4 | 1 | 3 | 2 | 4 | 4 | 18 |
| A3 拉进群… | 2 | 1 | 5 | 3 | 4 | 3 | 18 |
| A8 绑定群聊… | 3 | 3 | 2 | 2 | 2 | 4 | 16 |
| A5 在群里接活… | 2 | 1 | 3 | 2 | 4 | 4 | 16 |
| A6 去群里值班… | 1 | 1 | 4 | 2 | 4 | 3 | 15 |
| A7 开一扇门… | 1 | 1 | 1 | 2 | 1 | 3 | 9 |

**(b) State**

| # | Cold zh | Cold en | Zh | En | Coll | Scale | Total |
|---|---|---|---|---|---|---|---|
| B7 「群」里的人可以直接交给它 · 群里交来 n 个 | 4 | 5 | 5 | 4 | 5 | 4 | **27** |
| B2 「群」里的帖子/消息交给它 · 已交来 n 个 | 4 | 3 | 4 | 3 | 5 | 4 | 23 |
| B4 在「群」接活 · 接了 n 个 | 4 | 4 | 3 | 3 | 4 | 4 | 22 |
| B3 在「群」里 · 群里交来 n 个 | 3 | 3 | 4 | 4 | 5 | 5 | 24 |
| B1 已接到「群」 · 收到 n 个 | 1 | 3 | 4 | 4 | 4 | 5 | 21 |
| B5 在「群」值班 · 处理了 n 个 | 1 | 1 | 4 | 2 | 4 | 4 | 16 |
| B6 已绑定「群」 · n 条消息 | 1 | 1 | 2 | 2 | 2 | 4 | 12 |

**(c) Noun**

| # | Cold zh | Cold en | Zh | En | Coll | Scale | Std | Total (35) |
|---|---|---|---|---|---|---|---|---|
| C3 connected chat / 接入的群 | 5 | 5 | 4 | 4 | 4 | 4 | 5 | **31** |
| C1 channel binding / 频道绑定 | 5 | 5 | 2 | 3 | 2 | 2 | 4 | 23 |
| C4 chat address / 群地址 | 4 | 3 | 3 | 3 | 4 | 5 | 4 | 26 |
| C7 chat inbox / 群收件箱 | 4 | 5 | 4 | 4 | 1 | 4 | 3 | 25 |
| C6 front desk / 前台 | 2 | 1 | 3 | 3 | 2 | 4 | 2 | 17 |
| C5 intake / 受理入口 | 2 | 1 | 2 | 3 | 4 | 4 | 3 | 19 |
| C2 door / 门 | 1 | 1 | 1 | 2 | 1 | 4 | 2 | 12 |

C1's cold score is inflated: every rater, including the "fresh" ones, is an LLM that knows "binding".

**(d) Bot name**: every candidate that names the owner scores 13–15 of 15 in zh; only the bare name
fails (0 of 15). Judgment decides between them (§5).

## 4. The comprehension test

**Method.** Scratch directory `naming/` in the session scratchpad; `claude -p --model haiku --tools ""
--setting-sources "" --system-prompt <persona>`. Three personas, in zh and en: a **finance lead** of
a 60-person company (Feishu/Slack daily, no code, never set up a bot), a **fresh user** (first time in
the app, never heard of agents, WeChat/WhatsApp only), a **heavy developer** (Claude Code and Slack
daily, has written Slack bots). Each saw **one** label in a minimal scene (the Auto's page; the
page's line; a sentence of the standard; a reply in the group) and said, before any explanation,
what it does. A separate haiku call graded each answer 0–2 against a written truth and named any
false belief. Per candidate: 5 zh runs per persona (15) and 2 en runs per persona (6); the
recommended English action was re-run to 15. 867 rater answers in all, 0 unparseable.

**Results** (full marks = a 2: direction and the answer in the group both right).

| Slot | Candidate | zh full marks /15 (fin, fresh, dev means) | en full marks | Main false belief seen |
|---|---|---|---|---|
| a | A1 接到群里 / Connect a group | 2 (1.0, 1.4, 1.0) | 2/6 | posts reports out |
| a | **A2 让群里的人直接交给它 / Let people in a group hand it work** | **15** (2.0, 2.0, 2.0) | 9/15 | members run the job |
| a | A3 拉进群 / Add to a group | 5 (1.2, 1.8, 1.0) | 0/6 | posts reports out; user joins |
| a | A4 从群里交给它 / **Take requests from a group** | 9 (1.4, 1.6, 1.8) | **15/15** | zh: reads the group, results on the page |
| a | A5 在群里接活 / Take work in a group | 4 | 1/6 | reports out; reversed |
| a | A6 去群里值班 / Staff a group chat | 2 | 1/6 | reports out; reversed |
| a | A7 开一扇门 / Open a door | **0** (0.0, 0.8, 0.6) | 0/6 | reports out; reads only; grants data access |
| a | A8 绑定群聊 / Bind a group chat | 8 | 4/6 | reports out |
| a | A9 订阅群消息 / Subscribe to a group | 13 | 0/6 | reads only; reports out |
| a | A10 让一个群直接交给它 / Let a group hand it work | 14 | 0/6 | en: a team takes the job over |
| a | A11 让群里的人也能找它 / Let people in a group reach it | 12 (dev 1.4) | 1/6 | reads only |
| a | A12 群里也能交给它 / Hand it work from a group | 13 | 2/6 | the job moves to the group |
| a | A13 Let a group chat hand it work (en) | – | 7/15 | reports out |
| a | A14 Take requests from a group chat (en) | – | 11/15 | – |
| b | B1 已接到 · 收到 n 个 | 4 | 4/6 | count = all messages |
| b | B2 里的帖子交给它 · 已交来 n 个 | 13 | 3/6 | en reads only |
| b | B3 在…里 · 群里交来 n 个 | 10 | 4/6 | pending only |
| b | B4 在…接活 · 接了 n 个 | 13 | 5/6 | the group can reassign |
| b | B5 在…值班 · 处理了 n 个 | 4 | 1/6 | count = finished |
| b | B6 已绑定 · n 条消息 | 4 | 0/6 | count = all messages |
| b | **B7 里的人可以直接交给它 · 群里交来 n 个** | 12 | **6/6** | pending only |
| c | C1 频道绑定 / channel binding | 15 | 6/6 | owner only |
| c | C2 门 / door | **0** | 0/6 | **a permission / approval checkpoint** |
| c | **C3 接入的群 / connected chat** | 14 | 6/6 | owner only |
| c | C4 群地址 / chat address | 12 | 4/6 | an email inbox |
| c | C5 受理入口 / intake | 6 | 0/6 | a form; a folder |
| c | C6 前台 / front desk | 5 | 1/6 | a separate front agent; a place |
| c | C7 群收件箱 / chat inbox | 12 | 6/6 | a shared mailbox |
| d | D1 （王芳的 Auto） | 15; hard 14 | 6/6; 6/6 | – |
| d | D2 （王芳的 AI） | 15; 15 | 6/6; 6/6 | – |
| d | D3 （王芳的助手） | 15; 15 | 6/6; 6/6 | – |
| d | D4 王芳的报销核对 | 13; 13 | 3/6; 5/6 | the finance team's tool |
| d | D5 （替王芳跑的） | 15; 15 | 6/6; 6/6 | – |
| d | D6 bare 报销核对 | **0; 0** | 1/6; 0/6 | no owner; Wang Fang only approves |
| d | D7 （王芳设的 AI） | 15 | 6/6 | – |

For (d) the first scene's reply said 「等王芳同意」, which gives the owner away; the **hard** run's
reply did not name her, so only the sender name could. The results barely moved: the owner in the
parenthesis is what carries it, and every rater, in every run, called the sender a program (the
speed and fixed wording give it away too).

**What the numbers say.**
1. **门 / door fails worst in every slot it was tried** (0 of 15 zh, 0 of 6 en as a noun; 0 of 15
   as an action). Raters read it as **an approval gate or a permission** (「门是一道人工确认关卡」),
   which is exactly the standard's other concept (the yes rule's gates, the Go). It doesn't just
   fail to say the thing; it says a different thing the standard also has.
2. **The common misreading of every short label is the reverse direction**: "the Auto posts its
   reports into the group". Labels without a person in them (接到群里, 拉进群, 值班, Connect a group)
   invite it; labels with the people as subject and 交给 as the verb remove it.
3. **The #515 draft is strong in English and weak in Chinese**: "Take requests from a group…" was
   15 of 15, 「从群里交给它…」 9 of 15 (who hands it, from where, is unclear in zh).
4. **In English, "a group" alone is read as a team of people or agents** (A10, 0 of 6), except
   after "Take requests from", where the Auto is clearly the one taking.
5. **Count words matter**: 收到 and 条消息 are read as every message in the group, 处理了 as finished.
   交来 (handed in) is read right.

## 5. Recommendation per slot

**(a) The action on the Auto's page:** zh **让群里的人直接交给它…**, en **Take requests from a
group…**.
- *Why:* the best cold result in each language (15/15 zh; 15/15 en), with the people as subject and
  the glossary's own verb 交给; a button that makes sense alone (D212).
- *Main tradeoff:* the zh is 11 characters, long for a narrow phone row, and 群里的人 leaves DMs out
  (a later DM path would be a second row, 「也能私聊交给它…」, not a stretched word). The zh and en are
  not word-for-word; each is the best in its own language.
- *Alternative:* zh **群里也能交给它…** (7 characters, 13/15) where width is tight.

**(b) The line once connected:** line **「{group}」里的人可以直接交给它** / **People in {group} can hand
it work**, and its own element under it **群里交来 {n} 个** / **{n} handed in** (B7: 12/15 zh, 6/6 en).
In Settings › 聊天软件, where the Auto's name is needed: **「{group}」里的人可以直接交给「{Auto}」** /
**People in {group} can hand {Auto} work**, with 解除 / Unbind kept.
- *Why:* the same sentence as the action, now a fact; the only line whose English was never read
  as "reads only"; the count says what came in, never "handled".
- *Main tradeoff:* longer than today's line; "pending only" was the one misread of the count.
- *Alternative:* keep the shipped shape with the Feishu fix, **「{group}」里的消息交给「{Auto}」** (B2,
  13/15 zh), but its English "Posts in {group} go to {Auto}" was read as reads-only (3/6).
- *Never:* 收到 {n} 个 / {n} received, {n} 条消息 / {n} messages, 处理了 {n} 个 / {n} handled.

**(c) The noun in the standard and builder docs:** en **connected chat** ("a chat connected to an
Auto"; the verb *connect a chat to an Auto*); the standard's zh **接入的群** (群或私聊 where a DM
matters).
- *Why:* 14/15 zh and 6/6 en cold; literal, so a plain Claude Code user reading the standard needs no
  definition; "chat" covers a Slack channel, a Feishu, WeChat or DingTalk group and a DM; nothing
  exclusive, no place, no gate. It is how the docs would describe it anyway.
- *Main tradeoff:* "connected" is generic and Bridge also has `connections`; the standard must say
  "connected chat" in full, never "a connection". Code and files may keep their names
  (`channels.md`, `channel-binding.json`, `binding.via`): renaming identifiers buys a person nothing.
- *Alternative:* **chat address / 群地址** (12/15, 4/6), which fits the standard's own sentence "an
  inbox has addresses" (its Bridge contact, its chats), but read as an email inbox or a URL.
- *Retire:* "door" and 门 (0 cold; collides with gates). 频道绑定 / channel binding scores high only
  because the raters are LLMs; "channel" is Slack's word, 频道 collides with Feishu's and Android's,
  and "binding" implies one-to-one. It can stay as a code word.

**(d) The name in the group:** keep **报销核对（王芳的 Auto）** / **Expense check (Wang Fang's Auto)**.
- *Why:* every form with the owner in parentheses tested at ceiling; this one also tells a requester
  what kind of thing it is (an Auto they could have too) and matches the standard's Reply row.
- *Main tradeoff:* a requester who never met Ducter may not know "Auto"; LLM raters can't show that.
- *Alternative:* **报销核对（王芳的 AI）** / **Expense check (Wang Fang's AI)**, the same score with
  nothing to learn. Avoid 助手 (in a Chinese office often a person), 替…跑的 (colloquial as a name) and
  the bare name (0/15: nobody knew whose it was).

## 6. Limits, and the human test owed

- **Raters are haiku, not people.** They know "Auto", "bot", "binding" and Slack; the fresh persona
  is an instruction, not a person. Expect C1 and D1 to drop with humans; A2, B7 and C3 use no
  concept words, so they should hold.
- **The judge is haiku too**, given a rubric; it was lenient on hedged answers (e.g. A9 订阅 got
  credit when the rater said results go "to the group or the page").
- **Small n**: 15 zh and 6 en per candidate (15 for the en recommendations). A difference of one or
  two full marks is noise; the gaps that matter here (0 vs 15, 6 vs 0) are not.
- **Owed:** five people per persona (finance or admin staff who use Feishu; a person outside tech;
  a developer), the same scenes, the top two per slot, before the words ship. The experiment's
  harness and answers are in the session scratchpad, not in git (D75).

## Implications for Ducter

1. **Retire "door" / 门** from #515's proposal and from `channels.md`'s file aliases' prose; the
   raters read it as an approval gate, which the standard already has under another name.
2. **If the author agrees**, one decision renames the concept: the noun **connected chat / 接入的群**
   in `neo-corp-standard.md` §5, `channels.md` §18–§19, `auto-as-code.md` and the glossary row
   (频道绑定 kept only as a code word); the Auto page's row **让群里的人直接交给它… / Take requests
   from a group…**; the line **「{group}」里的人可以直接交给它 / People in {group} can hand it work**
   with **群里交来 {n} 个 / {n} handed in**; the Settings line with the Auto's name; the reply name
   unchanged.
3. **The Settings line shipped in D856 and the Feishu branch (PR #517)** would change from
   「…里的帖子/消息交给「{Auto}」」 to the B7 sentence; its i18n keys (`chats.fs.bound`, Slack's bound
   line) and their tests move together.
4. **Keep the people as the subject** in any future word for this (a DM, a WeChat group, an email
   address): every label without them was read as the Auto posting out.
5. **The human test in §6** is owed before the words reach `docs/`.

## Summary

Twelve actions, seven state lines, seven nouns and seven bot names were tested cold with three haiku
personas (867 answers). 门 / door scored 0 everywhere and was read as an approval gate. The literal
sentences with people as the subject won: **让群里的人直接交给它… / Take requests from a group…**
(15/15 each), the line **「{group}」里的人可以直接交给它 / People in {group} can hand it work** with
**群里交来 {n} 个 / {n} handed in**, the noun **connected chat / 接入的群** (14/15, 6/6), and the reply
name kept as **报销核对（王芳的 Auto）**, with **（王芳的 AI）** as the no-concept alternative. Human
raters are owed.

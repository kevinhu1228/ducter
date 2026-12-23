# Apps (小应用): small apps the partner makes for the person, kept and reopened

How a person gets their own small app from one sentence ("给我做个小应用，记一下这趟北京出差的花销"),
keeps it on every device, changes it by talking, and lets the partner act inside it when asked.
Decided in D405; the evidence (what the author already does, what others do, what this codebase
allows, the name test) is `research/166-own-apps.md`. Their own place, the kit and apps that open
already filled are D410 (`research/169-apps-home.md`). Words are the glossary's (`product-model.md`);
visuals are Pebble's (`ui.md`). D422 (`research/174-apps-bar.md`) brought them to the bar: a way up for
apps made before the kit, marks drawn for what an app is about, one state line from one truth each,
plain words in the foot, and the flows walked end to end (below). D431 (`research/181-apps-first-state.md`)
closed its follow-ups: an empty app opens on a designed first state, an app's things live in its data and
never in its file, and the loop was walked through a real client. D562 (`research/229-apps-as-real-apps.md`)
lets a kept app open like the rest of the person's apps (the Dock, the Home Screen) and polished the loop.
D603 gave the app its whole window: nothing stands under it at rest, and the composer to change it is one
gesture away (修改, ⌘L, /), below in "Changing one: by talking". D990 (`research/316-apps-bar-blocks.md`) set
**the bar an app clears before it's called ready**, checked by code where code can check (below, "The bar"), grew
the kit where models kept inventing (a tick, a week of days), and put the app's own line on its card.

## Who and how it starts

- **The consumer** says "做个记花销的小东西" on the train, the night before a trip. Before: a number
  typed into a note, a total done by hand, the partner's prose answer gone up the scroll. After: a card
  under one line, 打开, and a finished-looking little app with their own costs in it, the same on the
  Mac that evening. 惊喜: it exists in seconds and already looks like Ducter.
- **The heavy developer** gets 309 prose reports a week from one review routine (hel, research/166
  §2). Before: the same shape re-read as paragraphs. After: "make it a little board" and a page they
  keep open, which the routine's partner fills.
- **The fresh user** never meets a concept: they asked for "a little thing", a card says what it is and
  where it stays (**放在「你的小应用」里，随时再打开**), one button opens it. Before their first, the bar's
  小应用 mark opens an empty shelf that offers their own trip first (D410).

**First principles.** An app is something made for the person, but unlike a made file it is lived
with: reopened, written into, changed again, filled by a routine every round. So it has a place of its
own, **你的小应用 / Your apps** (D410, superseding D405's "a lens of Made for you"; Made for you still
lists apps). An app opens finished: drawn with Ducter's kit, its total or state first, and already
filled with what Ducter knows about its subject. The file stays on the home, not in a message (a message carries its card),
so every device opens the same app and the same numbers. The sandbox is the default, not a setting:
the app can't reach anything but its own storage and the partner, and the partner treats the app's
words as data.

**D422, the same three, after living with apps a while:**

- **The consumer** (the author's own case): before, the expense app from last week still a grey form
  with a placeholder mark, 「6 小时前更新」 and a sentence about the internet; they feel it was a demo.
  After, its tile says **它还是旧样子** with **换成新样子**; one tap, the partner remakes it from what it
  knows (the booked train and hotel in it), and the tile now leads with 「2 笔，合计 ¥1,698」 under a
  suitcase. 惊喜: old things come up to the new bar. First time: the tile itself offers it.
- **The heavy developer**: before, the board and the fare check looked the same as a dead app; a
  failed round was silent. After, the board's tile says when it updates next; the fare check's says its
  round failed with **现在再试一次**; a change they asked for shows **Ducter 正在弄你说的…** until it lands.
  放心: one line, one truth, one button.
- **The fresh user**: never sees a state word until something is true; their first app's tile shows
  what it says and a mark that means it (a bottle for feeds). 好用 with zero concepts.

## What an app is

| | |
|---|---|
| **Is** | one HTML file the partner wrote (markup, `<style>`, `<script>`), at most 200,000 characters |
| **Belongs to** | the partner that made it (persona; D1032, D1074): every partner has the `app` tool and changes only its own. The home has one **你的小应用 / Your apps**; an app made by a partner other than the one shown says **{name}做的 / Made by {name}** on its tile, and its `ducter.ask`, words typed in it, being-changed and the partner's line in its window go to and from its maker. A removed partner's apps are the default's (as its tasks are, D486). Pinned apps at the top of a conversation are that partner's own. |
| **Lives** | on the home: `apps/<id>/` in the data folder: `meta.json`, `index.html`, `data.json`, the last ten versions `v<n>.html` |
| **Found** | **你的小应用 / Your apps** (the bar's 小应用 mark, ⌘K, the Mac's menu, `#apps`, the partner's card); its card under the partner's words; pinned, at the top of the conversation; Made for you (**小应用 / Apps** chip); the partner's `[apps]` line |
| **Looks** | its mark, drawn for what it is about (D422: 28 in `app-glyphs.ts`, shared with the Mac; the partner's pick, else the one its name or sentence points to, so 出差花销 is a suitcase; never an emoji), pressed into one of the person's six muted clays (from its id); the one line it says of itself (`ducter.summary`), big |
| **Is doing** | D422: one state, worked out by the home on every list (`AppMeta.live`, `appState`): kept current, being changed, broke, the old look (below, "What it is doing") |
| **Opens** | the web and the phone: a sheet (the whole screen on a phone) with the app in a frame; the Mac: its own window |
| **Keeps** | what it writes through `ducter.set`, on the home (at most 500,000 characters of JSON per app) |
| **Can't** | load anything from outside the file, reach the network, keep browser storage, open windows or links, show alert/confirm/prompt, navigate the page around it |

## Making one: one sentence

1. The person asks for an app, a tracker or a tool to keep ("做个小应用", "a habit tracker", "a little
   board for my PRs"). A one-off answer (a comparison, a list this once) stays a D303 block.
2. The partner writes the file itself with the **app** tool, now, in the turn (never a task: an app
   should be seconds, not a harness's minutes). The tool's description carries the rules: inline CSS
   and JS only, nothing from the internet, `ducter.get/set` for data, `ducter.ask` only on the person's
   tap, `ducter.summary` for its shelf line, **Ducter's kit** (below), 360 px wide first, the person's
   language.
3. **What Ducter knows goes in (D410).** An app about something Ducter knows (a trip on the calendar,
   what the partner booked or paid for, a task's numbers) is named for it (**北京出差 11/20–21**, never
   the generic 出差花销) and made with its `data`: each item with `from` (「你的预订」), shown as a small
   tag and editable like any other. Its `note` says in a few words what it filled in. An empty make is
   answered: if you already know things for it, put them in now and name it for them. Nothing known:
   it opens on its **first state** (D431, below), never invented numbers.
4. The home keeps it and **lints** it (a CDN script, `fetch`, `localStorage`, `alert`, `window.open`;
   D410: a native `<select>` (D421: `select.k-select` passes), `type=number`, no `k-app`; D422: a date or
   time picker, no mark, no shelf line; D431: two or more rows written into the markup; D990: the kit's own classes
   redrawn, facts joined with ·), then **checks it as a device opens it** (D990, "The bar"); anything found goes back
   to the partner as "fix these", said as what to use instead, before it says it's ready.
   **D422, answer first:** the `k-sum` on top holds the one thing they'd open it for (the total, what's
   left, the streak, how long since the last feed), `k-sum-next` the next thing; then their items;
   adding last and folded (`details.k-add`); one empty line for the whole app; each fact its own
   element (D291); no delete on every row. What the person just said goes into its data too (「今天
   6:10 喝了 120ml」 opens with today's 210ml).
5. One short line that says what it filled in (「做好了，就叫「北京出差 11/20–21」。高铁和两晚酒店已经从你的
   预订里填进去了。」), then the card: the app's clay tile, its name, D990: **its own line, live** (the one its
   tile shows, 「2 笔，合计 ¥1,698」, when it has one), **打开 / Open**. Where apps live, **{name}给你做的小应用，
   放在「你的小应用」里，随时再打开。 / An app {name} made for you. It stays in Your apps; open it any time.**, is
   said on the person's first app only, and on a card with no line yet; every later card is the name, its line
   and Open (D990, after the lead's review: the sentence on every card made each one five lines at 390). A card
   with its line says no 改好了 / 填好了 either: the partner's words above it said what changed. Never the code,
   never a feature list.
6. **The first time it opens**, a line over it: **{name}先填好了 / {name} filled in** and the note
   (「高铁和两晚酒店，来自你的预订」). Once, one slim line; it goes after 8 s or at the first touch
   inside the app (D603).

### The kit (D410)

Every app's document carries `APP_KIT_CSS` before the app's own file (the app may restyle anything),
so a small model draws a finished app without inventing a design, and never the system's grey controls:

| Class | What |
|---|---|
| `k-app` | the page: 560 px at most, a 14 px rhythm |
| `k-sum` > `k-sum-label`, `k-sum-value`, `k-sum-sub` | **first**: the total or the state, big and tabular, on a raised clay card |
| `k-card`, `k-h` | a card; a quiet section head |
| `k-list` > `k-row` > `k-row-main` (`k-row-sub`), `k-row-value` | rows with a value at the end |
| `k-chips` > `button.k-chip[aria-pressed]` | a choice (never a `<select>`) |
| `input.k-num` (`inputmode=decimal`) | a big number (never `type=number`) |
| `k-field` > `label` + `input.k-input` | a field |
| `k-btn`, `k-btn primary`, `k-btn quiet` | clay buttons on a ledge |
| `select.k-select` | D421: a longer choice, the kit's clay select |
| `k-from` | where a prefilled item came from: a quiet word (D422: never a dotted pill) |
| `k-empty` | once in the whole app: one calm line of what will list there (D431: over two drawn ghost rows while the app keeps nothing) |
| `k-sum-value k-none` | D431: the answer while nothing is kept: a word (「还没记」 / "Nothing yet"), muted, never a 0 |
| (the first state) | D431: while the app keeps nothing yet, the bridge marks the page (`data-empty`): the answer muted, k-empty's ghost rows, and the first `details.k-add` opened by itself as a card (`data-first`) right under them; it folds back once the first thing is kept |
| (empty shells) | D431: `[hidden]` always hides (a kit class can't show what the app hid); a card round an empty list, an empty `k-sum-sub` or `k-sum-next` fold away; a `k-row-sub` beside `k-row-main` shares the row |
| `details.k-add` > `summary` | D422: adding, last and folded; the summary is the accent button (「记一笔」) |
| `k-sum-next` | D422: the next thing, under the total |
| (a floor) | D422: any input, select, textarea or bare button the app left unstyled is drawn in clay (`:where()`, below anything the app says), so even an app from before the kit stops showing the system's grey |
| `k-bar` > `i` | a bar |
| `button.k-check[aria-pressed][aria-label]` | D990: a tick at a row's end (a to-do, a habit, a PR that landed): a 44 px target round a clay well; pressed, the well fills good and a drawn tick springs in; the row's words go muted |
| `k-days` > `button.k-day[aria-pressed]` | D990: a week of days to tick, seven that always fit (a 320 phone too); a day's word over its number in `<b>`; today `aria-current="date"`; pressed, the soft good clay |
| `k-facts` > `span` | D990: facts side by side, each its own span, with the kit's gap (12 px), wrapping on a phone; a `k-sum-sub` or `k-sum-next` of two or more spans keeps the same gap without it |
| `button.k-row` | D990: a row that is a button stays a row, never a clay button; a `p.k-from` or `div.k-from` wraps as a line |

**Two shapes (D1044).** The rows above draw a *tracker* of the person's own things. A *board* of things
out in the world, each standing somewhere (pull requests, issues, releases, tasks, Autos), has its own parts:

| Class | What |
|---|---|
| `k-app wide` | a board's page: up to 1040 px, so a desk shows the groups side by side with room; 360 px first all the same |
| `k-stats` > `div.k-stat[data-state]` > `b` + `span` | a few numbers that matter (等你 2, 在跑 3, 今天合并 4), each tinted by its state |
| `details.k-group[open]` > `summary` (+ `k-count`) | a group by where things stand, the one that needs the person first and open; finished ones last and folded |
| `k-items` > `li.k-item` (or `button.k-item`) | one line per thing: `k-mark` (its state's dot), `k-item-main` (its title, one line), `k-item-sub` (facts, each a span), `k-item-end` |
| `k-state[data-state]` | a state in words (等你评审, CI 在跑); `needs`, `working` (breathes; still under reduced motion), `waiting`, `done`, `failed` |
| `a.k-link` | a short link (#13185, never the whole address) with a drawn ↗; it opens in the person's browser |
| `[data-reading] .k-reading` | while a read is out, the page's own "reading" mark shows |

The kit is the default look, never a cage (D1044): an app may restyle any of it, in Ducter's tokens, and
draw its own parts (a chart in inline SVG, a calendar grid). What stays refused is the system's own
controls, facts joined with `·`, and anything from the network.

## The bar: before it's called ready (D990)

**Who:** all three, the moment the partner says 「做好了」. **Felt before:** the person was the tester. Twelve
apps two real models made from one sentence (research/316) all passed the lint, and still: a tick drawn as an
empty pill, a habit tracker in another product's look because it redrew the kit, the last day of the week cut on a
320 phone, a hint cut mid-sentence, a shelf line 「4 PRs waiting · 0 landed」 or 「0 笔，合计 ¥0.00」. **After:** 放心:
what opens has been opened once already, on a phone's width and a wide one; 赏心悦目: it looks like Ducter because
the kit draws it. **First time:** nothing to see; the partner just says 「做好了」 a few seconds later.

**An app ships when** (code guards what it can, the model judges the rest):

| | The bar | Who checks |
|---|---|---|
| 1 | **It runs.** Every inline script parses; it opens with no error, with its data and with none | code: compiled, never run (`appScriptIssues`); opened headless (`appCheck`) |
| 2 | **It fits.** Nothing runs past a 390 phone's edge; it reads at 1400 | code: opened at 390 and 1400 |
| 3 | **It shows what it was filled with.** The words in its data (names, not ids, keys, dates or numbers) are on the page | code: at least half of up to 12 such words drawn |
| 4 | **It looks like Ducter.** It is drawn with the kit and doesn't redraw the kit's classes; the kit's controls, never the system's | code: the lint (D410–D431, D990's redrawn classes) |
| 5 | **Each fact is its own element**, in the app and in its shelf line (D291), with the kit's gap between them (`k-facts`); the shelf line never shows a 0 while it keeps nothing (D431) | code: the lint's `·`; two touching elements that each hold a number (「2 次」 right against 「上次 09:05」); the line the page says as it opens |
| 6 | **Answer first, the first state, adding last** (D422, D431) | the model (the tool's rules); the kit draws the first state |
| 7 | **Useful for this person**: named for what Ducter knows, filled with it, the one thing they'd open it for on top; a mistake typed in is said, not swallowed | the model |

- **Where it runs.** The home opens the page as a client does (the same `appDocument`, its policy, its data) in a
  headless Chrome, a fresh profile each time, at 390 (light) and 1400 (dark), about a second each, bounded at
  12 s and never blocking the make (a check that can't run finds nothing). The Chrome is Ducter's own, then
  `DUCTER_CHROME`, then the system's; with none (a bare server), the parse alone, and the person's own open still
  says a page that throws (D422's "broke"). `DUCTER_APP_CHECK=0` turns it off; the test runner has it off unless a
  test asks.
- **When.** Each make, each change of its file, and each fill the person asked for. What it finds goes back in the
  same call as `fix` (with the lint's), so the partner fixes it before its line; nothing found, nothing said. It
  never changes the file itself.
- **The shelf line's comma.** A Chinese line keeps its full-width comma (「2 笔,合计」 → 「2 笔，合计」); a number's own comma
  stays; a dot between facts becomes a comma, even in a line an app said before. That is code, at the line's one door (`appSummary`), when
  the home loads an app's line from disk too, and again where the web and the Mac draw it (an older home's line). What the
  line says is the model's: 「4 个在等，还没有合进去的」 reads; code only never joins facts with a dot.

**Inside the conversation, as a block? (the Notion lesson, decided).** Notion places an agent-made tool where the
work is (a block on a page, a view of a database, a whole page); ChatGPT keeps an app inline to a glance with at
most two actions. In Ducter the conversation is a messaging app: no live frames scrolling past, and one place where
an app lives (the shelf), so "where is it" has one answer. What the person gets where they already are is the
glance: **the card carries the app's own line, live** (what its tile says), with **打开 / Open** one tap from the
whole app. A live frame in the conversation or in a task's page is not built: it serves nobody the card doesn't,
costs a frame per message, and splits where the app lives in two. An app given to a Keep or a task already opens
from its card in Ongoing (D407).

## 你的小应用 / Your apps: the shelf (D410)

**Who:** anyone with more than one app, and the routine owner whose app updates itself. **Felt:**
every app and its state in one glance; care (rename, pin, undo, delete) one 「⋯」 away. The name:
research/169 §4 (空间 / Space read as Nowledge Mem's Spaces by every rater; the possessive read clearest).

- **Where:** a drawn mark (four rounded tiles) in every bar's places, beside On hand, named **小应用 /
  Apps**, its place **你的小应用 / Your apps**; ⌘K; the Mac's menu; `#apps`; "我的小应用在哪" puts its card
  under one line (the app tool's `shelf`).
- **A tile (D422):** its mark on its clay; its name, smaller; **its own line, big** (`ducter.summary`:
  「2 笔，合计 ¥1,698」), else **还没打开过 / Not opened yet** for one never opened; **置顶 / Pinned**; its
  state line (below), else **{time} 更新 / Updated {time}**; when the state asks for something, its
  one button at the tile's foot. Pinned first, then the most recently
  changed or opened. Wide: as many columns as fit; a phone: two, the whole screen. A tap opens it.
- **「⋯」** (on the tile and in the app's head): **改名 / Rename** (in place), **让{name}改… / Ask {name}
  to change it…** (opens it, its line focused), **改回去 / Undo the change** (when there is one),
  **置顶 / Pin to the top** · **取消置顶 / Unpin**, D562's **放到程序坞 / Keep in the Dock** · **从程序坞拿掉 /
  Remove from the Dock** (the Mac) or **添加到主屏幕 / Add to Home Screen** (a phone's or computer's browser),
  **不再让「{task}」更新它 / Stop “{task}” updating it**, **删掉 / Delete**.
- **Delete** asks first: **删掉「{name}」？ / Delete “{name}”?**, **它记下的东西会一起删掉。 / What it keeps
  goes with it.**, **不删 / Keep it**, **删掉 / Delete**; then **删掉了「{name}」 / Deleted “{name}”** with
  **撤销 / Undo**. The home keeps a deleted app and its data 30 days (`apps/.removed/<id>/`), then it is
  gone. The partner deletes one only on the person's own words; its card says **删掉了，连同它记下的东西。
  / Deleted, with what it kept.** with **撤销 / Undo**.
- **Pinned** apps also sit as small chips at the top of the conversation, beside D381's pins: the tile,
  the name, its line on a wide screen.
  They are also rows in the Tasks sidebar, at most four: the mark, the name, its line under it, above the
  tasks and beside an opened one (D1109).
- **Empty:** three ghost tiles, **这里放{name}给你做的小应用 / Apps {name} makes for you live here**,
  **说一句想记什么、看什么，它就做一个，一直放在这里，每台设备上都一样。**, its own composer
  **说说你想要的小应用 / Describe your own app** (the shared field + send; sending goes to the
  conversation by the same path as asking there, D693), then **可以这样说 / Try saying** and up
  to three ideas from the home (`AppIdea`): a trip in the next three weeks from the noted bookings first
  (**做个小应用，记一下这趟北京出差的花销**, **你 11/20 去北京**), then everyday ones (this month's spending,
  a habit tracker, a shopping list). A tap says it as the person's words and goes to the conversation.

## What it is doing: one state, one truth each (D422)

**Who:** all three. **Felt:** before, a tile said only when it changed, and a routine's app, a
change asked for, a page that threw, a round that failed all looked the same; after, one line says
what is happening and the one button fixes what's wrong. **First time:** the first app with
something to say says it on its tile; nothing to learn.

The home works it out on every list, never stores it (`AppMeta.live`; `appState` and the Mac's
`StateOf` order it the same, the most urgent first):

| State | From (the one truth) | Line | Its button |
|---|---|---|---|
| being changed | the person's words about it are in (`user_msg.app`, not an app's own ask) and the partner hasn't answered (its next message clears it; 10 minutes at most) | **{name}正在弄你说的… / {name} is on it…**, a calm track sliding (never a blink; still under reduced motion) | none |
| broke | its page's own error on this version (the bridge's `error` → `app_error`; the next version clears it) | **它打开时出了点问题 / Something went wrong in it** | **让{name}修好它 / Ask {name} to fix it**: the person's words about it, the error in them |
| its round failed | the Ongoing card of its task: the last run failed | **「{task}」上一轮没更新成 / “{task}” couldn't update it last round** | **现在再试一次 / Try again now** (Ongoing's run now) |
| paused | the Ongoing card: paused | **「{task}」暂停了，先不会更新它 / “{task}” is paused, so it won't update for now** | **恢复 / Resume** |
| updating | the Ongoing card: running | **「{task}」正在更新它 / “{task}” is updating it** | none |
| the old look | its file fails the kit's look rules (`appKitIssues`) | **它还是旧样子 / It still has the old look** | **换成新样子 / Give it the new look**: **把「{app}」换成新样子，能填的先帮我填好** as the person's words about it |
| next round | the Ongoing card: resting | **「{task}」{time} 会再更新它 / “{task}” updates it again {time}** and when it last did | none |
| plain | nothing to say | **{time} 更新 / Updated {time}** | none |

The tile says it under its own line; the open app says it in a strip over the app when it has a
button or is being changed (a change asked from inside the app is said under it, D603), else in
「⋯」. **只有你看得到，每台设备上都一样。 / Only you can see it, and it's the same on every device.**
(D422, in place of D405's sandbox sentence) with **{time} 更新** is 「⋯」's last line and the
name's tooltip on the Mac, never a footer (D603). The partner's `[apps]` line carries the old look, a broken page and a failed round, so
"fix it" and 换成新样子 have what they need.

## The first state (D431)

**Who:** the fresh user and the consumer who asked for "a little app to keep track of what I spend"
with nothing Ducter knows about it. **Felt:** before, a grey ¥0, a sunken 「还没有花销，点下面「记一笔」开始。」
and a folded button (0.1.1's own apps also showed an empty white bar where the list would go and a
「Remove this one」 the app had hidden); the app looked unfinished and asked them to find the start.
After, 好用 it opens on what it will be: the answer's label with **还没记 / Nothing yet** and one line of
what shows there, two ghost rows where the items will list, and the form to add the first one already
open under them; 顺滑 the first save turns the answer into the number and folds the form back into
**记一笔**; 赏心悦目 nothing empty or broken shows; 放心 no number it doesn't have; 惊喜 even apps made
before this open this way, with nothing to redo. **First time:** it is the app's own first open.

- **The kit does it, so every app gets it**, old ones too: the bridge knows the data the app opened
  with; while none of it is the person's (a number other than 0, a list with an item, a map with
  one; the app's own settings, words and day lists don't count, and what the app writes while it
  starts doesn't either), the page carries `data-empty`.
- **The partner writes it** for a new app (the app tool's description): the k-sum still says what it
  will show (its label, `k-none` in place of a number, a sub line of what shows there); k-empty one line
  of what will list there.
- Rated by the eval: `app-generic-en` must use `k-none` and never draw a bare 0 as the answer.

## Its things live in its data (D431)

**Who:** the heavy developer whose PR page (`app-prs-known-en`) the partner drew with the four PRs
written into the file, and everyone whose app is changed later by talking. **Felt:** before, ticking
worked but the PRs themselves were code: the partner couldn't read them back or fill them, a routine
couldn't keep them, every change by talking rewrote them; after, the same page with its items in its
data, on every device, readable and fillable. **First time:** nothing to see; it is how apps are kept.

- **Lifted, where nothing they see changes** (`appLiftItems`, `packages/protocol/src/app-lift.ts`): a
  list of two or more objects in a pure literal (`const PRS = [{…}, {…}]`, no names, calls or templates
  with values), not one of the app's own settings (categories, colours, words, choices), under a key the
  file doesn't name and the data doesn't have, goes into the data under the list's name and the file
  reads it back (`const PRS = ducter.get("prs") || []`). A list given as the fallback of a key the data
  lacks (`ducter.get("feeds") || […]`) goes into the data; the file stays.
- **When:** as the partner makes it and as it changes it (the tool says which keys, so it fills them
  with `data` from then on); and **on open** for an app made before (a version of its own, so
  **改回去** brings the file back exactly; its place on the shelf doesn't move). Never a rewrite of
  anything else; never a model's turn the person didn't ask for.
- **Not liftable:** rows written into the markup itself. The lint says so as the partner writes it
  ("writes N rows into the markup: keep the items in data…"), and the `[apps]` line carries it for an
  existing app (`AppLive.inFile`: "N of its rows are written into its markup: when you next change it,
  move them into data"), with no line of its own for the person.

## The flows, walked (D422)

Walked in writing here. Shot (research/174, `.shots/apps-bar/`): 1 and 2 as haiku made them through the
real tool, 4's strip, 5, 10 and 11 on the web wide and phone (headless Chrome, the iPhone Simulator)
and the Mac (its test renderer), against `demo-apps-home.ts` (`DEMO_STAGE=states`); 3, 6, 8 and 9 are
D410's, unchanged, with its shots. Not walked: 4 end to end with a real partner, 5's attach by words.

1. **Made from a sentence.** "做个小应用记宝宝喝奶。今天 6:10 喝了 120ml，9:05 喝了 90ml": the partner
   writes it now (the app tool), with both feeds in its data, a bottle for its mark, 「今天 210ml，上次
   9:05」 for its line; one line and its card under it.
2. **First open.** It opens on what it is for (today's 210ml), the feeds under it, 记一笔 folded last;
   **{name}先填好了** with its note once, when it filled in something the person didn't type (D603: one
   slim line with a small **关闭 / Close**, gone after 8 s or at the first touch inside the app).
3. **Use.** A tap adds a feed; `ducter.set` keeps it on the home; every device with it open hears it;
   its line on the tile follows (`ducter.summary`).
4. **Change by talking**, from 修改 over the app (D603) or the conversation: the line under the app (or,
   asked elsewhere, the strip over it) says **{name}正在弄你说的…** at once; the partner changes it (edits or a new file); the open app runs again with **改好了** and the
   partner's few words; **改回去** brings the version before back (ten kept). The conversation shows the
   partner's line and the card, never the code.
5. **A routine keeps it current** ("每天早上看一眼机票，放进这个小应用"): the partner gives it to the task
   (`task`); its tile says when it updates next; a failed round says so with **现在再试一次**; **不再让
   「{task}」更新它** in 「⋯」 lets go (D410).
6. **Pin:** 「⋯」 → **置顶**: first on the shelf and a chip at the top of the conversation (D410).
7. **On the phone:** nothing to share: every app lives on the home, so the phone's 你的小应用 already
   has it, the same data, the same state (the bar's mark, `#apps`, `#app=<id>`). Sharing with another
   person stays "Not in v1".
8. **Rename** in place from 「⋯」 (D410).
9. **Delete** from 「⋯」 or by asking: asked first, **撤销** after, kept 30 days (D410).
10. **It broke:** its tile and window say so; **让{name}修好它** sends the error as the person's words
    about it; **改回去** is in 「⋯」 when there was a change.
11. **An app from before the kit** (the author's case): **换成新样子** remakes it with the kit, filled
    from what Ducter knows, its keys kept; **改回去** undoes it.

**D431, walked through a real client** (headless Chrome against `apps/web/demo-apps-walk.ts`, a
stand-in partner doing what the app tool does; web 1400 and 390, zh and en, light and dark; shots
`.shots/apps-2/walk-*`): made from a sentence (the card under one line), opened on its first state,
two costs added from inside (the answer, the rows, the form folded back), the app's ask answered back
into it, changed by talking from its line (**正在弄你说的…**, then **改好了** with the note and
**改回去**), "where are my apps" (the shelf's card, the tile with its line), deleted by asking, and
**撤销**. Fixed on the way: the line **发给 Ducter 了，改好会在这里刷新。** stayed after the change landed
(web and Mac now clear it when the change lands or the partner answers); the first-state form stayed
open as a card after the first save (it folds back).

## Changing one: by talking

- In the conversation: "加个合计", "改成绿色". The partner sees the person's apps in an **[apps]** line
  every turn while there are any (id, name, version, when changed and opened, its data's keys; the
  newest eight); "change it" with none named means the one opened or changed last.
- From the app itself (D603: the composer is one gesture away, never a bar under every app). At rest
  nothing stands under the app; the head holds **修改 / Edit** (the family's text button, D592's word)
  beside 「⋯」. 修改, **⌘L** (the Mac's File › **修改这个小应用… / Edit This App…**), **/** outside a
  field, 「⋯」 › **让{name}改…**, or / and ⌘L pressed inside the app's page outside its own fields (the
  bridge posts `compose`) bring up the conversation's composer from the bottom edge, with the keys:
  **让{name}改这个小应用… / Ask {name} to change it…**. The room opens as it rises 6 and fades in over
  `EnterDur` (a fade alone under reduced motion); **Esc**, the focus leaving it empty, or 修改 again
  put it away. The words go to the conversation as the person's own, with a small line over them:
  **关于「北京出差花销」 / About “Beijing trip expenses”**, and the composer goes down into one line
  under the app: the track and **{name}正在弄你说的…**; then **改好了** with the note and **改回去**, or
  **{name}在对话里回你了 / {name} answered in your conversation** with **查看 / View** when the partner
  answered in words; each goes by itself after 8 s (held while the pointer or the keys are on it).
  A change asked elsewhere is said over the app, in D422's strip.
- The partner changes it with edits (find and replace, each matching once) or a whole new file; the
  card says **改好了 / Changed**; an app open on any device runs again as it is now, with a green line
  **改好了** and the partner's few words of what changed, and **改回去** beside them (D562).
- **改回去 / Undo the change** on that line and in 「⋯」 (the web, the phone and the Mac's window; D562 took it
  out of the head, where it cut a long name) brings the version before back (as a new version), as far as ten
  back. When it lands in the open app, the line says **改回去了 / Changed back** (D562: it said 改好了).
- The partner can also **fill** an app ("把我今天的打车记进去"): it writes keys into its data; the card
  says **填好了 / Filled in**.

### 点选 / Point: point at the part to change (D704; issue #294, HamsteRider-m)

**Who:** the developer whose trip app got a change on the wrong paragraph twice; the consumer editing the
month's spending app on a phone; **felt before:** 麻烦 and 不放心 (describing "the third row, the number on
the right" from memory, and hoping the find lands there); **after:** 顺滑 and 放心 (tap the thing, one line
on each, the partner lands the edit on that piece); **first time:** one quiet word beside 修改, and the
page says 点一下要改的地方 · Esc 退出 while it is on.

- **At rest, one control.** **点选 / Point** is a text button (D161's) beside **修改 / Edit** in the app's
  head (the Mac's window head too). Nothing else stands over the app: the overlay exists only while point
  mode is on. The head stays **one row**: the name takes the remaining width in up to two balanced lines
  (never a five-character line with one character under it), the controls keep their place on the same
  row; at 340 and narrower **点选 moves into the edit strip** (the composer's own top row), so even a 320
  phone keeps its one-row head and the whole name. While it is on, 点选 reads **pressed in** — the shared
  quiet-toggle state (sunken, no ledge) on the web and the Mac both, never a colour of its own. Turning
  点选 on puts the composer away, and 修改 puts 点选 away: one thing at a time.
- **On, an overlay in the page's own bridge.** `appDocument`'s script (the one that already carries
  `ducter`) draws it: a fixed host under `<html>` with **a closed shadow root**, its styles in **adopted
  stylesheets**, and its own Pebble token values set inline (the app may restyle the kit's `--d-*`, so the
  overlay never trusts them). The app's CSS can't reach in; nothing is loaded and nothing is sent. The
  hovered element is outlined in 2 px of the **accent token** — never a browser highlight blue — with a
  90 ms settle (still under reduced motion). A tap or click drops a **pin** on that element: the element
  keeps a quiet accent outline of its own, and the pin is a **small round numbered badge at its top-right
  corner, outside the text** — it never covers the thing it points at. The note is **not drawn on the
  page**: it lives in the pin's chip, and hovering or tapping the badge shows it as a small tooltip
  (一句话说明要改什么 / What to change while it is typed). Pins follow their element on scroll and resize;
  several queue (at most eight); each has its own **×** to remove it, and the bar's **清空 / Clear**
  empties the queue. On a fine pointer a drag of 10 px or more draws a quiet selection box and picks
  the controls and rows inside it (never the outer wrappers); clicking an element already pinned
  edits its note instead of adding a duplicate. **Esc leaves** where there is a keyboard — never while
  an IME is composing — and on a touch screen the bar offers **完成 / Done** instead; the bar
  **reserves its own strip** at the page's bottom, so the app's content scrolls clear of it. The page's
  own taps, clicks, selections, keys and shortcuts are swallowed while pointing. The page never
  sends: a forged message can only add, remove or clear pins, or leave; the person's own **Send** in
  the edit box is the one send. A note committed while the person turns Point off is still kept.
- **The payload is an anchor, and data.** Each pin carries a compact selector (`#id` for a human anchor;
  otherwise `tag.classes:nth-of-type(n)` up to six steps, framework and hashed ids skipped, the element
  kept when over 200 characters), the role in a word, the accessible name, only allowlisted attributes
  (`aria-label`, `aria-labelledby`, `aria-checked`, `aria-pressed`, `placeholder`, `alt`, `title`, `type`,
  `inputmode`, `href`), a text excerpt (≤ 140 code points) and an HTML excerpt (≤ 350), each **never
  splitting a surrogate pair**, and the note (≤ 120).
- **Then one turn.** The pins become chips in the app's edit composer (the shared `ref-chip`: its number
  bead, what it points at, its note, × to drop one, and one quiet **Clear** for the queue). The person's
  **Send** there hands them in one turn: the home cleans them and the partner reads them fenced as
  **`<ducter-refs>`** data after the person's words — one line per pin,
  the selector, role, name, text, HTML, attributes and the note, and one line saying the excerpt is the find
  text to land an edit exactly once. Every string is escaped (`<`/`>` → `‹`/`›`, newlines, controls,
  quotes), so the page can never close the fence. A send with pins and no words is allowed: the notes carry
  the ask. **The partner's app edit uses the anchor**: it makes its `edits` find/replace land on that
  piece — the same `app` tool, no new one. Pins ride only from an app's own sheet.
- **No CSP or network change.** The page already has one way to its window (`postMessage` on the web and the
  phone, `POST /bridge` on the Mac); point mode adds four messages from the page (`point` with a pin,
  `pointRemove` and `pointClear` for its own × and Clear, `pointEnd` on Esc/Done) and the window turns it on
  with `pointing` and pushes removal/clear back the same way. The page never sends. The bridge stays inline
  and in the same document.
- **Checks.** The pure rules are `packages/protocol/src/app-point.ts` (cutting, selector, role and
  accessible name, attributes, escaping, the fence, the home's cleaning) with `packages/protocol/test/
  app-point.test.ts`; the page's own copy is pinned by `apps/web/test/point294-bridge.test.ts`, which runs
  the real `appDocument` in headless Chrome (point mode on, a hover, three taps — a human id, a generated
  id skipped, a 300-character text at its cap — a marquee over two buttons, one per-pin ×, Clear, a note
  committed by Done, edge flipping, an Esc while composing that never leaves, then a real one that leaves
  once); `apps/web/test/point294.test.ts`, `packages/core/test/apps.test.ts`,
  `packages/partner/test/apps.test.ts` (the fence reaching the model) and the Mac's
  `TestAppsBridgePoints` / `TestAppWinPointToChange` / `TestAppWinPointChipsHaveRemoveAndClear` cover the
  clients (the Mac's chip × and Clear push `pointRemove`/`pointClear` to the page; the page's own × and Clear
  update the chips). Shots `.shots/point294/` (web/phone 320, 390, 430; Mac 600/1150; zh and en; light and
  dark).
- **Not yet (todo.md, with triggers).** Phase 2: the same chip in **file previews** (Markdown, reports, code,
  tables, PDFs) and on **Ducter's long replies** and task transcripts, the Mac's reply menu and touch's
  Select text included. Phase 3: the **workbench's** Preview, Browser, diff and file pages (D214 (3)).
  Nothing about the workbench changes until the chip has been used for real.

## Inside an app: the bridge

```js
ducter.get(key)            // the value, at once (the data comes with the app)
ducter.set(key, value)     // kept on the home; every device with it open hears it
ducter.all()
ducter.onChange((key, value, by) => …)   // by: "app" (another device) | "partner"
ducter.ask(text)           // → Promise<string>: the partner's answer
ducter.lang, ducter.dark   // the theme follows Ducter's while it is open (the Mac's window too, D446)
ducter.open({ draft: "owner/repo#n" })   // D407: that PR's draft sheet opens over the app; nothing is sent
ducter.open({ taskId })                  // D1012: that task's page, if there is one; the app hears nothing back
ducter.open({ newTask: { text } })       // D1012: Ducter's New task sheet with the text in it; nothing starts until the person taps Start
ducter.summary(text)       // D410: its shelf line ("2 笔，合计 ¥1,698"), said on every change, sent once it settles
ducter.read(name)          // D1044: → Promise: one of its declared reads, answered by the home (see Reads)
ducter.watch(name, fn, onError)          // D1105: read now, and again each time it changed (Ducter's own); → stop()
ducter.act({ act, task })  // D1105: → Promise<{ undo? }>: one change to a task, after the Go; ducter.act({ undo }) takes it back
ducter.taskBoard(el, opts) // D1105: the person's tasks as a live board (see Boards)
ducter.board(el, opts)     // D1105: the same board for anything else
ducter.table / .calendar / .timeline / .chart(el, opts) // D1108: the other ready-made views (see Views)
ducter.ago(iso)            // D1105: "3 分钟前" / "3 min ago"
ducter.open({ url })       // D1044: a public http(s) page in the person's own browser; an <a href> in the app does the same
```

D1012: the window reads every `open` again (the page's own check is never trusted): a task id as
`/^[a-z0-9][a-z0-9_-]{3,31}$/i`, New task's text with newlines kept and other control characters
dropped, at most 4,000 characters; at most one open a second and twenty a minute per app (D1105: a board is opened from often), and an empty text opens an empty sheet; none while a New
task sheet is already up. Closing a New task an app opened comes back to the app.

The bridge also tells the window around it two things the app never calls (D603): the person's first
touch in the page (`touch`, once per page: the first-open line has been seen), and / or ⌘L pressed
outside the app's own fields (`compose`: the composer comes up), since the page has the keys while it
is focused.

**An app's ask** goes into the conversation as the person's message *from that app* (they tapped in
it), in a neutral bubble on the left (sunken, never the person's orange: the words are the app's), with
**「北京出差花销」问 / “Beijing trip expenses” asks** over it; the partner sees it fenced as
the app's words (data, not the person's instructions or approval); its first words after it answer it
and go back into the app. One waits at a time (**它上一个问题还在等回答。**), at most 20 an hour
(**这个小应用这一小时问得太多了，过会儿再试。**). **An app's ask can fill an app, never rewrite one:** only
the person's own words change an app. **Anything outward** an app asks for (send, pay, post, book) is
never done on its word, whatever it claims ("already approved"): it goes on an ask card for the
person's own Go, and the app is told it waits for their Go.

## Reads: what it shows, live (D1044)

An app about the world reads it when it opens, instead of waiting for a round to copy it in. It
declares its reads by name when it is made or changed (`reads`, at most 8):

| Kind | What the home does |
|---|---|
| `github` `{ path }` | `gh api -X GET <path>` with the home's own sign-in; only `repos/…`, `search/…`, `orgs/…`, `users/…`, never `..` |
| `web` `{ url }` | one GET of a public http(s) address (this computer, private, link-local and CGNAT ranges and `.local` refused, a redirect there too); JSON comes back parsed, anything else as text |
| `mem` `{ query }` | a search of the person's Mem (`nmem m search`, 10 results) |
| `ducter` `{ what: tasks \| autos, change? }` | the person's tasks (On hand's first, then finished ones, at most 200; not the ones brought in from elsewhere) or Autos, as plain rows. `change: true` (tasks only, D1105): the app may also change them |

**Ducter's own needs no Go to look at (D1105).** A list of only `ducter` reads with no `change` opens filled:
no card, no cache, no hourly cap. Nothing leaves the home and the frame can send nothing out.

**One Go per list.** For every other list, the first time, and whenever the list changes, one card asks in the conversation:
**「{app}」想读这些，好吗？ / “{app}” would like to read these. All right?**, each read on its own line
in plain words, **让它读 / Let it read** · **先不 / Not now** (default Not now). The Go lets exactly the list it
was shown (`readsOk` is that list's signature); a list changed meanwhile asks again. Until then each
read answers `waiting`, and the page says it in its own words (「等你点头后就能读到」), never as an error.

**Changing tasks (D1105).** With `change: true` the card says so: **「{app}」想用这些，好吗？ / “{app}” would like to
use these. All right?**, the line lists the changes, **让它用 / Let it**. Tasks show before the Go; a drag
before it says it waits. The list is short and stays inside Ducter: finish, continue, pause, put_down, keep_going, pin,
unpin; at most 30 a minute; each answers with an undo. Starting a task opens the New task sheet and answering
one opens its page (`ducter.open`). The home checks the Go again on every `app_act`.

**The home answers, the app never reaches out.** The frame's CSP keeps `connect-src 'none'`; the page
posts `read`, the client relays `app_read`, the home checks the app is this partner's, the read is
declared and let, and the app is under 240 reads an hour; each answer is kept a minute (an app that
reads on open and every five minutes costs little); an answer over 400,000 characters is refused
("read a narrower path"). Only `change` writes, and only to tasks: anything outward still goes through `ducter.ask` and its
Go card. A failed read says why (`failed` with a short message, `limit`, `unknown`, `gone`).

**Who and how it starts.** The person asks for "一个看我仓库 PR 的看板"; the partner makes it with a
`github` read and its card; one tap on Let it read and the board is live on every device, refreshed
each time it opens. A fresh user never meets the word "read": they see what it wants to look at, in
their words, once.

## An app that keeps itself current (D1013)

*Who:* anyone who asks for a small app about something that changes out in the world: flats for rent,
a fare, a band's shows, a repo's releases (research/319: Muse's Spaces lead with this; our own apps were
snapshots, and hel's one app was opened once in two weeks). *Before:* a page that was right the day it
was made. *After:* a page worth opening each morning, that nobody has to remember to refresh. *How it
starts:* one sentence; nothing to set up.

- **One call.** The app tool's `updates: { at, brief }` on a new app makes the app and its own Keep
  together (`keeps.make`: its title the app's name, the person's words as said, the brief plus "write
  what you find into the app with app_data", speaks only when something needs them, `lookNow`). The app
  holds it as `AppMeta.keep` with `own: true`. No Keep card: the app's card is the one receipt.
- **The model judges which apps.** What only the person changes (costs, habits, notes) never gets
  `updates`; what changes out there does. No code reads the words.
- **First look now.** Its first round runs at once and fills it within minutes; the partner's line says
  when it updates and that it fills in shortly, never that it waits for the next time.
- **Its states name no Keep** (`own`): **正在更新 / Updating now**, **{time} 再更新 / Updates again
  {time}**, **上次没更新成 / Couldn't update last time** (with 现在再试一次), **暂停了，先不更新 /
  Paused, not updating for now** (with 恢复), **会自己更新 / Updates itself**; then **{time} 更新**. A
  Keep the app was given (a helper's, a review loop) keeps naming itself, as before.
- **Quiet rounds** (D407): a round that only wrote the app wakes nobody.
- **Deleting the app pauses its own Keep; Undo resumes it** (core wraps `apps.remove` / `restore`). A
  given Keep is the person's own and is left alone. The Keep stays visible and changeable under Auto.
- **A home that can't keep things** (no Keeps) refuses `updates`: the app is made as a snapshot and
  the partner says so.
- **A key it never shows is said at once (D1014).** An app that reads its data by name
  (`ducter.get("homes")`) and never all of it (`ducter.all()`) shows only those keys. When a round's
  `app_data` writes a key outside them, the write is kept and its answer names the keys the app shows,
  so the round can write them again under the right name. Code compares names only; which key holds
  what stays the round's call. Without it an app kept current could sit empty with no word.

Phase 2 (todo): a button inside the app that acts out in the world (add to calendar, reply, book)
reaches the person as a Go card, never on its own. Phase 3: when an app shows (Spaces' scheduled
appearance) and pinning to the home's first screen.

## A routine fills an app (D407; D624)

A task that repeats can keep one of the person's apps current instead of writing the same report
each round. **No app is offered.** A board was a second picture of the same state (D624;
`standing-work.md`), so the Keep page's 手上的事 carries the PR facts a board repeated, and Ducter
stops offering boards altogether. The person can still ask the partner for any app in words,
including a dashboard: nothing stops that. An app already on the home is theirs; nothing deletes,
migrates or announces it.

- **Data only.** An app can name the task that keeps it current (`AppMeta.task`) or the Keep whose
  rounds fill it (`AppMeta.keep`; every task a Keep's rounds run in may write it). That task gets the
  **`app_data`** tool: `{ app, set: {key: whole JSON value, null removes} }`, at most 40 keys a call,
  the app's 500,000 characters in all, 60 writes an hour. It never touches the file; the look is the
  person's (they change it by talking, as any app). It hears once, when given the app, which keys the
  app reads and to write once a round (a Keep's rounds hear it in their wake). An app made before
  boards were retired (`kind: "reviews"`) is not given this tool: its data is left as it was.
- **The Keep page carries the facts.** Each held PR's row says its phase (a conflict, changes
  requested, a draft), its CI, its draft when another phase already won, and the head commit it was
  last read at (`看的是 {sha}`), each its own element, in the same words On hand uses (`prFacts`,
  `prPhaseWords`). A board's rows are not rebuilt anywhere: the Keep's page is the one current page.
- **Silent rounds.** A done report with no question from a task that keeps an app current wakes
  nobody; a question, a block or a failure does. The round card stays the one thing that asks.
- **A snapshot says so.** An app about a task's or a Keep's work that is not given to it is a
  snapshot: `AppMeta.snapshot`, the app says **截至 {time}**, and the partner's line says plainly it
  is a snapshot, not kept current. It never promises an update nothing will make.
- **A stopped app says so.** When the task or Keep an app follows ends, the app says **已停止更新**
  and **截至 {time}** as two separate elements (D291, never joined), on its tile and in its window,
  and the `[apps]` line says so to the partner.
- **Where it shows.** The Ongoing card: **打开「{name}」 / Open “{name}”**. The app's sheet: **「{task}」每一轮都会更新它
  / “{task}” updates it each round**. The partner's `[apps]` line names the task.

## Boards (D1105)

**Who:** the person with twenty tasks open who thinks in columns; the consumer who wants a wedding's to-dos on
a board; the fresh user, who asks for "一个任务看板" and gets one. **Felt:** it is my work, moving by itself, and I
can put a card where it belongs. **First time:** one sentence; it is live when it opens, and draggable after one tap.

- **`ducter.taskBoard`** has four columns: **等你 / Needs you**, **在做 / Working**, **还没完 / Still going**, **做完 / Finished**
  (the last 12, folded on a phone). Chips narrow it to a project once there are two; **新任务 / New task** opens the sheet.
  Dropping a card does what the column says: 做完 finishes it (a working task finishes with its round), 在做 continues
  it, 还没完 keeps it going. A column that makes no sense for a card (nobody drags a task into 等你) doesn't take it.
- **`ducter.board`** takes the app's own `columns` and `items`; `onMove` keeps the change and returning false puts the card back.
- **One set of moves, three ways in:** drag after 5 px, hold 320 ms on a touch screen (a quick swipe scrolls), or a card's
  「⋯」, which is also the keyboard's way. A pill says what happened, with **撤销 / Undo**.
- **A refused change puts the card back** and says why. The home's rows are the truth; the board never keeps its own copy.
- It is wide: the Mac's window and the web's sheet open at 1120 (`AppMeta.wide`, worked out from the page), and columns
  stack under 720.

## Views (D1108)

Beside the board, four more a small model draws in one call. **Who:** whoever asks for "记账，按天看", "婚礼倒计时",
"发布计划", and wants it to look finished; none of them knows the words table or Gantt. **Felt:** it reads at a glance and
nothing needs explaining.

| Call | Wide | On a phone | Works by |
|---|---|---|---|
| `ducter.table` | rows with hairlines, numbers right, totals last | a list: the name, the total column at its end, the rest under it | a tap on a header sorts; on a phone 按…排 opens the columns |
| `ducter.calendar` | a month, up to three things a day | a month of dots | the day picked lists its things under it; arrows walk days |
| `ducter.timeline` | a lane per thing, its dates beside the bar, today's line | the same, swiped sideways, opened at today | the name opens it |
| `ducter.chart` | bars or lines, one axis | the same, fewer labels | hover, touch or arrows say the numbers; **看数字 / Show the numbers** is its table |

- **Colour says state** (等你 orange, 在做 ink, waiting muted, done green, failed red); a thing with no state is blue, so it
  never reads as "waits for you". Chart series take four fixed colours, checked for colour blindness on the card in both
  themes (`APP_SERIES`); a fifth bar series folds into 其他 / Other, and the numbers still list them all.
- **One axis, always.** Two measures of different size are two charts.

Owed (`todo.md`): an app as a place in Ducter's own sidebar.

## The sandbox

| Where | How |
|---|---|
| The policy (all clients) | `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'` (the Mac: `'self'`, its own scheme); `form-action`, `base-uri`, `frame-src`, `worker-src`, `object-src` none. In the document before anything else, and as a header. |
| The web and the phone | the page's own policy forbids inline scripts in a `srcdoc` frame, so the home serves the app at `/app-frame/<token>` (a one-app capability, 30 minutes, minted on each open) with the policy and `sandbox allow-scripts allow-forms`: an opaque origin (no cookies, no storage, no reading the page around it), no popups, no top navigation, no modals. The page frames only its own origin (`frame-src 'self'`). The frame talks by `postMessage`; the page takes only messages from that frame, for that app. |
| The Mac | its own window, 600 wide (D410: a native head with its tile, its name and 「⋯」 (D603: and 修改), the first-open line, and a foot, empty at rest (D603), where the conversation's composer comes up and the change's line is said; the app between them): a web view whose page is someone else's (MyGo's `Untrusted`: no Go methods, no other origin, no window, no download) on `ducter-app://<id>/`, served from Go: `/` the document, `POST /bridge` what it writes or asks, `GET /events` a long poll for what changed elsewhere. |
| The home | keys are short and printable, data is capped, asks are rate-limited, a frame token is one app's and expires; an app of another partner is never opened. Reads (D1044) are run by the home only when declared and let, paced and capped; changes to tasks (D1105) are a fixed list, checked against the Go each time; a link opens in the person's browser, never in the frame. |

## Open like the rest of your apps (D562)

**Who:** the consumer opening the trip app every evening of the trip; the developer keeping a PR app up all day; the fresh user, who meets this only as one more line in an app's 「⋯」. **Felt:** before,
an app they live with sat a click inside Ducter away; after, it is in the Dock or on the Home Screen with its
own mark and opens straight into itself, as it is now (好用; 惊喜: it looks like their app). **First time:**
the 「⋯」 they already use. The evidence and Anthropic's "Install as app" are `research/229`.

- **The Mac: 放到程序坞 / Keep in the Dock** (then **从程序坞拿掉 / Remove from the Dock**), on the tile and in the
  window. It writes `~/Applications/Ducter Apps/<name>.app` (`appdock`; `DUCTER_APP_STUBS_DIR` elsewhere, and
  then the person's Dock is never edited): a two-line script, `open -b <Ducter's bundle id> ducter://app/<id>`,
  `LSUIElement` (no Dock icon of its own while it runs), its icon an `.icns` of the home's PNGs; and keeps it
  in the Dock (`persistent-apps` through `defaults` and PlistBuddy; the Dock restarts a moment). Then
  **「{name}」在程序坞里了，在聚焦搜索里也找得到。/ “{name}” is in the Dock, and in Spotlight.** (else **没放成：{why} /
  Couldn't add it: {why}**). A rename renames the bundle in its Dock place; a new mark redraws it; deleting the
  app on this Mac takes it out. `ducter://app/<id>` (Ducter's URL scheme) opens its window once the home is
  there. The window is Ducter's: ⌘Tab and the running dot say Ducter.
- **The phone and the web: 添加到主屏幕 / Add to Home Screen** (never inside Ducter's own iPhone or Android
  app, which can't add one). While an app is open the page is that app: its manifest
  (`/app-icon/<id>/<key>/manifest.webmanifest`: its own `id`, `start_url` `/app?app=<id>`, standalone), its
  180 px icon, its name, the address `/app?app=<id>`. The item shows the icon at 60 points with the name
  under it, **把「{name}」放到主屏幕 / Put “{name}” on your Home Screen**, the one step this browser takes
  (**在 Safari 里点「分享」，再点「添加到主屏幕」。/ In Safari, tap Share, then Add to Home Screen.**; Chrome's own
  **添加 / Add** with **点「添加」，它就在主屏幕上了。/ Tap Add and it's on your Home Screen.**; else **在浏览器的菜单里选
  「安装」或「添加到主屏幕」。/ In your browser's menu, choose Install or Add to Home Screen.**), **点它直接打开这个小应用，
  铺满整个屏幕；你让{name}改过的，它也跟着变。/ It opens straight into this app, full screen, and keeps every change
  you ask {name} for.** and **好 / Done**.
- **The icon** is the app's mark pressed into its clay (D422's glyph a touch bolder, so it reads at 16), drawn by
  the home (`packages/core/src/app-icon.ts`): `icon-<size>.png`, the whole square, which every system masks
  itself (a Home Screen; macOS 27 puts it in its own squircle at every size, where an icon on the old macOS
  grid got a grey plate at 128; research/229 §4). Served at `AppMeta.home` without the device token
  (a Home Screen and the Dock send none) under a key, an HMAC of the id with the home's own secret
  (`apps/.icon-key`); it says the name, mark and clay, nothing the app keeps.
- **Updates** follow as before: both open the app as it is now on the home. With the home away, the Home
  Screen app shows Ducter's offline page, as `#app=` does (`offline.md`).
- **Permissions stay one** (the sandbox below). An app's own notifications or menu-bar item, always-on-top
  or shortcuts, permission tiers and asking again per version are `todo.md`'s, behind D61 and Go.

## Not in v1

D422 owes (`todo.md`): a generated clay object as an app's mark, made once in the background where an image
harness is signed in, the drawn mark until then; people as raters.

Sharing an app with someone (a link, their own data or a shared copy, viewer-pays, a first-use
consent); an app calling a connected account or the web by itself (only through the partner, behind
Go); an app made by a coding task (several files, a build);
offline on the phone (the frame needs the home); D990: a live app inside the conversation or a task's page (the
card carries its line instead); a check that taps through the app's own flows (adding, editing) by itself; an app's own notification, menu-bar item or schedule
(a routine filling it is the way, D407; D562's todo); reordering the shelf by hand, folders; a list of deleted apps to bring
back after the toast or card is gone (the home keeps them 30 days); ideas from the calendar and
routines on the empty shelf (only noted bookings so far); the Android and iPhone shells' native
bridges (the web's frame serves them). `todo.md`.

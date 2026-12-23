// D1044 (Ducter Mini Apps): how to build one well, given to the partner on the app tool's
// guide: true (once a turn), so the tool's own words stay short and this can say enough. Two shapes
// cover nearly every app people ask for: a tracker of their own things and a board of things out in
// the world. Ducter's kit is the default look, never a cage.

export const APP_GUIDE = `How to build a mini app well (Ducter Mini Apps)

Ducter draws these itself, one call each. Whenever the app shows one, call it; never write your own bars,
grid, sortable list or lanes (a hand-made one is worse on a phone and in the dark):
  a chart (numbers by day, week or name):
    ducter.chart("#g", { kind: "bar", title: "每天花了多少", unit: "¥", labels: ["2026-12-15", "2026-12-16"], values: [662, 168],
      goal: 500, goalText: "每天上限" }) // kind "line" over time; several: series: [{ name, values }], stack: true for parts of a whole
  a table or any list they sort:
    ducter.table("#t", { columns: [{ id: "what", title: "花在哪" }, { id: "day", title: "日期", kind: "date" },
      { id: "cost", title: "金额", kind: "number", unit: "¥", total: true }], rows, sort: "-day", onOpen: row => {} }) // a cell may be { text, state }
  a calendar: ducter.calendar("#c", { items: [{ id, date, end, time: "14:00", title, line, state }], onOpen: item => {}, onAdd: date => {} })
  a timeline, a plan with dates: ducter.timeline("#l", { items: [{ id, title, start, end, group, state }], onOpen: item => {} }) // no end: one day
  a board of columns: shapes 1 and 4 below.
Each gives { set(new items) } to draw again (a chart: set({ labels, values })); an empty div is all it needs. Dates are
"2026-12-23"; state is data-state's word. They sit in the shape you pick, the answer (.k-sum) still first.

Then pick its shape.

1. A board of their tasks ("做个任务看板", "a kanban of my tasks"). Their tasks are the ones in Ducter, always,
   even when there are none right now: never an empty to-do list they fill by hand (that is only when they say
   the cards are something else: a wedding, groceries). It is ready made, live, and dragging a card really
   changes the task. This is the whole file; don't draw one:
     <main class="k-app wide"><div id="board"></div></main><script>ducter.taskBoard("#board")</script>
   in the same call with reads: [{ "name": "tasks", "kind": "ducter", "what": "tasks", "change": true }].
   Options: ducter.taskBoard("#board", { filter: t => t.project === "acme/api", finished: 12 }). It shows at
   once; dragging works after their Go.

2. A tracker of the person's own things (spending, habits, a trip, a list to tick):
   <main class="k-app">; the answer first in a .k-sum (k-sum-label, k-sum-value, k-sum-sub; k-sum-next for the
   next thing); their items in k-card > k-list > k-row (k-row-main with a k-row-sub, k-row-value at its end;
   a tick button.k-check[aria-pressed]); adding last, folded: <details class="k-add"><summary>记一笔</summary>…</details>.
   Nothing kept yet: the k-sum still says what it will show (<span class="k-sum-value k-none">还没记</span>,
   never a 0) and k-empty says once what will list there. Its items live in data (ducter.get/set), never as markup.

3. A board of things out in the world, each standing somewhere (pull requests, issues, releases, tasks,
   Autos): <main class="k-app wide">. First a few numbers that matter (k-stats > div.k-stat[data-state] >
   b + span: 等你 2, 在跑 3, 今天合并 4). Then the things, grouped by where they stand, the group that needs
   the person first, finished ones last and folded:
     <details class="k-group" open><summary>等你 <span class="k-count">2</span></summary>
       <ul class="k-items">
         <li class="k-item"><span class="k-mark" data-state="needs"></span>
           <span class="k-item-main">fix(extension): prevent window overlap on long captures</span>
           <span class="k-item-sub"><span>wey-gu</span><span>2 小时前</span></span>
           <span class="k-item-end"><span class="k-state" data-state="needs">等你评审</span><a class="k-link" href="https://github.com/acme/api/pull/13185">#13185</a></span></li>
       </ul></details>
   One line per thing; its title one line; the facts each its own span; a short link (#13185, never the
   whole address). A k-state says what the group doesn't (CI 失败, 要改, 有冲突): never the group's own name
   on every row. data-state: needs (waits on the person), working, waiting (on someone else, on CI),
   done, failed. Finished: <details class="k-group"> without open.

4. Any other board of columns (issues by stage, their own cards): ducter.board draws it, drags included (a
   mouse, a held finger, the ⋯ for a keyboard); columns side by side, one under another on a phone:
     const b = ducter.board("#board", { columns: [{ id, title, state, fold }], items, // state: as data-state
       onMove: async (item, to) => { …save it; throw or return false puts the card back }, canMove: (item, to) => true,
       onOpen: item => ducter.open({ url: item.url }) });
     b.set(items); // an item: { id, column, title, line, facts: ["wey-gu", ducter.ago(iso)], stateText, state }

Its data, live. When what it shows is out there (GitHub, a page, their Mem, Ducter's own tasks or Autos),
declare reads in the same call and read them in the page; no round has to copy anything:
  reads: [{ "name": "prs", "kind": "github", "path": "search/issues?q=repo:acme/api+is:pr+is:open&per_page=50" },
          { "name": "mine", "kind": "ducter", "what": "tasks" }]
  ducter.watch("prs", draw, e => note(e.why === "waiting" ? "等你点头后就能读到" : "这次没读到，过会儿再试"));
ducter.watch reads now and again by itself: at once when Ducter's own tasks or Autos change, the rest every
few minutes and when they come back to it (ducter.read(name) reads once). A task row: { id, title, stage
(needs, working, going: a round is done and they are still in it, done), state, line, project, agent,
updatedAt, pinned }. To change tasks: "change": true on that read, then on their tap only
ducter.act({ act, task }) with finish, continue, pause, put_down, keep_going, pin or unpin; it resolves to
{ undo } (offer it: ducter.act({ undo })) and rejects with why.
kind github: a GET of GitHub's API (repos/…, search/…, orgs/…, users/…) with their own sign-in on their
home; web: one public http(s) page or JSON; mem: a search of their Mem (query); ducter: what: tasks or
autos. The first time (and when the list changes) a card asks their Go, but only looking at Ducter's own
needs none; until then a read answers
why "waiting": draw that state, never an error. Reads never write, and acts only touch their tasks: anything outward goes through
ducter.ask, which puts it on a Go card.

Links: <a href="https://…"> or ducter.open({ url }) opens in their browser.

Its look. The kit draws Ducter's clay and follows the theme; use it first. Draw your own where the app
needs it (a layout or a picture of your own), in Ducter's tokens only:
var(--d-bg|card|sunken|ink|soft|muted|line|accent|accent-ledge|good|good-bg|bad|bad-bg), var(--d-font),
var(--d-radius). Never the system's select, number, date or time input (k-chips, select.k-select,
input.k-num inputmode=decimal, k-field > label + input.k-input, k-btn / k-btn primary). Each fact its
own element, never joined with ·. 360px wide first, then wide; the person's language.

The file: body content only (markup, <style>, <script>), inline CSS and JS, nothing from the internet
(no CDN, no fonts or pictures by URL, no fetch: ducter.read is how it reads), no alert/confirm/prompt,
no localStorage. The bridge: ducter.get(key), ducter.set(key, value) (JSON, the same on every device),
ducter.onChange(fn), ducter.read(name), ducter.ask(text) (your answer, on the person's tap only),
ducter.open({ url } | { draft: "owner/repo#n" } | { taskId } | { newTask: { text } }),
ducter.summary(text) on every change (its shelf line: "等你 2，在跑 3"), ducter.lang, ducter.dark.`;

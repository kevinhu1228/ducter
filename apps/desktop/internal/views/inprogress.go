package views

// D1122 (D1028): 进行中 / In progress, first in the sidebar and on the overview: every task on its
// way, across projects and Autos, in the order it was opened. What needs the person is not in it (it
// stands in 待你处理); a row says where it stands without being opened. The web reads the same
// (apps/web/src/onhand.tsx onTheWay, wayWords; sidebar-model.ts), over one shared fixture
// (packages/protocol/fixtures/in-progress.json).

import (
	"sort"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// sbWayMax is how many 进行中 shows before 还有 n 个 (D1028).
const sbWayMax = 8

// onTheWay: at work, waiting on a named thing (its PR's CI, a reviewer, a clock), mended by Ducter,
// or its round done with the person still in it; never one that waits for the person.
func (a *App) onTheWay(x *store.Task) bool {
	if a.waitsForYou(x) {
		return false
	}
	switch x.Attention() {
	case protocol.Working, protocol.Queued, protocol.Blocked:
		return true
	}
	_, _, mending := mendingOf(x)
	return mending || prStandsAt(x) != "" || stillGoing(x)
}

// prTrouble is what is wrong with a task's open PR, in the person's words: failing CI, a conflict,
// changes asked for; "" when nothing is.
func (a *App) prTrouble(x *store.Task) string {
	if x.Card == nil {
		return ""
	}
	p := store.PROf(x.Card.PRs)
	if p == nil || p.State != "open" || p.LetGo != nil {
		return ""
	}
	switch s := store.SayPR(*p); s.Phase {
	case store.PRFailing, store.PRConflict, store.PRChanges:
		return a.prWords(x, s)
	}
	return ""
}

// wayWords is a task on its way in one line, the first that is true: its PR's trouble (bad), that its
// round is done, where its PR is, what Ducter mends, what an Auto's run on it is doing (D988),
// else what the board's row says.
func (a *App) wayWords(x *store.Task) (words string, bad bool) {
	if w := a.prTrouble(x); w != "" {
		return w, true
	}
	if stillGoing(x) {
		return a.L.T("going.state"), false
	}
	if pr, said, _ := prRow(x); pr != nil {
		return a.prWords(x, said), false
	}
	if how, name, ok := mendingOf(x); ok {
		return a.L.T("note.mend_"+how, name), false
	}
	// D988: a piece an Auto runs says the run's newest words, or that its computer doesn't answer.
	if run := a.handedRun(x.ID); run != nil && run.State == "away" {
		return a.L.T("keep.beat.awayShort"), false
	} else if run != nil && run.Now != "" {
		return run.Now, false
	}
	s := a.storyOf(x)
	if s.said { // D966 (5): never 它说: the report's own first line, until its gist comes
		if r := x.Report(); r != nil {
			return strings.SplitN(strings.TrimSpace(r.Summary), "\n", 2)[0], false
		}
	}
	return s.words, false
}

// roundIDs are the tasks that are an Auto's own rounds (its page holds them, D966 (1)). A piece of
// work handed to it is a task of its own, and a row.
func (a *App) roundIDs() map[string]bool {
	out := map[string]bool{}
	if a.S.OnHand == nil {
		return out
	}
	for i := range a.S.OnHand.Keeps {
		k := &a.S.OnHand.Keeps[i]
		for _, id := range k.TaskIDs {
			if !handedTo(k, id) {
				out[id] = true
			}
		}
	}
	return out
}

// handedRun is an Auto's run on a piece of work handed to it, or nil.
func (a *App) handedRun(id string) *protocol.KeepItemRun {
	if a.S.OnHand == nil {
		return nil
	}
	for i := range a.S.OnHand.Keeps {
		k := &a.S.OnHand.Keeps[i]
		for j := range k.Items {
			if k.Run == "perItem" && k.Items[j].TaskID == id {
				return k.Items[j].Run
			}
		}
	}
	return nil
}

func handedTo(k *protocol.KeepSheet, id string) bool {
	if k.Run != "perItem" {
		return false
	}
	for _, x := range k.Items {
		if x.TaskID == id {
			return true
		}
	}
	return false
}

// carrierOf is who carries a task: the Auto it was handed to (its place among them, from 1, and its
// name), or 0 for what the person asked for.
func (a *App) carrierOf(id string) (at int, name string) {
	if a.S.OnHand != nil {
		for i := range a.S.OnHand.Keeps {
			if k := &a.S.OnHand.Keeps[i]; handedTo(k, id) {
				return i + 1, k.Title
			}
		}
	}
	return 0, ""
}

// wayOrder is 进行中's order: what the person asked for, then each Auto's; in each, the newest opened
// first and a round that is done last. When work was opened never changes, so a step moves no row.
func (a *App) wayOrder(ts []*store.Task) []*store.Task {
	out := append([]*store.Task(nil), ts...)
	opened := func(x *store.Task) time.Time {
		if x.Card == nil {
			return time.Time{}
		}
		return store.ParseTime(x.Card.OpenedAt)
	}
	sort.SliceStable(out, func(i, j int) bool {
		x, y := out[i], out[j]
		cx, _ := a.carrierOf(x.ID)
		cy, _ := a.carrierOf(y.ID)
		if cx != cy {
			return cx < cy
		}
		if gx, gy := stillGoing(x), stillGoing(y); gx != gy {
			return gy
		}
		if ox, oy := opened(x), opened(y); !ox.Equal(oy) {
			return ox.After(oy)
		}
		return x.ID < y.ID
	})
	return out
}

// wayRows is wayOrder over the sidebar's rows.
func (a *App) wayRows(rows []sbItem) []sbItem {
	by := map[string]sbItem{}
	var ts []*store.Task
	for _, r := range rows {
		by[r.task.ID] = r
		ts = append(ts, r.task)
	}
	out := rows[:0:0]
	for _, x := range a.wayOrder(ts) {
		out = append(out, by[x.ID])
	}
	return out
}

// wayWhere is a row's project, said only in 进行中 (elsewhere its part says it).
func (a *App) wayWhere(it sbItem) string {
	if it.task == nil || it.part != "inprogress" {
		return ""
	}
	if k := lensKey(it.task); k == "" || k == lensOther || k == lensComputers {
		return ""
	}
	return a.lensName(lensKey(it.task))
}

// canBeside: one more task can stand beside the opened one: a task is open, with room for two.
func (a *App) canBeside() bool { return a.Route == RouteTask && a.winW >= colsFrom }

// wayGroup is a run of tasks one carrier has, for the overview.
type wayGroup struct {
	at    int
	name  string
	tasks []*store.Task
}

func (a *App) wayGroups(ts []*store.Task) []wayGroup {
	var out []wayGroup
	for _, x := range ts {
		at, name := a.carrierOf(x.ID)
		if len(out) == 0 || out[len(out)-1].at != at {
			if at == 0 {
				name = a.L.T("sidebar.way.you")
			}
			out = append(out, wayGroup{at: at, name: name})
		}
		g := &out[len(out)-1]
		g.tasks = append(g.tasks, x)
	}
	return out
}

// onTheWayIn is what is on its way on a board (already narrowed to its project).
func (a *App) onTheWayIn(b store.Board) []*store.Task {
	rounds := a.roundIDs()
	var out []*store.Task
	for _, l := range b.Lanes[:4] {
		for _, x := range l {
			if !rounds[x.ID] && a.onTheWay(x) {
				out = append(out, x)
			}
		}
	}
	return out
}

// wayCount is how many are on their way, as 进行中 counts them: its tasks, and the waits of no task
// that stand with them.
func (a *App) wayCount(b store.Board, lens string) int {
	n := len(a.onTheWayIn(b))
	if lens == "" || lens == lensOther {
		n += len(a.looseWaiters())
	}
	return n
}

// sidebarSub is who carries the rows under it (你交代的, an Auto's name), inside 进行中 (one of the
// shared controls, D161): a quiet word on the titles' own edge, never a head of its own.
func (a *App) sidebarSub(c *ui.Context, key, name string, first bool) {
	t := a.T
	top := t.S1 + 2
	if first {
		top = 0
	}
	uiText(c.Key("sub:"+key), autospace(name)).FontSize(t.XS).LineHeight(1.4).TextColor(t.InkMuted).SingleLine().
		Padding(top, t.S3, 2, t.S2+2+20+t.S2+2)
}

// sidebarWay is 进行中's rows: by who carries them, eight, then 还有 n 个.
func (a *App) sidebarWay(c *ui.Context, p *sbPart) {
	t := a.T
	rows := p.rows
	open := a.oh.sb.more[p.key] || len(rows) <= sbWayMax+1 // one left over is a row, never a fold of one
	carriers := map[int]bool{}
	for _, r := range rows {
		at, _ := a.carrierOf(r.task.ID)
		carriers[at] = true
	}
	last, shown := -1, 0
	for i, r := range rows {
		// The opened task and a PR in trouble are never folded away.
		if !open && i >= sbWayMax && !(a.Route == RouteTask && a.TaskID == r.task.ID) && a.prTrouble(r.task) == "" {
			continue
		}
		at, name := a.carrierOf(r.task.ID)
		if len(carriers) > 1 && at != last {
			key := name
			if at == 0 {
				name, key = a.L.T("sidebar.way.you"), "you"
			}
			a.sidebarSub(c, key, name, last < 0)
		}
		last = at
		shown++
		a.sidebarRow(c, r)
	}
	if shown < len(rows) {
		ui.Row(c.Key("more")).Padding(t.S1, t.S3, t.S1, 2*(t.S2+2)+20).Children(func() {
			if a.quietButton(c, "sb-more:"+p.key, a.L.T("sidebar.way.more", len(rows)-shown), "", false, 2) {
				if a.oh.sb.more == nil {
					a.oh.sb.more = map[string]bool{}
				}
				a.oh.sb.more[p.key] = true
			}
		})
	}
}

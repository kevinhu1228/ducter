package views

// D1099: 还没完的 / Still going, and the two things a person says about any task from wherever its
// menu is: pin it, and whether it is still going. The home decides who is going
// (core/src/going.ts). The web's going.tsx.

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// stillGoing: its last round is done and the person is still in it, so it stands with the open work.
func stillGoing(task *store.Task) bool {
	if task == nil || task.Card == nil || !task.Card.Going {
		return false
	}
	att := task.Attention()
	return att == protocol.Done || att == protocol.DoneClaimed
}

// listState is the state the list sorts, filters and says: core's own, and "going" for a task
// that is only done with its round.
func listState(task *store.Task) string {
	s := truthState(task)
	if s == "done" && stillGoing(task) {
		return "going"
	}
	return s
}

// stateWords is a row's state in words: one still going says its round is done, never the whole.
func (a *App) stateWords(task *store.Task) string { return a.boardStateWord(listState(task)) }

func (a *App) boardStateWord(s string) string {
	if s == "going" {
		return a.L.T("going.state")
	}
	return a.L.T("onhand.state." + s)
}

// setGoing says a task is still going, or finished. It shows at once; the home's next card settles it.
func (a *App) setGoing(task *store.Task, on bool) {
	if task.Card != nil {
		card := *task.Card
		card.Going = on
		task.Card = &card
	}
	a.send(protocol.PastMarkReq{T: "past_mark", TaskID: task.ID, Patch: protocol.PastMarkPatch{Going: &on}})
}

// standItems are 置顶 / Pin and 还没完，留在前面 / Keep it going (or their ways back), the same in
// every menu of a task. pin is false where the menu already has its own.
func (a *App) standItems(c *ui.Context, m *ui.Menu, task *store.Task, pin bool) {
	if pin {
		// No ⇧P beside it: that key is the sidebar's, on its own row.
		ref := protocol.SidebarRef{Kind: "task", ID: task.ID}
		on := a.sidebarView().Pinned("task", task.ID)
		word := a.L.T("sidebar.pin")
		if on {
			word = a.L.T("sidebar.unpin")
		}
		if m.Item(word).Chosen() {
			a.pin(c, ref, !on)
		}
	}
	if store.Ended(task.Attention()) {
		return
	}
	on := task.Card != nil && task.Card.Going
	word := a.L.T("going.on")
	if on {
		word = a.L.T("going.off")
	}
	if m.Item(word).Chosen() {
		a.setGoing(task, !on)
	}
}

// ---------- 专注 with nothing pinned yet ----------

// focusNear is how many tasks 专注 offers to pin.
const focusNear = 5

// focusEmptyOn: 专注 is the way of looking and nothing is pinned.
func (a *App) focusEmptyOn() bool {
	return a.Route == RouteOnHand && a.oh.keep.open == "" && a.Local.BoardMode() == lookFocus && a.focusOffered() && a.deskHome() == nil
}

// focusFilled opens the first thing pinned from the empty 专注, which is what the pin was for.
// It runs before the page is drawn, so no frame shows in between.
func (a *App) focusFilled() {
	was := a.fc.empty
	a.fc.empty = false
	if !was || a.Route != RouteOnHand || a.Local.BoardMode() != lookFocus {
		return
	}
	a.aheadShow() // the pin just pressed is ahead of the home
	if a.deskHome() != nil {
		a.setLook(lookFocus)
	}
}

// focusTasks are the tasks at hand to pin first: the one just open (D1106), still going, then at work, then the newest.
func (a *App) focusTasks() []*store.Task {
	near := tableTasks(a.S.Board())
	rank := func(x *store.Task) int {
		switch {
		case x.ID == a.TaskID:
			return -1
		case stillGoing(x):
			return 0
		case truthState(x) == "working":
			return 1
		}
		return 2
	}
	sort.SliceStable(near, func(i, j int) bool {
		x, y := near[i], near[j]
		if d := rank(x) - rank(y); d != 0 {
			return d < 0
		}
		return lastChange(x).After(lastChange(y))
	})
	return near[:min(len(near), focusNear)]
}

// focusEmpty is 专注 before the first pin: what it is for, and the tasks at hand, each one press
// from it.
func (a *App) focusEmpty(c *ui.Context) {
	t := a.T
	a.fc.empty = true
	near := a.focusTasks()
	a.oh.order = a.oh.order[:0]
	ui.Column(c.Key("focus-empty")).Gap(t.S5).Children(func() {
		ui.Column(c.Key("say")).Gap(t.S1).Padding(0, t.S3+2).Children(func() {
			uiText(c.Key("h"), keepWords(a.L.T("focus.empty"))).FontSize(t.LG).FontWeight(700).LineHeight(a.leading(1.4)).TextColor(t.Ink).Role(ui.RoleHeading)
			uiText(c.Key("p"), keepWords(a.L.T("focus.empty.how"))).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
		})
		a.tableSheet(c, "focus-near", a.L.T("focus.empty"), func() {
			for i, x := range near {
				a.oh.order = append(a.oh.order, x.ID)
				if i > 0 {
					a.tableRule(c, x.ID)
				}
				pinned := false
				label := spoken(a.L, a.stateWords(x), x.Title())
				hit, _ := a.tableRow(c, x.ID, label, rowAt{on: a.oh.focus == x.ID, first: i == 0, last: i == len(near)-1, holds: true}, false, func() {
					a.tableGlyph(c, listState(x))
					uiText(c.Key("t"), sayName(x.Title(), 80)).FontSize(t.SM).FontWeight(600).TextColor(t.Ink).SingleLine().Grow(1).Basis(0).MinWidth(0).Tooltip(x.Title())
					uiText(c.Key("age"), a.tableAge(x)).FontSize(t.XS).TextColor(t.InkMuted).FontFeatures("tnum").SingleLine().Shrink(0)
					pinned = a.buttonFor(c, a.L.T("sidebar.pin"), x.Title(), btnText, t.ControlSM, t.Surface)
				}, func(m *ui.Menu) { a.standItems(c, m, x, true) })
				switch {
				case pinned:
					a.pin(c, protocol.SidebarRef{Kind: "task", ID: x.ID}, true)
				case hit:
					a.OpenTask(x.ID)
				}
			}
		})
	})
}

// ---------- Find, past the board ----------

// foundPastMax is how many past tasks Find lists.
const foundPastMax = 8

// findPastState is what the board's Find asked the home about past tasks.
type findPastState struct {
	typed   string
	typedAt time.Time
	sent    string
	wantID  string
	n       int
}

// finding: words are in the board's Find. It looks through every task at hand, whatever project,
// group or filter the board is narrowed to; the narrowing is back when Find is empty.
func (a *App) finding() bool {
	return a.oh.room != "rail" && strings.TrimSpace(a.oh.find) != ""
}

// askFoundPast asks the home once the words rest.
func (a *App) askFoundPast(c *ui.Context, q string) {
	s := &a.oh.past
	now := c.Now()
	if q != s.typed {
		s.typed, s.typedAt = q, now
	}
	if q == "" || q == s.sent {
		return
	}
	if left := pastDebounce - now.Sub(s.typedAt); left > 0 {
		c.After(left)
		return
	}
	s.n++
	s.sent, s.wantID = q, fmt.Sprintf("%s%d", store.FindID, s.n)
	a.send(protocol.PastReq{T: "past", ID: s.wantID, Query: protocol.PastQuery{Q: q}})
}

// foundPast is what the home found for these words that the board doesn't list already.
func (a *App) foundPast(q string) []protocol.PastItem {
	s := &a.oh.past
	r := a.S.Past.Find
	if r == nil || s.wantID == "" || r.ID != s.wantID || s.sent != q {
		return nil
	}
	here := map[string]bool{}
	for _, id := range a.oh.order {
		here[id] = true
	}
	var out []protocol.PastItem
	for _, it := range r.Items {
		if !here[it.TaskID] && len(out) < foundPastMax {
			out = append(out, it)
		}
	}
	return out
}

// foundPastSection is 以前的任务 / Past tasks under Find's rows, then the way to all of them.
func (a *App) foundPastSection(c *ui.Context, q string) {
	t := a.T
	a.askFoundPast(c, q)
	items := a.foundPast(q)
	if len(items) > 0 {
		a.listSection(c, "found-past", a.L.T("onhand.find.past"), len(items), func() {
			a.tableSheet(c, "found-past", a.L.T("onhand.find.past"), func() {
				for i := range items {
					it := &items[i]
					if i > 0 {
						a.tableRule(c, it.TaskID)
					}
					glyph := "done"
					if it.Attention == protocol.Failed {
						glyph = "failed"
					}
					hit, _ := a.tableRow(c, "past:"+it.TaskID, it.Title, rowAt{first: i == 0, last: i == len(items)-1}, false, func() {
						a.tableGlyph(c, glyph)
						uiText(c.Key("t"), sayName(it.Title, 80)).FontSize(t.SM).FontWeight(600).TextColor(t.Ink).SingleLine().Grow(2.2).Basis(0).MinWidth(0).Tooltip(it.Title)
						a.cell(c, "p", it.Project, 104, t.InkMuted)
						uiText(c.Key("age"), a.agoLong(it.UpdatedAt)).FontSize(t.XS).TextColor(t.InkMuted).FontFeatures("tnum").SingleLine().Width(84).Shrink(0)
						line := palLine(it.Outcome)
						if it.Hit != nil && it.Hit.Field != "title" && it.Hit.Field != "name" {
							line = strings.Join(strings.Fields(it.Hit.Text), " ")
						}
						uiText(c.Key("s"), line).FontSize(t.XS).TextColor(t.InkMuted).SingleLine().Grow(1.4).Basis(0).MinWidth(0)
					})
					if hit {
						a.OpenTask(it.TaskID)
					}
				}
			})
		})
	}
	ui.Row(c.Key("all-past")).Padding(0, t.S3+2).Children(func() { a.pastFindLink(c, q) }) // D285, under the sections' own edge
}

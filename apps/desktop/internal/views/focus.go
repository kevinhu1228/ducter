package views

// D1092: 专注 / Focus, the third way of looking at Tasks beside 概览 / Overview and 列表 / List: only
// what the person pinned, laid out as they left it. A pinned group is up to three columns, each a row
// of tabs over one task (its transcript and its own composer); a pinned task is one column. The
// columns are the group's and live on the home; which tab is in front is this Mac's own. The opened
// task stays the route (RouteTask), so the composer, the workbench and the keys work as on any opened
// task. design/on-hand.md "专注 / Focus"; the web draws the same (apps/web/src/focus.tsx).

import (
	"slices"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

const (
	focusTabsH   = 56 // the row of tabs over a column
	focusTabMin  = 92 // a tab in a narrow column shortens to this before the row scrolls
	focusTabMax  = 260
	looksRoomy   = 1280 // under this an opened task's bar has its branch as a mark (D1121)
	looksNav     = 1400 // and under this no ‹ › between tasks
	focusNewEdge = 96   // a tab let go this near the right edge makes a new column
)

// focusState is what this Mac holds for Focus while the app runs.
type focusState struct {
	pair  *focusPair // two tasks on their way to a group of their own
	drag  tabDrag
	tabs  []tabSlot // the tabs as this frame lays them
	last  []tabSlot // and the last frame's, for a drop
	row   ui.Rect   // the columns' room
	empty bool      // the last frame showed 专注 with nothing pinned (D1099)
	tip   bool      // the first pin's line, said now (until the app is left)
}

// focusPair: a new task opened beside a pinned one makes a group of the two.
type focusPair struct{ first, second, name string }

// tabSlot is a tab's place in a frame.
type tabSlot struct {
	id  string
	col int
	r   ui.Rect
}

// tabDrag is a tab held and moved.
type tabDrag struct {
	id       string
	from     ui.Rect
	dx, dy   float32
	on       bool
	released bool
}

// ---------- the desks ----------

// desks are the pinned things Focus opens.
func (a *App) desks() []desk {
	if a.S.OnHand == nil {
		return nil
	}
	ds := desksOf(a.sidebarView(), a.S.OnHand.Groups)
	if p := a.fc.pair; p != nil {
		// Shown at once as the two columns they are about to be.
		for i := range ds {
			if ds[i].key == "task:"+p.first {
				ds[i].cols = [][]string{{p.first}, {p.second}}
			}
		}
	}
	return ds
}

// focusOffered: 专注 is offered from the first task (D1121: it waited for a pin, then for eight tasks,
// so someone with a few running tasks never saw it), and while anything is pinned.
func (a *App) focusOffered() bool { return len(a.desks()) > 0 || len(tableTasks(a.S.Board())) > 0 }

// deskNow is the desk drawn now: the opened task's, while this Mac looks at Tasks in 专注.
func (a *App) deskNow() *desk {
	if a.Route != RouteTask || a.Local.BoardMode() != lookFocus {
		return nil
	}
	return deskOf(a.desks(), a.TaskID, a.Local.FocusLast())
}

// deskOpensOn is the task a desk opens on: the one looked at last there.
func (a *App) deskOpensOn(d *desk) string {
	all, recent := d.all(), a.Local.FocusRecent()
	for i := len(recent) - 1; i >= 0; i-- {
		if slices.Contains(all, recent[i]) {
			return recent[i]
		}
	}
	return all[0]
}

// deskHome is the desk last in front, else the first.
func (a *App) deskHome() *desk {
	ds := a.desks()
	for i := range ds {
		if ds[i].key == a.Local.FocusLast() {
			return &ds[i]
		}
	}
	if len(ds) > 0 {
		return &ds[0]
	}
	return nil
}

// openDesk opens a pinned thing in 专注, on the tab looked at last.
func (a *App) openDesk(key string) bool {
	ds := a.desks()
	for i := range ds {
		if ds[i].key == key {
			a.Local.SetBoardMode(lookFocus)
			a.Local.SetFocusFront(key, a.deskOpensOn(&ds[i]))
			a.OpenTask(a.deskOpensOn(&ds[i]))
			return true
		}
	}
	return false
}

// focusTab brings a tab of the desk to the front: no travel, so ⌘[ leaves the desk rather than
// walking its tabs.
func (a *App) focusTab(id string) {
	if a.TaskID == id {
		return
	}
	a.navNote()
	a.beside = []string{id}
	a.showTask(id)
	if d := a.deskNow(); d != nil {
		a.Local.SetFocusFront(d.key, id)
	}
	a.conv.nav.cur = navAt{route: RouteTask, task: id}
}

// ---------- the ways of looking ----------

// boardListOffered: 列表 is offered for this many tasks (D662), from Focus too.
func (a *App) boardListOffered() bool { return len(tableTasks(a.S.Board())) >= listFrom }

// setLook is 概览, 列表 or 专注, kept on this Mac. 专注 opens the desk last in front; with nothing
// pinned it stays on the board and says what it is for (focusEmpty).
func (a *App) setLook(m string) {
	a.Local.SetBoardMode(m)
	a.oh.tbl.ask = ""
	if m == lookFocus {
		if d := a.deskHome(); d != nil {
			a.openDesk(d.key)
			return
		}
	}
	a.closeKeep() // D1106: the sidebar's choice stands beside an Auto's page too
	a.Route = RouteOnHand
}

// goTasks opens 任务 / Tasks the way this Mac looks at it (⌘2, the bar's places).
func (a *App) goTasks() {
	if a.Local.BoardMode() == lookFocus && a.deskHome() != nil {
		if a.deskNow() == nil {
			a.setLook(lookFocus)
		}
		return
	}
	a.Route = RouteOnHand
}

// barLooks is the way of looking in the window's bar, where 任务 stands in the trail (D1121): 对话 /
// 概览 列表 专注 / the task or the desk. One place on the board, in 专注, on an Auto's page and beside
// an opened task, whatever the sidebar and the workbench do. It says whether it stands: with no task
// at all there is one way to look, and the bar says 任务.
func (a *App) barLooks(c *ui.Context, slash bool) bool {
	looks := looksOf(a.boardListOffered(), a.focusOffered())
	if len(looks) < 2 {
		return false
	}
	var words []string
	for _, l := range looks {
		words = append(words, a.L.T("onhand."+l))
	}
	sel := slices.Index(looks, a.lookNow()) // -1: a task or an Auto's page is none of them
	// D1056: one line at every width and zoom.
	a.ctlKeep, a.ctlBar = true, true
	ui.Row(c.Key("bar-looks")).Shrink(0).Children(func() {
		if pick := a.choices(c, "board-mode", a.L.T("onhand.view.label"), words, sel); pick >= 0 && pick != sel {
			a.setLook(looks[pick])
		}
	})
	a.ctlKeep, a.ctlBar = false, false
	if slash {
		uiText(c.Key("looks-slash"), "/").FontSize(barText).TextColor(a.T.Faint).Shrink(0).AccessHidden(true)
	}
	return true
}

// lookNow is the way of looking drawn now; "" beside a task or an Auto's page.
func (a *App) lookNow() string {
	switch {
	case a.deskNow() != nil || a.focusEmptyOn():
		return lookFocus
	case a.Route != RouteOnHand || a.oh.keep.open != "":
		return ""
	case a.Local.BoardList() && a.boardListOffered():
		return lookList
	}
	return lookOverview
}

// ---------- changing a desk ----------

func (a *App) deskLayout(groupID string, cols [][]string) {
	a.sbSend(protocol.SidebarFrame{Op: "layout", GroupID: groupID, Cols: cols})
}

func sameCols(x, y [][]string) bool {
	return slices.EqualFunc(x, y, func(p, q []string) bool { return slices.Equal(p, q) })
}

// deskTabName is a tab's few words.
func (a *App) deskTabName(id string) string {
	if x := a.S.Task(id); x != nil {
		if s := wordCut(shortTitle(x.Title()), 26); s != "" {
			return s
		}
	}
	return a.L.T("task.unknown")
}

// tabOut is 移出分组 / Remove from group: the tab goes, the task stays; Undo puts it back where it
// stood. A pinned task alone is unpinned.
func (a *App) tabOut(c *ui.Context, d *desk, id string) {
	if d.group == nil {
		a.pin(nil, protocol.SidebarRef{Kind: "task", ID: id}, false)
		a.setLook(lookOverview)
		return
	}
	g, was, name := d.group.ID, d.cols, a.deskTabName(id)
	next := tabNeighbour(was, id)
	a.groupSend(protocol.TaskGroupFrame{Op: "remove", GroupID: g, Member: id})
	a.aheadShow()
	if a.TaskID == id {
		if next != "" {
			a.focusTab(next)
		} else {
			a.setLook(lookOverview)
		}
	}
	if c != nil {
		c.AddToast(ui.Toast{ID: "focus-out:" + id, Title: a.L.T("focus.out.done", name), Timeout: sbUndoFor, Action: a.L.T("sidebar.undo"), OnAction: func() {
			if a.handGroup(g) == nil { // it was a pair: the one left is a pin of its own again (D1137)
				all := slices.DeleteFunc(slices.Concat(was...), func(x string) bool { return x == id })
				if len(all) > 0 {
					a.focusJoin(id, "task:"+all[0], all[0])
				}
				return
			}
			a.groupSend(protocol.TaskGroupFrame{Op: "add", GroupID: g, TaskIDs: []string{id}})
			a.deskLayout(g, was)
			a.aheadShow()
		}})
	}
}

// focusJoin puts a task on a desk: in a group, right after a tab (a new column with none named);
// beside a pinned task, the two make a group.
func (a *App) focusJoin(id, key, after string) {
	ds := a.desks()
	i := slices.IndexFunc(ds, func(d desk) bool { return d.key == key })
	if i < 0 || ds[i].has(id) {
		return
	}
	d := ds[i]
	if d.group == nil {
		first := d.cols[0][0]
		name := ""
		if x := a.S.Task(first); x != nil {
			name = cutAtWord(shortTitle(x.Title()), 40)
		}
		name = firstNonEmpty(name, a.L.T("onhand.focus"))
		a.fc.pair = &focusPair{first: first, second: id, name: name}
		a.groupSend(protocol.TaskGroupFrame{Op: "make", TaskIDs: []string{first, id}, Name: name})
	} else {
		a.groupSend(protocol.TaskGroupFrame{Op: "add", GroupID: d.group.ID, TaskIDs: []string{id}})
		a.deskLayout(d.group.ID, moveTab(d.cols, id, tabTo{after: after, column: after == ""}))
	}
	a.aheadShow()
}

// focusBeside: ⌘-click, 旁边打开 / Open beside and ⌘\ in 专注: the task joins the desk as a column of
// its own (a tab in the last one when there are three). It says whether Focus took it.
func (a *App) focusBeside(id string) bool {
	d := a.deskNow()
	if d == nil {
		return false
	}
	if !d.has(id) {
		after := ""
		if len(d.cols) >= focusColsMax {
			last := d.cols[len(d.cols)-1]
			after = last[len(last)-1]
		}
		a.focusJoin(id, d.key, after)
	}
	a.focusTab(id)
	return true
}

// focusSettle: the group two tasks just made has come: it takes the pinned task's place, a column each.
func (a *App) focusSettle(c *ui.Context) {
	p := a.fc.pair
	if p == nil || a.S.OnHand == nil {
		return
	}
	for _, g := range a.S.OnHand.Groups {
		in := func(id string) bool {
			return slices.ContainsFunc(g.Members, func(m protocol.GroupMember) bool { return m.TaskID == id })
		}
		if strings.HasPrefix(g.ID, "ahead:") || !in(p.first) || !in(p.second) {
			continue
		}
		a.fc.pair = nil
		at := protocol.SidebarRef{Kind: "task", ID: p.first}
		ref := protocol.SidebarRef{Kind: "group", ID: g.ID}
		a.sbSend(protocol.SidebarFrame{Op: "pin", Ref: &ref, Before: &at})
		a.sbSend(protocol.SidebarFrame{Op: "unpin", Ref: &at})
		a.deskLayout(g.ID, [][]string{{p.first}, {p.second}})
		a.Local.SetFocusFront("group:"+g.ID, a.TaskID)
		a.aheadShow()
		id := g.ID
		c.AddToast(ui.Toast{ID: "focus-made:" + id, Title: a.L.T("focus.grouped", g.Name), Timeout: sbUndoFor, Action: a.L.T("sidebar.undo"), OnAction: func() {
			a.sbSend(protocol.SidebarFrame{Op: "pin", Ref: &at})
			a.groupSend(protocol.TaskGroupFrame{Op: "dissolve", GroupID: id})
			a.aheadShow()
		}})
		return
	}
}

// focusNew is ＋: a new task here, with the desk's last place and agent (D679), a tab after the one
// in front.
func (a *App) focusNew(d *desk, after string) {
	g := lensGroup{}
	for _, id := range d.all() {
		if x := a.S.Task(id); x != nil {
			g.tasks = append(g.tasks, x)
		}
	}
	a.newTaskIn(&g)
	a.nt.desk, a.nt.after = d.key, after
}

// focusStep moves the keyboard to the neighbouring column (⌃Tab / ⌃⇧Tab).
func (a *App) focusStep(d *desk, by int) {
	cols := shownCols(d.cols, columnsAt(a.barW()), a.TaskID, a.Local.FocusRecent())
	for i, s := range cols {
		if s.front == a.TaskID {
			if j := i + by; j >= 0 && j < len(cols) {
				a.focusTab(cols[j].front)
			}
			return
		}
	}
}

// ---------- the view ----------

// focusView is 专注: the crumbs and the ways of looking, 置顶 at the left, the desk.
func (a *App) focusView(c *ui.Context, d *desk) {
	t := a.T
	w := a.barW()
	a.Local.SetFocusFront(d.key, a.TaskID)
	rail := sidebarOn(w) && !a.oh.sb.hidden
	name := a.deskTabName(a.TaskID)
	if d.group != nil {
		name = d.group.Name
	}
	a.placeBar(c, "focus", RouteOnHand, func() {
		if !rail {
			a.sidebarToggle(c)
		}
		a.crumb(c, a.L.T("nav.conversation"), RouteConversation)
		a.barLooks(c, true)
		a.chromeTitle(c, name)
	}, func() {
		if a.newTaskButton(c) {
			a.NewTaskShortcut()
		}
	})
	a.sidebarSheet(c, w, !rail && a.oh.sb.shown)

	rw := float32(0)
	if rail {
		rw = a.sideW(w)
	}
	cols := shownCols(d.cols, columnsAt(w), a.TaskID, a.Local.FocusRecent())
	colW := (w - rw - float32(len(cols)-1)) / float32(len(cols))
	a.tpage.colW = colW
	if a.infoOpen && !slices.ContainsFunc(cols, func(s shownCol) bool { return s.front == a.infoTask }) {
		a.infoOpen, a.infoTask = false, "" // its column shows another task now
	}
	a.columnsOn = true
	defer func() { a.columnsOn = false }()
	a.fc.last = append(a.fc.last[:0], a.fc.tabs...)
	a.fc.tabs = a.fc.tabs[:0]
	to := a.tabTarget(d, columnsAt(w))
	ui.Row(c.Key("benchrow")).Grow(1).MinHeight(0).AlignItems(ui.Stretch).Children(func() {
		a.slide(c, "rail", rw, func(cw float32) { a.onHandRail(c, cw) })
		row := ui.Row(c.Key("deskrow")).Grow(1).MinWidth(0).MinHeight(0).AlignItems(ui.Stretch)
		a.fc.row = row.Bounds()
		row.Children(func() {
			for i, s := range cols {
				task := a.S.Task(s.front)
				if task == nil {
					task = &store.Task{ID: s.front}
				}
				a.markOpenSeen(task)
				col := ui.Column(c.Key("deskcol:" + s.tabs[0])).Grow(1).Basis(0).MinWidth(0).MinHeight(0)
				if i > 0 {
					col.BorderWidth(0, 0, 0, 1).BorderColor(t.ChromeLine)
				}
				focused := s.front == a.TaskID
				col.Children(func() {
					a.focusTabs(c, d, i, s, to)
					a.focusActs(c, task, len(cols) == 1)
					ui.Column(c.Key("body:" + task.ID)).Grow(1).MinHeight(0).Children(func() { a.taskBody(c, task) })
					if focused && a.benchShown(task) {
						a.columnBench(c, task, colW)
					}
				})
			}
			if to.column {
				ui.Box(c.Key("newcol")).Absolute().Top(t.S2).Right(t.S2).Bottom(t.S2).Width(focusNewEdge-t.S2).Radius(t.RadiusMD).
					Background(t.Accent.Alpha(0.1)).Border(2, t.Accent.Alpha(0.55)).IgnoreInput(true).ZIndex(4).Label(a.L.T("focus.column"))
			}
		})
	})
	a.tabDrop(c, d, to)
	a.focusSettle(c)
}

// focusActs is what the task in front asks for (its PR or branch, one verb), on the page's edge.
func (a *App) focusActs(c *ui.Context, task *store.Task, solo bool) {
	t := a.T
	pr, _ := headPRs(task)
	if k := task.Place().Kind; pr == nil && k != "repo" && k != "folder" {
		return
	}
	ui.Row(c.Key("acts")).Justify(ui.Center).Shrink(0).Padding(t.S2+2, t.S4, 0, t.S4).Children(func() {
		row := ui.Row(c.Key("in")).Gap(t.S2).AlignItems(ui.Center).Wrap().Grow(1).MinWidth(0)
		if solo {
			row.MaxWidth(readMeasure)
		}
		row.Children(func() {
			a.taskInfo(c, task)
			if pr != nil || !finished(task) {
				a.taskVerb(c, task) // a result's own actions stand in the task's head, said once
			}
		})
	})
}

// focusTabs is a column's tabs, then ＋.
func (a *App) focusTabs(c *ui.Context, d *desk, col int, s shownCol, to tabTo) {
	t := a.T
	dr := &a.fc.drag
	ui.Row(c.Key("tabs")).Height(focusTabsH).Shrink(0).Gap(t.S1).Padding(0, t.S3, 0, t.S4).AlignItems(ui.Center).
		BorderWidth(0, 0, 1, 0).BorderColor(t.Line).Children(func() {
		in := func() {
			ui.Row(c.Key("in")).Gap(t.S1).Height(focusTabsH - 1).AlignItems(ui.Center).MinWidth(0).Role(ui.RoleTabList).Label(a.L.T("focus.tabs")).Children(func() {
				for _, id := range s.tabs {
					a.focusTabOne(c, d, col, id, id == s.front, to)
				}
			})
		}
		if dr.on || float32(len(s.tabs))*(focusTabMin+t.S1)+80 <= a.tpage.colW-60 {
			ui.Box(c.Key("fit")).Shrink(1).MinWidth(0).Children(in) // they fit once shortened
		} else {
			ui.ScrollHorizontal(c.Key("scroll")).Shrink(1).MinWidth(0).Scrollbars(false).Children(in)
		}
		label := a.L.T("focus.new.beside")
		if d.group != nil {
			label = a.L.T("focus.new")
		}
		if a.iconButtonTip(c, "focus-new:"+s.front, label, label, t.ControlSM, btnText, drawPlus) {
			a.focusNew(d, s.front)
		}
	})
}

func (a *App) focusTabOne(c *ui.Context, d *desk, col int, id string, front bool, to tabTo) {
	x := a.S.Task(id)
	full := a.L.T("task.unknown")
	if x != nil {
		full = x.Title()
	}
	dr := &a.fc.drag
	held := dr.on && dr.id == id
	b := a.workTab(c, workTabProps{
		key: id, label: a.deskTabName(id), about: full, on: front, needs: x != nil && x.Attention() == protocol.NeedsYou,
		held: held, before: to.before == id, after: to.after == id,
		mark: func() {
			if x != nil {
				a.sbMark(c, sbItem{task: x})
			}
		},
		menu: func(m *ui.Menu) {
			if x != nil {
				a.taskMenuItems(c, m, x, func(m *ui.Menu) {
					if a.benchOpenable(x) && m.Item(a.L.T("wb.toggle")).Shortcut(ui.Alt|ui.Cmd, ui.KeyB).Chosen() {
						if a.benchShown(x) {
							a.bench.open = false
						} else {
							a.focusTab(id)
							a.benchShow(x, "")
						}
					}
					word := a.L.T("sidebar.unpin")
					if d.group != nil {
						word = a.L.T("focus.out")
					}
					if m.Item(word).Chosen() {
						a.tabOut(c, d, id)
					}
				})
			}
		},
	})
	if held {
		b.Translate(dr.dx, dr.dy).ZIndex(5)
	}
	a.fc.tabs = append(a.fc.tabs, tabSlot{id: id, col: col, r: b.Bounds()})
	if front && !dr.on {
		b.ScrollIntoView()
	}
	if b.Clicked() && !held {
		a.focusTab(id)
	}
	if d.group == nil || len(d.all()) < 2 {
		return // nowhere to carry it
	}
	dx, dy, pressed := b.Dragged()
	switch {
	case pressed:
		if dr.id != id {
			*dr = tabDrag{id: id, from: b.Bounds()}
		}
		dr.dx += dx
		dr.dy += dy
		if abs32(dr.dx)+abs32(dr.dy) >= 5 {
			dr.on = true
		}
		if dr.on {
			c.After(16 * time.Millisecond)
		}
	case dr.id == id:
		dr.released = true
	}
}

// tabTarget is where the tab held now would go: beside the tab under its middle, the end of the
// column under it, or (at the right edge, while there is room for one more) a new column.
func (a *App) tabTarget(d *desk, room int) tabTo {
	dr := a.fc.drag
	if !dr.on {
		return tabTo{}
	}
	x, y := dr.from.X+dr.from.W/2+dr.dx, dr.from.Y+dr.from.H/2+dr.dy
	row := a.fc.row
	if x < row.X || x > row.X+row.W || y < row.Y || y > row.Y+row.H {
		return tabTo{}
	}
	alone := slices.ContainsFunc(d.cols, func(c []string) bool { return len(c) == 1 && c[0] == dr.id })
	if !alone && len(d.cols) < min(focusColsMax, room) && x > row.X+row.W-focusNewEdge {
		return tabTo{column: true}
	}
	n := 0
	for _, s := range a.fc.last {
		n = max(n, s.col+1)
	}
	if n == 0 {
		return tabTo{}
	}
	col := min(n-1, int((x-row.X)/(row.W/float32(n))))
	to := tabTo{}
	for _, s := range a.fc.last {
		if s.col != col || s.id == dr.id {
			continue
		}
		if x < s.r.X+s.r.W/2 {
			return tabTo{before: s.id}
		}
		to = tabTo{after: s.id}
	}
	return to
}

// tabDrop ends a drag: Esc cancels; letting go moves the tab.
func (a *App) tabDrop(c *ui.Context, d *desk, to tabTo) {
	dr := &a.fc.drag
	if dr.id == "" {
		return
	}
	if !dr.released {
		return
	}
	id, on := dr.id, dr.on
	*dr = tabDrag{}
	if !on || to.none() || d.group == nil {
		return
	}
	if next := moveTab(d.cols, id, to); !sameCols(next, d.cols) {
		a.deskLayout(d.group.ID, next)
		a.aheadShow()
	}
	a.focusTab(id)
	c.Invalidate()
}

// tabEsc puts back a tab being carried (Esc's nearest thing).
func (a *App) tabEsc() bool {
	if !a.fc.drag.on {
		return false
	}
	a.fc.drag = tabDrag{}
	return true
}

// ---------- 置顶 in Focus ----------

// focusParts is the sidebar in Focus: only 置顶, the desk in front with its tasks under its row.
func (a *App) focusParts(parts []sbPart, d *desk) []sbPart {
	var out []sbPart
	for _, p := range parts {
		if p.key != "pinned" {
			continue
		}
		var rows []sbItem
		for _, r := range p.rows {
			// D1137: only what opens here stands here: a project, or a group with no task in it, would
			// leave Focus for the board.
			if r.proj != nil || r.group != nil && !slices.ContainsFunc(a.desks(), func(x desk) bool { return x.key == "group:"+r.group.ID }) {
				continue
			}
			r.desk = r.group != nil
			r.open = r.desk && d.key == "group:"+r.group.ID
			rows = append(rows, r)
			if !r.open {
				continue
			}
			for _, id := range d.all() {
				if x := a.S.Task(id); x != nil {
					rows = append(rows, sbItem{ref: protocol.SidebarRef{Kind: "task", ID: id}, task: x, part: "pinned", sub: true})
				}
			}
		}
		p.rows = rows
		out = append(out, p)
	}
	return out
}

// focusTip is the first pin's one line under 置顶, once on this Mac.
func (a *App) focusTip(c *ui.Context) {
	if !a.fc.tip {
		if a.Local.FocusTold() || len(a.desks()) == 0 {
			return
		}
		a.Local.SetFocusTold()
		a.fc.tip = true
	}
	t := a.T
	uiText(c.Key("focus-tip"), keepWords(a.L.T("focus.first"))).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkMuted).Padding(t.S1, t.S3, 0, t.S2+2)
}

package views

// D1154: 放在旁边 / Beside this, the short list ⌘\ and a column's ＋ open: every task that is not here
// yet, what needs the person first, found by a few letters, and a new one at its foot. Picking one
// puts it in the layout (deskPut).

import (
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// deskPickMax is how many tasks the list shows; the words find the rest.
const deskPickMax = 30

// deskPick is the list open, if one is.
type deskPick struct {
	at    string // the opener it hangs from: pickBeside, or a column's own ("" closed)
	to    tabTo
	words string
	row   int  // the row the keys are on
	focus bool // the field takes the keyboard once
}

// pickBeside is the bar's own opener (并排打开, ⌘\).
const pickBeside = "beside"

// OpenPick opens the list at an opener, or puts it away when it is open there.
func (a *App) OpenPick(at string, to tabTo) {
	if a.Route != RouteTask {
		return
	}
	if a.dsk.pick.at == at {
		a.dsk.pick = deskPick{}
		return
	}
	a.dsk.pick = deskPick{at: at, to: to, focus: true}
}

// deskPickTasks are the tasks offered: those not open here.
func (a *App) deskPickTasks(q string) []*store.Task {
	here := []string{a.TaskID}
	if d := a.deskNow(); d != nil {
		here = d.all()
	}
	var out []*store.Task
	for _, x := range a.switchList(q) {
		if contains(here, x.ID) || x.Attention() == protocol.Dropped {
			continue
		}
		if out = append(out, x); len(out) == deskPickMax {
			break
		}
	}
	return out
}

// deskPicker draws the list under its opener while it is the one open.
func (a *App) deskPicker(c *ui.Context, anchor ui.Element, at string) {
	p := &a.dsk.pick
	if p.at != at {
		return
	}
	t := a.T
	open := true
	title := a.L.T("desk.pick")
	if !p.to.column {
		title = a.L.T("desk.pick.tab")
	}
	tasks := a.deskPickTasks(strings.TrimSpace(p.words))
	n := len(tasks) + 1 // the last is a new task
	p.row = max(0, min(p.row, n-1))
	take := func(i int) {
		to := p.to
		open = false
		if i < len(tasks) {
			a.placeAt(tasks[i].ID, to)
			return
		}
		a.deskNew(to)
	}
	ui.PopoverBase(c, anchor, &open, func(panel ui.Element) {
		switch {
		case c.Shortcut(0, ui.KeyDown), c.Shortcut(rowMods(), ui.KeyN):
			p.row = min(p.row+1, n-1)
		case c.Shortcut(0, ui.KeyUp), c.Shortcut(rowMods(), ui.KeyP):
			p.row = max(p.row-1, 0)
		case c.Shortcut(ui.Cmd, ui.KeyBackslash):
			open = false
		}
		panel.Margin(t.S2, 0, 0, 0).Width(320).Padding(t.S2).Radius(t.RadiusMD).Background(t.Surface).
			Shadow(0, t.Floating.Y, t.Floating.Blur, 0, t.Floating.Color).Border(1, t.LineSoft).Label(title)
		uiText(c.Key("h"), title).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted).Padding(t.S1, t.S3, t.S2, t.S3)
		in := a.findBox(c, "desk-pick", a.L.T("desk.pick.find"), &p.words, func() { take(p.row) })
		if p.focus {
			in.Focus()
			p.focus = false
		}
		ui.Scroll(c.Key("list")).MaxHeight(320).Margin(t.S2, 0, 0, 0).Children(func() {
			ui.Column(c.Key("in")).Gap(2).Label(title).Children(func() {
				if len(tasks) == 0 && strings.TrimSpace(p.words) != "" {
					uiText(c.Key("none"), a.L.T("onhand.find.none")).FontSize(t.SM).TextColor(t.InkMuted).Padding(t.S2, t.S3)
				}
				for i, x := range tasks {
					if a.deskPickRow(c, "pick:"+x.ID, x.Title(), i == p.row, func() {
						ui.Box(c.Key("mk")).Size(18, 18).Shrink(0).Children(func() { a.rowMark(c, a.signOf(x), x) })
						uiText(c.Key("t"), keepWords(autospace(shortTitle(x.Title())))).FontSize(t.SM).FontWeight(500).TextColor(t.Ink).SingleLine().Grow(1).Shrink(1).MinWidth(0).Tooltip(x.Title())
						if name := x.ProjectName(); name != "" {
							uiText(c.Key("p"), wordCut(name, 14)).FontSize(t.XS).TextColor(t.InkMuted).SingleLine().Shrink(0)
						}
					}) {
						take(i)
					}
				}
			})
		})
		ui.Column(c.Key("foot")).Margin(t.S2, 0, 0, 0).Padding(t.S2, 0, 0, 0).BorderWidth(1, 0, 0, 0).BorderColor(t.LineSoft).Children(func() {
			word := a.L.T("newtask.button")
			if a.deskPickRow(c, "pick-new", word, p.row == len(tasks), func() {
				ui.Box(c.Key("mk")).Size(18, 18).Shrink(0).AlignItems(ui.Center).Justify(ui.Center).Children(func() { a.glyph(c, 14, drawPlus(t.InkSoft)) })
				uiText(c.Key("t"), word).FontSize(t.SM).FontWeight(500).TextColor(t.Ink).SingleLine().Grow(1).MinWidth(0)
			}) {
				take(len(tasks))
			}
		})
	})
	if !open && a.dsk.pick.at == at {
		a.dsk.pick = deskPick{}
	}
}

// deskPickRow is a row of a short list the keys walk while a field has them (menuRow's look, the keys'
// row on the sunken ground).
func (a *App) deskPickRow(c *ui.Context, key, label string, at bool, body func()) bool {
	row, hit := a.menuRowEl(c, key, label, false, false, body)
	if at {
		row.Background(a.T.SurfaceSunken).AccessSelected(true)
		row.ScrollIntoView()
	}
	return hit
}

// deskNew is a new task here: with this layout's last place and agent (D679), standing where to says
// once it starts.
func (a *App) deskNew(to tabTo) {
	ids := []string{a.TaskID}
	if d := a.deskNow(); d != nil {
		ids = d.all()
	}
	g := lensGroup{}
	for _, id := range ids {
		if x := a.S.Task(id); x != nil {
			g.tasks = append(g.tasks, x)
		}
	}
	with := a.TaskID
	a.newTaskIn(&g)
	a.nt.with, a.nt.withTo = with, to
}

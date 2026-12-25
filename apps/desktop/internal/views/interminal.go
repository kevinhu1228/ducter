package views

// D1161: 在你的终端里接着做 / Continue in your terminal (design/hand-to-ducter.md, "The other way").
// One conversation has one writer, so while the person has a task's session in their own terminal the
// place where its words go says so instead: asked first, then the line that opens it there, then the
// one way back. The web's in-terminal.tsx.

import (
	"slices"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// canTerminal: its menu offers it (terminalOffered in packages/protocol): an
// agent whose session opens again by its id, begun, its folder still there.
func (a *App) canTerminal(task *store.Task) bool {
	cd := task.Card
	if cd == nil || cd.Terminal != nil || cd.Acp != nil {
		return false
	}
	switch cd.Harness {
	case "claude-code", "codex":
	default:
		return false
	}
	switch cd.Residency {
	case "archived", "provisioning":
		return false
	}
	switch task.Attention() {
	case protocol.Queued, protocol.Dropped, protocol.Superseded:
		return false
	}
	return true
}

func (a *App) terminalShown(task *store.Task) bool {
	return task.Card != nil && task.Card.Terminal != nil || a.terminalAsk == task.ID && a.canTerminal(task)
}

func (a *App) takeTerminal(task *store.Task) {
	a.terminalAsk = ""
	if a.homeTooOld("terminal") {
		return
	}
	card := *task.Card
	card.Terminal = &protocol.TaskTerminal{State: "closing"} // at once; the home's card settles it
	task.Card = &card
	a.send(protocol.TerminalReq{T: "task_terminal", TaskID: task.ID, Op: "take"})
}

// homeTooOld says so where the home would drop it without a word.
func (a *App) homeTooOld(what string) bool {
	if !a.homeSaid || slices.Contains(a.homeCan, what) {
		return false
	}
	a.toast(a.L.T("home.old"))
	return true
}

// terminalAnswered says why it couldn't; where it stands is on the card.
func (a *App) terminalAnswered(f protocol.ServerFrame) {
	if f.OK {
		return
	}
	if task := a.S.Task(f.TaskID); task != nil && task.Card != nil && task.Card.Terminal != nil && task.Card.Terminal.State == "closing" {
		card := *task.Card
		card.Terminal = nil // it was never theirs
		task.Card = &card
	}
	why := f.Why
	switch why {
	case "agent", "not_started", "over", "gone", "away", "old", "open":
	default:
		why = "failed"
	}
	a.toast(a.L.T("term.why." + why))
}

func (a *App) terminalBar(c *ui.Context, task *store.Task) {
	t := a.T
	agent := harnessName(task.Card.Harness)
	x := task.Card.Terminal
	head := func(s string) {
		uiText(c, keepWords(autospace(s))).FontSize(t.MD).FontWeight(700).TextColor(t.Ink)
	}
	note := func(key, s string) {
		uiText(c.Key(key), keepWords(autospace(s))).FontSize(t.SM).LineHeight(1.5).TextColor(t.InkMuted)
	}
	back := func(sure bool) {
		a.send(protocol.TerminalReq{T: "task_terminal", TaskID: task.ID, Op: "back", Sure: sure})
	}
	button := func(key string, kind btnKind) bool {
		return a.button(c, a.L.T(key), kind, t.ControlSM, t.SurfaceSunken)
	}
	label := "term.state"
	if x == nil {
		label = "term.go"
	}
	ui.Row(c.Key("terminal")).Justify(ui.Center).Padding(0, t.S4, t.S4, t.S4).Shrink(0).Children(func() {
		ui.Column(c.Key("bar")).Grow(1).MaxWidth(readMeasure).Gap(t.S2).Padding(t.S4).Radius(t.RadiusMD).Background(t.SurfaceSunken).
			MinWidth(0).Label(a.L.T(label)).Children(func() {
			acts := func(fn func()) {
				ui.Row(c.Key("acts")).Gap(t.S2).Justify(ui.End).Wrap().Padding(t.S1, 0, 0, 0).Children(fn)
			}
			if x == nil {
				head(a.L.T("term.ask", agent))
				note("n1", a.L.T("term.ask.note"))
				if task.Attention() == protocol.Working {
					note("n2", a.L.T("term.ask.busy"))
				}
				acts(func() {
					if button("term.no", btnSecondary) {
						a.terminalAsk = ""
					}
					if button("term.take", btnPrimary) {
						a.takeTerminal(task)
					}
				})
				return
			}
			held := func() {
				if x.Held > 0 {
					note("held", a.L.T("term.held", x.Held))
				}
			}
			switch x.State {
			case "closing":
				head(a.L.T("term.closing"))
				why := "term.closing.note"
				if x.Waits != "" && x.Waits != "turn" {
					why = "term.closing." + x.Waits
				}
				note("n1", a.L.T(why))
				held()
				acts(func() {
					if button("term.no", btnSecondary) {
						back(false)
					}
				})
			case "returning":
				key := "term.returning"
				if x.Unsure && x.Waits == "" {
					key = "term.returning.unsure"
				}
				head(a.L.T(key, agent))
				if x.Waits == "away" {
					note("n1", a.L.T("term.returning.away"))
				}
				held()
				acts(func() {
					if button("term.sure", btnSecondary) {
						back(true)
					}
				})
			default:
				head(a.L.T("term.state"))
				here := a.OpenCommand != nil && a.folderHere(task.Card.Place)
				if here {
					note("n1", a.L.T("term.run.here"))
				} else {
					note("n1", a.L.T("term.run", a.computerName(task.Card.Place.Device)))
				}
				ui.Column(c.Key("line")).Padding(10, t.S3).Radius(t.RadiusSM).Background(t.Surface).Border(1, t.Line).MinWidth(0).Children(func() {
					uiText(c, x.Command).Font(t.Mono).FontSize(t.XS).LineHeight(1.5).TextColor(t.Ink).Selectable()
				})
				held()
				acts(func() {
					if button("term.back", btnSecondary) {
						back(false)
					}
					copyKind, word := btnPrimary, "term.copy"
					if here {
						copyKind = btnSecondary
					}
					if left := 1600*time.Millisecond - a.Now().Sub(a.copiedAt); left > 0 {
						word = "term.copied"
						c.After(left)
					}
					if button(word, copyKind) {
						c.WriteClipboard(x.Command)
						a.copiedAt = a.Now()
					}
					if here && button("term.open", btnPrimary) {
						a.openCommand(x.Command)
					}
				})
			}
		})
	})
}

// openCommand opens Terminal on the line, off the window's thread; a
// failure is said once.
func (a *App) openCommand(line string) {
	fail := func(err error) {
		if err != nil {
			a.toast(a.L.T("task.open.failed", err.Error()))
		}
	}
	if a.Win == nil { // tests: inline
		fail(a.OpenCommand(line))
		return
	}
	go func() {
		err := a.OpenCommand(line)
		a.Win.Update(func() { fail(err) })
	}()
}

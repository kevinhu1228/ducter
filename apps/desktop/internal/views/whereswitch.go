package views

import (
	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D157 (design/where.md §6.2): the words for who and where together: why a
// row can't be picked, how a computer is, what a move does. The card is
// composertune.go (D1144).

// whereRows: the candidates carry computers (two or more run tasks).
func whereRows(cands []protocol.Candidate) bool {
	for _, c := range cands {
		if c.Device != "" {
			return true
		}
	}
	return false
}

// whereCandReason is a row's reason when what stops it is the computer.
func (a *App) whereCandReason(cd protocol.Candidate) string {
	name := cd.DeviceName
	switch cd.Blocked {
	case "no_chrome":
		return a.L.T("switch.cant.chrome", name)
	case "no_browser":
		return a.L.T("switch.cant.web", name)
	case "no_app":
		return a.L.T("switch.cant.app")
	case "no_draw":
		return a.L.T("switch.cant.draw")
	case "no_web":
		return a.L.T("switch.cant.webpages")
	case "elsewhere":
		return a.L.T("switch.cant.folder")
	}
	if cd.Blocked == "" && cd.Waits != "" {
		if cd.Waits == "asleep" {
			return a.L.T("switch.waits")
		}
		if cd.Waits == "room" { // D538
			return a.L.T("switch.waits.room")
		}
		return a.L.T("switch.waits.away")
	}
	return ""
}

// computerState is a group header's state word, drawn with its dot:
// 睡着了, 连不上, 醒着, or 一直醒着 for one that never sleeps (D291: one
// word, not two joined).
func (a *App) computerState(dv *protocol.DeviceView) string {
	if dv == nil {
		return ""
	}
	switch dv.State {
	case protocol.DeviceAsleep:
		return a.L.T("switch.computer.asleep")
	case protocol.DeviceUnreachable:
		return a.L.T("switch.computer.away")
	}
	if dv.AlwaysOn {
		return a.L.T("switch.computer.on")
	}
	return a.L.T("switch.computer.awake")
}

// moveLines is what moving to another computer does, above Go: from its
// saved progress (the branch pushed first), a sign-in there, and, when it
// widens access, the user's Chrome said plainly.
func (a *App) moveLines(c *ui.Context, task *store.Task, chosen protocol.Candidate) {
	t := a.T
	explain := a.L.T("switch.move.plain")
	if task.Place().Kind == "repo" {
		explain = a.L.T("switch.move.explain")
	}
	uiText(c.Key("move-explain"), explain).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(1.45)
	if chosen.NeedsSignIn {
		uiText(c.Key("move-signin"), a.L.T("switch.move.signin")).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(1.45)
	}
	if chosen.Widens {
		uiText(c.Key("move-widens"), a.L.T("switch.move.widens")).FontSize(t.SM).FontWeight(800).TextColor(t.Ink).LineHeight(1.45)
	}
}

// paintParcel is D81's clay parcel (the stage's own drawing).
func paintParcel(p *ui.Painter, box ui.Rect, k float32, is theme.IslesTokens) {
	p.Fill(ui.Rect{X: box.X + 1.5*k, Y: box.Y + 2.5*k, W: box.W, H: box.H}, ui.RGBA(120, 72, 30, 0.22), 3*k)
	p.Fill(box, is.ParcelEdge, 3*k)
	p.Fill(ui.Rect{X: box.X + 1.2*k, Y: box.Y + 1.2*k, W: box.W - 2.4*k, H: box.H - 2.4*k}, is.Parcel, 2.4*k)
	p.Fill(ui.Rect{X: box.X + box.W/2 - 1*k, Y: box.Y + 1.2*k, W: 2 * k, H: box.H - 2.4*k}, is.ParcelEdge.Alpha(0.55), 0)
}

package views

// D-PENDING-READY (design/auto-ready.md): 准备好了吗 / Ready check on an Auto's
// page, under its words (the web's keep-ready.tsx). All ready, checking, or a
// check that didn't finish: one quiet line with 再查一次 / Check again.
// Something missing: one card, a group per computer; 只有你能 / Only you needs
// as the exact line with Copy (lendCopy); 我来 / I can do it needs behind one
// Go per computer, which starts a task there and checks again after it.

import (
	"fmt"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/egoist/mygo/ui"
)

func keepReadyKey(id string) string             { return "keep:" + id + ":ready" }
func keepReadyFixKey(id, computer string) string { return "keep:" + id + ":fix:" + computer }

// keepReadySend sends the page's ready_check, or ready_fix for one computer.
func (a *App) keepReadySend(key, keepID, action, computer string) {
	if id, ok := a.actStart(key); ok {
		a.send(protocol.KeepReadyAct{T: "keep_action", ID: keepID, Action: action, Computer: computer, ClientID: id})
	}
}

// keepReadyAgain is 再查一次 / Check again: a quiet text button, the shared busy control in flight.
func (a *App) keepReadyAgain(c *ui.Context, k *protocol.KeepPage, onSurface ui.Color) {
	t := a.T
	key := keepReadyKey(k.ID)
	label := a.L.T("ready.again")
	if a.actBusy(key) {
		a.actBusyControl(c, key, label, label, t.ControlSM, onSurface)
		return
	}
	if k.Ready != nil && k.Ready.State == "checking" {
		a.buttonForState(c, label, label, btnText, t.ControlSM, onSurface, true)
		return
	}
	if a.buttonFor(c, label, label, btnText, t.ControlSM, onSurface) {
		a.keepReadySend(key, k.ID, "ready_check", "")
	}
}

func (a *App) keepReady(c *ui.Context, k *protocol.KeepPage, w float32) {
	if k.Life == "done" || k.Life == "stopped" {
		return
	}
	r := k.Ready
	// Never checked: only an Auto whose rules live in a file offers it.
	if r == nil && k.Spec == nil {
		return
	}
	if r == nil || r.State != "missing" {
		a.keepReadyQuiet(c, k, w)
		return
	}
	t := a.T
	ui.Row(c.Key("ready-head")).Width(w).MinHeight(28).AlignItems(ui.Center).Padding(0, t.S1).Margin(t.S4+2, 0, t.S1, 0).Children(func() {
		uiText(c, a.L.T("ready.head")).FontSize(t.XS).FontWeight(600).TextColor(t.InkMuted).Role(ui.RoleHeading).Grow(1)
		a.keepReadyAgain(c, k, t.Bg)
	})
	missing := 0
	for _, n := range r.Needs {
		if !n.OK {
			missing++
		}
	}
	lead := a.L.T("ready.missing", missing)
	if missing == 1 {
		lead = a.L.T("ready.missing.one")
	}
	a.keepCard(c, "ready", w, func() {
		ui.Row(c.Key("ready-lead")).Wrap().Gap(t.S3).AlignItems(ui.Baseline).Padding(14, 16, 4, 16).Children(func() {
			uiText(c, lead).FontSize(t.MD).FontWeight(700).TextColor(t.Ink)
			uiText(c, a.L.T("ready.at", a.when(store.ParseTime(r.At)))).FontSize(t.SM).TextColor(t.InkMuted)
		})
		for gi, g := range protocol.ReadyByComputer(r.Needs) {
			a.keepReadyGroup(c, k, r, g, gi, w)
		}
	})
}

func (a *App) keepReadyQuiet(c *ui.Context, k *protocol.KeepPage, w float32) {
	t := a.T
	r := k.Ready
	ui.Row(c.Key("ready-quiet")).Width(w).Wrap().Gap(t.S3).AlignItems(ui.Center).Padding(0, 4).Margin(t.S2, 0, 0, 0).Children(func() {
		switch {
		case r != nil && r.State == "checking":
			ui.Row(c.Key("w")).AlignItems(ui.Center).Gap(t.S1).Children(func() {
				a.keepBreath(c)
				uiText(c, a.L.T("ready.checking")).FontSize(t.SM).TextColor(t.InkMuted)
			})
		case r != nil && r.State == "ready":
			uiText(c.Key("w"), a.L.T("ready.ok")).FontSize(t.SM).TextColor(t.InkSoft)
			uiText(c.Key("at"), a.L.T("ready.at", a.when(store.ParseTime(r.At)))).FontSize(t.SM).TextColor(t.InkMuted)
		case r != nil && r.State == "failed":
			uiText(c.Key("w"), a.L.T("ready.failed", r.Error)).FontSize(t.SM).TextColor(t.InkMuted).Shrink(1).MinWidth(0)
		default:
			uiText(c.Key("w"), a.L.T("ready.never")).FontSize(t.SM).TextColor(t.InkMuted)
		}
		if r == nil || r.State != "checking" {
			a.keepReadyAgain(c, k, t.Bg)
		}
	})
	ui.Box(c.Key("ready-why")).Padding(0, 4).Children(func() { a.actLine(c, keepReadyKey(k.ID)) })
}

func (a *App) keepReadyGroup(c *ui.Context, k *protocol.KeepPage, r *protocol.AutoReady, g protocol.ReadyGroup, gi int, w float32) {
	t := a.T
	var mine, yours []protocol.ReadyNeed
	for _, n := range g.Needs {
		if n.Fix != nil && n.Fix.By == "me" {
			mine = append(mine, n)
		} else {
			yours = append(yours, n)
		}
	}
	box := ui.Column(c.Key(fmt.Sprint("ready-g:", gi))).Width(w).Gap(t.S2).Padding(0, 16, 14, 16)
	if gi > 0 {
		box.BorderWidth(1, 0, 0, 0).BorderColor(t.LineSoft)
	}
	box.Children(func() {
		ui.Row(c.Key("on")).MinHeight(28).AlignItems(ui.Center).Margin(t.S2, 0, 0, 0).Children(func() {
			uiText(c, a.L.T("ready.on", g.Computer)).FontSize(t.XS).FontWeight(600).TextColor(t.InkMuted).Role(ui.RoleHeading)
		})
		needs := func(label string, list []protocol.ReadyNeed, tag string) {
			if len(list) == 0 {
				return
			}
			who := uiText(c.Key("who:"+tag), label).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted)
			// Groups are spaced more than their members: the second kind of fix stands apart.
			if tag == "me" && len(yours) > 0 {
				who.Margin(t.S3, 0, 0, 0)
			}
			for i, n := range list {
				ui.Column(c.Key(fmt.Sprint(tag, i))).Gap(t.S1).MinWidth(0).Children(func() {
					uiText(c.Key("need"), n.Need).FontSize(t.SM).FontWeight(600).TextColor(t.Ink).LineHeight(1.45)
					if n.Saw != "" {
						uiText(c.Key("saw"), n.Saw).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(1.45)
					}
					if tag == "you" && n.Fix != nil && n.Fix.Line != "" {
						a.lendCopy(c, fmt.Sprintf("ready:%s:%d:%d", k.ID, gi, i), n.Fix.Line, "line")
						if n.Fix.Where != "" && n.Fix.Where != n.Computer {
							uiText(c.Key("where"), a.L.T("ready.runOn", n.Fix.Where)).FontSize(t.SM).TextColor(t.InkMuted)
						}
					}
				})
			}
		}
		needs(a.L.T("ready.you"), yours, "you")
		needs(a.L.T("ready.me"), mine, "me")
		if len(mine) == 0 {
			return
		}
		fixing := false
		for _, f := range r.Fixing {
			if f == g.Computer {
				fixing = true
			}
		}
		key := keepReadyFixKey(k.ID, g.Computer)
		ui.Row(c.Key("go")).Wrap().Gap(t.S3).AlignItems(ui.Center).Padding(10, 12).Radius(t.RadiusMD).Background(t.Sunken).Margin(t.S1, 0, 0, 0).Children(func() {
			if fixing {
				ui.Row(c.Key("w")).AlignItems(ui.Center).Gap(t.S1).Grow(1).Shrink(1).MinWidth(0).Children(func() {
					a.keepBreath(c)
					uiText(c, a.L.T("ready.fixing", g.Computer)).FontSize(t.SM).TextColor(t.InkSoft)
				})
				return
			}
			line := a.L.T("ready.me.n", len(mine))
			if len(mine) == 1 {
				line = a.L.T("ready.me.one")
			}
			uiText(c.Key("w"), line).FontSize(t.SM).TextColor(t.InkSoft).Grow(1).Shrink(1).MinWidth(0)
			label := a.L.T("ready.go")
			if a.actBusy(key) {
				a.actBusyControl(c, key, label, label, t.ControlSM, t.Sunken)
			} else if a.buttonFor(c, label, line, btnPrimary, t.ControlSM, t.Sunken) {
				a.keepReadySend(key, k.ID, "ready_fix", g.Computer)
			}
		})
		a.actLine(c, key)
	})
}

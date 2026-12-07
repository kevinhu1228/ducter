package views

import (
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D893 (design/channels.md §18.2): an Auto's 群 / Chat groups row, as the web's
// keep-groups.tsx. At rest, one line per connected channel (「#报销」里的人可以直接交给它) with what
// it handed in as its own quieter line (research/295). Opened: the Slack channels Ducter's app can
// see, searchable (findBox, selectRow); one the app isn't in says 「/invite」 first with its link;
// pick, then 连上 / Connect. A channel connected here is removed with one tap that asks in place.

// keepGroupsUI is the row's own state (inside keepState: a new page starts it empty).
type keepGroupsUI struct {
	q, pick, removing string
	// loading: chat_groups was asked and seen is the answer before it.
	loading bool
	seen    *protocol.ChatGroupsFrame
}

// groupValues are the row's lines at rest, and which of them are the quieter facts.
func (a *App) groupValues(g *protocol.KeepGroups) ([]string, map[int]bool) {
	vals := []string{}
	soft := map[int]bool{}
	for _, x := range g.List {
		if x.Replaced {
			soft[len(vals)] = true
			vals = append(vals, a.L.T("keep.group.replaced", x.Name))
			continue
		}
		vals = append(vals, a.L.T("keep.group.state", x.Name))
		if x.Handed > 0 {
			soft[len(vals)] = true
			vals = append(vals, a.L.T("keep.group.handed", x.Handed))
		}
	}
	if len(vals) == 0 {
		vals = append(vals, a.L.T("keep.groups.none"))
	}
	return vals, soft
}

// groupsOpen asks for the channels when the row opens (Slack connected, every scope there).
func (a *App) groupsOpen(k *protocol.KeepPage) {
	gu := &a.oh.keep.groups
	gu.q, gu.pick, gu.removing = "", "", ""
	if k.Groups != nil && k.Groups.Slack == "ready" {
		gu.loading, gu.seen = true, a.S.ChatGroups
		a.send(protocol.ChatGroupsReq{T: "chat_groups", Kind: "slack"})
	}
}

// groupsFrame is the picker's answer, once it came.
func (a *App) groupsFrame() *protocol.ChatGroupsFrame {
	gu := &a.oh.keep.groups
	if gu.loading && a.S.ChatGroups != gu.seen {
		gu.loading = false
	}
	if gu.loading {
		return nil
	}
	return a.S.ChatGroups
}

// groupsReady: a channel can be picked here now.
func (a *App) groupsReady(g *protocol.KeepGroups) bool {
	f := a.groupsFrame()
	return g.Slack == "ready" && (f == nil || !f.Update)
}

// groupErr is a refusal's code (file:{Auto}, taken:{Auto}, invite:{channel}, …) in the person's words.
func (a *App) groupErr(code string) string {
	what, arg, _ := strings.Cut(code, ":")
	app := "Ducter"
	if f := a.S.ChatGroups; f != nil && f.App != "" {
		app = f.App
	}
	switch what {
	case "file":
		return a.L.T("keep.groups.err.file", arg)
	case "taken":
		return a.L.T("keep.groups.err.taken", arg)
	case "invite":
		return a.L.T("keep.groups.invite", app, arg)
	case "update":
		return a.L.T("chats.sl.re.title")
	case "off":
		return a.L.T("keep.groups.off")
	}
	return a.L.T("keep.groups.err.failed")
}

// groupsPicked is the channel picked, from the answer.
func (a *App) groupsPicked() *protocol.ChatGroupPick {
	f := a.groupsFrame()
	if f == nil {
		return nil
	}
	for i := range f.List {
		if f.List[i].ID == a.oh.keep.groups.pick {
			return &f.List[i]
		}
	}
	return nil
}

// groupsEditor is the opened row: its own channels, then the picker (or why there is none).
func (a *App) groupsEditor(c *ui.Context, k *protocol.KeepPage) {
	t := a.T
	g := k.Groups
	gu := &a.oh.keep.groups
	note := func(key, s string) {
		uiText(c.Key(key), s).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.45))
	}
	ui.Column(c.Key("kg")).Gap(t.S3).Width(a.ctlAvail).Children(func() {
		for _, x := range g.List {
			if x.From != "app" || x.Replaced {
				continue
			}
			x := x
			if gu.removing == x.ID {
				ui.Column(c.Key("kg-ask:" + x.ID)).Gap(t.S2).Children(func() {
					note("kg-ask-t:"+x.ID, a.L.T("keep.groups.remove.ask", x.Name))
					ui.Row(c.Key("kg-ask-a:" + x.ID)).Gap(t.S2).AlignItems(ui.Center).Children(func() {
						if a.quietDanger(c, "kg-rm:"+x.ID, a.L.T("keep.groups.remove"), x.Name) {
							a.keepSend(k, "groups", protocol.KeepChange{GroupRemove: x.ID}, false)
							gu.removing = ""
						}
						if a.buttonFor(c, a.L.T("keep.groups.keep"), x.Name, btnText, t.ControlSM, t.Surface) {
							gu.removing = ""
						}
					})
				})
				continue
			}
			ui.Row(c.Key("kg-mine:" + x.ID)).Width(a.ctlAvail).MinHeight(36).Justify(ui.SpaceBetween).AlignItems(ui.Center).Gap(t.S2).Children(func() {
				uiText(c.Key("kg-name:"+x.ID), a.L.T("keep.group.state", x.Name)).FontSize(t.SM).TextColor(t.Ink).LineHeight(a.leading(1.45)).Shrink(1).MinWidth(0)
				if a.buttonFor(c, a.L.T("keep.groups.remove"), x.Name, btnText, t.ControlSM, t.Surface) {
					gu.removing = x.ID
				}
			})
		}
		// Asking whether to remove a channel: that ask is the only thing in the row.
		if gu.removing != "" {
			return
		}
		f := a.groupsFrame()
		switch {
		case g.Slack == "off":
			note("kg-off", a.L.T("keep.groups.off"))
			return
		case g.Slack == "update" || (f != nil && f.Update):
			uiText(c.Key("kg-up"), a.L.T("chats.sl.re.title")).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).LineHeight(a.leading(1.45))
			note("kg-up-how", a.L.T("keep.groups.update.how"))
			return
		}
		note("kg-what", a.L.T("keep.groups.what"))
		a.findBox(c, "kg-find", a.L.T("keep.groups.find"), &gu.q, nil)
		if gu.loading || f == nil {
			note("kg-wait", a.L.T("keep.groups.loading"))
			return
		}
		if !f.OK {
			ui.Row(c.Key("kg-fail")).Gap(t.S2).AlignItems(ui.Center).Children(func() {
				why := "keep.groups.err.failed"
				if f.Reason == "not_connected" {
					why = "keep.groups.off"
				}
				note("kg-fail-t", a.L.T(why))
				if a.buttonFor(c, a.L.T("keep.groups.retry"), k.Title, btnText, t.ControlSM, t.Surface) {
					a.groupsOpen(k)
				}
			})
			return
		}
		q := strings.ToLower(strings.TrimPrefix(strings.TrimSpace(gu.q), "#"))
		var offered []protocol.ChatGroupPick
		for _, ch := range f.List {
			// A channel already going to an Auto isn't offered (one channel, one Auto).
			if ch.Bound == "" && (q == "" || strings.Contains(strings.ToLower(ch.Name), q)) {
				offered = append(offered, ch)
			}
		}
		if len(offered) == 0 {
			if q != "" {
				note("kg-none", a.L.T("keep.groups.empty"))
			} else {
				note("kg-none", a.L.T("keep.groups.none.left"))
			}
			return
		}
		shown := offered
		if len(shown) > 40 {
			shown = shown[:40]
		}
		ui.Column(c.Key("kg-list")).Gap(2).Children(func() {
			for _, ch := range shown {
				ch := ch
				if a.selectRow(c, "kg-row:"+ch.ID, "#"+ch.Name, gu.pick == ch.ID, false, true, func() {
					ui.Row(c.Key("kg-rn:" + ch.ID)).Gap(t.S2).AlignItems(ui.Center).Children(func() {
						uiText(c.Key("kg-rt:"+ch.ID), "#"+ch.Name).FontSize(t.SM).FontWeight(700).TextColor(t.Ink).Shrink(1).MinWidth(0)
						if ch.Private {
							a.tag(c, "kg-priv:"+ch.ID, a.L.T("keep.groups.private"), tagPlain)
						}
					})
					if !ch.Member {
						uiText(c.Key("kg-rs:"+ch.ID), a.L.T("keep.groups.notin")).FontSize(t.XS).TextColor(t.InkMuted).LineHeight(a.leading(1.45))
					}
				}) {
					gu.pick = ch.ID
					a.oh.keep.edit.err = ""
				}
			}
		})
		if len(offered) > len(shown) {
			note("kg-more", a.L.T("keep.groups.more", len(offered)-len(shown)))
		}
		if p := a.groupsPicked(); p != nil && !p.Member {
			// The hint, 8pt, then the link left-aligned under it (the shared quiet chevron link, as the
			// web's TextLink); 8pt more below so the Connect row sits 16pt clear (the editor's gap is 8).
			ui.Column(c.Key("kg-invite")).Gap(t.S2).AlignItems(ui.Start).MarginBottom(t.S2).Children(func() {
				note("kg-invite-t", a.L.T("keep.groups.invite", f.App, p.Name))
				if a.quietLink(c, "kg-openin:"+p.ID, a.L.T("keep.groups.openin", p.Name), a.L.T("keep.groups.openin", p.Name)) {
					a.openLink(p.URL)
				}
			})
		}
	})
}

// groupsFoot is 连上 / Connect and 取消, or, with no picker, 打开聊天软件 and 完成.
func (a *App) groupsFoot(c *ui.Context, k *protocol.KeepPage) {
	t := a.T
	e := &a.oh.keep.edit
	fold := func() { e.open, e.err, e.errAt = "", "", "" }
	if a.oh.keep.groups.removing != "" {
		return
	}
	if !a.groupsReady(k.Groups) {
		ui.Row(c.Key("kg-foot")).Width(a.ctlAvail).Justify(ui.SpaceBetween).AlignItems(ui.Center).Children(func() {
			if a.buttonFor(c, a.L.T("keep.groups.off.go"), k.Title, btnSecondary, t.ControlSM, t.Surface) {
				a.openTab(TabChats)
			}
			if a.buttonFor(c, a.L.T("keep.groups.done"), k.Title, btnText, t.ControlSM, t.Surface) {
				fold()
			}
		})
		return
	}
	p := a.groupsPicked()
	ui.Row(c.Key("kg-foot")).Gap(t.S2).AlignItems(ui.Center).Children(func() {
		label := a.L.T("keep.groups.go")
		saving := e.saving == "groups"
		if saving {
			label = a.L.T("keep.groups.going")
		}
		about := k.Title
		if p != nil {
			about = "#" + p.Name
		}
		if a.buttonForState(c, label, about, btnPrimary, t.ControlSM, t.Surface, p == nil || !p.Member || saving) && p != nil && p.Member && !saving {
			a.keepSend(k, "groups", protocol.KeepChange{GroupConnect: &protocol.KeepGroupConnect{Kind: "slack", Chat: p.ID}}, false)
		}
		if a.buttonFor(c, a.L.T("keep.edit.cancel"), k.Title, btnText, t.ControlSM, t.Surface) {
			fold()
		}
	})
}

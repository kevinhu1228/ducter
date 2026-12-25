package views

import (
	"strings"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// 从 1Password 用 / Use from 1Password (D1156, design/autofill.md §6b): the
// group in Settings › 密码和银行卡. A saved sign-in may stay in 1Password:
// a service account's token is pasted once and kept on the home, and its
// vault's sign-ins show in the list with 在 1Password 里. The token goes to
// the home once and never comes back; Ducter never installs op itself, it
// shows the one line that does. The same words and states as the web's
// OnePasswordGroup.

const opAccountsURL = "https://start.1password.com/developer-tools/infrastructure-secrets/serviceaccount/"

// opShown is how many of 1Password's sign-ins the list shows before the
// rest wait behind one quiet line (the web's OP_SHOWN).
const opShown = 6

// opNeedsHome are the problems whose words name the home.
var opNeedsHome = map[string]bool{"not_installed": true, "unsafe_op": true, "old": true, "moved_op": true, "unreachable": true}

// opHome is the computer the password passes through, by name.
func (a *App) opHome() string {
	return firstNonEmpty(a.homeName(), a.L.T("af.op.home"))
}

// opProblem is what is wrong with 1Password, and the way out.
func (a *App) opProblem(p string) string {
	if opNeedsHome[p] {
		return a.L.T("af.op.p."+p, a.opHome())
	}
	return a.L.T("af.op.p." + p)
}

// opGroup is an add row while 1Password isn't connected, else its one row;
// open, how to connect it or how it stands. Not drawn for a home before it.
func (a *App) opGroup(c *ui.Context, f *protocol.ServerFrame) {
	v := f.OnePassword
	if v == nil {
		return
	}
	s := &a.af
	open := s.editing == "onepassword"
	a.group(c, "af-op", a.L.T("af.op"), "", func() {
		if !v.On {
			if open {
				a.opForm(c, f, v, false)
			} else if a.addRow(c, "onepassword", a.L.T("af.op.add"), a.L.T("af.op.why")) {
				a.opEdit()
			}
			return
		}
		title := a.L.T("af.op.on")
		line, tone := a.L.T("af.op.line.none"), sideMuted
		if len(v.Vaults) > 0 {
			line = a.L.T("af.op.line", strings.Join(v.Vaults, a.L.T("acct.sep")), v.Count)
		}
		if v.Problem != "" {
			title, line, tone = "1Password", a.opProblem(v.Problem), sideFailed
		}
		a.afRowTone(c, "onepassword", a.afPebble(c, "onepassword", drawKey), title, nil, line, tone, "", "", func() {
			if open {
				s.editing = ""
				a.clearForm()
			} else {
				a.opEdit()
			}
		})
		if open && s.opRenew {
			a.opForm(c, f, v, true)
		} else if open {
			a.opOpen(c, f, v)
		}
	})
	a.saidLine(c, "af-op")
}

func (a *App) opEdit() {
	a.clearForm()
	a.af.sure, a.af.sentAt = false, time.Time{}
	a.af.editing = "onepassword"
}

// opLooking reports whether a look sent from this frame is still unanswered.
func (a *App) opLooking(f *protocol.ServerFrame) bool {
	s := &a.af
	if s.opLook != nil && s.opLook != f {
		s.opLook, s.opChecked = nil, true
	}
	return s.opLook != nil
}

func (a *App) opLookNow(f *protocol.ServerFrame) {
	a.opAsk(f, protocol.SavedOnePassword{T: "saved_onepassword", Do: "look"})
}

// opAsk sends a look (or 用这个 / Use this one) and waits for its answer.
func (a *App) opAsk(f *protocol.ServerFrame, m protocol.SavedOnePassword) {
	a.af.opLook, a.af.opChecked, a.af.lost = f, false, false
	a.send(m)
	if a.Status != client.Connected {
		a.savedDropped()
	}
}

// opChecked is what the last check found, in words, and, unfolded, the text
// of it that is safe in public (the home builds it).
func (a *App) opChecked(c *ui.Context, v *protocol.OnePasswordView, good bool) {
	k := v.Check
	if k == nil || (k.OK && !good) {
		return
	}
	t := a.T
	say := func(text string) ui.Element {
		return uiText(c, keepClauses(text)).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.5))
	}
	if k.OK {
		say(a.L.T("af.op.check.ok", k.Version, a.agoLong(v.LookedAt))).Role(ui.RoleStatus)
	} else {
		say(a.L.T("af.op.stop." + firstNonEmpty(k.Stopped, "op"))).Role(ui.RoleStatus)
	}
	if a.quietLink(c, "op-report", a.L.T("af.op.report"), a.L.T("af.op.report")) {
		a.af.opReport = !a.af.opReport
	}
	if a.af.opReport {
		if v.OpPath != "" {
			say(a.L.T("af.op.path", v.OpPath))
		}
		say(a.L.T("af.op.report.why"))
		a.lendCopy(c, "op-report", k.Report, "check")
	}
}

// opForm is how to connect it: op first when it isn't on the home (one line
// to copy), then the vault, the service account and its token; or, for a
// new token, the last two.
func (a *App) opForm(c *ui.Context, f *protocol.ServerFrame, v *protocol.OnePasswordView, renew bool) {
	t := a.T
	s := &a.af
	a.sep(c)
	cancel := func() {
		if a.button(c, a.L.T("af.cancel"), btnSecondary, t.ControlSM, t.Surface) {
			s.editing = ""
			a.clearForm()
		}
	}
	ui.Column(c.Key("af-op-form")).Gap(t.S4).Padding(t.S4, t.S5).Children(func() {
		if !v.Op {
			looking := a.opLooking(f)
			step := "af.op.step.op"
			if v.UnsafeOp != "" {
				step = "af.op.p.unsafe_op"
			}
			uiText(c, keepClauses(a.L.T(step, a.opHome()))).FontSize(t.MD).LineHeight(a.leading(1.5))
			if v.UnsafeOp != "" {
				uiText(c, a.L.T("af.op.unsafe", v.UnsafeOp)).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.5))
			}
			if v.Install != "" {
				a.lendCopy(c, "op-install", v.Install, "line")
			}
			if a.quietLink(c, "op-page", a.L.T("af.op.step.op.page"), a.L.T("af.op.step.op.page")) {
				a.openLink(v.Page)
			}
			if s.opChecked && !looking && v.UnsafeOp == "" {
				uiText(c, a.L.T("af.op.still")).FontSize(t.SM).FontWeight(600).TextColor(t.Failed.Ink).Role(ui.RoleStatus)
			}
			a.afHomeErr(c)
			ui.Row(c).Gap(t.S3).AlignItems(ui.Center).Children(func() {
				if looking {
					a.busyButton(c, a.L.T("af.op.check"), "", t.ControlSM, t.Surface)
				} else if a.button(c, a.L.T("af.op.check"), btnPrimary, t.ControlSM, t.Surface) {
					a.opLookNow(f)
				}
				cancel()
			})
			return
		}
		n := 1
		if !renew {
			a.chatStep(c, n, a.L.T("af.op.step.vault"), nil)
			n++
		}
		a.chatStep(c, n, a.L.T("af.op.step.account"), func() {
			if a.quietLink(c, "op-accounts", a.L.T("af.op.step.account.page"), a.L.T("af.op.step.account.page")) {
				a.openLink(opAccountsURL)
			}
		})
		a.chatStep(c, n+1, a.L.T("af.op.step.token"), func() {
			was := s.opToken
			a.afInput(c, "op-token", a.L.T("af.op.token"), &s.opToken, "ops_…", true, a.afErrAt("af.op.token", "", s.opToken))
			if s.opToken != was && !s.sentAt.IsZero() && f.Reason != "" {
				s.sentAt = time.Time{} // what was wrong was about what stood here
			}
			if s.opToken != was {
				s.lost = false
			}
		})
		uiText(c, keepClauses(a.L.T("af.op.honest", a.opHome()))).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.5))
		if v.OpPath != "" {
			uiText(c, a.L.T("af.op.path", v.OpPath)).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.5))
		}
		a.afHomeErr(c)
		if !s.sentAt.IsZero() && f.Reason != "" {
			a.opChecked(c, v, false)
		}
		a.afMissing(missingFields(strings.TrimSpace(s.opToken) == "", "af.op.token"))
		ui.Row(c).Gap(t.S3).AlignItems(ui.Center).Children(func() {
			if !s.sentAt.IsZero() && f.Reason == "" {
				a.busyButton(c, a.L.T("af.op.going"), "", t.ControlSM, t.Surface)
			} else if a.button(c, a.L.T("af.op.go"), btnPrimary, t.ControlSM, t.Surface) {
				if tok := strings.TrimSpace(s.opToken); tok == "" {
					s.missing = "af.op.token"
				} else {
					f.Reason, f.Code, f.OK = "", "", false // the last answer was about the last try
					s.lost = false
					a.send(protocol.SavedOnePassword{T: "saved_onepassword", Do: "connect", Token: tok})
					s.sentAt, s.saidKey, s.saidWas = a.Now(), "af-op", a.L.T("said.af.op")
					if a.Status != client.Connected {
						a.savedDropped()
					}
				}
			}
			cancel()
		})
	})
}

// opOpen is 1Password once connected: looked at again, its token changed, or gone.
func (a *App) opOpen(c *ui.Context, f *protocol.ServerFrame, v *protocol.OnePasswordView) {
	t := a.T
	s := &a.af
	looking := a.opLooking(f)
	a.sep(c)
	ui.Column(c.Key("af-op-open")).Gap(t.S3).Padding(t.S4, t.S5).Children(func() {
		say := func(text string, ink ui.Color) {
			uiText(c, keepClauses(text)).FontSize(t.SM).TextColor(ink).LineHeight(a.leading(1.5))
		}
		if v.Problem == "not_installed" && v.Install != "" {
			a.lendCopy(c, "op-install", v.Install, "line")
		}
		if v.Problem == "" && v.Count == 0 {
			say(a.L.T("af.op.empty"), t.InkSoft)
		}
		if v.Problem == "" && v.NoSite > 0 {
			say(a.L.T("af.op.nosite", v.NoSite), t.InkMuted)
		}
		join := " "
		if a.L.Lang == "zh" {
			join = ""
		}
		say(a.L.T("af.op.honest", a.opHome())+join+a.L.T("af.op.worry"), t.InkMuted)
		if v.UnsafeOp != "" {
			say(a.L.T("af.op.unsafe", v.UnsafeOp), t.InkMuted)
		}
		moved := v.Problem == "moved_op" && v.FoundOp != ""
		if moved {
			say(a.L.T("af.op.found", v.FoundOp), t.InkMuted)
		}
		if v.Problem == "" && v.Check == nil && v.LookedAt != "" {
			say(a.L.T("af.op.looked", a.agoLong(v.LookedAt)), t.InkMuted)
		}
		if s.sure {
			return
		}
		a.afHomeErr(c)
		if !looking && !moved && !s.lost {
			a.opChecked(c, v, true)
		}
		ui.Row(c).Gap(t.S3).AlignItems(ui.Center).Children(func() {
			first, second := btnPrimary, btnSecondary
			if v.Problem == "token" {
				first, second = btnSecondary, btnPrimary
			}
			look := func() {
				if looking {
					a.busyButton(c, a.L.T("af.op.looking"), "", t.ControlSM, t.Surface)
				} else if a.buttonFor(c, a.L.T("af.op.look"), "1Password", first, t.ControlSM, t.Surface) {
					a.opLookNow(f)
				}
			}
			renew := func() {
				if a.button(c, a.L.T("af.op.renew"), second, t.ControlSM, t.Surface) {
					s.opRenew = true
				}
			}
			if moved {
				// Another op than the one kept: run only once the person has seen where it is.
				if looking {
					a.busyButton(c, a.L.T("af.op.use"), v.FoundOp, t.ControlSM, t.Surface)
				} else if a.buttonFor(c, a.L.T("af.op.use"), v.FoundOp, btnPrimary, t.ControlSM, t.Surface) {
					a.opAsk(f, protocol.SavedOnePassword{T: "saved_onepassword", Do: "use", Path: v.FoundOp})
				}
			} else if v.Problem == "token" {
				renew()
				look()
			} else {
				look()
				renew()
			}
			ui.Box(c).Grow(1)
			if a.buttonFor(c, a.L.T("af.remove"), "1Password", btnText, t.ControlSM, t.Surface) {
				s.sure = true
			}
		})
	})
	if s.sure {
		keep, gone := a.confirmRow(c, "af-op", a.L.T("af.op.remove.ask"), a.L.T("af.cancel"), a.L.T("af.remove.go"), "1Password")
		if keep {
			s.sure = false
		}
		if gone {
			a.send(protocol.SavedOnePassword{T: "saved_onepassword", Do: "remove"})
			s.sentAt, s.saidKey, s.saidWas = a.Now(), "af-op", a.L.T("said.af.op.removed")
		}
	}
}

// opItem is one of 1Password's sign-ins, opened: it is changed there.
func (a *App) opItem(c *ui.Context, x *protocol.SavedView) {
	t := a.T
	a.sep(c)
	ui.Column(c.Key("af-op-item:"+x.ID)).Gap(t.S3).Padding(t.S4, t.S5).Children(func() {
		uiText(c, x.Label).FontSize(t.MD).FontWeight(700)
		uiText(c, a.L.T("af.op.item")).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.5))
		ui.Row(c).Children(func() {
			if a.buttonFor(c, a.L.T("af.op.item.ok"), x.Label, btnSecondary, t.ControlSM, t.Surface) {
				a.af.editing = ""
			}
		})
	})
}

// opFold is which of the sign-ins show: all kept here, and 1Password's first
// few; and how many wait behind 还有 n 个.
func opFold(all []protocol.SavedView, more bool) ([]protocol.SavedView, int) {
	there := 0
	for _, x := range all {
		if x.In != "" {
			there++
		}
	}
	if more || there <= opShown+1 {
		return all, 0
	}
	var out []protocol.SavedView
	n := 0
	for _, x := range all {
		if x.In != "" {
			if n++; n > opShown {
				continue
			}
		}
		out = append(out, x)
	}
	return out, there - opShown
}

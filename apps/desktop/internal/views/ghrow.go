package views

import (
	"fmt"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1145: GitHub 登录 / GitHub sign-in, a row on each computer's own card in
// Your devices, and the home's in Where it runs (the web's twin is
// gh-row.tsx): as whom that computer is signed in, or not yet and what
// signing in gives it, with 登录 / Sign in, which opens the one sign-in panel
// (loginPanel) in place and asks for the code at once. The computer is asked
// each time its card opens; one away, or on an older Ducter, says so.

// ghRows is what the rows know: each computer's last answer (key: devKey),
// the sign-in open on one of them, and the computer last asked.
type ghRows struct {
	at    map[string]protocol.ServerFrame
	login *ntLogin
	asked string
}

// heardGitHub keeps a computer's answer for its row.
func (a *App) heardGitHub(key string, r protocol.ServerFrame) {
	if a.ghr.at == nil {
		a.ghr.at = map[string]protocol.ServerFrame{}
	}
	switch r.State {
	case "signed_in", "signed_out", "no_gh", "offline", "old":
		a.ghr.at[key] = r
	case "failed":
		if _, had := a.ghr.at[key]; !had {
			a.ghr.at[key] = r
		}
	}
}

// ghSays is what the row says of that computer, and whether it can sign in
// from here now.
func (a *App) ghSays(dv *protocol.DeviceView) (value, why string, can bool) {
	r, heard := a.ghr.at[a.devKey(dv.ID)]
	name := a.deviceName(dv)
	switch {
	case dv.State != protocol.DeviceAwake || r.State == "offline":
		return a.L.T("newtask.find.offline", name), "", false
	case !heard:
		return a.L.T("devgh.asking"), "", false
	case r.State == "signed_in" && r.Account != "":
		return a.L.T("devgh.as", r.Account), "", false
	case r.State == "signed_in":
		return a.L.T("devgh.in"), "", false
	case r.State == "old":
		return a.L.T("newtask.old", name), "", false
	case r.State == "no_gh" && r.GhInstall == nil:
		return a.L.T("devgh.nogh"), a.L.T("devgh.nogh.how"), false
	}
	return a.L.T("devgh.out"), a.L.T("devgh.why"), true
}

// githubRow is the row; last: nothing follows it in its group.
func (a *App) githubRow(c *ui.Context, dv *protocol.DeviceView, last bool) {
	if dv.State != protocol.DeviceAwake {
		if a.ghr.asked == dv.ID {
			a.ghr.asked = "" // back, it is asked again
		}
	} else if a.ghr.asked != dv.ID {
		a.ghr.asked = dv.ID
		a.askGitHub(dv.ID)
	}
	g := a.ghr.login
	open := g != nil && g.device == dv.ID
	value, why, can := a.ghSays(dv)
	label, act := a.L.T("devgh.row"), ""
	if can {
		act = a.L.T("newtask.gh.key.go") // 登录 / Sign in
	}
	a.editRow(c, editRowOpts{
		key: "github:" + dv.ID, label: label, about: label,
		values: []string{value}, muted: why,
		act: act, open: open, last: last,
		onOpen: func() { a.startDevLogin(dv.ID) },
		editor: func() {
			t := a.T
			ui.Column(c.Key("gh-card")).Radius(t.RadiusMD).Background(t.Bg).Border(1, t.LineSoft).Padding(t.S1, 0).Children(func() {
				a.loginPanel(c, g, "dev-gh")
			})
		},
		foot: func() {}, // the panel has its own actions
	})
}

// startDevLogin asks that computer to sign in, on its card. One at a time:
// another computer's sign-in still waiting is stopped there.
func (a *App) startDevLogin(device string) {
	a.cancelGitLogin(a.ghr.login)
	a.nextClient++
	g := &ntLogin{device: device, cid: fmt.Sprintf("g%d-%d", a.Now().UnixMilli(), a.nextClient), phase: "starting", dev: true}
	a.ghr.login = g
	a.sendLogin(g, "start", "")
}

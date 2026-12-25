package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1145: a computer's GitHub sign-in on its own card: asked when the card
// opens, said as whom, not yet, away or an older Ducter; the row opens the one
// sign-in panel there for that computer (the web's gh-row.test.ts).
func TestGitHubRow(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, sent, tt := newTaskApp(t, lang)
		L := app.L
		app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{
			{ID: "local", Name: "hel", Home: true, Kind: "server", State: protocol.DeviceAwake},
			{ID: "nuc", Name: "NUC", Kind: "server", State: protocol.DeviceAwake},
		}})
		*sent = nil
		app.OpenDevices()
		app.devState().sel = "nuc"
		tt.Frame()
		if q, ok := lastFrame[protocol.GitLogin](sent); !ok || q.Action != "status" || q.Device != "nuc" {
			t.Fatalf("%s: the card opened and didn't ask: %+v", lang, q)
		}
		say := func(state, account string) {
			app.Receive(protocol.ServerFrame{T: "git_login_state", State: state, Account: account, Device: "nuc"})
			tt.Frame()
			tt.Frame()
		}
		for _, x := range []struct{ state, account, want string }{
			{"old", "", L.T("newtask.old", "NUC")},
			{"offline", "", L.T("newtask.find.offline", "NUC")},
			{"no_gh", "", L.T("devgh.nogh")},
			{"signed_out", "", L.T("devgh.out")},
		} {
			say(x.state, x.account)
			if !hasText(tt, x.want) {
				t.Fatalf("%s %s: no %q: %q", lang, x.state, x.want, tt.Texts())
			}
		}
		click(t, tt, spoken(L, L.T("keep.edit.about", L.T("devgh.row")), L.T("devgh.out"), L.T("devgh.why")))
		q, _ := lastFrame[protocol.GitLogin](sent)
		if q.Action != "start" || q.Device != "nuc" || q.For != "" || app.nt.login != nil {
			t.Fatalf("%s: sign in there: %+v", lang, q)
		}
		app.Receive(protocol.ServerFrame{T: "git_login_state", State: "code", Code: "AB12-CD34", URL: "https://github.com/login/device", Device: "nuc", ClientID: q.ClientID})
		tt.Frame()
		if !hasText(tt, "AB12-CD34") {
			t.Fatalf("%s: no code: %q", lang, tt.Texts())
		}
		app.Receive(protocol.ServerFrame{T: "git_login_state", State: "signed_in", Account: "octo-demo", Device: "nuc", ClientID: q.ClientID})
		tt.Frame()
		if app.ghr.login != nil || !hasText(tt, L.T("devgh.as", "octo-demo")) {
			t.Fatalf("%s: signed in, not said: %q", lang, tt.Texts())
		}
	}
}

func TestSetFindGitHubSignIn(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := homeApp(t, lang, false)
		for _, q := range []string{"github 登录", "gh auth login", "私有仓库"} {
			if h := app.setFind(q); len(h) == 0 || h[0].e.id != "ghsign" {
				t.Fatalf("%s: %q doesn't find it first", lang, q)
			}
		}
	}
}

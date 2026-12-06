package views

import (
	"os"
	"strings"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// settings-mem-r2 (D-PENDING-SET2): the Nowledge Mem card says Nowledge Mem once, at its head; the
// steps a fresh person walks say what they do (登录 / Sign in, 我在 Nowledge Mem 里的名字 / My name in Nowledge Mem).
// The web's: apps/web/test/settings-mem-r2.test.ts.
func TestMemR2StepsNameMemOnce(t *testing.T) {
	o := memSetupOpts{Home: "hel", Partner: "小满"}
	walk := []struct {
		name string
		m    *protocol.MemView
		b    *protocol.BridgeView
	}{
		{"fresh", nil, &protocol.BridgeView{State: "install_mem", Home: "hel", CanRun: true}},
		{"fresh, a command", nil, &protocol.BridgeView{State: "install_mem", Home: "hel", Cmd: "pipx install nmem-cli"}},
		{"installing", nil, &protocol.BridgeView{State: "installing", Home: "hel"}},
		{"sign in", nil, &protocol.BridgeView{State: "sign_in", Home: "hel", Where: "cloud"}},
		{"sign in, used link", nil, &protocol.BridgeView{State: "sign_in", Home: "hel", SignIn: "used"}},
		{"sign in, not a link", nil, &protocol.BridgeView{State: "sign_in", Home: "hel", SignIn: "bad"}},
		{"signing in", nil, &protocol.BridgeView{State: "signing_in", Home: "hel"}},
		{"name waits", &protocol.MemView{State: "connected"}, &protocol.BridgeView{State: "ready", Home: "hel", Where: "cloud", Version: "0.10.125", Space: &protocol.BridgeSpace{ID: "p", Label: "Only me"}}},
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		w := func(m *memWord) string {
			if m == nil {
				return ""
			}
			return L.T(m.Key, m.Args...)
		}
		for _, c := range walk {
			v := memSetupOf(c.m, c.b, o)
			for _, s := range v.Steps {
				// The name step is the one that says where the name lives, so it stands alone
				// (every line names its subject): the brand stays there on purpose.
				if s.ID == "name" {
					continue
				}
				words := []string{w(&s.Title), w(s.Line), w(s.Also), w(s.Why)}
				if s.Account {
					words = append(words, L.T("mem.step.account.none"), L.T("mem.step.account.go"))
				}
				if s.Act == "sign_in" {
					words = append(words, L.T("bridge.mem.signin.get"), L.T("bridge.mem.signin.ph"))
				}
				for _, x := range words {
					// Nowledge Mem Cloud is where it lives, a place's own name (as a computer's), not the brand again.
					rest := strings.NewReplacer("Nowledge Mem Cloud", "", "Nowledge Mem Cloud", "").Replace(x)
					if strings.Contains(rest, "Nowledge Mem") {
						t.Errorf("%s %s, step %s: %q names Nowledge Mem again", lang, c.name, s.ID, x)
					}
				}
			}
		}
	}
	if got := i18n.New(i18n.ZH).T("mem.step.signin"); got != "登录" {
		t.Errorf("the sign-in step reads %q", got)
	}
	if got := i18n.New(i18n.EN).T("memsetup.name"); got != "My name in Nowledge Mem" {
		t.Errorf("the name step reads %q", got)
	}
}

// settings-mem-r2: a colleague's agents wear the generic clay token, the same overlapping pair as the
// person's own agents' coins; no drawn agent glyph is left among the coins.
func TestMemR2TeamTileIsClay(t *testing.T) {
	if coinArt("", false) != "token_ink" {
		t.Fatalf("an agent without a coin wears %q", coinArt("", false))
	}
	d470, _ := os.ReadFile("peers_d470.go")
	if !strings.Contains(string(d470), `a.tileRow(c, "rules-team", a.teamTile(c),`) {
		t.Error("同事的 agent should use teamTile")
	}
	peers, _ := os.ReadFile("peers.go")
	if strings.Contains(string(peers), "drawAgent") {
		t.Error("the drawn agent glyph is still drawn")
	}
	app, _ := iaApp(t, i18n.ZH)
	_ = app.teamTile // compiles: the shared pair tile
}

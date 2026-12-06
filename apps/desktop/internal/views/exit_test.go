package views

// D840 (issue #433): 出口 / Exit on a computer's card, under 上网's ⓘ: how
// Ducter's own browser there leaves it — direct (the default) or through a
// proxy, for every site or only the listed ones — and 出口的密码 / Exit
// passwords in Settings › 密码和银行卡. The tests drive a fake home: the
// block asks it when shown, Save sends one browser_exit, a refusal's
// problem is said in words, a Mac says 以后支持出口, and the passwords group
// never lets a password show.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=$PWD/../../../.shots/d840/mac go test ./internal/views -run TestD840ExitShots

import (
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// exitDev is a computer whose 上网 is Ducter's own browser, where an Exit
// can be set (a Linux server; darwin-arm64 says the Mac's own browser).
func exitDev(platform string) protocol.DeviceView {
	dv := entryHome()
	dv.Platform = platform
	dv.Abilities = []protocol.DeviceAbility{{ID: protocol.AbilityWeb, State: protocol.AbilityOn, Where: protocol.WhereDucter}}
	return dv
}

// exitViewApp is the app with one computer's card and its 上网 ⓘ open (the
// Exit block shown).
func exitViewApp(t *testing.T, lang i18n.Lang, dv protocol.DeviceView) (*App, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{dv}})
	app.Route = RouteDevices
	app.devState().card.sheet.info = "dev:" + dv.ID + "|web"
	return app, sent
}

// exitFrames draws a few frames of the app.
func exitFrames(tt *ui.Tester) {
	for i := 0; i < 4; i++ {
		tt.Frame()
		tt.Advance(300 * time.Millisecond)
	}
}

// formOf gets (creating) the Exit form state of one device's card.
func formOf(app *App, id string) *exitForm {
	if app.exit.forms == nil {
		app.exit.forms = map[string]*exitForm{}
	}
	f := app.exit.forms[id]
	if f == nil {
		f = &exitForm{mode: protocol.ExitModeDirect, scope: protocol.ExitScopeList}
		app.exit.forms[id] = f
	}
	return f
}

// exitAsks counts the browser_exit reads (no Exit) the app sent.
func exitAsks(sent *[]any) int {
	n := 0
	for _, f := range *sent {
		if r, ok := f.(protocol.BrowserExitReq); ok && r.Exit == nil {
			n++
		}
	}
	return n
}

// The block renders Direct by default, asks the home when shown (and again
// at most once a minute), and never asks for a Mac's own browser.
func TestD840ExitBlockSurfaces(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		t.Run(string(lang), func(t *testing.T) {
			L := i18n.New(lang)
			now := time.Date(2026, 11, 9, 8, 0, 0, 0, time.UTC)
			app, sent := exitViewApp(t, lang, exitDev("linux-x64"))
			app.Now = func() time.Time { return now }
			tt := ui.NewTesterWith(app.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			exitFrames(tt)
			for _, want := range []string{L.T("exit.title"), L.T("exit.about"), L.T("exit.direct"), L.T("exit.proxy"), L.T("exit.save"), L.T("exit.stays")} {
				if !hasText(tt, want) {
					t.Errorf("no %q in %q", want, tt.Texts())
				}
			}
			if n := exitAsks(sent); n != 1 {
				t.Fatalf("shown asks once, not every frame: %d in %v", n, *sent)
			}
			// Still within the minute: no second ask.
			exitFrames(tt)
			if n := exitAsks(sent); n != 1 {
				t.Fatalf("re-asked within a minute: %d", n)
			}
			// Past the minute, shown again: one more ask.
			now = now.Add(61 * time.Second)
			exitFrames(tt)
			if n := exitAsks(sent); n != 2 {
				t.Fatalf("didn't ask again after a minute: %d", n)
			}
			// A Mac's own browser gets an Exit later: the one line, no ask.
			app2, sent2 := exitViewApp(t, lang, exitDev("darwin-arm64"))
			tt2 := ui.NewTesterWith(app2.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			exitFrames(tt2)
			if !hasText(tt2, L.T("exit.later")) {
				t.Fatalf("a Mac says nothing about Exit: %q", tt2.Texts())
			}
			if hasText(tt2, L.T("exit.about")) || hasText(tt2, L.T("exit.save")) {
				t.Fatalf("a Mac draws the whole Exit block: %q", tt2.Texts())
			}
			if n := exitAsks(sent2); n != 0 {
				t.Fatalf("a Mac asks for an Exit: %d", n)
			}
		})
	}
}

// Through a proxy: address, scope and sites seed from the stored view;
// Save sends exactly one browser_exit with mode proxy and the trimmed
// sites; the answer says 好了, reseeds the form and drops the button.
func TestD840ExitBlockProxySave(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		t.Run(string(lang), func(t *testing.T) {
			L := i18n.New(lang)
			app, sent := exitViewApp(t, lang, exitDev("linux-x64"))
			tt := ui.NewTesterWith(app.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			exitFrames(tt)
			form := formOf(app, "local")
			form.mode = protocol.ExitModeProxy
			form.address = "  http://proxy.example.com:8080  "
			form.scope = protocol.ExitScopeList
			form.sites = "  github.com \n x.com  " // trimmed per line
			tt.Frame()
			if !hasText(tt, L.T("exit.address")) || !hasText(tt, L.T("exit.scope.listed")) || !hasText(tt, L.T("exit.sites")) {
				t.Fatalf("proxy form missing: %q", tt.Texts())
			}
			if err := tt.Click(L.T("exit.save")); err != nil {
				t.Fatalf("no Save to tap: %v", err)
			}
			exitFrames(tt)
			var reqs []protocol.BrowserExitReq
			for _, f := range *sent {
				if r, ok := f.(protocol.BrowserExitReq); ok && r.Exit != nil {
					reqs = append(reqs, r)
				}
			}
			if len(reqs) != 1 {
				t.Fatalf("Save sent %d browser_exit with an Exit: %v", len(reqs), *sent)
			}
			r := reqs[0]
			if r.Device != "local" || r.Exit.Mode != protocol.ExitModeProxy || r.Exit.Address != "http://proxy.example.com:8080" || r.Exit.Scope != protocol.ExitScopeList {
				t.Fatalf("proxy save wrong: %+v", r)
			}
			if got := strings.Join(r.Exit.Sites, ","); got != "github.com,x.com" {
				t.Fatalf("sites not trimmed: %q", got)
			}
			// The home's answer: 好了, the form reseeds from it, Save is off again.
			app.Receive(protocol.ServerFrame{T: "browser_exit", Device: "local", OK: true, Exit: &protocol.ExitView{
				Mode:  protocol.ExitModeProxy,
				Proxy: &protocol.ExitProxyView{Scheme: "http", Address: "http://proxy.example.com:8080", Host: "proxy.example.com", Port: 8080, Scope: protocol.ExitScopeList, Sites: []string{"github.com", "x.com"}},
			}})
			exitFrames(tt)
			if !hasText(tt, L.T("exit.saved")) {
				t.Fatalf("no 好了 after a save: %q", tt.Texts())
			}
			if f := formOf(app, "local"); f.address != "http://proxy.example.com:8080" || f.sites != "github.com\nx.com" {
				t.Fatalf("the answer didn't seed the form: %+v", f)
			}
			n := len(*sent)
			if err := tt.Click(L.T("exit.save")); err == nil {
				tt.Frame() // a disabled Save takes the tap and does nothing
			}
			if len(*sent) != n {
				t.Fatalf("a second save went out: %v", (*sent)[n:])
			}
		})
	}
}

// A refusal says its problem in the failed ink; a running browser says
// 下次打开时生效; a user name in the address switches 需要密码 / 密码已存.
func TestD840ExitBlockAnswers(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		t.Run(string(lang), func(t *testing.T) {
			L := i18n.New(lang)
			// Refused: what was typed stays, the why line shows, the button still lives.
			app, _ := exitViewApp(t, lang, exitDev("linux-x64"))
			tt := ui.NewTesterWith(app.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			exitFrames(tt)
			form := formOf(app, "local")
			form.mode, form.address = protocol.ExitModeProxy, "socks5://proxy.example.com:1080"
			app.Receive(protocol.ServerFrame{T: "browser_exit", Device: "local", OK: false, Problem: "socks5_password"})
			exitFrames(tt)
			if !hasText(tt, L.T("exit.why.socks5_password")) {
				t.Fatalf("the refusal isn't said: %q", tt.Texts())
			}
			if hasText(tt, L.T("exit.saved")) {
				t.Fatalf("a refusal says 好了: %q", tt.Texts())
			}
			// Unknown problem: the fallback line.
			app.Receive(protocol.ServerFrame{T: "browser_exit", Device: "local", OK: false, Problem: "not_browse"})
			exitFrames(tt)
			if !hasText(tt, L.T("exit.why.failed")) {
				t.Fatalf("an unknown problem isn't 再试一次: %q", tt.Texts())
			}
			// Running: the quiet line.
			app2, _ := exitViewApp(t, lang, exitDev("linux-x64"))
			tt2 := ui.NewTesterWith(app2.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			exitFrames(tt2)
			app2.S.BrowserExit = &protocol.ServerFrame{T: "browser_exit", Device: "local", Exit: &protocol.ExitView{Mode: protocol.ExitModeDirect, Running: true}}
			exitFrames(tt2)
			if !hasText(tt2, L.T("exit.next")) {
				t.Fatalf("no 下次打开时生效: %q", tt2.Texts())
			}
			if !hasText(tt2, L.T("exit.stays")) {
				t.Fatalf("no 只存在这台电脑上: %q", tt2.Texts())
			}
			// A user name in the address: 需要密码, and 打开密码和银行卡 goes there.
			app3, _ := exitViewApp(t, lang, exitDev("linux-x64"))
			tt3 := ui.NewTesterWith(app3.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			exitFrames(tt3)
			form3 := formOf(app3, "local")
			form3.mode, form3.address = protocol.ExitModeProxy, "http://me@proxy.example.com:8080"
			tt3.Frame()
			if !hasText(tt3, L.T("exit.password.need")) {
				t.Fatalf("no 需要密码: %q", tt3.Texts())
			}
			if err := tt3.Click(L.T("exit.password.open")); err != nil {
				t.Fatalf("no way to Passwords & cards: %v", err)
			}
			if app3.Route != RouteSettings || app3.settings.tab != TabAutofill {
				t.Fatalf("打开密码和银行卡 went elsewhere: %v %s", app3.Route, app3.settings.tab)
			}
			// The same address saved with its password kept: 密码已存, no button.
			app4, _ := exitViewApp(t, lang, exitDev("linux-x64"))
			tt4 := ui.NewTesterWith(app4.View, 1150, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			exitFrames(tt4)
			form4 := formOf(app4, "local")
			form4.mode, form4.address = protocol.ExitModeProxy, "http://me@proxy.example.com:8080"
			app4.S.BrowserExit = &protocol.ServerFrame{T: "browser_exit", Device: "local", OK: true, Exit: &protocol.ExitView{
				Mode:  protocol.ExitModeProxy,
				Proxy: &protocol.ExitProxyView{Scheme: "http", Address: "http://me@proxy.example.com:8080", Host: "proxy.example.com", Port: 8080, Username: "me", Scope: protocol.ExitScopeList, Sites: nil, PasswordKept: true},
			}}
			tt4.Frame()
			if !hasText(tt4, L.T("exit.password.kept")) {
				t.Fatalf("no 密码已存: %q", tt4.Texts())
			}
			if hasText(tt4, L.T("exit.password.need")) {
				t.Fatalf("says 需要密码 while kept: %q", tt4.Texts())
			}
			// A different address typed over it: 需要密码 again.
			formOf(app4, "local").address = "http://me@other.example.com:8080"
			tt4.Frame()
			if !hasText(tt4, L.T("exit.password.need")) {
				t.Fatalf("a changed address still says 密码已存: %q", tt4.Texts())
			}
		})
	}
}

// 出口的密码 / Exit passwords: the group after 密钥, a row per proxy (its
// host:port and user name, the used line, never the address's user name or
// a password), and a form whose Save sends saved_put with kind proxy.
func TestD840ExitPasswords(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		t.Run(string(lang), func(t *testing.T) {
			L := i18n.New(lang)
			at := time.Now().UTC().Format(time.RFC3339)
			proxies := []protocol.ProxyView{{
				ID: "p1", Kind: "proxy", Handle: "proxy:proxy.example.com:8080",
				Address: "http://me@proxy.example.com:8080", Host: "proxy.example.com", Port: 8080, Username: "me", AddedAt: at, UsedAt: at,
			}}
			saved := func(ok bool, reason, message string) protocol.ServerFrame {
				f := protocol.ServerFrame{T: "saved", OK: ok, Reason: reason, Message: message, SavedProxies: proxies}
				return f
			}
			// One proxy: the group, its row (host:port, user name, used line), the note.
			app, sent := iaApp(t, lang)
			app.Receive(protocol.ServerFrame{T: "saved", SavedProxies: proxies})
			app.openTab(TabAutofill)
			tt := ui.NewTesterWith(app.View, 1280, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			exitFrames(tt)
			all := strings.Join(tt.Texts(), " ")
			for _, want := range []string{L.T("af.proxies"), L.T("af.proxies.note"), "proxy.example.com:8080", "me"} {
				if !strings.Contains(all, want) {
					t.Errorf("no %q in %q", want, tt.Texts())
				}
			}
			usedWord := "用过"
			if lang == i18n.EN {
				usedWord = "Used"
			}
			if !strings.Contains(all, usedWord) {
				t.Errorf("no used line in %q", tt.Texts())
			}
			// The row tells the host and the user name apart — never the address whole
			// (its "me@" is private in a way) and never a password word of its own.
			if strings.Contains(all, "me@proxy") {
				t.Errorf("the row shows the whole address: %q", tt.Texts())
			}
			if !hasText(tt, L.T("af.proxy.add")) {
				t.Errorf("no add row with one kept: %q", tt.Texts())
			}
			// Empty: the add row says what the group is for.
			app2, _ := iaApp(t, lang)
			app2.Receive(protocol.ServerFrame{T: "saved"})
			app2.openTab(TabAutofill)
			tt2 := ui.NewTesterWith(app2.View, 1280, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			exitFrames(tt2)
			if !hasText(tt2, L.T("af.proxy.add")) || !hasText(tt2, L.T("af.proxy.why")) {
				t.Fatalf("empty group lacks its add row: %q", tt2.Texts())
			}
			// Edit: the form, a masked password, the note, Remove with the confirm.
			app.af.editing = "proxy:p1"
			app.af.proxyAddress = proxies[0].Address
			tt.Frame()
			for _, want := range []string{L.T("af.proxy.address"), L.T("af.proxy.password"), L.T("af.proxy.note"), L.T("af.save"), L.T("af.remove")} {
				if !hasText(tt, want) {
					t.Fatalf("proxy form: no %q in %q", want, tt.Texts())
				}
			}
			// Save an edit with an empty password: it keeps the kept one (no password sent).
			app.af.proxyAddress, app.af.proxyPassword = " http://me@proxy.example.com:8080 ", ""
			tt.Frame()
			if err := tt.Click(L.T("af.save")); err != nil {
				t.Fatalf("no Save to tap: %v", err)
			}
			exitFrames(tt)
			var puts []protocol.SavedPut
			for _, f := range *sent {
				if r, ok := f.(protocol.SavedPut); ok {
					puts = append(puts, r)
				}
			}
			if len(puts) != 1 {
				t.Fatalf("Save sent %d saved_put: %v", len(puts), *sent)
			}
			put := puts[0]
			if put.T != "saved_put" || put.Item.Kind != "proxy" || put.Item.ID != "p1" || put.Item.Address != "http://me@proxy.example.com:8080" || put.Item.Password != "" {
				t.Fatalf("proxy edit wrong: %+v", put)
			}
			// The answer: the form closes, the row shows, and the password never shows.
			app.Receive(saved(true, "", ""))
			exitFrames(tt)
			if app.af.editing != "" {
				t.Fatalf("the form stays open after its save: %q", app.af.editing)
			}
			if strings.Contains(strings.Join(tt.Texts(), " "), "s3cret") {
				t.Fatalf("a password shows: %q", tt.Texts())
			}
			// With a password on an add, it goes once.
			app.af.editing, app.af.proxyAddress, app.af.proxyPassword = "proxy:new", "http://you@proxy.example.com:8443", "s3cret"
			app.af.sentAt = time.Time{}
			tt.Frame()
			if err := tt.Click(L.T("af.save")); err != nil {
				t.Fatalf("no Save for a new proxy: %v", err)
			}
			exitFrames(tt)
			puts = nil
			for _, f := range *sent {
				if r, ok := f.(protocol.SavedPut); ok {
					puts = append(puts, r)
				}
			}
			if len(puts) != 2 || puts[1].Item.Kind != "proxy" || puts[1].Item.ID != "" || puts[1].Item.Address != "http://you@proxy.example.com:8443" || puts[1].Item.Password != "s3cret" {
				t.Fatalf("a new proxy wrong: %+v", puts)
			}
			// A refusal is said under the form, in the failed ink's words.
			app.af.editing, app.af.proxyAddress, app.af.proxyPassword = "proxy:new", "http://you@proxy.example.com:8443", "s3cret"
			app.af.sentAt = time.Time{}
			tt.Frame()
			app.Receive(protocol.ServerFrame{T: "saved", OK: false, Reason: "invalid", Code: "proxy_user", Message: "the address needs a user name"})
			tt.Frame() // the refusal's own layout settles before the tap
			if err := tt.Click(L.T("af.save")); err != nil {
				t.Fatalf("no Save for the refused one: %v", err)
			}
			exitFrames(tt)
			// Settings pass 9: in the person's words, under the address, never the home's English.
			if !hasText(tt, L.T("af.err.proxy_user")) || hasText(tt, "the address needs a user name") || hasText(tt, L.T("af.err.invalid")) {
				t.Fatalf("a refusal isn't said in the person's words: %q", tt.Texts())
			}
		})
	}
}

// ---------- shots (DUCTER_SHOTS=1) ----------

// exitShotApp is the app for one shot state: the devices states draw the
// 上网 ⓘ's Exit block on a Linux server; the proxies states draw Settings
// › 密码和银行卡's Exit passwords group.
func exitShotApp(t *testing.T, lang i18n.Lang, state string) (*App, *[]any) {
	t.Helper()
	if strings.HasPrefix(state, "proxies-") {
		app, sent := iaApp(t, lang)
		at := time.Now().UTC().Format(time.RFC3339)
		switch state {
		case "proxies-empty":
			app.Receive(protocol.ServerFrame{T: "saved"})
		default:
			app.Receive(protocol.ServerFrame{T: "saved", SavedProxies: []protocol.ProxyView{{
				ID: "p1", Kind: "proxy", Handle: "proxy:proxy.example.com:8080",
				Address: "http://me@proxy.example.com:8080", Host: "proxy.example.com", Port: 8080, Username: "me", AddedAt: at, UsedAt: at,
			}}})
		}
		app.openTab(TabAutofill)
		return app, sent
	}
	dv := exitDev("linux-x64")
	if state == "darwin" {
		dv = exitDev("darwin-arm64")
	}
	switch state {
	case "saved", "running":
		dv.Exit = &protocol.ExitView{Mode: protocol.ExitModeProxy, Proxy: &protocol.ExitProxyView{
			Scheme: "http", Address: "http://proxy.example.com:8080", Host: "proxy.example.com", Port: 8080,
			Scope: protocol.ExitScopeList, Sites: []string{"github.com", "x.com"},
		}}
		if state == "running" {
			dv.Exit.Running = true
		}
	default:
	}
	app, sent := exitViewApp(t, lang, dv)
	switch state {
	case "proxy-listed", "proxy-all", "refused":
		f := formOf(app, "local")
		f.mode = protocol.ExitModeProxy
		f.address = "http://proxy.example.com:8080"
		if state == "proxy-all" {
			f.scope = protocol.ExitScopeAll
		} else {
			f.scope = protocol.ExitScopeList
			f.sites = "github.com\nx.com\ngoogle.com"
		}
		if state == "refused" {
			f.address = "socks5://proxy.example.com:1080"
			app.S.BrowserExit = &protocol.ServerFrame{T: "browser_exit", Device: "local", OK: false, Problem: "socks5_password"}
		}
	case "saved":
		app.S.BrowserExit = &protocol.ServerFrame{T: "browser_exit", Device: "local", OK: true, Exit: dv.Exit}
	case "running":
		app.S.BrowserExit = &protocol.ServerFrame{T: "browser_exit", Device: "local", Exit: dv.Exit}
	}
	return app, sent
}

// exitShotScroll brings the shot's head (the Exit block's, or the Exit
// passwords group's) just under the title bar.
func exitShotScroll(t *testing.T, app *App, tt *ui.Tester) {
	t.Helper()
	head := app.L.T("exit.title")
	if app.Route == RouteSettings {
		head = app.L.T("af.proxies")
	}
	if r, ok := tt.Find(head); ok {
		tt.Scroll(r.X+r.W/2, r.Y+r.H/2, 0, r.Y-float32(ChromeH)-60)
	}
	tt.Frame()
	tt.Advance(300 * time.Millisecond)
}

// DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=$PWD/../../../.shots/d840/mac go test ./internal/views -run TestD840ExitShots
func TestD840ExitShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	states := []string{"direct", "proxy-listed", "proxy-all", "saved", "refused", "running", "darwin", "proxies-empty", "proxies-one"}
	if ss := os.Getenv("DUCTER_SHOTS_STATES"); ss != "" {
		states = splitCSV(ss)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, w := range []int{1000, 1400} {
				for _, state := range states {
					app, _ := exitShotApp(t, lang, state)
					tt := ui.NewTesterWith(app.View, w, 1500, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.SetDark(dark)
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					exitFrames(tt)
					exitShotScroll(t, app, tt)
					shotTester(t, tt, fmt.Sprintf("mac-exit-%s-%d-%s-%s", state, w, lang, mode))
				}
			}
		}
	}
}

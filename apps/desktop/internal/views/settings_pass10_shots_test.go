package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// TestSettingsPass10Shots shoots the Mac's side of Settings pass 10 against a demo core
// (DUCTER_SHELL_URL, apps/web/demo-settings-real.ts with DEMO_PARTNERS=1): Passwords & cards'
// forms (a Save with every field still empty, a sign-in's and a card's own name, the proxy form),
// then the panes the coverage map lists as least walked: Overview, To-do sources, Plugins and
// Find a setting. Headless (the test window, never the screen).
//
//	DUCTER_SHELL_URL=ws://127.0.0.1:7951/ws DUCTER_SHOTS_DIR=.shots/settings-pass10/after/mac \
//	  DUCTER_SHOTS_SCALE=2 go test ./internal/views -run TestSettingsPass10Shots
func TestSettingsPass10Shots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	if os.Getenv("DUCTER_SHOTS_SCALE") == "2" {
		h.tt.SetScale(2)
	}
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	settle := func() {
		for i := 0; i < 8; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	shoot := func(state string, w, height int) {
		h.tt.SetSize(w, height)
		settle()
		name := fmt.Sprintf("mac-%s-%d-%s-%s", state, w, lang, paper)
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, h.tt.Image())
		f.Close()
		_ = os.WriteFile(filepath.Join(dir, name+".txt"), []byte(strings.Join(h.tt.Texts(), "\n")), 0o644)
	}
	widths := []int{1000, 1150, 1400}
	s := &h.app.af
	h.app.openTab(TabAutofill)
	h.until("saved", func() bool { return h.app.S.Saved != nil })
	// A new sign-in whose Save was tapped with nothing typed: every field says it.
	h.app.afEdit("signin", nil)
	s.missing = "af.signin.site af.signin.user af.signin.password"
	for _, w := range widths {
		shoot("af-signin-empty", w, 1400)
	}
	// A sign-in's edit (its own name, when it has one, in 叫它什么).
	for _, x := range h.app.S.Saved.SavedItems {
		if x.Kind == "signin" {
			h.app.afEdit("signin", &x)
			break
		}
	}
	for _, w := range widths {
		shoot("af-signin-edit", w, 1400)
	}
	// A card's edit.
	for _, x := range h.app.S.Saved.SavedItems {
		if x.Kind == "card" {
			h.app.afEdit("card", &x)
			break
		}
	}
	for _, w := range widths {
		shoot("af-card-edit", w, 1500)
	}
	// A new Exit password (its example said once).
	h.app.proxyEdit(nil)
	for _, w := range widths {
		shoot("af-proxy-new", w, 1700)
	}
	s.editing = ""
	h.app.clearForm()
	// A sign-in saved for real against the demo home: the list gains its row, and the partner's word
	// stands under Sign-ins once the home's frame shows it.
	h.app.afEdit("signin", nil)
	label := "GitHub (work)"
	h.app.send(protocol.SavedPut{T: "saved_put", Item: protocol.SavedInput{Kind: "signin", Site: "github.com", Username: "wey-gu", Password: "x", Label: &label}})
	s.sentAt, s.saidKey, s.saidWas = h.app.Now(), "af-signins", autospace(h.app.L.T("said.af.signin", "github.com"))
	h.until("saved", func() bool { return s.sentAt.IsZero() || len(h.app.S.Saved.SavedItems) > 5 })
	for _, w := range widths {
		shoot("af-said", w, 1400)
	}
	// The least walked: Overview, To-do sources, Plugins, Find a setting.
	for _, p := range []struct {
		tab    string
		height int
	}{{TabHome, 1300}, {TabTodos, 1500}, {TabPlugins, 1700}} {
		h.app.openTab(p.tab)
		settle()
		for _, w := range widths {
			shoot(p.tab, w, p.height)
		}
	}
	h.app.openTab(TabHome)
	for _, q := range []string{"密码", "quiet", "火箭"} {
		h.app.sf.q = q
		for _, w := range []int{1000, 1400} {
			shoot("find-"+map[string]string{"密码": "zh", "quiet": "en", "火箭": "none"}[q], w, 1100)
		}
	}
	h.app.sf.q = ""
}

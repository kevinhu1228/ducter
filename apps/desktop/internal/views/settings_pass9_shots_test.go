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

// TestSettingsPass9Shots shoots the Mac's side of Settings pass 9 against a demo core
// (DUCTER_SHELL_URL, apps/web/demo-settings-real.ts with DEMO_PARTNERS=1): Passwords & cards'
// forms with a Save that can't go yet and a card that doesn't add up, a partner's edit, the
// home's card in Where it runs, Partner's More. Headless (the test window, never the screen).
//
//	DUCTER_SHELL_URL=ws://127.0.0.1:7951/ws DUCTER_SHOTS_DIR=.shots/settings-pass9/after/mac \
//	  DUCTER_SHOTS_SCALE=2 go test ./internal/views -run TestSettingsPass9Shots
func TestSettingsPass9Shots(t *testing.T) {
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
	// Passwords & cards: a new card that doesn't add up (its number's check digit, a month 13).
	h.app.openTab(TabAutofill)
	h.until("saved", func() bool { return h.app.S.Saved != nil })
	h.app.afEdit("card", nil)
	s.number, s.exp, s.name = "4242 4242 4242 4241", "13/29", "Wey Gu"
	for _, w := range widths {
		shoot("af-card-bad", w, 1500)
	}
	// A sign-in whose Save was tapped with the user name and password still empty.
	h.app.afEdit("signin", nil)
	s.site = "github.com"
	s.missing = "af.signin.user"
	for _, w := range widths {
		shoot("af-signin-missing", w, 1300)
	}
	// The home refused (an expired card): its words under the expiry, never the home's English.
	h.app.afEdit("card", nil)
	s.number, s.exp, s.name = "4242 4242 4242 4242", "12/30", "Wey Gu"
	s.sentAt = h.app.Now()
	h.app.Receive(protocol.ServerFrame{T: "saved", OK: false, Reason: "invalid", Code: "card_expired", Message: "that card has expired", SavedItems: h.app.S.Saved.SavedItems, SavedDetails: h.app.S.Saved.SavedDetails, KeptIn: h.app.S.Saved.KeptIn})
	for _, w := range widths {
		shoot("af-card-refused", w, 1500)
	}
	s.editing, s.sentAt = "", time.Time{}
	h.app.clearForm()
	// A partner's edit (the second partner), and Partner's More.
	h.app.openTab(TabPartner)
	settle()
	if ps := h.app.S.Partners; len(ps) > 1 {
		p := ps[1]
		h.app.partners.editing, h.app.partners.editName, h.app.partners.editAbout = p.ID, p.Name, p.About
	}
	for _, w := range widths {
		shoot("partner-edit", w, 2200)
	}
	h.app.partners.editing = ""
	// The home's card in Where it runs.
	h.app.OpenDevices()
	h.until("devices", func() bool { return len(h.app.S.Devices) > 0 })
	for _, d := range h.app.S.Devices {
		if d.Home {
			h.app.devState().sel = d.ID
		}
	}
	for _, w := range widths {
		shoot("dev-home", w, 1400)
	}
}

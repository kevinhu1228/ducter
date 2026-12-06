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

// TestLeftovers1207Shots shoots the panes the settings leftovers of 2026-12-07 touch (D-PENDING-SET9)
// against a demo core (DUCTER_SHELL_URL, apps/web/demo-settings-real.ts with DEMO_PARTNERS=1
// DEMO_USAGE=1 DEMO_AUTOUPDATE=0): Where it runs, Chat apps, Agent messaging, Accounts, Sign-ins and
// cards (a long name saved, and the add form). Headless (the test window, never the screen).
//
//	DUCTER_SHELL_URL=ws://127.0.0.1:7951/ws DUCTER_SHOTS_DIR=.shots/settings-leftovers-1207/after/mac \
//	  DUCTER_SHOTS_SCALE=2 go test ./internal/views -run TestLeftovers1207Shots
func TestLeftovers1207Shots(t *testing.T) {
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
	shoot := func(state string) {
		for _, w := range []int{1000, 1400} {
			h.tt.SetSize(w, 1500)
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
	}
	for _, tab := range []string{TabRun, TabChats, TabPeers, TabAccounts, TabAutofill} {
		h.app.openTab(tab)
		shoot(tab)
	}
	long := "家里那台路由器的管理后台（客厅书架上那台，备用的那个账号，别和公司那台搞混了），密码记在书房抽屉里那个蓝色本子的最后一页"
	if lang == i18n.EN {
		long = "The router admin page for the one on the living room shelf (spare account, not the office one), the password is on the last page of the blue notebook"
	}
	h.app.openTab(TabAutofill)
	h.app.send(protocol.SavedPut{T: "saved_put", Item: protocol.SavedInput{Kind: "signin", Site: "192.168.1.1", Username: "admin", Password: "x", Label: &long}})
	settle()
	shoot("autofill-long")
	h.app.afEdit("signin", nil)
	shoot("autofill-form")
}

// TestLeftovers1207ViewerShots: the picture viewer at 1000 and 1400, zh and en, light and dark.
//
//	DUCTER_LEFTOVER_VIEWER=.shots/settings-leftovers-1207/after/mac go test ./internal/views -run TestLeftovers1207ViewerShots
func TestLeftovers1207ViewerShots(t *testing.T) {
	dir := os.Getenv("DUCTER_LEFTOVER_VIEWER")
	if dir == "" {
		t.Skip("DUCTER_LEFTOVER_VIEWER not set")
	}
	os.MkdirAll(dir, 0o755)
	fixture := os.Getenv("DUCTER_VIEWER_FIXTURE")
	if fixture == "" {
		fixture = filepath.Join("..", "..", "..", "..", ".shots", "viewer", "fixtures", "sonoma.jpg")
	}
	pic, err := os.ReadFile(fixture)
	if err != nil {
		t.Skip("no picture fixture")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, w := range []int{1000, 1400} {
				app, _, h := mediaApp(t, lang)
				ref := h.put(pic, "", "sonoma.jpg")
				app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
					mev(1, time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: "照片", Media: []protocol.MediaRef{ref, ref}}),
				}})
				app.OpenViewer("conv", ref.ID)
				tt := mediaTester(app, w, 900)
				tt.SetScale(2)
				tt.SetDark(dark)
				app.Now = tt.Now
				for i := 0; i < 6; i++ {
					tt.Frame()
					tt.Advance(200 * time.Millisecond)
				}
				theme := "light"
				if dark {
					theme = "dark"
				}
				f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-viewer-%d-%s-%s.png", w, lang, theme)))
				if err != nil {
					t.Fatal(err)
				}
				png.Encode(f, tt.Image())
				f.Close()
			}
		}
	}
}

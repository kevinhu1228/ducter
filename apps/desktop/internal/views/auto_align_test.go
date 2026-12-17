package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1069: the Autos an agent hands work to, in Settings › Agent messaging, are Autos: one word,
// the Auto's mark and its card's line, never its brief.
func d1069Frame() protocol.ServerFrame {
	f := settingsFrame()
	f.Settings.Peers = &protocol.Peers{Reach: "own", Trusted: []string{}, Muted: []string{}}
	f.Bridge = &protocol.BridgeView{State: "connected"}
	return f
}

func d1069Settings(app *App) {
	now := app.Now()
	looked := now.Add(-12 * time.Minute).UTC().Format(time.RFC3339Nano)
	next := now.Add(40 * time.Minute).UTC().Format(time.RFC3339Nano)
	brief := "Only wey-gu's yes makes this do more. Kept with the neo-corp-auto skill: read it before you run, schedule, copy or change this file."
	app.S.Helpers = []protocol.HelperView{
		{ID: "h1", Name: "Nowledge Mem PR Babysitter", About: brief, State: "on", Mem: "ready", Open: 1, Week: 70},
		{ID: "h2", Name: "mem-release", About: brief, State: "on", Mem: "ready", Open: 2, Week: 11},
		{ID: "h3", Name: "报销核对", About: "帮我照看报销，名字叫「报销核对」，收件地址用 expense-claims。", State: "stopped", Mem: "ready", Week: 3},
	}
	app.S.OnHand = &protocol.OnHand{Keeps: []protocol.KeepSheet{
		{ID: "kp_pr", Title: "Nowledge Mem PR Babysitter", Life: "on", Run: "perItem", Wakes: []protocol.KeepWake{{Kind: "arrives"}}, Running: true, Address: &protocol.KeepAddress{Name: "Nowledge Mem PR Babysitter", Mem: "ready"}},
		{ID: "kp_rel", Title: "mem-release", Life: "on", Run: "perItem", Wakes: []protocol.KeepWake{{Kind: "arrives"}}, NextAt: next, Address: &protocol.KeepAddress{Name: "mem-release", Mem: "ready"}},
		{ID: "kp_exp", Title: "报销核对", Life: "paused", Run: "perItem", Wakes: []protocol.KeepWake{{Kind: "arrives"}}, Address: &protocol.KeepAddress{Name: "报销核对", Mem: "ready"}},
		{ID: "kp_sync", Title: "auto-sync", Life: "on", Run: "fresh", Wakes: []protocol.KeepWake{{Kind: "changes"}}, LookedAt: looked, NextAt: next},
	}}
}

func TestAgentMessagingSaysAutoNeverTheBrief(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := iaApp(t, lang)
		app.Status = client.Connected
		app.Receive(d1069Frame())
		d1069Settings(app)
		app.openTab(TabPeers)
		tt := ui.NewTester(app.View, 1150, 2600)
		tt.Frame()
		all := strings.Join(tt.Texts(), "\n")
		if !strings.Contains(all, app.L.T("peers.helpers.title")) || !strings.Contains(app.L.T("peers.helpers.title"), "Auto") {
			t.Fatalf("%s: the section isn't named for Autos: %q", lang, app.L.T("peers.helpers.title"))
		}
		if strings.Contains(all, "neo-corp-auto") || strings.Contains(all, "收件地址用") {
			t.Fatalf("%s: an Auto's brief shows in Settings", lang)
		}
		if !strings.Contains(all, app.L.T("keep.beat.running")) {
			t.Fatalf("%s: a row doesn't say its card's line", lang)
		}
		for _, w := range []string{"帮手", "helper", "Helper"} {
			if strings.Contains(all, w) {
				t.Fatalf("%s: %q still shows", lang, w)
			}
		}
	}
}

// D1069: a resting Auto that wakes on a change says it looked, never a blank or a next round.
func TestRestingWatchSaysItLooked(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	d1069Settings(app)
	k := &app.S.OnHand.Keeps[3]
	got := app.keepBeat(k)
	if !strings.Contains(got, "看过，没有新的") {
		t.Fatalf("a watching Auto at rest says %q", got)
	}
}

func TestD1069Shots(t *testing.T) {
	dir := os.Getenv("DUCTER_D1069_SHOTS")
	if dir == "" {
		t.Skip("set DUCTER_D1069_SHOTS to a folder")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, mode := range []string{"light", "dark"} {
			for _, w := range []int{1000, 1400} {
				app, _ := iaApp(t, lang)
				app.Status = client.Connected
				app.LocaleFixed = true
				app.Local.SetAppearance(mode)
				app.Receive(d1069Frame())
				app.Receive(protocol.ServerFrame{T: "themes", Themes: &protocol.ThemesFrame{Active: "pebble"}})
				d1069Settings(app)
				app.openTab(TabPeers)
				tt := ui.NewTester(app.View, w, 2600)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(300 * time.Millisecond)
				}
				head, ok := tt.Find(app.L.T("peers.helpers.title"))
				foot, ok2 := tt.Find(app.L.T("peers.helpers.foot"))
				if !ok || !ok2 {
					t.Fatalf("no Autos section in %q", tt.Texts())
				}
				var img image.Image = tt.Image()
				s := float32(img.Bounds().Dx()) / float32(w)
				if sub, ok := img.(interface {
					SubImage(r image.Rectangle) image.Image
				}); ok {
					img = sub.SubImage(image.Rect(0, int((head.Y-24)*s), img.Bounds().Dx(), int((foot.Y+foot.H+32)*s)))
				}
				f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-autos-%d-%s-%s.png", w, lang, mode)))
				if err != nil {
					t.Fatal(err)
				}
				_ = png.Encode(f, img)
				f.Close()
			}
		}
	}
}

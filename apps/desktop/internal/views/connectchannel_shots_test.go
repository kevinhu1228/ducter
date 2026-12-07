package views

import (
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// D-PENDING-INAPP (design/channels.md §18.2): an Auto's 群 / Chat groups row on the Mac, closed and
// opened, at 1000 and 1400. A live run only, against apps/web/demo-connect-channel.ts:
//
//	DUCTER_PORT=7651 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_STATE=none bun apps/web/demo-connect-channel.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7651/ws DUCTER_SHELL_LANG=zh DEMO_STATE=none \
//	  DUCTER_SHOTS_DIR=<.shots/connect-channel/mac> [DUCTER_SHOTS_DARK=1] go test ./internal/views -run ConnectChannelShots -count=1
func TestConnectChannelShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	state := os.Getenv("DEMO_STATE")
	if state == "" {
		state = "none"
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil && len(h.app.S.OnHand.Keeps) > 0 })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.tt.SetPreferences(ui.Preferences{ReduceMotion: true})
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	settle := func() {
		for i := 0; i < 10; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	save := func(file string, img image.Image) {
		f, err := os.Create(filepath.Join(dir, file))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, img)
		f.Close()
	}
	crop := func(name string, width int, r image.Rectangle) {
		src := h.tt.Image()
		r = r.Intersect(src.Bounds())
		out := image.NewRGBA(image.Rect(0, 0, r.Dx()*2, r.Dy()*2))
		for y := 0; y < r.Dy(); y++ {
			for x := 0; x < r.Dx(); x++ {
				draw.Draw(out, image.Rect(x*2, y*2, x*2+2, y*2+2), &image.Uniform{src.At(r.Min.X+x, r.Min.Y+y)}, image.Point{}, draw.Src)
			}
		}
		save(fmt.Sprintf("mac-%s-%d-%s-%s.png", name, width, lang, paper), out)
	}
	var auto string
	for _, k := range h.app.S.OnHand.Keeps {
		if k.Run == "perItem" {
			auto = k.ID
		}
	}
	if auto == "" {
		t.Fatal("no Auto in the demo")
	}
	h.app.Route = RouteOnHand
	h.app.openKeep(auto)
	h.until("page", func() bool { return h.app.S.KeepPages[auto] != nil && h.app.S.KeepPages[auto].Groups != nil })
	label := h.app.L.T("keep.rule.groups")
	closed := map[string]string{"none": "not-connected", "connected": "connected", "update": "needs-update-closed", "off": "slack-off-closed"}[state]
	opened := map[string]string{"none": "picker", "connected": "connected-open", "update": "needs-update", "off": "slack-off"}[state]
	shoot := func(name string, width int) {
		settle()
		r, ok := h.tt.Find(label)
		if !ok {
			t.Errorf("%s %d: no %q label", name, width, label)
			return
		}
		y := int(r.Y) - 16
		crop(name, width, image.Rect(width-372, y, width-4, y+860))
	}
	for _, width := range []int{1000, 1400} {
		h.app.oh.keep.edit.open = ""
		h.tt.SetSize(width, 1500)
		h.tt.Move(2, 2)
		settle()
		save(fmt.Sprintf("mac-%s-page-%d-%s-%s.png", closed, width, lang, paper), h.tt.Image())
		shoot(closed, width)
		// Opened: the picker, or why there is none.
		h.app.oh.keep.edit.open = "groups"
		h.app.groupsOpen(h.app.S.KeepPages[auto])
		h.until("chat groups", func() bool { return !h.app.oh.keep.groups.loading || h.app.groupsFrame() != nil })
		shoot(opened, width)
		if state == "none" {
			// A channel the app isn't in: its /invite line and link; then one it is in.
			h.app.oh.keep.groups.pick = "C0A1RANDOM1"
			shoot("bot-not-in-channel", width)
			h.app.oh.keep.groups.pick = "C0CQWUN1K7S"
			shoot("picked", width)
			h.app.oh.keep.groups.pick, h.app.oh.keep.groups.q = "", "rel"
			shoot("search", width)
		}
		if state == "connected" {
			for _, g := range h.app.S.KeepPages[auto].Groups.List {
				h.app.oh.keep.groups.removing = g.ID
			}
			shoot("remove-ask", width)
		}
	}
}

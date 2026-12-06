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

// D839: the Mac's card for a teammate's ask to hand work to an Auto (接下 / 以后 {name} 交来的都接 /
// 先不) and the Auto's page with the quiet rule (谁交来的都接 › 以后 {name} 交来的都接), at 1000 and
// 1400, zh and en, light and dark. The home is apps/web/demo-team-hand.ts:
//
//	DUCTER_PORT=7622 DEMO_LANG=zh bun apps/web/demo-team-hand.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7622/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/team-hand/mac/light> \
//	  go test ./internal/views -run D837Shots -count=1
//	DUCTER_SHELL_URL=... DUCTER_SHOTS_DARK=1 DUCTER_SHOTS_DIR=<.shots/team-hand/mac/dark> ...
func TestD837Shots(t *testing.T) {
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
	h.until("card", func() bool {
		for _, d := range h.app.S.Decisions {
			if d.HandFrom != nil {
				return true
			}
		}
		return false
	})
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
	var sitter string
	for _, k := range h.app.S.OnHand.Keeps {
		if k.Run == "perItem" {
			sitter = k.ID
		}
	}
	if sitter == "" {
		t.Fatal("no helper Keep in the demo")
	}
	for _, width := range []int{1000, 1400} {
		h.tt.SetSize(width, 1400)
		// The card, in the conversation (the home's own words are not needed: the card stands alone).
		h.app.Route = RouteConversation
		settle()
		save(fmt.Sprintf("mac-card-%d-%s-%s.png", width, lang, paper), h.tt.Image())
		// The Auto's page: the rule at rest, then opened to 移除 / Remove.
		h.app.Route = RouteOnHand
		h.app.openKeep(sitter)
		h.until("page", func() bool { return h.app.S.KeepPages[sitter] != nil })
		settle()
		save(fmt.Sprintf("mac-rule-%d-%s-%s.png", width, lang, paper), h.tt.Image())
		// A 2x crop of the rule row (the quiet line with its 移除).
		if width == 1000 {
			src := h.tt.Image()
			r := image.Rect(0, 620, 1000, 980).Intersect(src.Bounds())
			out := image.NewRGBA(image.Rect(0, 0, r.Dx()*2, r.Dy()*2))
			for y := 0; y < r.Dy(); y++ {
				for x := 0; x < r.Dx(); x++ {
					draw.Draw(out, image.Rect(x*2, y*2, x*2+2, y*2+2), &image.Uniform{src.At(r.Min.X+x, r.Min.Y+y)}, image.Point{}, draw.Src)
				}
			}
			save(fmt.Sprintf("mac-rule-2x-%d-%s-%s.png", width, lang, paper), out)
		}
		page := h.app.S.KeepPages[sitter]
		var ruleID string
		if len(page.TakesFrom) > 0 {
			ruleID = page.TakesFrom[0].ID
		}
		if ruleID == "" {
			t.Fatal("no takesFrom rule in the demo")
		}
		h.app.oh.keep.edit.open = "takes:" + ruleID
		settle()
		save(fmt.Sprintf("mac-rule-open-%d-%s-%s.png", width, lang, paper), h.tt.Image())
		h.app.oh.keep.edit.open = ""
	}
}

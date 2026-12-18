package views

import (
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// D967: the stand-in on the Mac, at 1000 and 1400, with 2x crops: the answer on the partner's side
// (answered, why), the ready card (ready), the week's reveal (reveal), and 你交给它的 (kinds). A live
// run only, against the demo home:
//
//	DUCTER_PORT=7967 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_STANDIN_STAGE=answered bun apps/web/demo-stand-in.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7967/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_STAGE=answered DUCTER_SHOTS_DIR=<.shots/stand-in/mac> \
//	  [DUCTER_SHOTS_DARK=1] go test ./internal/views -run D967Shots -count=1
func TestD967Shots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	stage := os.Getenv("DUCTER_SHOTS_STAGE")
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil && len(h.app.S.Decisions) > 0 })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.tt.SetPreferences(ui.Preferences{ReduceMotion: true})
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	settle := func() {
		for i := 0; i < 12; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(400 * time.Millisecond)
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
	crop := func(file string, r image.Rectangle) {
		src := h.tt.Image()
		r = r.Intersect(src.Bounds())
		out := image.NewRGBA(image.Rect(0, 0, r.Dx()*2, r.Dy()*2))
		for y := 0; y < r.Dy(); y++ {
			for x := 0; x < r.Dx(); x++ {
				draw.Draw(out, image.Rect(x*2, y*2, x*2+2, y*2+2), &image.Uniform{src.At(r.Min.X+x, r.Min.Y+y)}, image.Point{}, draw.Src)
			}
		}
		save(file, out)
	}
	// find is the first text on screen that starts with s (labels are matched whole).
	find := func(s string) (ui.Rect, bool) {
		for _, x := range h.tt.Texts() {
			if strings.Contains(x, s) {
				return h.tt.Find(x)
			}
		}
		return ui.Rect{}, false
	}
	// around crops from the first of `from` found to the last of `to`, the window's width.
	around := func(file string, w int, from, to []string) {
		var top, bottom float32 = -1, -1
		for _, s := range from {
			if r, ok := find(s); ok && (top < 0 || r.Y < top) {
				top = r.Y
			}
		}
		for _, s := range to {
			if r, ok := find(s); ok && r.Y+r.H > bottom {
				bottom = r.Y + r.H
			}
		}
		if top < 0 || bottom <= top {
			t.Logf("%s: not found in %q", file, h.tt.Texts())
			return
		}
		// 16px past the block: a bubble's text sits 24px inside its edge, a button's label 10px.
		crop(file, image.Rect(0, int(top)-24-16, w, int(bottom)+10+16))
	}
	L := h.app.L
	// tall gives the conversation room, so the card's last line never sits under the composer.
	tall := func(w int) { h.tt.SetSize(w, 1800); settle() }
	first := []rune(L.T("standin.first"))[:8]
	q := map[i18n.Lang]string{i18n.ZH: "rc2 的 Windows 安装包还在排队", i18n.EN: "The Windows installer for rc2"}[lang]
	q2 := map[i18n.Lang]string{i18n.ZH: "装 sharp 用 npm 还是 pnpm", i18n.EN: "Install sharp with npm or pnpm"}[lang]
	for _, w := range []int{1000, 1400} {
		name := func(s string) string { return fmt.Sprintf("mac-%s-%s-%d-%s-%s.png", stage, s, w, lang, paper) }
		h.tt.SetSize(w, 900)
		h.tt.Move(2, 2)
		settle()
		switch stage {
		case "answered", "why":
			if stage == "why" {
				if err := h.tt.Click(L.T("standin.why")); err != nil {
					t.Logf("why: %v", err)
				}
				settle()
			}
			save(name("conv"), h.tt.Image())
			tall(w)
			around(name("card-2x"), w, []string{q}, []string{L.T("standin.undo"), string(first)})
		case "ready":
			save(name("conv"), h.tt.Image())
			tall(w)
			around(name("card-2x"), w, []string{q2}, []string{L.T("standin.ready.edit"), L.T("decision.no_default"), L.T("standin.default.foot")})
		case "reveal":
			save(name("conv"), h.tt.Image())
			tall(w)
			around(name("card-2x"), w, []string{map[i18n.Lang]string{i18n.ZH: "这几天你答", i18n.EN: "How your answers lately"}[lang]}, []string{L.T("standin.kinds.offer.0"), L.T("standin.kinds.offer")})
		case "morning":
			// D967 (f): back after a night away: the story, each answer under it.
			tall(w)
			save(name("conv"), h.tt.Image())
			around(name("story-2x"), w, []string{L.T("living.away")}, []string{map[i18n.Lang]string{i18n.ZH: "链接放在最后一行", i18n.EN: "link it on the last line"}[lang], map[i18n.Lang]string{i18n.ZH: "还有 1 个等你", i18n.EN: "One more waits for you"}[lang]})
		case "task":
			// D967 (f): the answer in the task's 经过 as a told line, never the person's bubble.
			h.app.OpenTask("t1")
			tall(w)
			save(name("page"), h.tt.Image())
			told := map[i18n.Lang]string{i18n.ZH: "按你说过的答了", i18n.EN: "answered as you said"}[lang]
			around(name("told-2x"), w, []string{told}, []string{told})
		case "did":
			// D967 (f): Done for you's row for the answer, with 撤回 / Take back.
			h.app.OpenDid()
			h.wait = 40 * time.Second
			h.until("did", func() bool { return h.app.S.Did.Result != nil })
			h.wait = 0
			settle()
			save(name("page"), h.tt.Image())
			around(name("row-2x"), w, []string{map[i18n.Lang]string{i18n.ZH: "macOS 验过就继续", i18n.EN: "Carry on once macOS"}[lang]}, []string{L.T("standin.undo")})
		case "talks":
			h.app.openTab(TabPartner)
			h.wait = 90 * time.Second
			h.until("partners", func() bool { return len(h.app.S.Partners) > 1 })
			h.until("settings", func() bool { return h.app.S.Settings != nil })
			h.wait = 0
			p := h.app.S.Partners[1]
			h.app.partners.editing, h.app.partners.editName, h.app.partners.editAbout = p.ID, p.Name, p.About
			h.tt.SetSize(w, 2400)
			settle()
			save(name("pane"), h.tt.Image())
			around(name("talks-2x"), w, []string{L.T("partners.talks.title")}, []string{L.T("partners.rename.save")})
		case "kinds":
			h.app.openTab(TabPartner)
			h.wait = 40 * time.Second // a fresh home's first settings frame can be slow
			h.until("settings", func() bool { return h.app.S.Settings != nil })
			h.wait = 0
			h.tt.SetSize(w, 2400)
			// 要不要先问 / On my own, or ask you first opens in place (a click toggles it, so set it).
			if h.app.open == nil {
				h.app.open = map[string]bool{}
			}
			h.app.open["more:trust"] = true
			settle()
			save(name("pane"), h.tt.Image())
			around(name("switch-2x"), w, []string{L.T("standin.row")}, []string{L.T("standin.row.line")})
			around(name("kinds-2x"), w, []string{L.T("standin.kinds.title")}, []string{L.T("standin.kinds.down"), L.T("standin.kinds.offer.0")})
		}
	}
}

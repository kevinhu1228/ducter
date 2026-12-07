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
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING-READY (design/auto-ready.md): 准备好了吗 / Ready check on an Auto's
// page: the card's words in both languages, each need's line to copy, the
// one Go per computer for what Ducter can do, and the quiet line when all
// is there. With DUCTER_SHOTS_DIR set it also writes the shots (1000, 1150
// and 1400, light and dark, zh and en) to <dir>/auto-ready/mac.

func readyPage(lang i18n.Lang, state string) *protocol.KeepPage {
	at := pastNow.Add(-12 * time.Minute).UTC().Format(time.RFC3339)
	since := pastNow.Add(-3 * 24 * time.Hour).UTC().Format(time.RFC3339)
	zh := lang == i18n.ZH
	pick := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	k := &protocol.KeepPage{}
	k.ID, k.Title, k.Life, k.Run, k.Since = "kp_rel", pick("Mem 发版", "Mem release"), "on", "fresh", since
	k.Said = pick("每次 main 上打了 release tag，就在 haswell 上构建并发布 Mem：Linux 在本机，macOS 在 Macbook Pro M3 上，Windows 通过 ssh windows-book-wan。", "Whenever main gets a release tag, build and publish Mem on haswell: Linux here, macOS on the Macbook Pro M3, Windows over ssh windows-book-wan.")
	k.Spec = &protocol.KeepSpecFact{Repo: "nowledge-co/flow", Path: "auto/mem-release.md", URL: "https://github.com/nowledge-co/flow/blob/main/auto/mem-release.md"}
	switch state {
	case "ready":
		k.Ready = &protocol.AutoReady{State: "ready", At: at, Why: "file", Needs: []protocol.ReadyNeed{{Computer: "haswell", Need: "gh", OK: true}}}
	case "checking":
		k.Ready = &protocol.AutoReady{State: "checking", At: at, Why: "asked"}
	case "missing":
		k.Ready = &protocol.AutoReady{State: "missing", At: at, Why: "file", Fixing: nil, Needs: []protocol.ReadyNeed{
			{Computer: "haswell", Need: pick("agy 以运行发版的用户登录", "agy signed in as the user the release runs as"), Saw: pick("agy models 只在 root 下答得上来", "agy models answers only as root"), Fix: &protocol.ReadyFix{By: "you", Line: "sudo -iu weyl agy login", Where: "haswell"}},
			{Computer: "haswell", Need: "gh", Saw: "gh: command not found", Fix: &protocol.ReadyFix{By: "me", Line: "sudo apt-get install -y gh", Where: "haswell"}},
			{Computer: "haswell", Need: "pnpm 9", Saw: "pnpm: command not found", Fix: &protocol.ReadyFix{By: "me", Line: "npm install -g pnpm@9", Where: "haswell"}},
			{Computer: "windows-book-wan", Need: pick("经 Cloudflare Access 的 SSH", "SSH through Cloudflare Access"), Saw: pick("第一次连要在浏览器里登录", "the first connection asks for a browser sign-in"), Fix: &protocol.ReadyFix{By: "you", Line: "ssh windows-book-wan exit", Where: "haswell"}},
			{Computer: "haswell", Need: pick("Mem 仓库", "the Mem repository"), OK: true},
		}}
	}
	return k
}

func readyApp(t *testing.T, lang i18n.Lang, state string) (*App, *protocol.KeepPage) {
	app, _ := pastApp(t, lang)
	k := readyPage(lang, state)
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Keeps: []protocol.KeepSheet{k.KeepSheet}}})
	if app.S.KeepPages == nil {
		app.S.KeepPages = map[string]*protocol.KeepPage{}
	}
	app.S.KeepPages[k.ID] = k
	app.Route = RouteOnHand
	app.oh.keep = keepState{open: k.ID, askedAt: time.Now(), sig: k.ID}
	return app, k
}

func TestKeepReadyCard(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := readyApp(t, lang, "missing")
		tt := ui.NewTesterWith(app.View, 1150, 1600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		for i := 0; i < 3; i++ {
			tt.Frame()
		}
		L := i18n.New(lang)
		for _, want := range []string{L.T("ready.head"), L.T("ready.missing", 4), L.T("ready.on", "haswell"), L.T("ready.on", "windows-book-wan"), L.T("ready.you"), L.T("ready.me"), L.T("ready.me.n", 2), L.T("ready.go"), "ssh windows-book-wan exit", "sudo -iu weyl agy login", L.T("ready.again")} {
			if !hasText(tt, want) {
				t.Errorf("%s: the Ready card lost %q: %q", lang, want, tt.Texts())
			}
		}
		// What Ducter can do has no line to copy: its Go does it.
		if hasText(tt, "npm install -g pnpm@9") {
			t.Errorf("%s: an I-can-do-it need showed its line", lang)
		}
		app2, _ := readyApp(t, lang, "ready")
		tt2 := ui.NewTesterWith(app2.View, 1150, 1200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt2.Frame()
		tt2.Frame()
		if !hasText(tt2, L.T("ready.ok")) || hasText(tt2, L.T("ready.head")) {
			t.Errorf("%s: all ready is one quiet line: %q", lang, tt2.Texts())
		}
	}
}

func TestKeepReadyShots(t *testing.T) {
	root := os.Getenv("DUCTER_SHOTS_DIR")
	if root == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	dir := filepath.Join(root, "auto-ready", "mac")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	save := func(file string, img image.Image) {
		f, err := os.Create(filepath.Join(dir, file))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, img)
		f.Close()
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			paper := "light"
			if dark {
				paper = "dark"
			}
			for _, state := range []string{"missing", "ready", "checking"} {
				for _, w := range []int{1000, 1150, 1400} {
					if state != "missing" && w != 1150 {
						continue
					}
					app, _ := readyApp(t, lang, state)
					tt := ui.NewTesterWith(app.View, w, 1500, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					tt.SetDark(dark)
					for i := 0; i < 6; i++ {
						tt.Frame()
						tt.Advance(200 * time.Millisecond)
					}
					img := tt.Image()
					save(fmt.Sprintf("mac-%s-%d-%s-%s.png", state, w, lang, paper), img)
					if state == "missing" && w == 1150 {
						// 2x crop of the card's top and its first group.
						r := image.Rect(150, 260, 800, 1100).Intersect(img.Bounds())
						out := image.NewRGBA(image.Rect(0, 0, r.Dx()*2, r.Dy()*2))
						for y := 0; y < r.Dy(); y++ {
							for x := 0; x < r.Dx(); x++ {
								draw.Draw(out, image.Rect(x*2, y*2, x*2+2, y*2+2), &image.Uniform{img.At(r.Min.X+x, r.Min.Y+y)}, image.Point{}, draw.Src)
							}
						}
						save(fmt.Sprintf("mac-missing-card-2x-%s-%s.png", lang, paper), out)
					}
				}
			}
		}
	}
}

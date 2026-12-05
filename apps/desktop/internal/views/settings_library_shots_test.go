package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// D-PENDING-G4: Settings › 账号 / Accounts' three source tiles — 通讯录 / Contacts,
// 笔记 / Notes, 文件夹 / Folders — at 1000 and 1400, 2x, zh and en, light or
// dark (DUCTER_SHOTS_DARK), with a 2x crop of the tiles. Against the real-shot
// demo core (apps/web/demo-settings-real.ts), which seeds a Contacts feed, a
// notes folder and an allowed papers folder. Headless: no window, no keys.
//
//	DUCTER_PORT=7999 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh DEMO_NEEDS=1 DEMO_AUTOUPDATE=0 \
//	  bun apps/web/demo-settings-real.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7999/ws DUCTER_SHELL_LANG=zh \
//	DUCTER_SHOTS_DIR=.shots/gap4/after/mac go test ./internal/views -run LibraryShots
func TestLibraryShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	L := i18n.New(lang)
	dir := shotsDir(t)
	h := newLive(t, url, lang)
	h.app.LocaleFixed, h.app.L = true, L
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	h.tt.SetScale(2)
	settle := func() {
		for i := 0; i < 12; i++ {
			h.until("frames", func() bool { return true })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	h.until("settings", func() bool { return true })
	for _, w := range []int{1000, 1400} {
		h.app.openTab(TabAccounts)
		h.until("accounts", func() bool { return h.app.S.Library != nil })
		h.tt.SetSize(w, 1900)
		settle()
		time.Sleep(1500 * time.Millisecond) // the core's answers (connections, library) land
		settle()
		name := fmt.Sprintf("mac-%d-%s-%s-accounts", w, lang, paper)
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		if err := png.Encode(f, h.tt.Image()); err != nil {
			t.Fatal(err)
		}
		f.Close()
		// The tiles sit below the account sources: wheel the content column down to them,
		// then shoot the viewport there and a 2x crop of the three groups.
		cx := float32(267 + 24 + (w-267-48)/2)
		for i := 0; i < 8; i++ {
			h.tt.Move(cx, 800)
			h.tt.Wheel(cx, 800, 0, 900)
			h.tt.Advance(120 * time.Millisecond)
			h.tt.Frame()
		}
		tiles := name + "-tiles"
		f2, err := os.Create(filepath.Join(dir, tiles+".png"))
		if err != nil {
			t.Fatal(err)
		}
		if err := png.Encode(f2, h.tt.Image()); err != nil {
			t.Fatal(err)
		}
		f2.Close()
		if r, ok := h.tt.Find(L.T("library.sec")); ok {
			content := w - 267 - 48
			if content > 813 {
				content = 813
			}
			left := int(267 + 24 + max(0, (w-267-48-content)/2))
			top := int(r.Y) - 30
			d539Crop(t, h.tt, w, image.Rect(left-8, top, left+content+8, top+1300), tiles+"-crop@2x")
		} else {
			t.Logf("%s: library section %q not found after the wheel", name, L.T("library.sec"))
		}
		// The two interactive states: 移除 asks in place, and the add row opens its path field.
		shoot := func(suffix string) {
			f, err := os.Create(filepath.Join(dir, name+"-"+suffix+".png"))
			if err != nil {
				t.Fatal(err)
			}
			if err := png.Encode(f, h.tt.Image()); err != nil {
				t.Fatal(err)
			}
			f.Close()
		}
		if r, ok := h.tt.Find(L.T("library.remove")); ok {
			h.tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
			for i := 0; i < 3; i++ {
				h.tt.Advance(140 * time.Millisecond)
				h.tt.Frame()
			}
			shoot("remove")
			if r, ok := h.tt.Find(L.T("library.cancel")); ok {
				h.tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
			}
			for i := 0; i < 3; i++ {
				h.tt.Advance(140 * time.Millisecond)
				h.tt.Frame()
			}
		} else {
			t.Logf("%s: no 移除 found", name)
		}
		if r, ok := h.tt.Find(L.T("library.notes.add")); ok {
			h.tt.ClickAt(r.X+r.W/2, r.Y+r.H/2)
			for i := 0; i < 3; i++ {
				h.tt.Advance(140 * time.Millisecond)
				h.tt.Frame()
			}
			shoot("add")
			h.app.library.adding, h.app.library.path = false, ""
			h.tt.Frame()
		} else {
			t.Logf("%s: no add row found", name)
		}
	}
}

package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// D493: the decision card in an opened task (docked over its composer), in
// the conversation and on On hand, against apps/web/demo-d493.ts, at 1400
// and 1000, zh and en, light and dark. A live run only:
//
//	DUCTER_PORT=7493 DUCTER_DATA_DIR=<scratch> DEMO_LANG=zh bun apps/web/demo-d493.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7493/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/d493/after> \
//	  DUCTER_SHOTS_TAG=after [DUCTER_SHOTS_DARK=1] go test ./internal/views -run D493Shots
func TestD493Shots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	tag := os.Getenv("DUCTER_SHOTS_TAG")
	if tag == "" {
		tag = "after"
	}
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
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
	shoot := func(name string, w, hgt int) {
		h.tt.SetSize(w, hgt)
		settle()
		f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac%d-%s-%s-%s.png", w, lang, paper, name)))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, h.tt.Image())
		f.Close()
	}
	for _, w := range []int{1400, 1000} {
		h.app.Route, h.app.TaskID = RouteTask, "t493_mail"
		shoot("task", w, 900)
		h.app.Route = RouteConversation
		shoot("conv", w, 900)
		h.app.Route = RouteOnHand
		shoot("onhand", w, 900)
		// D1184: the same three with Reply… open, empty and with words.
		for id := range h.app.S.Decisions {
			h.app.replyOpen[id] = true
		}
		for _, words := range []string{"", "先别动，等我晚上回来看一眼登录页再说。另外 M3 上那个旧的实例可以先关掉，免得两边抢端口，关之前看一下有没有人在用。"} {
			name := "reply"
			if words != "" {
				name = "reply-words"
			}
			for id := range h.app.S.Decisions {
				h.app.replyDraft[id] = words
			}
			h.app.Route, h.app.TaskID = RouteTask, "t493_mail"
			shoot(name+"-task", w, 900)
			h.app.Route = RouteConversation
			shoot(name+"-conv", w, 900)
			h.app.Route = RouteOnHand
			shoot(name+"-onhand", w, 900)
		}
		clear(h.app.replyOpen)
		clear(h.app.replyDraft)
	}
}

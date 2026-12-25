package views

import (
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	keycaps "github.com/wey-gu/ducter/apps/desktop/internal/keys"
	"github.com/wey-gu/ducter/apps/desktop/internal/mock"
)

// asPC runs a test as the Windows app does: Ctrl for ⌘, a PC's words.
func asPC(t *testing.T) {
	apple, cmd, pc := keycaps.Apple, ui.Cmd, i18n.OnPC
	keycaps.Apple, ui.Cmd, i18n.OnPC = false, ui.Ctrl, true
	t.Cleanup(func() { keycaps.Apple, ui.Cmd, i18n.OnPC = apple, cmd, pc })
}

var macOnScreen = regexp.MustCompile(`[⌘⌥⌃⇧]|这台 Mac|[Tt]his Mac\b|访达|\bFinder\b|ducter up|菜单栏|menu bar`)

func noMac(t *testing.T, h *liveHarness, where string) {
	t.Helper()
	for _, s := range h.tt.Texts() {
		if macOnScreen.MatchString(s) {
			t.Errorf("%s says a Mac's word: %q", where, s)
		}
	}
}

// D1162: a fresh Windows app asks for the address and the code at once, with
// nothing behind it to go back to, pairs, and shows that Ducter even through a
// tunnel to 127.0.0.1; every place it can go then says a PC's words, and what
// only a Mac hears with isn't drawn.
func TestWindowsAppPairsAndSaysPC(t *testing.T) {
	asPC(t)
	hub := mock.NewHub(40)
	mux := http.NewServeMux()
	mux.Handle("/ws", hub.Handler())
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	h := dial(t, "ws://127.0.0.1:1/ws", i18n.EN)
	h.app.ClientOnly = true
	h.app.Voice, h.app.Speaker = nil, nil
	h.app.Pair = func(_, _ string) error {
		h.c.Retarget("ws"+strings.TrimPrefix(srv.URL, "http")+"/ws", "dvc.test.token")
		return nil
	}
	h.app.FirstConnect()
	h.tt.Frame()
	if !hasText(h.tt, "Connect to your Ducter") || !hasText(h.tt, "No Ducter yet? Set it up on a Mac or a Linux server first") {
		t.Fatalf("no first connect card: %q", h.tt.Texts())
	}
	if hasText(h.tt, "Back") {
		t.Error("Back with nothing behind it")
	}
	noMac(t, h, "the connect card")
	h.app.conn.address, h.app.conn.code = srv.URL, "K7QM-4XPA"
	h.click("Connect")
	h.until("the conversation", func() bool { return h.app.S.Welcomed && len(h.app.S.Channel) > 0 })
	if h.app.onThisMac() || !h.app.linkRemote() {
		t.Error("a home through a tunnel was taken for this computer")
	}
	if h.app.hears() {
		t.Error("a microphone where nothing listens")
	}
	noMac(t, h, "the conversation")
	for name, open := range map[string]func(){
		"tasks": h.app.GoTasks, "devices": h.app.OpenDevices, "settings": h.app.OpenSettings, "about": h.app.OpenAbout, "keys": h.app.ToggleKeys,
	} {
		open()
		h.tt.Frame()
		noMac(t, h, name)
	}
	h.app.OpenAbout()
	h.tt.Frame()
	if !hasText(h.tt, "The Windows app is experimental") {
		t.Errorf("About doesn't say it is experimental: %q", h.tt.Texts())
	}
}

// The first close says where Ducter went, once.
func TestCloseNoteOnce(t *testing.T) {
	asPC(t)
	h := dial(t, "ws://127.0.0.1:1/ws", i18n.ZH)
	if title, body := h.app.CloseNote(); title == "" || !strings.Contains(body, "退出") {
		t.Errorf("the first close said %q %q", title, body)
	}
	if title, _ := h.app.CloseNote(); title != "" {
		t.Error("said twice")
	}
}

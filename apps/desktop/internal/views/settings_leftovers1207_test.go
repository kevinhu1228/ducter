package views

import (
	"os"
	"strings"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/zhbreak"
)

// D-PENDING-SET9: the leftovers of the settings passes of 2026-12-07 (D859, D870) on the Mac. The
// picture viewer stands on the theme's paper as the web's and the pose viewer; the partner says
// 我们的对话; a count is a muted line; 聊天软件 stays one word; the sign-in and card form's fields are
// D161's one-line field, and a saved name stops at 40 characters.
func TestSettingsLeftovers1207(t *testing.T) {
	read := func(f string) string {
		b, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	media := read("media.go")
	if !strings.Contains(media, "back.Background(t.ViewerScrim)") || strings.Contains(media, "back.Background(t.Lightbox)") {
		t.Error("the picture viewer keeps the dark Lightbox instead of the theme's paper")
	}
	if strings.Contains(media, "TextColor(t.LightboxInk).Padding(t.S2, t.S3)") {
		t.Error("the viewer's Copy and Save are cream on the paper")
	}
	for _, l := range []i18n.Lang{i18n.ZH, i18n.EN} {
		tr := i18n.New(l)
		for _, k := range []string{"home.here.conv", "chats.tg.who", "said.chats.off", "chats.fs.who", "chats.dt.who", "chats.wc.who", "peers.off.kept", "imessage.disconnect.ask"} {
			var s string
			if k == "said.chats.off" {
				s = tr.T(k, "X")
			} else {
				s = tr.T(k)
			}
			if strings.Contains(s, "你们") || strings.Contains(strings.ToLower(s), "your conversation") || strings.Contains(s, "your chats") {
				t.Errorf("%s %s speaks of the partner's own conversation as yours: %q", l, k, s)
			}
		}
	}
	lib := read("library.go")
	if !strings.Contains(lib, `a.headRow(c, "lib-contacts", a.libTile(c, "contacts"), name, line, tone, nil)`) ||
		!strings.Contains(lib, `a.headRow(c, "lib-"+kind, a.libTile(c, kind), name, line, sideMuted, nil)`) {
		t.Error("Contacts' or Notes' count is not the muted line (ui.md: a count is its own muted element)")
	}
	rs := []rune("在你常用的聊天软件里也能找我")
	b := zhbreak.Breaks(rs)
	for k := 6; k < 9; k++ {
		if b[k] {
			t.Errorf("聊天软件 broken at %d", k)
		}
	}
	af := read("autofill.go")
	if strings.Contains(af, "Background(t.SurfaceSunken).Border(1, edge)") || !strings.Contains(af, "in.Border(1, t.Line2)") {
		t.Error("the sign-in and card form's fields are not D161's one-line field")
	}
	if savedLabelMax != 40 || !strings.Contains(af, "in.MaxLength(savedLabelMax)") {
		t.Error("a saved name has no length limit")
	}
}

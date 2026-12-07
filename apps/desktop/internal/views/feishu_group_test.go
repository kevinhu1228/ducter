package views

import (
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D884: Feishu / Lark's card with the one extra permission line for
// groups (in the steps), and a Feishu group bound to an Auto's inbox (D856's
// line on Feishu's own card, in a group's words: its messages, not posts).
//
//	DUCTER_FEISHU_SHOTS=1 DUCTER_SHOTS_DIR=/Users/weyl/dev/ducter/.shots/feishu/group-after go test ./internal/views -run FeishuGroupShots

func feishuGroupApp(t *testing.T, lang i18n.Lang, dark bool, w, h int, state string) (*App, *ui.Tester, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.Receive(settingsFrame())
	app.Backend = &fakeBackend{}
	at := time.Now().Add(-72 * time.Hour).UTC().Format(time.RFC3339)
	v := protocol.ChannelView{Kind: "feishu", State: "off", Domain: "feishu"}
	if state == "bound" {
		v = protocol.ChannelView{Kind: "feishu", State: "linked", Domain: "feishu", Bot: &protocol.ChannelBot{Name: "Ducter"}, Linked: &protocol.ChannelLinked{At: at}, Bound: []protocol.ChannelBound{{ID: "f1", Channel: "报销群", Auto: "报销核对"}}}
	}
	app.Receive(protocol.ServerFrame{T: "channels", Channels: []protocol.ChannelView{v, {Kind: "telegram", State: "off"}, {Kind: "slack", State: "off"}, {Kind: "wechat", State: "off"}}})
	app.openTab(TabChats)
	tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}, Dark: dark})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	if state == "steps" || state == "groups" {
		app.chats.open["feishu"] = true
	}
	if state == "groups" {
		// D-PENDING-FSCOPES: groups chosen and the permissions shown.
		app.chats.fsGroups, app.chats.fsView = true, true
	}
	for i := 0; i < 4; i++ {
		tt.Frame()
	}
	return app, tt, sent
}

func TestFeishuGroupStepsAndBoundLine(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		// D-PENDING-FSCOPES: step 2 is one Copy of the bulk-import JSON; no scope chips.
		app, tt, _ := feishuGroupApp(t, lang, false, 1400, 1800, "steps")
		for _, s := range []string{L.T("chats.fs.step2"), L.T("chats.fs.use"), L.T("chats.fs.use.dm"), L.T("chats.fs.use.groups"), L.T("chats.fs.copy")} {
			if !hasText(tt, s) {
				t.Errorf("%s: the steps miss %q", lang, s)
			}
		}
		for _, s := range append([]string{L.T("chats.fs.group.admin"), L.T("chats.fs.group.add")}, feishuScopes...) {
			if hasText(tt, s) {
				t.Errorf("%s: %q shows before groups are chosen or the permissions are opened", lang, s)
			}
		}
		if err := tt.Click(L.T("chats.fs.copy")); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		tt.Frame()
		if got := tt.Clipboard(); got != feishuScopesJSON(false) {
			t.Errorf("%s: Copy wrote %q", lang, got)
		}
		if !hasText(tt, L.T("chats.sl.copied")) {
			t.Errorf("%s: Copy never says it copied", lang)
		}
		if err := tt.Click(L.T("chats.fs.use.groups")); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		tt.Frame()
		tt.Frame()
		if !app.chats.fsGroups || app.chats.fsCopied {
			t.Errorf("%s: choosing groups left groups=%v copied=%v", lang, app.chats.fsGroups, app.chats.fsCopied)
		}
		for _, s := range []string{L.T("chats.fs.group.admin"), L.T("chats.fs.group.add"), L.T("chats.fs.copy")} {
			if !hasText(tt, s) {
				t.Errorf("%s: with groups, the steps miss %q", lang, s)
			}
		}
		_, tt, sent := feishuGroupApp(t, lang, false, 1400, 1200, "bound")
		if !hasText(tt, L.T("chats.fs.linked.goes")) {
			t.Errorf("%s: the linked row misses Feishu's own line", lang)
		}
		line := L.T("chats.fs.bound", "报销群", "报销核对")
		if !hasText(tt, line) {
			t.Errorf("%s: no bound line %q", lang, line)
		}
		if hasText(tt, L.T("chats.sl.bound", "报销群", "报销核对")) {
			t.Errorf("%s: a Feishu group said in Slack's words", lang)
		}
		if err := tt.Click(L.T("chats.sl.unbind")); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		tt.Frame()
		found := false
		for _, m := range *sent {
			if r, ok := m.(protocol.ChannelUnbindReq); ok && r.Kind == "feishu" && r.ID == "f1" {
				found = true
			}
		}
		if !found {
			t.Errorf("%s: Unbind sent nothing for the Feishu group", lang)
		}
	}
}

// D-PENDING-FSCOPES: the exact text the console's bulk import takes (research/235 §5), the
// same as the web card's feishuScopesJSON.
func TestFeishuScopesJSON(t *testing.T) {
	dm := "{\n  \"scopes\": {\n    \"tenant\": [\n      \"im:message.p2p_msg:readonly\",\n      \"im:message:send_as_bot\",\n      \"im:message:update\"\n    ],\n    \"user\": []\n  }\n}"
	if got := feishuScopesJSON(false); got != dm {
		t.Errorf("direct only:\n%s", got)
	}
	groups := feishuScopesJSON(true)
	for _, s := range append(append([]string{}, feishuScopes...), feishuGroupScopes...) {
		if !strings.Contains(groups, "\""+s+"\"") {
			t.Errorf("with groups, %q is missing", s)
		}
	}
}

func TestFeishuGroupShots(t *testing.T) {
	if os.Getenv("DUCTER_FEISHU_SHOTS") == "" {
		t.Skip("DUCTER_FEISHU_SHOTS not set")
	}
	dir := shotsDir(t)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, mode := range []string{"light", "dark"} {
			for _, w := range []int{1000, 1400} {
				for _, state := range []string{"steps", "groups", "bound"} {
					_, tt, _ := feishuGroupApp(t, lang, mode == "dark", w, 1800, state)
					save(t, dir, fmt.Sprintf("mac-%d-%s-%s-%s.png", w, lang, mode, state), tt)
				}
			}
		}
	}
}

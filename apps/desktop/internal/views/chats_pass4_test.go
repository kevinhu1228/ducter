package views

import (
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// Settings pass 4 of 2026-12-05 (settings-pass4; D404's own pass 4 is settings_pass4_test.go): Chat
// apps, Notifications and Accounts on the Mac. Each test is one finding of the pass's critique
// (.shots/settings-pass4/CRITIQUE.md).

// Steps opened by Set up fold back to their row with Not now; with nothing connected, the resting
// group never says "also", even while one app's steps are open.
func TestPass4ChatsNotNow(t *testing.T) {
	_, _, tt := chatsApp(t, i18n.EN, []protocol.ChannelView{{Kind: "telegram", State: "off"}, {Kind: "slack", State: "off"}})
	if !hasText(tt, "You can connect these") || hasText(tt, "You can also connect") {
		t.Fatalf("the resting group's head: %q", tt.Texts())
	}
	if err := tt.Click("Connect"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if !hasText(tt, "Not now") || !hasText(tt, "/newbot") {
		t.Fatalf("Telegram's steps didn't open with Not now: %q", tt.Texts())
	}
	if hasText(tt, "You can also connect") {
		t.Errorf("an app being set up made the head say 'also': %q", tt.Texts())
	}
	if err := tt.Click("Not now"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if hasText(tt, "/newbot") || hasText(tt, "Not now") {
		t.Errorf("Not now didn't fold the steps back: %q", tt.Texts())
	}
}

// A bot whose key stopped working asks only for the new key, and can be let go.
func TestPass4ChatsKeyRefused(t *testing.T) {
	at := time.Now().Add(-time.Hour).UTC().Format(time.RFC3339)
	_, sent, tt := chatsApp(t, i18n.EN, []protocol.ChannelView{
		{Kind: "telegram", State: "cant_connect", Reason: "token", Bot: &protocol.ChannelBot{Name: "Ducter", Handle: "my_ducter_bot"}, Linked: &protocol.ChannelLinked{Name: "Wey", At: at}},
		{Kind: "slack", State: "off"},
	})
	L := i18n.New(i18n.EN)
	for _, want := range []string{L.T("chats.cant.key", "Telegram"), L.T("chats.tg.again"), "Disconnect Telegram", "Connect"} {
		if !hasText(tt, want) {
			t.Errorf("missing %q in %q", want, tt.Texts())
		}
	}
	if hasText(tt, "/newbot") || hasText(tt, "Not now") {
		t.Errorf("a refused key showed the new-bot steps: %q", tt.Texts())
	}
	if err := tt.Click("Disconnect Telegram"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if err := tt.Click("Disconnect Telegram"); err != nil { // the ask in place
		t.Fatal(err)
	}
	tt.Frame()
	if r, ok := lastSent[protocol.ChannelOpReq](*sent); !ok || r.T != "channel_forget" || r.Kind != "telegram" {
		t.Errorf("Disconnect sent %#v", r)
	}
}

// The lede names the apps as a sentence does.
func TestPass4ChatsLede(t *testing.T) {
	app, _, _ := chatsApp(t, i18n.EN, []protocol.ChannelView{
		{Kind: "telegram", State: "linked", Bot: &protocol.ChannelBot{Handle: "b"}, Linked: &protocol.ChannelLinked{Name: "Wey"}},
		{Kind: "wechat", State: "linked", Linked: &protocol.ChannelLinked{}},
	})
	if got := app.chatsSay(); got != "You can also reach me in Telegram and WeChat. It's still one conversation." {
		t.Errorf("chatsSay = %q", got)
	}
}

// Notifications' switch says where, the lede already says when; Accounts' note leaves the trust
// promise to the head; the calls offer is in the partner's own voice.
func TestPass4Words(t *testing.T) {
	zh := i18n.New(i18n.ZH)
	if got := zh.T("partner.notify.on.note"); got != "发到这台 Mac 和你连上的手机上。" {
		t.Errorf("partner.notify.on.note = %q", got)
	}
	if got := zh.T("acct.lede"); got != "邮件、日历和 GitHub，我都能帮你看。" {
		t.Errorf("acct.lede = %q", got)
	}
	if got := zh.T("phone.offer.lede"); got[:len("让我")] != "让我" {
		t.Errorf("phone.offer.lede = %q", got)
	}
}

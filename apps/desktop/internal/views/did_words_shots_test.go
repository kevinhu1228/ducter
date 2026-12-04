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
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// didWordsItems are two sends in the person's own words (D-PENDING, research/271
// §4.1): one sent, one taken back inside its window.
func didWordsItems(lang i18n.Lang) []protocol.DidItem {
	w := func(zh, en string) string { return pastWord(lang, zh, en) }
	home := &protocol.DidWhere{Kind: "home", Name: "Gmail"}
	return []protocol.DidItem{
		{ID: "e950", Kind: "sent", Sub: "mail", At: didAt(0, 16, 50), To: w("王先生 <wang.landlord@mail.example>", "wang.landlord@mail.example"), Via: "Gmail", Where: home,
			Line: w("回王先生：续租下周再定", "Reply to Mr Wang: renewal next week"),
			Text: w("王先生您好，续租的事我下周再和您确认，谢谢。", "Hi Mr Wang, I'll get back to you about the renewal next week. Thanks."),
			Who:  protocol.DidWho{By: "you"}, Go: &protocol.DidGo{By: "words", Words: w("告诉王先生续租的事我下周再定", "Reply to the landlord: I'll decide on the renewal next week")}, Undone: true},
		{ID: "e940", Kind: "sent", Sub: "mail", At: didAt(0, 16, 42), To: w("lina.chen@acme.example", "Sam <sam.park@acme.example>"), Via: "Gmail", Where: home,
			Line: w("回 Lina：周五见", "Reply to Sam: Thursday at 3pm"),
			Text: w("好的，周五见！地点你定就好，定了告诉我。", "Hi Sam, yes, Thursday works for me. 3pm is fine. See you then!"),
			Who:  protocol.DidWho{By: "you"}, Go: &protocol.DidGo{By: "words", Words: w("回她：好的，周五见，地点她定", "Tell Sam: yes, Thursday works, 3pm is fine")}, NoUndo: true},
	}
}

// The Mac's Done for you with sends in the person's own words, zh and en, light and dark:
//
//	DUCTER_DID_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/gap2-own-words/mac go test ./internal/views -run DidWordsShots
func TestDidWordsShots(t *testing.T) {
	if os.Getenv("DUCTER_DID_SHOTS") == "" {
		t.Skip("DUCTER_DID_SHOTS=1 to write the shots")
	}
	dir := shotsDir(t)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := "light"
			if dark {
				mode = "dark"
			}
			for _, width := range []int{1000, 1400} {
				app, _ := pastApp(t, lang)
				if dark {
					app.T = theme.PebbleDark()
				}
				tt := ui.NewTesterWith(app.View, width, 820, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetDark(dark)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				all := didWordsItems(lang)
				app.OpenDid()
				app.did.focusField = false
				app.Receive(didResult(all, all, ""))
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(200 * time.Millisecond)
				}
				f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-did-words-%d-%s-%s.png", width, lang, mode)))
				if err != nil {
					t.Fatal(err)
				}
				if err := png.Encode(f, tt.Image()); err != nil {
					t.Fatal(err)
				}
				f.Close()
			}
		}
	}
}

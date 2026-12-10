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

// D834 (research/271 §4.3): Done for you's item for a send offers a correction, and 改那条 /
// Edit that message where the service declares an edit action for its own messages.
func didCorrectItems(lang i18n.Lang) []protocol.DidItem {
	w := func(zh, en string) string { return pastWord(lang, zh, en) }
	home := &protocol.DidWhere{Kind: "home", Name: "Gmail"}
	return []protocol.DidItem{
		{ID: "e960", Kind: "sent", Sub: "message", At: didAt(0, 16, 55), To: w("家里群", "Family group"), Via: "Messages", Where: &protocol.DidWhere{Kind: "home", Name: "Messages"},
			Line: w("周日中午 12 点在外婆家吃饭，我和 Mia 一起过去。", "Lunch at Grandma's on Sunday at 12; Mia and I will come over."),
			Who:  protocol.DidWho{By: "you"}, Go: &protocol.DidGo{By: "you", At: didAt(0, 16, 55)}, Correct: &protocol.DidCorrect{Kind: "edit"}},
		{ID: "e950", Kind: "sent", Sub: "mail", At: didAt(0, 16, 50), To: w("Lina <lina@acme.example>", "Lina <lina@acme.example>"), Via: "Gmail", Where: home,
			Line: w("回 Lina：周五见", "Reply to Lina: Friday"),
			Text: w("好的，周五见！地点你定就好，定了告诉我。", "Yes, Friday works! Pick the place and let me know."),
			Who:  protocol.DidWho{By: "you"}, Go: &protocol.DidGo{By: "words", Words: w("回她：好的，周五见，地点她定", "Reply to her: yes, Friday works, she picks the place")}, NoUndo: true, Correct: &protocol.DidCorrect{Kind: "send"}},
	}
}

// The Mac's Done for you with the correction actions, zh and en, light and dark:
//
//	DUCTER_DID_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/gap3/mac go test ./internal/views -run DidCorrectShots
func TestDidCorrectShots(t *testing.T) {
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
				all := didCorrectItems(lang)
				app.OpenDid()
				app.did.focusField = false
				app.Receive(didResult(all, all, ""))
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(200 * time.Millisecond)
				}
				f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-did-correct-%d-%s-%s.png", width, lang, mode)))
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

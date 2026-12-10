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
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D961 (#631): a pair reaches the person only when the
// partner read both and found they truly disagree, and the card says what
// differs; a pair it settled itself is in Done for you, with Undo. The web's:
// apps/web/src/memory.tsx CheckContra, did.tsx.

// conflictCheck is one real disagreement, as the partner read it, and a rule.
func conflictCheck(lang i18n.Lang) *protocol.MemCheck {
	w := func(zh, en string) string { return pastWord(lang, zh, en) }
	return &protocol.MemCheck{
		Asks: []protocol.MemCheckItem{
			{ID: "e7", Kind: "contradiction", Pair: []protocol.MemPairItem{
				{Title: w("周会定在周二上午 10 点", "Weekly sync is Tuesday at 10am"), At: "2026-12-02"},
				{Title: w("周会改到周三下午", "Weekly sync is on Wednesday afternoons"), At: "2026-12-04"}},
				Suggest: "newer", Why: w("后记的那条是 Lina 在群里新发的安排。", "The later one is Lina's newer note in the team chat."),
				Differs: w("一条说周二上午，一条说周三下午。", "One says Tuesday morning, the other Wednesday afternoon."),
				Answers: []string{"newer", "older", "both"}},
		},
		More: true,
	}
}

// conflictDid is a pair the partner settled, and the same one after Undo.
func conflictDid(lang i18n.Lang) []protocol.DidItem {
	w := func(zh, en string) string { return pastWord(lang, zh, en) }
	return []protocol.DidItem{
		{ID: "e812", Kind: "changed", Sub: "memory", At: didAt(0, 11, 20), Via: "Nowledge Mem",
			Line: w("牙医从周四改到了周五。", "The dentist moved from Thursday to Friday."),
			Who:  protocol.DidWho{By: "partner"}, UndoMem: &protocol.DidUndoMem{Seq: 812}},
		{ID: "e790", Kind: "changed", Sub: "memory", At: didAt(0, 9, 5), Via: "Nowledge Mem",
			Line: w("新的电话号码换掉了旧的。", "The new phone number replaced the old one."),
			Who:  protocol.DidWho{By: "partner"}, Undone: true},
	}
}

func TestConflictWhyCardSaysWhatDiffers(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, sent := memApp(t, lang, "on")
		app.S.Mem.Check = conflictCheck(lang)
		app.memPage.checkOpen = true
		tt := ui.NewTesterWith(app.View, 1000, 3200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		app.openTab(TabMemory)
		for i := 0; i < 4; i++ {
			tt.Advance(150 * time.Millisecond)
			tt.Frame()
		}
		head, ok := tt.Find(L(lang).T("mem.check.contra"))
		if !ok {
			t.Fatalf("%s: no heading", lang)
		}
		diff, ok := tt.Find(conflictCheck(lang).Asks[0].Differs)
		if !ok {
			t.Fatalf("%s: what differs is not on the card", lang)
		}
		pair, ok := tt.Find(conflictCheck(lang).Asks[0].Pair[0].Title)
		if !ok || !(head.Y < diff.Y && diff.Y < pair.Y) {
			t.Fatalf("%s: what differs belongs under the heading, over the pair", lang)
		}
		_ = sent
	}
	// Done for you: the partner as who, Undo sends mem_undo with the event's seq.
	app, sent := pastApp(t, i18n.EN)
	items := conflictDid(i18n.EN)
	if !app.didUndoable(&items[0]) || app.didUndoable(&items[1]) {
		t.Fatal("Undo only on the one not taken back")
	}
	app.didUndo(&items[0])
	if got := (*sent)[len(*sent)-1]; fmt.Sprint(got) != fmt.Sprint(protocol.MemUndo{T: "mem_undo", Seq: 812}) {
		t.Fatalf("sent %v", got)
	}
	if f := app.didFacts(&items[0]); len(f) == 0 || f[0] != L(i18n.EN).T("did.who.partner") {
		t.Fatalf("facts %v", f)
	}
	if got := app.didLine(&items[0]); got != "Settled two memories" {
		t.Fatalf("line %q", got)
	}
}

// Shots: Memory's card open and Done for you, Mac 1000 and 1400, zh and en, light and dark.
//
//	DUCTER_CONFLICTWHY_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/conflict-why/mac go test ./internal/views -run ConflictWhyShots
func TestConflictWhyShots(t *testing.T) {
	if os.Getenv("DUCTER_CONFLICTWHY_SHOTS") == "" {
		t.Skip("DUCTER_CONFLICTWHY_SHOTS=1 to write the shots")
	}
	dir := shotsDir(t)
	save := func(img image.Image, name string) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		if err := png.Encode(f, img); err != nil {
			t.Fatal(err)
		}
	}
	settle := func(tt *ui.Tester) {
		for i := 0; i < 6; i++ {
			tt.Advance(150 * time.Millisecond)
			tt.Frame()
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, width := range []int{1000, 1400} {
				// Memory: the card, open.
				app, _ := memApp(t, lang, "on")
				app.S.Mem.Check = conflictCheck(lang)
				app.memPage.checkOpen = true
				tt := ui.NewTesterWith(app.View, width, 3200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt.SetDark(dark)
				app.openTab(TabMemory)
				settle(tt)
				if r, ok := tt.Find(L(lang).T("mem.check.unsure.one")); ok {
					y := int(r.Y)
					save(tt.Image().SubImage(image.Rect(0, max(0, y-120), width, min(3200, y+560))), fmt.Sprintf("mac-card-%d-%s-%s", width, lang, mode))
					tt.SetScale(2)
					settle(tt)
					if r2, ok := tt.Find(L(lang).T("mem.check.contra")); ok {
						y2 := int(r2.Y) * 2
						save(tt.Image().SubImage(image.Rect(int(r2.X)*2-120, max(0, y2-60), int(r2.X)*2+1300, y2+520)), fmt.Sprintf("mac-2x-card-%d-%s-%s", width, lang, mode))
					}
				} else {
					t.Fatalf("%s: no row", lang)
				}
				// Done for you: the settled pair with Undo, and one taken back.
				dapp, _ := pastApp(t, lang)
				if dark {
					dapp.T = theme.PebbleDark()
				}
				dt := ui.NewTesterWith(dapp.View, width, 820, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				dt.SetScale(2)
				dt.SetDark(dark)
				dt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				all := conflictDid(lang)
				dapp.OpenDid()
				dapp.did.focusField = false
				dapp.Receive(didResult(all, all, ""))
				settle(dt)
				save(dt.Image(), fmt.Sprintf("mac-did-%d-%s-%s", width, lang, mode))
			}
		}
	}
}

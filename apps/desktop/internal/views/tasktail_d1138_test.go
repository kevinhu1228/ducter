package views

// D1138: after the transcript's end stands one quiet row at most: what the
// task sent out, folded; its background work folds to one more over the
// composer. No old goal, no hand-off that is over, no table of how it checks.

import (
	"encoding/json"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// tailApp is a task at work again after a goal met, a hand-off settled and ten things sent out.
func tailApp(t *testing.T, lang i18n.Lang) *App {
	app, _ := focusApp(t, lang)
	now := time.Now().UTC()
	at := func(d time.Duration) string { return now.Add(-d).Format(time.RFC3339Nano) }
	card := app.S.Task("t1").Card
	card.Until = &protocol.Until{Condition: "both pictures agree", MaxTries: 20, State: "met", Stop: "met"}
	card.Handoff = &protocol.HandoffLine{ID: "h", State: "settled", SettledBy: "closed", Item: protocol.HandoffItem{Kind: "pr", Ref: "acme/talk#12"}, To: "PR Babysitter", At: at(40 * time.Hour)}
	card.Background = d518Jobs(lang, 1, 0)
	evs := app.S.Task("t1").Events
	for i, cmd := range []string{
		"git push -u origin feat/slides", "gh pr create --title t", "gh pr edit 12 --body x", "gh pr ready 12", "gh pr comment 12 --body x",
		"git push origin fix/cover", "gh pr edit 14 --add-label docs", "gh pr comment 14 --body x",
	} {
		ok := true
		evs = append(evs, protocol.NewEvent(int64(100+i), at(30*time.Minute), "default", "task:t1", protocol.OriginTask, protocol.KindTaskEvent,
			protocol.TaskEvent{TaskID: "t1", Role: "tool", Tool: &protocol.ToolCall{Name: "Bash", Input: json.RawMessage(`{"command":"` + cmd + `"}`), OK: &ok}}))
	}
	evs = append(evs, protocol.NewEvent(200, at(time.Minute), "default", "task:t1", protocol.OriginUser, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: "t1", Role: "user", From: "user", Text: "One more look at the cover"}))
	app.Receive(protocol.ServerFrame{T: "task_history", TaskID: "t1", Events: evs})
	app.S.OnHand.Groups = nil // alone, at the whole width
	app.OpenTask("t1")
	return app
}

func TestTaskTailIsOneRow(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
		app := tailApp(t, lang)
		n := len(app.S.Task("t1").Outside())
		if n < 6 {
			t.Fatalf("only %d sent out", n)
		}
		app.Local.SetBgTrayShut(true)
		tt := focusTester(app, 1400)
		all := strings.Join(tt.Texts(), "\n")
		for _, no := range []string{app.L.T("wait.how.title"), app.L.T("until.title", "both pictures agree"), app.L.T("handoff.settled.closed"), app.L.T("until.met", 0)} {
			if strings.Contains(all, no) {
				t.Errorf("%s: a task at work still says %q", lang, no)
			}
		}
		head := app.L.T("outside.count", n)
		first := app.outsideSentence(app.S.Task("t1").Outside()[0], "")
		if !hasText(tt, head) || strings.Contains(all, first) {
			t.Fatalf("%s: what went out is not one folded row: %s", lang, all)
		}
		tt.Click(head)
		sbSettle(tt)
		if !strings.Contains(strings.Join(tt.Texts(), "\n"), first) {
			t.Errorf("%s: opened, it does not say %q", lang, first)
		}
		tray := app.L.T("bg.head", 1)
		if !hasText(tt, tray) {
			t.Fatalf("%s: no background row", lang)
		}
		tt.Click(tray)
		sbSettle(tt)
		if app.Local.BgTrayShut() {
			t.Errorf("%s: the background row does not open", lang)
		}
	}
}

func TestHandoffStands(t *testing.T) {
	app := tailApp(t, i18n.EN)
	task := app.S.Task("t1")
	you := &Block{K: "you", Seq: 200}
	h := task.Card.Handoff
	at := func(state, when string) bool {
		h.State, h.At = state, when
		return handoffStands(task, &taskMemo{turns: []Turn{{Seq: 200, Prompt: you}}})
	}
	now := time.Now().UTC()
	if at("settled", now.Add(-time.Hour).Format(time.RFC3339)) || !at("settled", now.Format(time.RFC3339)) || !at("taken", now.Add(-time.Hour).Format(time.RFC3339)) {
		t.Error("over, it goes with the next words; still going, it stays")
	}
	if handoffStands(task, &taskMemo{working: true, inTurn: true}) || handoffStands(&store.Task{}, &taskMemo{}) {
		t.Error("it stands under work going on")
	}
}

// DUCTER_TAIL_SHOTS=<dir> go test ./internal/views -run TaskTailShots
func TestTaskTailShots(t *testing.T) {
	dir := os.Getenv("DUCTER_TAIL_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_TAIL_SHOTS")
	}
	for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
		for _, dark := range []bool{false, true} {
			for _, open := range []bool{false, true} {
				app := tailApp(t, lang)
				app.Local.SetBgTrayShut(!open)
				if open {
					app.open = map[string]bool{"sent:t1": true}
				}
				tt := ui.NewTesterWith(app.View, 1000, 800, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt.SetScale(2)
				tt.SetDark(dark)
				sbSettle(tt)
				name := map[bool]string{false: "shut", true: "open"}[open] + "-" + string(lang) + map[bool]string{false: "-light", true: "-dark"}[dark]
				f, err := os.Create(filepath.Join(dir, name+".png"))
				if err != nil {
					t.Fatal(err)
				}
				_ = png.Encode(f, tt.Image())
				f.Close()
			}
		}
	}
}

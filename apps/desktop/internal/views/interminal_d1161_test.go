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

const lentLine = "cd /Users/someone/dev/tea && claude --resume 3b0c2e44-0b5e-4c2e-9a77-2f3d1c0e9a55"

// lentApp is a done task on this Mac; card changes its card as the home would.
func lentApp(t *testing.T, lang i18n.Lang, w int, dark bool) (*App, *ui.Tester, *[]any, func(fn func(cd *protocol.TaskCard))) {
	t.Helper()
	app, _, sent := benchFixture(t, lang)
	if dark {
		app.T = theme.PebbleDark()
	}
	place := protocol.Place{Kind: "repo", Device: "local", RepoPath: "/Users/someone/dev/tea", Worktree: "/Users/someone/dev/tea", Branch: "ducter/oolong", BaseBranch: "main"}
	now := app.Now().UTC().Format(time.RFC3339)
	card := protocol.TaskCard{TaskID: "t_tea", Title: "Add Oolong to the tea timer", Harness: "claude-code", Model: "haiku", Place: place, Attention: protocol.Done, Residency: "parked", OpenedAt: now, UpdatedAt: now}
	tt := ui.NewTesterWith(app.View, w, 860, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.SetDark(dark)
	set := func(fn func(cd *protocol.TaskCard)) {
		fn(&card)
		card.Truth = nil
		if card.Terminal != nil { // as the home says it
			card.Truth = &protocol.TaskTruth{State: protocol.TruthWaiting, Wait: &protocol.TruthWait{Name: "It's in your terminal."}}
		}
		app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{card}}})
		tt.Frame()
		tt.Frame()
	}
	set(func(*protocol.TaskCard) {})
	return app, tt, sent, set
}

// D1161: asked where its words go, lent, opened by the person's own tap,
// taken back; while they have it nothing can be typed to it here.
func TestContinueInYourTerminal(t *testing.T) {
	app, tt, sent, set := lentApp(t, i18n.EN, 1400, false)
	var opened []string
	app.OpenCommand = func(l string) error { opened = append(opened, l); return nil }
	L := app.L
	if err := tt.Click(L.T("task.more")); err != nil {
		t.Fatal(err)
	}
	if err := tt.ChooseMenuItem(L.T("term.go")); err != nil {
		t.Fatalf("%v in %v", err, tt.Menu())
	}
	tt.Frame()
	if !hasText(tt, L.T("term.ask", "Claude Code")) || hasText(tt, L.T("term.ask.busy")) {
		t.Fatalf("not asked: %q", texts(tt))
	}
	*sent = nil
	if err := tt.Click(L.T("term.take")); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if r, ok := lastSent[protocol.TerminalReq](*sent); !ok || r.Op != "take" || r.TaskID != "t_tea" {
		t.Fatalf("sent %+v", *sent)
	}
	if !hasText(tt, L.T("term.closing")) || hasText(tt, L.T("term.copy")) {
		t.Error("no line to run before it is theirs")
	}
	set(func(cd *protocol.TaskCard) {
		cd.Terminal = &protocol.TaskTerminal{State: "yours", Command: lentLine, Held: 2}
	})
	if !hasText(tt, lentLine) || !hasText(tt, L.T("term.held", 2)) {
		t.Fatalf("theirs: %q", texts(tt))
	}
	if err := tt.Click(L.T("term.open")); err != nil {
		t.Fatal(err)
	}
	if len(opened) != 1 || opened[0] != lentLine {
		t.Errorf("opened %q", opened)
	}
	if err := tt.Click(L.T("term.copy")); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if tt.Clipboard() != lentLine || !hasText(tt, L.T("term.copied")) {
		t.Errorf("copied %q", tt.Clipboard())
	}
	*sent = nil
	if err := tt.Click(L.T("term.back")); err != nil {
		t.Fatal(err)
	}
	if r, ok := lastSent[protocol.TerminalReq](*sent); !ok || r.Op != "back" || r.Sure {
		t.Fatalf("sent %+v", *sent)
	}
	// Codex keeps no record of being open: the person says it is closed.
	set(func(cd *protocol.TaskCard) {
		cd.Harness, cd.Terminal = "codex", &protocol.TaskTerminal{State: "returning", Command: lentLine, Unsure: true}
	})
	if err := tt.Click(L.T("term.sure")); err != nil {
		t.Fatal(err)
	}
	if r, _ := lastSent[protocol.TerminalReq](*sent); !r.Sure {
		t.Error("said closed, but not sent so")
	}
	// Its computer can't be asked: said, and the person's word still brings it back.
	set(func(cd *protocol.TaskCard) {
		cd.Harness, cd.Terminal = "claude-code", &protocol.TaskTerminal{State: "returning", Command: lentLine, Waits: "away"}
	})
	if !hasText(tt, L.T("term.returning.away")) || !hasText(tt, L.T("term.sure")) {
		t.Errorf("away: %q", texts(tt))
	}
	// A home too old for it: said, and nothing asked of it.
	set(func(cd *protocol.TaskCard) { cd.Terminal = nil })
	app.homeCan, app.homeSaid, *sent = nil, true, nil
	app.takeTerminal(app.S.Task("t_tea"))
	app.quoteLines(nil, "t_tea", protocol.QuoteLines{Path: "a.ts", Side: "new", From: 1, To: 1}, []string{"one"}, nil, false)
	if app.SendToTask("t_tea", "look") || len(*sent) != 0 || len(app.lineQuotesOf("t_tea")) != 1 || app.S.Task("t_tea").Card.Terminal != nil {
		t.Errorf("an older home was asked: %+v", *sent)
	}
	app.setLineQuotes("t_tea", nil)
	app.homeCan = []string{"terminal", "line_quotes"}
	// Refused: the composer is back, and it says why.
	set(func(cd *protocol.TaskCard) { cd.Terminal = nil })
	app.takeTerminal(app.S.Task("t_tea"))
	app.Receive(protocol.ServerFrame{T: "task_terminal", TaskID: "t_tea", Why: "away"})
	tt.Frame()
	tt.Frame()
	if hasText(tt, L.T("term.closing")) || !hasText(tt, L.T("term.why.away")) {
		t.Errorf("refused: %q", texts(tt))
	}
}

// On another computer it is a line to copy; an agent that can't doesn't offer it.
func TestContinueInYourTerminalElsewhere(t *testing.T) {
	app, tt, _, set := lentApp(t, i18n.ZH, 1000, false)
	app.OpenCommand = func(string) error { t.Fatal("opened here"); return nil }
	set(func(cd *protocol.TaskCard) {
		cd.Place.Device = "dev_hel"
		cd.Terminal = &protocol.TaskTerminal{State: "yours", Command: lentLine}
	})
	if hasText(tt, app.L.T("term.open")) || !hasText(tt, app.L.T("term.copy")) {
		t.Errorf("elsewhere: %q", texts(tt))
	}
	task := app.S.Task("t_tea")
	set(func(cd *protocol.TaskCard) { cd.Terminal = nil })
	if !app.canTerminal(app.S.Task("t_tea")) {
		t.Error("Claude Code can")
	}
	for _, fn := range []func(cd *protocol.TaskCard){
		func(cd *protocol.TaskCard) { cd.Harness = "pi" },
		func(cd *protocol.TaskCard) { cd.Harness = "codex"; cd.Residency = "archived" },
		func(cd *protocol.TaskCard) { cd.Residency = "parked"; cd.Attention = protocol.Dropped },
	} {
		set(fn)
		if task = app.S.Task("t_tea"); app.canTerminal(task) {
			t.Errorf("offered: %+v", task.Card)
		}
	}
}

// While they have it, it isn't done: a waiting mark and tone, in the way's rows, and nothing of it is
// merged or published. What Ducter's side still waits for is said.
func TestInYourTerminalIsNotDone(t *testing.T) {
	app, tt, _, set := lentApp(t, i18n.EN, 1400, false)
	L := app.L
	if !hasText(tt, L.T("result.pr")) || app.signOf(app.S.Task("t_tea")) == signWaiting {
		t.Fatalf("before: %q", texts(tt))
	}
	set(func(cd *protocol.TaskCard) {
		cd.Terminal = &protocol.TaskTerminal{State: "yours", Command: lentLine}
	})
	x := app.S.Task("t_tea")
	if app.signOf(x) != signWaiting || truthState(x) != "waiting" || !app.onTheWay(x) || x.CanIntegrate() {
		t.Errorf("sign %v, state %s, on the way %v, merged %v", app.signOf(x), truthState(x), app.onTheWay(x), x.CanIntegrate())
	}
	if hasText(tt, L.T("result.pr")) || hasText(tt, L.T("result.merge", "main")) {
		t.Errorf("still offered: %q", texts(tt))
	}
	if !hasText(tt, "Add Oolong to the tea timer") || hasText(tt, L.T("onhand.wait.unsaid")) {
		t.Errorf("its head: %q", texts(tt))
	}
	for _, w := range []string{"background", "away", "open"} {
		set(func(cd *protocol.TaskCard) { cd.Terminal = &protocol.TaskTerminal{State: "closing", Waits: w} })
		if !hasText(tt, L.T("term.closing."+w)) {
			t.Errorf("%s: %q", w, texts(tt))
		}
	}
}

// DUCTER_LINE_SHOTS=<dir> writes the shots.
func TestInTerminalShots(t *testing.T) {
	dir := os.Getenv("DUCTER_LINE_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_LINE_SHOTS=<dir> to write the shots")
	}
	for _, k := range []struct {
		lang i18n.Lang
		w    int
		dark bool
	}{{i18n.ZH, 1400, false}, {i18n.EN, 1400, true}, {i18n.ZH, 1000, true}, {i18n.EN, 1000, false}} {
		app, tt, _, set := lentApp(t, k.lang, k.w, k.dark)
		app.OpenCommand = func(string) error { return nil }
		tt.SetScale(2)
		mode := map[bool]string{true: "dark", false: "light"}[k.dark]
		shot := func(name string) {
			tt.Advance(time.Second)
			f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-b-%s-%d-%s-%s.png", name, k.w, k.lang, mode)))
			if err != nil {
				t.Fatal(err)
			}
			defer f.Close()
			if err := png.Encode(f, tt.Image()); err != nil {
				t.Fatal(err)
			}
		}
		app.terminalAsk = "t_tea"
		tt.Frame()
		shot("ask")
		app.terminalAsk = ""
		for _, st := range []string{"closing", "yours", "returning", "away"} {
			set(func(cd *protocol.TaskCard) {
				cd.Terminal = &protocol.TaskTerminal{State: map[string]string{"away": "returning"}[st] + map[bool]string{true: st}[st != "away"], Waits: map[string]string{"closing": "background", "away": "away"}[st], Command: lentLine, Held: map[string]int{"yours": 1}[st]}
			})
			shot(st)
		}
	}
}

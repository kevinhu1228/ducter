package views

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// specAroundTest splits a sentence's one %s around the parts that fill it,
// as the page must: the words come from the tables, never from the view.
func specAroundTest(s string, inner ...string) []string {
	i := strings.Index(s, "%s")
	if i < 0 {
		return []string{s}
	}
	out := []string{}
	if i > 0 {
		out = append(out, s[:i])
	}
	out = append(out, inner...)
	if rest := s[i+2:]; rest != "" {
		out = append(out, rest)
	}
	return out
}

// D831 (design/auto-as-code.md §5.5): a bound Auto's page says how it stands
// against its file, in the design's own words, under 规则写在 / Rules live in;
// a PR is a link to its page; nothing is said when it runs as written.
func TestKeepSpecStandingLines(t *testing.T) {
	const repo = "nowledge-co/mem"
	const path = "auto/pr-babysitter.md"
	const sha = "4be0c1d2e3f405162738495a6b7c8d9e0f1a2b3c"
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, c := range []struct {
			name string
			st   *protocol.AutoStanding
		}{
			{"asWritten", &protocol.AutoStanding{Kind: "asWritten"}},
			{"changedHere", &protocol.AutoStanding{Kind: "changedHere", PR: 12, Fields: []string{"a-day"}}},
			{"changedHereNoPr", &protocol.AutoStanding{Kind: "changedHere", Fields: []string{"a-day"}}},
			{"keptAfterClose", &protocol.AutoStanding{Kind: "keptAfterClose", PR: 12, Fields: []string{"speaks"}}},
			{"foreign", &protocol.AutoStanding{Kind: "foreign", PR: 12}},
			{"fileNewerLook", &protocol.AutoStanding{Kind: "fileNewer", Waits: "look", Commit: sha}},
			{"fileNewerGo", &protocol.AutoStanding{Kind: "fileNewer", Waits: "go", Commit: sha}},
			{"fileNewerNotNow", &protocol.AutoStanding{Kind: "fileNewer", Waits: "notNow", Commit: sha}},
			{"bothChanged", &protocol.AutoStanding{Kind: "bothChanged", Fields: []string{"a-day", "every"}}},
			{"unreadable", &protocol.AutoStanding{Kind: "unreadable", Commit: sha, Line: 7, Error: "bad when"}},
			{"pausedFileDeleted", &protocol.AutoStanding{Kind: "paused", Why: "fileDeleted", Commit: "c71d0e5f2a3b4c5d6e7f8091a2b3c4d5e6f70812"}},
			{"pausedRepoUnread", &protocol.AutoStanding{Kind: "paused", Why: "repoUnread"}},
			{"pausedRenamedHome", &protocol.AutoStanding{Kind: "paused", Why: "renamedHome"}},
			{"moving", &protocol.AutoStanding{Kind: "moving", To: "wey-gu/hel"}},
		} {
			app, _ := iaApp(t, lang)
			page := specPage(app, lang, repo, path, sha, c.st)
			app.S.KeepPages = map[string]*protocol.KeepPage{"kp_spec": page}
			app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Keeps: []protocol.KeepSheet{page.KeepSheet}}})
			app.openKeep("kp_spec")
			tt := ui.NewTesterWith(app.View, 1150, 1200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			for i := 0; i < 3; i++ {
				tt.Frame()
			}
			if !hasText(tt, app.L.T("keep.rule.file")) {
				t.Fatalf("%s/%s: no file row: %q", lang, c.name, tt.Texts())
			}
			want := specWant(app, c.st)
			for _, w := range want {
				// A piece beside a link is laid out trimmed; its edge space is a gap.
				if w = strings.TrimSpace(w); !hasText(tt, w) {
					t.Errorf("%s/%s: the standing line lost %q: %q", lang, c.name, w, tt.Texts())
				}
			}
			if c.st.Kind == "asWritten" {
				if !hasText(tt, app.L.T("keep.file.st.asWritten")) {
					t.Errorf("%s/%s: the in-step line is missing: %q", lang, c.name, tt.Texts())
				}
			}
			// A PR is the shared link, opening its pull request — never a raw URL on the page.
			if c.st.PR == 12 {
				if hasText(tt, "https://github.com/") {
					t.Errorf("%s/%s: a raw URL is shown: %q", lang, c.name, tt.Texts())
				}
				if err := tt.Click("PR #12"); err != nil {
					t.Fatalf("%s/%s: the PR link is not clickable: %v", lang, c.name, err)
				}
				tt.Frame()
				wantURL := "https://github.com/" + repo + "/pull/12"
				if got := tt.OpenedURLs(); len(got) != 1 || got[0] != wantURL {
					t.Errorf("%s/%s: the PR link opened %v, want %q", lang, c.name, got, wantURL)
				}
			}
			// Brief c left the stop words; D831 pauses instead, with its ask.
			if msg := app.L.T("keep.file.gone", "abc1234"); hasText(tt, msg) {
				t.Errorf("%s/%s: the old stop words are still shown: %q", lang, c.name, msg)
			}
		}
	}
}

// specWant is the standing line as the tables say it, split into the parts
// the page draws (a link, named fields, a commit).
func specWant(app *App, st *protocol.AutoStanding) []string {
	L := app.L
	pr := []string{"PR #12"}
	switch st.Kind {
	case "asWritten":
		return []string{L.T("keep.file.st.asWritten")}
	case "changedHere":
		if st.PR > 0 {
			return specAroundTest(L.T("keep.file.st.changedHere"), pr...)
		}
		return []string{L.T("keep.file.st.changedHereNoPr")}
	case "keptAfterClose":
		return specAroundTest(L.T("keep.file.st.keptAfterClose"), pr...)
	case "foreign":
		return specAroundTest(L.T("keep.file.st.foreign"), pr...)
	case "fileNewer":
		switch st.Waits {
		case "go":
			return []string{L.T("keep.file.st.fileNewer.go")}
		case "look":
			return []string{L.T("keep.file.st.fileNewer.look")}
		}
		return specAroundTest(L.T("keep.file.st.fileNewer.notNow"), "4be0c1d")
	case "bothChanged":
		return []string{strings.Split(L.T("keep.file.st.bothChanged"), "%s")[0], L.FieldWord("a-day"), L.T("keep.file.st.sep"), L.FieldWord("every")}
	case "unreadable":
		return []string{L.T("keep.file.st.unreadable", "7", "4be0c1d")}
	case "paused":
		switch st.Why {
		case "fileDeleted":
			return specAroundTest(L.T("keep.file.st.paused.fileDeleted"), "c71d0e5")
		case "repoUnread":
			return []string{L.T("keep.file.st.paused.repoUnread")}
		case "renamedHome":
			return []string{L.T("keep.file.st.paused.renamedHome")}
		}
	case "moving":
		return specAroundTest(L.T("keep.file.st.moving"), st.To)
	}
	return nil
}

// specPage is one bound Auto: its sheet, its editable rules and its file,
// standing as the test wants.
func specPage(app *App, lang i18n.Lang, repo, path, sha string, st *protocol.AutoStanding) *protocol.KeepPage {
	now := time.Now().UTC().Format(time.RFC3339)
	title := "Nowledge Mem PR Babysitter"
	sheet := protocol.KeepSheet{ID: "kp_spec", Title: title, Life: "on", Run: "perItem", Wakes: []protocol.KeepWake{{Kind: "arrives"}}, Since: now, EveryMs: 45 * 60_000, NextAt: now, Address: &protocol.KeepAddress{Name: title, Mem: "ready"}}
	return &protocol.KeepPage{
		KeepSheet: sheet,
		Cap:       10,
		Editable:  []string{"every", "until", "speaks", "cap", "where", "agent", "address", "said"},
		Spec:      &protocol.KeepSpecFact{Repo: repo, Path: path, Commit: "9f3c2a1", URL: "https://github.com/" + repo + "/blob/9f3c2a1/" + path, Standing: st},
	}
}

// D831 (§5.5, brief b): a bound Auto's rules change in place again: every
// row opens its editor, one saves, its receipt stands under the card and
// Undo puts it back.
func TestKeepSpecRulesEditable(t *testing.T) {
	app, sent := iaApp(t, i18n.ZH)
	page := specPage(app, i18n.ZH, "nowledge-co/mem", "auto/pr-babysitter.md", "4be0c1d2e3f405162738495a6b7c8d9e0f1a2b3c", &protocol.AutoStanding{Kind: "asWritten"})
	app.S.KeepPages = map[string]*protocol.KeepPage{"kp_spec": page}
	app.S.Devices = []protocol.DeviceView{
		{ID: "local", Name: "Ada's MacBook Air", Kind: "laptop", Home: true, State: "online"},
		{ID: "w-hel", Name: "hel", Kind: "server", State: "online"},
	}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Keeps: []protocol.KeepSheet{page.KeepSheet}}})
	app.openKeep("kp_spec")
	tt := ui.NewTesterWith(app.View, 1150, 1200, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	frames := func() {
		for i := 0; i < 3; i++ {
			tt.Frame()
		}
	}
	frames()
	e := &app.oh.keep.edit
	for _, c := range []struct{ label, field string }{
		{app.L.T("keep.rule.wakes"), "wakes"},
		{app.L.T("keep.rule.until"), "until"},
		{app.L.T("keep.rule.speaks"), "speaks"},
		{app.L.T("keep.rule.limits"), "cap"},
		{app.L.T("keep.rule.address"), "address"},
	} {
		if err := tt.Click(c.label); err != nil {
			t.Fatalf("the %q row does not open: %v; %q", c.label, err, tt.Texts())
		}
		frames()
		if e.open != c.field {
			t.Errorf("the %q row opened %q, want %q", c.label, e.open, c.field)
		}
		if err := tt.Click(app.L.T("keep.edit.cancel")); err != nil {
			t.Fatalf("cancel %q: %v", c.label, err)
		}
		frames()
	}
	// A save goes through the one keep_change path.
	if err := tt.Click(app.L.T("keep.rule.limits")); err != nil {
		t.Fatal(err)
	}
	frames()
	e.draft = "5"
	if err := tt.Click(app.L.T("keep.edit.save")); err != nil {
		t.Fatal(err)
	}
	frames()
	var change *protocol.KeepChangeReq
	for i := len(*sent) - 1; i >= 0; i-- {
		if r, ok := (*sent)[i].(protocol.KeepChangeReq); ok {
			change = &r
			break
		}
	}
	if change == nil || change.ID != "kp_spec" || change.Change.Cap != 5 {
		t.Fatalf("saving the cap sent %+v of %v", change, *sent)
	}
	// The home answers: the receipt (one sentence and 撤销) stands under the card.
	app.Receive(protocol.ServerFrame{T: "keep_changed", ID: "kp_spec", KeepEdit: &protocol.KeepEditFrame{T: "keep_changed", ID: "kp_spec", OK: true,
		Edits: []protocol.KeepEdit{{Field: "cap", From: "10", To: "5"}}, Undo: &protocol.KeepChange{Cap: 10}}})
	frames()
	want := app.L.T("keep.edit.done", app.keepEditSentence("you", protocol.KeepEdit{Field: "cap", From: "10", To: "5"}))
	if !hasText(tt, want) {
		t.Errorf("the receipt under the card is missing %q: %q", want, tt.Texts())
	}
	if err := tt.Click(app.L.T("keep.edit.undo")); err != nil {
		t.Fatalf("undo: %v", err)
	}
	frames()
	last := (*sent)[len(*sent)-1]
	if r, ok := last.(protocol.KeepChangeReq); !ok || !r.Undo || r.ID != "kp_spec" {
		t.Fatalf("undo sent %+v", last)
	}
	app.Receive(protocol.ServerFrame{T: "keep_changed", ID: "kp_spec", KeepEdit: &protocol.KeepEditFrame{T: "keep_changed", ID: "kp_spec", OK: true, Undone: true}})
	frames()
	if !hasText(tt, app.L.T("keep.edit.undone")) {
		t.Errorf("an undone change still reads as done: %q", tt.Texts())
	}
}

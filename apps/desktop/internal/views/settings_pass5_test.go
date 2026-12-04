package views

import (
	"strings"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// Settings pass 5 (2026-12-05): Partner, Passwords & cards, To-do sources and Import on the Mac. Each
// test is one finding of the pass's critique (.shots/settings-pass5/); the web's
// settings-pass5.test.ts holds the same rules. Partner's "said once" with no AI agent is in
// TestD322PartnerStory's "none" case.

// The tasks card's title is a title: no full stop before its chevron (zh and en).
func TestPass5TasksTitleHasNoStop(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lg)
		for _, s := range []string{L.T("loadout.tasks.how"), L.T("loadout.tasks.only", "Codex")} {
			k := s
			if strings.HasSuffix(s, "。") || strings.HasSuffix(s, ".") {
				t.Errorf("%s %s ends in a stop: %q", lg, k, s)
			}
		}
	}
}

// Exit passwords: the note says where the password is kept; the add row says what it is for, not that again.
func TestPass5ProxyAddSaysWhatFor(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1000, func(t *testing.T, app *App) {
			app.S.Saved = &protocol.ServerFrame{T: "saved"}
		}, TabAutofill)
		why := app.L.T("af.proxy.why")
		if !hasText(tt, why) {
			t.Fatalf("%s: the empty Exit passwords row has no line: %q", lg, tt.Texts())
		}
		for _, w := range []string{"存在这里", "lives here"} {
			if strings.Contains(why, w) {
				t.Errorf("%s: the add row says again where the password is kept: %q", lg, why)
			}
		}
	}
}

// To-do sources with nothing added: the note under 可以加上这些 says what adding one does (never that
// nothing is added, which the head already says), and the vault row says what it adds.
func TestPass5TodosEmptySaysWhy(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _, tt := todoApp(t, lg, 1000, 1200)
		app.Receive(protocol.ServerFrame{T: "sources", Sources: &protocol.SourcesFrame{View: &protocol.SourcesView{}}})
		app.openTab(TabTodos)
		todoFrames(tt, 4)
		for _, k := range []string{"todos.empty", "todos.add.path.help"} {
			if !hasText(tt, app.L.T(k)) {
				t.Errorf("%s: no %s in %q", lg, k, tt.Texts())
			}
		}
		if s := app.L.T("todos.empty"); strings.Contains(s, "还没有加上") || strings.Contains(s, "Nothing added") {
			t.Errorf("%s: the note repeats the head: %q", lg, s)
		}
	}
}

// Import with nothing in: the card's title is the value (your past conversations), not the head's
// words again; the foot line asks, and its link names where it goes.
func TestPass5ImportSaidOnce(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt := setPolish3Tester(t, lg, 1000, func(t *testing.T, app *App) {
			app.S.Imports = &protocol.ImportsFrame{}
		}, TabImport)
		if !hasText(tt, app.L.T("imports.empty.what")) {
			t.Fatalf("%s: no empty card: %q", lg, tt.Texts())
		}
		if lg == i18n.ZH && app.L.T("imports.empty.what") != "把以前的对话带进来" {
			t.Errorf("the card's title: %q", app.L.T("imports.empty.what"))
		}
		if strings.Contains(app.L.T("imports.more.plugins"), "仓库") || strings.Contains(app.L.T("imports.more.plugins"), "repositories") {
			t.Errorf("%s: the foot line names repositories beside a marketplace link: %q", lg, app.L.T("imports.more.plugins"))
		}
	}
}

// Importers whose apps aren't on this computer: no "choosing one shows what it reads first" over rows
// none of which can be chosen; one that can be installed brings the note back.
func TestPass5ImportNoteOnlyWhenChoosable(t *testing.T) {
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		away := []protocol.ImportAvailable{{ID: "lody", App: "Lody"}, {ID: "t3", App: "T3 Code"}}
		app, tt := setPolish3Tester(t, lg, 1000, func(t *testing.T, app *App) {
			app.S.Imports = &protocol.ImportsFrame{Available: away}
		}, TabImport)
		if !hasText(tt, "Lody") || hasText(tt, app.L.T("imports.avail.note")) {
			t.Errorf("%s: none can be chosen, yet the note says what choosing does: %q", lg, tt.Texts())
		}
		app2, tt2 := setPolish3Tester(t, lg, 1000, func(t *testing.T, app *App) {
			app.S.Imports = &protocol.ImportsFrame{Available: []protocol.ImportAvailable{{ID: "lody", App: "Lody", Detected: true}}}
		}, TabImport)
		if !hasText(tt2, app2.L.T("imports.avail.note")) {
			t.Errorf("%s: one can be chosen and the note is gone: %q", lg, tt2.Texts())
		}
	}
}

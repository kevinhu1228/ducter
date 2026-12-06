package views

import (
	"strings"
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D847: Settings › 账号 / Accounts' three source tiles — 通讯录 / Contacts,
// 笔记 / Notes, 文件夹 / Folders. Opening Accounts asks for them (the socket
// stays subscribed); the frame draws one group each, with the sources, the
// counts, the fold to add an allowed folder and the add row's path field.

func libraryFrame() protocol.ServerFrame {
	n1, n2 := 3, 2
	const home = "/Users/wei"
	return protocol.ServerFrame{T: "library", Library: &protocol.LibraryFrame{
		Home: home,
		Contacts: protocol.LibraryContacts{
			Sources: []protocol.LibrarySource{
				{ID: "mac", Title: "Contacts", Kind: "mac", State: "ok"},
				{ID: "conn:c1", Title: "Google Contacts", Kind: "connection", State: "ok"},
			},
			Count:       128,
			RefreshedAt: "2026-12-05T01:00:00Z",
		},
		Notes: protocol.LibraryGroup{
			Sources: []protocol.LibrarySource{{ID: "folder:/Users/wei/我的笔记", Title: "我的笔记", Kind: "folder", State: "ok", Count: &n1, Path: "/Users/wei/我的笔记"}},
			Count:   3,
		},
		Folders: protocol.LibraryGroup{
			Sources: []protocol.LibrarySource{{ID: "/Users/wei/合同和票据", Title: "合同和票据", Kind: "folder", State: "ok", Count: &n2, Path: "/Users/wei/合同和票据"}},
			Count:   2,
		},
	}}
}

func TestLibraryTiles(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, sent := uaApp(t, lang, nil, false)
		L := app.L
		app.OpenSettings()
		app.settings.tab = TabAccounts
		app.openTab(TabAccounts)
		found := false
		for _, f := range *sent {
			if req, ok := f.(protocol.LibraryReq); ok && req.T == "library" {
				found = true
			}
		}
		if !found {
			t.Errorf("%s: opening Accounts never asked for the source tiles", lang)
		}
		app.Receive(libraryFrame())
		tt.SetSize(1150, 1900)
		for i := 0; i < 4; i++ {
			tt.Advance(120 * time.Millisecond)
			tt.Frame()
		}
		for _, want := range []string{L.T("library.sec"), L.T("library.contacts"), L.T("library.notes"), L.T("library.folders"), L.T("library.notes.add.help"), L.T("library.folders.foot")} {
			if !hasText(tt, want) {
				t.Errorf("%s: missing %q; texts: %q", lang, want, tt.Texts())
			}
		}
		if !hasText(tt, L.T("library.contacts.count", 128)) {
			t.Errorf("%s: no contacts count", lang)
		}
		// The path shows with ~ for home; a long one keeps its tail (the whole path is the tooltip).
		if !hasText(tt, "~/我的笔记") || !hasText(tt, "~/合同和票据") {
			t.Errorf("%s: no ~ path row: %q", lang, tt.Texts())
		}
		// Read-only is said once, in the section's note: no row, foot or add row says it again.
		readonly := map[i18n.Lang]string{i18n.ZH: "只读", i18n.EN: "Read-only"}[lang]
		all := strings.Join(tt.Texts(), "\n")
		if n := strings.Count(strings.ToLower(all), strings.ToLower(readonly)); n != 1 {
			t.Errorf("%s: read-only said %d times, want once", lang, n)
		}
	}
}

func TestLibraryRemoveAsksInPlace(t *testing.T) {
	app, tt, sent := uaApp(t, i18n.ZH, nil, false)
	L := app.L
	app.Receive(libraryFrame())
	app.settings.tab = TabAccounts
	app.openTab(TabAccounts)
	tt.SetSize(1150, 1900)
	for i := 0; i < 4; i++ {
		tt.Advance(120 * time.Millisecond)
		tt.Frame()
	}
	before := len(*sent)
	// 移除 is the shared quiet danger action: no chevron, and it asks before it stops reading.
	if err := tt.Click(L.T("library.remove")); err != nil {
		t.Fatalf("no 移除: %v", err)
	}
	for i := 0; i < 3; i++ {
		tt.Advance(120 * time.Millisecond)
		tt.Frame()
	}
	if !hasText(tt, L.T("library.remove.ask", "我的笔记")) {
		t.Fatalf("removal did not ask in place: %q", tt.Texts())
	}
	if len(*sent) != before {
		t.Fatalf("a removal was sent before the confirmation")
	}
	if !hasText(tt, L.T("library.cancel")) {
		t.Fatalf("no way back from the removal ask")
	}
}

func TestShortLibPath(t *testing.T) {
	if got := shortLibPath("/Users/wei", "/Users/wei/我的笔记"); got != "~/我的笔记" {
		t.Errorf("home path: %q", got)
	}
	long := shortLibPath("/Users/wei", "/Users/wei/Documents/2026 年的合同和票据/租约/续租/签好的续租合同/扫描件")
	if !strings.HasPrefix(long, "~/Documents") || !strings.Contains(long, "…") || !strings.HasSuffix(long, "扫描件") || len([]rune(long)) > 38 {
		t.Errorf("long home path: %q", long)
	}
	outside := shortLibPath("", "/var/folders/1m/dzk8wjnx6lbd5p6rq2c_q1xc0000gn/T/ducter-demo/library/papers")
	if !strings.HasPrefix(outside, "/var") || !strings.Contains(outside, "…") || !strings.HasSuffix(outside, "papers") || len([]rune(outside)) > 38 {
		t.Errorf("outside home: %q", outside)
	}
}

func TestLibraryAddFolderRow(t *testing.T) {
	app, tt, _ := uaApp(t, i18n.ZH, nil, false)
	L := app.L
	app.Receive(libraryFrame())
	app.settings.tab = TabAccounts
	app.openTab(TabAccounts)
	tt.SetSize(1150, 1900)
	for i := 0; i < 4; i++ {
		tt.Advance(120 * time.Millisecond)
		tt.Frame()
	}
	add, ok := tt.Find(L.T("library.folders.add"))
	if !ok {
		t.Fatalf("no add row: %q", tt.Texts())
	}
	tt.ClickAt(add.X+add.W/2, add.Y+add.H/2)
	for i := 0; i < 3; i++ {
		tt.Advance(120 * time.Millisecond)
		tt.Frame()
	}
	if !hasText(tt, L.T("library.add")) || !hasText(tt, L.T("library.add.path")) {
		t.Fatalf("no inline path field after 允许一个文件夹: %q", tt.Texts())
	}
}

// ios-0178: a tile holding one thing says it in the singular ("1 note", never "1 notes").
func TestLibraryCountOfOne(t *testing.T) {
	en := i18n.New(i18n.EN)
	for key, want := range map[string]string{"library.contacts.count": "1 card", "library.notes.count": "1 note", "library.folders.count": "1 file"} {
		if got := en.N(key, 1, 1); got != want {
			t.Errorf("%s: %q, want %q", key, got, want)
		}
	}
	if got := en.N("library.notes.count", 3, 3); got != "3 notes" {
		t.Errorf("3 notes: %q", got)
	}
	if got := i18n.New(i18n.ZH).N("library.notes.count", 1, 1); got != "1 篇笔记" {
		t.Errorf("zh: %q", got)
	}
}

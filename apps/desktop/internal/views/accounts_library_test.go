package views

import (
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING-G4: Settings › 账号 / Accounts' three source tiles — 通讯录 / Contacts,
// 笔记 / Notes, 文件夹 / Folders. Opening Accounts asks for them (the socket
// stays subscribed); the frame draws one group each, with the sources, the
// counts, the fold to add an allowed folder and the add row's path field.

func libraryFrame() protocol.ServerFrame {
	n1, n2 := 3, 2
	p := "/Users/wei/papers"
	return protocol.ServerFrame{T: "library", Library: &protocol.LibraryFrame{
		Contacts: protocol.LibraryContacts{
			Sources: []protocol.LibrarySource{
				{ID: "mac", Title: "Contacts", Kind: "mac", State: "ok"},
				{ID: "conn:c1", Title: "Google Contacts", Kind: "connection", State: "ok"},
			},
			Count:       128,
			RefreshedAt: "2026-12-05T01:00:00Z",
		},
		Notes: protocol.LibraryGroup{
			Sources: []protocol.LibrarySource{{ID: "folder:/Users/wei/Notes", Title: "Notes", Kind: "folder", State: "ok", Count: &n1, Path: "/Users/wei/Notes"}},
			Count:   3,
		},
		Folders: protocol.LibraryGroup{
			Sources: []protocol.LibrarySource{{ID: p, Title: "papers", Kind: "folder", State: "ok", Count: &n2, Path: p}},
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
		for _, want := range []string{L.T("library.sec"), L.T("library.contacts"), L.T("library.notes"), L.T("library.folders"), L.T("library.notes.noauthority"), L.T("library.folders.foot")} {
			if !hasText(tt, want) {
				t.Errorf("%s: missing %q; texts: %q", lang, want, tt.Texts())
			}
		}
		if !hasText(tt, L.T("library.contacts.count", 128)) {
			t.Errorf("%s: no contacts count", lang)
		}
		if !hasText(tt, "papers") || !hasText(tt, "/Users/wei/papers") {
			t.Errorf("%s: no allowed folder row: %q", lang, tt.Texts())
		}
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
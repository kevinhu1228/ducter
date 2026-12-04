// D-PENDING-G4 (D835, research/271 §4.4 slices 3–4): Settings › 账号 / Accounts' three source tiles —
// 通讯录 / Contacts, 笔记 / Notes, 文件夹 / Folders — in the same world as the accounts (D43:
// where it lives and what it does). Read-only everywhere; a write to any of them is a card.
// Only shared controls (settings_rows.go, components.go); no tile art yet (the tiles are literal
// rows, D161). The web's accounts.tsx draws the same tiles.
package views

import (
	"strings"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// libraryState is the tiles' local editor: which kind's add row is open and
// the typed path. Nothing is kept outside the window.
type libraryState struct {
	adding bool
	kind   string
	path   string
	focus  bool
}

// librarySection is the three tiles, one group each, one under another
// (D289: never a masonry), after the account sources and before 打电话.
func (a *App) librarySection(c *ui.Context) {
	t := a.T
	v := a.S.Library
	if v == nil {
		if a.S.Welcomed {
			a.paneWait(c, "library", a.L.T("library.loading"))
		}
		return
	}
	ui.Column(c.Key("acct-library")).Gap(t.S2).Children(func() {
		a.sectionHead(c, a.L.T("library.sec"), a.L.T("library.lede"))
		ui.Column(c).Gap(t.S5).Children(func() {
			a.libraryContacts(c, &v.Contacts)
			a.libraryRoots(c, "notes", a.L.T("library.notes"), &v.Notes)
			a.libraryRoots(c, "folders", a.L.T("library.folders"), &v.Folders)
		})
	})
}

// libraryFact is the Reads / Asks pair of one tile, as the accounts' details
// show them (D43: what it does).
func (a *App) libraryFact(c *ui.Context, key, reads, asks string) {
	t := a.T
	ui.Column(c.Key("facts:"+key)).Padding(t.S4, t.S5, 0, t.S5).Gap(4).Children(func() {
		for _, row := range [][2]string{{a.L.T("tile.reads.label"), reads}, {a.L.T("tile.asks.label"), asks}} {
			ui.Row(c).Gap(t.S3).Children(func() {
				uiText(c, row[0]).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted).Width(40)
				uiText(c, keepClauses(row[1])).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkSoft).Grow(1).Basis(0).MinWidth(0)
			})
		}
	})
}

// libraryContacts is the 通讯录 / Contacts tile: where it lives (a Google
// Contacts connection, or the Mac app's feed), what it holds, and 重新读一遍.
func (a *App) libraryContacts(c *ui.Context, g *protocol.LibraryContacts) {
	t := a.T
	name := a.L.T("library.contacts")
	line := a.L.T("library.contacts.none")
	if len(g.Sources) > 0 {
		line = a.L.T("library.contacts.count", g.Count)
	}
	var control func()
	if len(g.Sources) > 0 && g.RefreshedAt != "" {
		control = func() {
			uiText(c, keepClauses(a.L.T("library.contacts.refreshed", a.ago(g.RefreshedAt)))).FontSize(t.XS).TextColor(t.InkMuted)
		}
	}
	a.group(c, "lib-contacts", "", "", func() {
		a.headRow(c, "lib-contacts", nil, name, line, sideInk, control)
		if len(g.Sources) == 0 {
			a.libraryFact(c, "lib-contacts", a.L.T("library.contacts.reads"), a.L.T("library.contacts.asks"))
			uiText(c, keepClauses(a.L.T("library.contacts.how"))).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkMuted).Padding(t.S4, t.S5, t.S4, t.S5)
			return
		}
		a.libraryFact(c, "lib-contacts", a.L.T("library.contacts.reads"), a.L.T("library.contacts.asks"))
		for i := range g.Sources {
			src := &g.Sources[i]
			title := src.Title
			sub := ""
			if src.Kind == "mac" {
				title = a.L.T("library.contacts.mac")
			} else if src.Kind == "connection" {
				sub = a.L.T("library.contacts.via")
			}
			a.tileRow(c, "lib-src:"+src.ID, nil, title, sub, nil)
		}
		a.footRow(c, "lib-contacts-end", a.L.T("library.readonly"), func() {
			if a.quietLink(c, "lib-refresh", a.L.T("library.contacts.refresh"), a.L.T("library.contacts")) {
				a.send(protocol.LibraryRefreshReq{T: "library_refresh", What: "contacts"})
			}
		})
	})
}

// libraryRoots is the 笔记 / Notes and 文件夹 / Folders tiles: the allowed
// folders as rows with 移除, and an add row that opens one path field.
func (a *App) libraryRoots(c *ui.Context, kind, name string, g *protocol.LibraryGroup) {
	t := a.T
	line := a.L.T("library.roots.none")
	if len(g.Sources) > 0 {
		line = a.L.T("library."+kind+".count", g.Count)
	}
	a.group(c, "lib-"+kind, "", "", func() {
		a.headRow(c, "lib-"+kind, nil, name, line, sideInk, nil)
		a.libraryFact(c, "lib-"+kind, a.L.T("library."+kind+".reads"), a.L.T("library."+kind+".asks"))
		if kind == "notes" {
			uiText(c, keepClauses(a.L.T("library.notes.noauthority"))).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkMuted).Padding(t.S2, t.S5, t.S4, t.S5)
		}
		for i := range g.Sources {
			src := &g.Sources[i]
			sub := src.Path
			tone := sideMuted
			if src.State == "missing" {
				sub = a.L.T("library.missing")
				tone = sideFailed
			}
			a.tileRowTone(c, "lib-root:"+src.ID, nil, src.Title, sub, tone, func() {
				if a.quietLink(c, "lib-rem:"+src.ID, a.L.T("library.remove"), a.L.T("library.remove")) {
					a.send(protocol.LibraryRootReq{T: "library_root", Kind: kind, Op: "remove", Path: src.Path})
				}
			})
		}
		if a.library.adding && a.library.kind == kind {
			a.libraryPathRow(c, kind, name)
		} else if a.addRow(c, "lib-add:"+kind, a.L.T("library."+kind+".add"), a.L.T("library."+kind+".add.help")) {
			a.library.adding, a.library.kind, a.library.focus = true, kind, true
			a.library.path = ""
		}
		a.footRow(c, "lib-"+kind+"-end", a.L.T("library."+kind+".foot"), nil)
	})
}

// libraryPathRow is the inline folder-path editor: a shared text input, 加上
// and 取消; Enter adds, Escape cancels. The path is on this home.
func (a *App) libraryPathRow(c *ui.Context, kind, name string) {
	t := a.T
	a.sep(c)
	ui.Column(c.Key("lib-path:"+kind)).Padding(t.S4, t.S5).Gap(t.S2).Children(func() {
		in := ui.TextInput(c.Key("lib-path-in:"+kind), &a.library.path).
			Placeholder(a.L.T("library.add.path")).Label(a.L.T("library.add.path")).
			Height(t.ControlMD).Padding(0, t.S3).Radius(t.RadiusMD).Background(t.Bg).Border(1, t.LineSoft).
			Font(t.Mono).FontSize(t.MonoSM).OnSubmit(func() { a.libraryAdd(kind, name) })
		if a.library.focus {
			in.Focus()
			a.library.focus = false
		}
		ui.Row(c).Gap(t.S3).Children(func() {
			if a.buttonFor(c, a.L.T("library.add"), spoken(a.L, name, a.L.T("library.add")), btnSecondary, t.ControlSM, t.Surface) {
				a.libraryAdd(kind, name)
			}
			if a.quietLink(c, "lib-cancel:"+kind, a.L.T("library.cancel"), a.L.T("library.cancel")) {
				a.library.adding, a.library.path = false, ""
			}
		})
		uiText(c, keepClauses(a.L.T("library."+kind+".add.help"))).FontSize(t.XS).LineHeight(a.leading(1.5)).TextColor(t.InkMuted)
	})
}

func (a *App) libraryAdd(kind, name string) {
	p := strings.TrimSpace(a.library.path)
	if p == "" {
		return
	}
	a.library.adding, a.library.path = false, ""
	a.send(protocol.LibraryRootReq{T: "library_root", Kind: kind, Op: "add", Path: p})
}

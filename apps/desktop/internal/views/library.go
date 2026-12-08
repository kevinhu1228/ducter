// D847 (D835, research/271 §4.4 slices 3–4): Settings › 账号 / Accounts' three source tiles —
// 通讯录 / Contacts, 笔记 / Notes, 文件夹 / Folders — in the same world as the accounts (D43: where it
// lives and what it does). Each head wears an existing mark (a person, the notebook, a folder); a
// row without a mark starts on the head's text edge. Read-only is said once, in the section's note.
// A folder's path shows with ~ for home, middle-truncated, the whole one in its tooltip; 移除 is the
// shared quiet danger action that asks in place, never a chevron. The web's accounts.tsx draws the
// same tiles.
package views

import (
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// libraryState is the tiles' local editor: which kind's add row is open, the typed path, and which
// folder is being asked about before it stops being read. Nothing is kept outside the window.
type libraryState struct {
	adding   bool
	kind     string
	path     string
	focus    bool
	removing string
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
			a.libraryRoots(c, "notes", a.L.T("library.notes"), &v.Notes, v.Home)
			a.libraryRoots(c, "folders", a.L.T("library.folders"), &v.Folders, v.Home)
		})
	})
}

// shortLibPath is a folder's path as a row says it: ~ for the home, and the middle folded away when
// it is long; the whole path rides in the tooltip. The web's libPath.
func shortLibPath(home, p string) string {
	s := p
	if home != "" && (p == home || strings.HasPrefix(p, home+"/")) {
		s = "~" + strings.TrimPrefix(p, home)
	}
	r := []rune(s)
	if len(r) <= 38 {
		return s
	}
	return string(r[:14]) + "…" + string(r[len(r)-20:])
}

// libraryFact is the Reads / Asks pair of one tile (D43: what it does), its labels on the same text
// edge as the head's words and the rows' titles.
// asksLabel is the second label: 先问你 / Asks first, or a tile's own (笔记: 不会改 / Never changes).
func (a *App) libraryFact(c *ui.Context, key, reads, asksLabel, asks string) {
	t := a.T
	a.sep(c) // the hairline under the head, as the web's group borders each member
	rows := [][2]string{{a.L.T("tile.reads.label"), reads}, {asksLabel, asks}}
	// The label column is as wide as its longer label (Asks first, Never changes broke inside 40).
	var col float32 = 40
	for _, row := range rows {
		if w, _ := c.MeasureText(0, ui.Span{Text: row[0], Size: t.XS, Weight: 700}); w+1 > col {
			col = w + 1
		}
	}
	ui.Column(c.Key("facts:"+key)).Padding(t.S4, t.S5, t.S4, t.S5+40+t.S3).Gap(4).Children(func() {
		for _, row := range rows {
			ui.Row(c).Gap(t.S3).Children(func() {
				uiText(c, row[0]).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted).Width(col)
				uiText(c, keepClauses(row[1])).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkSoft).Grow(1).Basis(0).MinWidth(0)
			})
		}
	})
}

// libraryContacts is the 通讯录 / Contacts tile: where it lives (a Google Contacts connection, or the
// Mac app's feed), what it holds, when it last read, and 重新读一遍.
func (a *App) libraryContacts(c *ui.Context, g *protocol.LibraryContacts) {
	t := a.T
	name := a.L.T("library.contacts")
	line := a.L.T("library.contacts.none")
	if len(g.Sources) > 0 {
		line = a.L.N("library.contacts.count", g.Count, g.Count)
	}
	// A count is its own muted line (ui.md "A count or a time"); the empty line, which asks, is ink
	// (the web's GHead tone).
	tone := sideInk
	if len(g.Sources) > 0 {
		tone = sideMuted
	}
	refreshed := ""
	if len(g.Sources) > 0 && g.RefreshedAt != "" {
		refreshed = a.L.T("library.contacts.refreshed", a.ago(g.RefreshedAt))
	}
	a.group(c, "lib-contacts", "", "", func() {
		a.headRow(c, "lib-contacts", a.libTile(c, "contacts"), name, line, tone, nil)
		if len(g.Sources) == 0 {
			a.libraryFact(c, "lib-contacts", a.L.T("library.contacts.reads"), a.L.T("tile.asks.label"), a.L.T("library.contacts.asks"))
			uiText(c, keepClauses(a.L.T("library.contacts.how"))).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkMuted).Padding(t.S4, t.S5, t.S4, t.S5)
			return
		}
		a.libraryFact(c, "lib-contacts", a.L.T("library.contacts.reads"), a.L.T("tile.asks.label"), a.L.T("library.contacts.asks"))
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
		a.footRow(c, "lib-contacts-end", refreshed, func() {
			if a.quietLink(c, "lib-refresh", a.L.T("library.contacts.refresh"), a.L.T("library.contacts")) {
				a.send(protocol.LibraryRefreshReq{T: "library_refresh", What: "contacts"})
			}
		})
	})
}

// libraryRoots is the 笔记 / Notes and 文件夹 / Folders tiles: the allowed folders as rows with 移除
// (which asks in place), and an add row that opens one path field.
func (a *App) libraryRoots(c *ui.Context, kind, name string, g *protocol.LibraryGroup, home string) {
	line := a.L.T("library.roots.none")
	if len(g.Sources) > 0 {
		line = a.L.N("library."+kind+".count", g.Count, g.Count)
	}
	a.group(c, "lib-"+kind, "", "", func() {
		a.headRow(c, "lib-"+kind, a.libTile(c, kind), name, line, sideMuted, nil)
		asksLabel := a.L.T("tile.asks.label")
		if kind == "notes" {
			asksLabel = a.L.T("library.notes.never.label")
		}
		a.libraryFact(c, "lib-"+kind, a.L.T("library."+kind+".reads"), asksLabel, a.L.T("library."+kind+".asks"))
		for i := range g.Sources {
			src := &g.Sources[i]
			sub := src.Path
			tone := sideMuted
			if src.State == "missing" {
				sub = a.L.T("library.missing")
				tone = sideFailed
			}
			a.tileRowTip(c, "lib-root:"+src.ID, nil, src.Title, shortLibPath(home, sub), sub, tone, func() {
				if a.quietDanger(c, "lib-rem:"+src.ID, a.L.T("library.remove"), src.Title) {
					a.library.removing = src.ID
				}
			})
		}
		if rm := a.removingRoot(g); rm != nil {
			keep, remove := a.confirmRow(c, "lib-rem:"+rm.ID, a.L.T("library.remove.ask", rm.Title), a.L.T("library.cancel"), a.L.T("library.remove"), rm.Title)
			if keep {
				a.library.removing = ""
			}
			if remove {
				a.library.removing = ""
				a.send(protocol.LibraryRootReq{T: "library_root", Kind: kind, Op: "remove", Path: rm.Path})
			}
			return
		}
		if a.library.adding && a.library.kind == kind {
			a.libraryPathRow(c, kind, name)
		} else if a.addRowEdge(c, "lib-add:"+kind, a.L.T("library."+kind+".add"), a.L.T("library."+kind+".add.help")) {
			a.library.adding, a.library.kind, a.library.focus = true, kind, true
			a.library.path = ""
		}
		// Settings P3: Notes' last line says what its dates and amounts become; Folders has none, its
		// 先问你 发附件 already says the one thing (「发附件是卡片」 named a card a person never meets).
		if kind == "notes" {
			a.footRow(c, "lib-"+kind+"-end", a.L.T("library."+kind+".foot"), nil)
		}
	})
}

// libTile is a tile's head mark, one clay family as the account and rail tiles: the lead's clay
// set_contacts and set_folders, and the notebook the partner always carries, drawn bare (no white
// tile under it), the way memory.go carries it.
func (a *App) libTile(c *ui.Context, kind string) func() {
	switch kind {
	case "contacts":
		return a.clayTile(c, "set_contacts", false)
	case "notes":
		return func() {
			ui.Box(c.Key("lb-nb")).Size(40, 40).Draw(a.drawNotebook()).AccessHidden(true)
		}
	}
	return a.clayTile(c, "set_folders", false)
}

// removingRoot is the source being asked about, when it is this tile's.
func (a *App) removingRoot(g *protocol.LibraryGroup) *protocol.LibrarySource {
	if a.library.removing == "" {
		return nil
	}
	for i := range g.Sources {
		if g.Sources[i].ID == a.library.removing {
			return &g.Sources[i]
		}
	}
	return nil
}

// libraryPathRow is the inline folder-path editor: a shared text input, 加上 and 取消; Enter adds,
// Escape cancels. The path is on this home.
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

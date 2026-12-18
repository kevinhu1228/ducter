package views

// D869 phase 2 (design/from-another-ai.md; the web's move-in.tsx): 从 ChatGPT
// 带进来 / From ChatGPT, on its one card in the conversation. The head, one
// line per kind with up to three examples in a paper well under it, the note
// said once, then 带进来 / Bring them in (the person's own Go) and 先不 / Not
// now as quiet text. On Go the card folds to its head and one quiet line:
// bringing, then what went in (the home's own words). Under the message that
// carried the file: the reading line, and the nothing-found line.

import (
	"fmt"
	"os"
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// moveInCard is the card in the conversation: the needs-you clay card at the
// bubble's measure (as a drawn partner's, partnerdraft.go).
func (a *App) moveInCard(c *ui.Context, d *store.DecisionState) {
	t := a.T
	card := ui.Column(c.Key("movein:"+d.DecisionID)).Gap(t.S3).Padding(t.S5).Radius(t.RadiusLG).
		Background(t.NeedsYou.Surface).Shadow(0, t.Raised.Y, 0, 0, t.NeedsYou.Ledge).
		MaxWidth(t.BubbleMeasure).Role(ui.RoleGroup).Label(d.MoveIn.Head)
	a.enter(c, card)
	card.Children(func() { a.moveInBody(c, d) })
}

// moveInBody is the card's inside, wherever it stands (the conversation, Tasks).
func (a *App) moveInBody(c *ui.Context, d *store.DecisionState) {
	t := a.T
	mi := d.MoveIn
	open := d.Resolved == nil && d.Pending == ""
	went := (d.Resolved != nil && d.Resolved.Option == "go") || d.Pending == "go"
	run := a.S.MoveIns[d.DecisionID]
	done := went && run != nil && run.State == "done"
	uiText(c.Key("q"), autospace(mi.Head)).FontSize(t.AskSize).FontWeight(t.AskWeight).TextColor(t.Ink).LineHeight(a.leading(1.4))
	if open {
		for i, s := range mi.Sections {
			ui.Column(c.Key(fmt.Sprint("k", i))).Gap(t.S1).Children(func() {
				uiText(c.Key("line"), autospace(s.Line)).FontSize(t.MD).TextColor(t.Ink).LineHeight(a.leading(1.45))
				if len(s.Examples) == 0 {
					return
				}
				ui.Column(c.Key("ex")).Gap(2).Padding(t.S2, t.S3, t.S2, t.S3).Radius(t.RadiusSM).Background(t.Surface).Children(func() {
					for j, x := range s.Examples {
						uiText(c.Key(fmt.Sprint("x", j)), autospace(x)).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.45)).MaxLines(2)
					}
				})
			})
		}
		uiText(c.Key("note"), autospace(mi.Note)).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.45))
		// D482: the one action first, declining as quiet text after it.
		ui.Row(c.Key("acts")).Gap(t.S2).AlignItems(ui.Center).Padding(t.S1, 0, 0, 0).Children(func() {
			if a.buttonFor(c, d.GoLabel, mi.Head, btnPrimary, t.ControlMD, t.NeedsYou.Surface) {
				a.Decide(d.DecisionID, "go", "")
			}
			if a.buttonFor(c, firstNonEmpty(d.HoldLabel, a.L.T("movein.hold")), mi.Head, btnText, t.ControlMD, t.NeedsYou.Surface) {
				a.Decide(d.DecisionID, "hold", "")
			}
		})
		return
	}
	switch {
	case went && !done:
		ui.Row(c.Key("bringing")).Gap(t.S2).AlignItems(ui.Center).Role(ui.RoleStatus).Children(func() {
			a.keepBreath(c)
			uiText(c.Key("w"), autospace(a.L.T("movein.bringing"))).FontSize(t.SM).TextColor(t.InkSoft)
		})
	case done && run.NoMem:
		ui.Column(c.Key("nomem")).Gap(t.S1).Role(ui.RoleStatus).Children(func() {
			uiText(c.Key("w"), autospace(run.Line)).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.45))
			if a.quietLink(c, "mem", a.L.T("movein.memory"), a.L.T("movein.memory")) {
				a.openTab(TabMemory)
			}
		})
	default:
		words := a.L.T("movein.held")
		switch {
		case done:
			words = run.Line
		case d.Resolved != nil && d.Resolved.By == "ended":
			words = a.L.T("movein.ended")
		}
		ui.Row(c.Key("settled")).Gap(t.S2).AlignItems(ui.Start).Role(ui.RoleStatus).Children(func() {
			ui.Box(c.Key("tick")).Padding(2, 0, 0, 0).Children(func() { a.glyph(c, 16, drawCheck(t.InkSoft)) })
			uiText(c.Key("w"), autospace(strings.TrimSpace(words))).FontSize(t.SM).FontWeight(600).TextColor(t.InkSoft).LineHeight(a.leading(1.45)).Shrink(1)
		})
	}
}

// moveInLine is under the message that carried the export: reading now,
// nothing to bring, or why it couldn't be read.
func (a *App) moveInLine(c *ui.Context, e *store.Entry) {
	b := a.S.MoveInsByMsg[e.FirstSeq]
	if b == nil {
		return
	}
	t := a.T
	reading := b.State == "reading"
	if !reading && !((b.State == "empty" || b.State == "failed") && b.Line != "") {
		return
	}
	ui.Row(c.Key(fmt.Sprint("movein:", e.FirstSeq))).Padding(2, t.S1, 0, 0).Children(func() {
		ui.Spacer(c)
		ui.Row(c.Key("l")).Gap(t.S2).AlignItems(ui.Center).MaxWidth(t.BubbleMeasure).MaxWidthPercent(80).Role(ui.RoleStatus).Children(func() {
			if reading {
				a.keepBreath(c)
				key := "movein.reading"
				if b.From == "claude" {
					key = "movein.reading.claude"
				}
				uiText(c.Key("w"), autospace(a.L.T(key))).FontSize(t.SM).TextColor(t.InkSoft)
				return
			}
			uiText(c.Key("w"), autospace(b.Line)).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(a.leading(1.45)).Shrink(1)
		})
	})
}

// chatGptRow is Settings › 导入's 从 ChatGPT 带进来 / Bring in from ChatGPT:
// the export the person chooses goes into the conversation as their own
// message, as if dropped there, and the card comes there.
func (a *App) chatGptRow(c *ui.Context) {
	t := a.T
	line := a.L.T("imports.chatgpt.line")
	if a.imports.moveInBig {
		line = a.L.T("imports.chatgpt.big")
	}
	// Settings P2 (D289): how to get an export, for someone who has none yet, is the group's note
	// under its heading, before the card; it hung under the card, read as part of the next group.
	a.group(c, "imports-chatgpt", a.L.T("imports.chatgpt.group"), autospace(a.L.T("imports.chatgpt.how")), func() {
		a.tileRow(c, "imports-chatgpt-row", a.clayTile(c, importsArt, false), a.L.T("imports.chatgpt"), line, func() {
			if a.Media != nil && a.buttonFor(c, a.L.T("imports.chatgpt.pick"), a.L.T("imports.chatgpt"), btnSecondary, t.ControlSM, t.Bg) {
				a.pickExport()
			}
		})
	})
}

// pickExport opens the open panel for the export and sends it to the
// partner's conversation, with nothing else from the composer.
func (a *App) pickExport() {
	var paths []string
	a.later(func() { paths, _ = a.Media.PickFiles(a.L.T("imports.chatgpt.pick")) }, func() {
		if len(paths) == 0 {
			return
		}
		a.imports.moveInBig = !a.sendExport(paths[0])
	})
}

// sendExport sends one file as the person's own message (only the file);
// false when it is over the file cap.
func (a *App) sendExport(path string) bool {
	if st, err := os.Stat(path); err != nil || st.Size() > protocol.MediaFileMax {
		return false
	}
	const tray = "movein"
	a.takeTray(tray)
	a.AddPictureFiles(tray, []string{path})
	atts := a.takeTray(tray)
	if len(atts) == 0 {
		return false
	}
	a.nextClient++
	id := fmt.Sprintf("c%d-%d", a.Now().UnixMilli(), a.nextClient)
	ready := allReady(atts)
	a.pending = append(a.pending, pendingMsg{clientID: id, atts: atts, sent: ready})
	a.thinkingSince = a.Now()
	if ready {
		a.send(protocol.Send{T: "send", ClientID: id, Media: idsOf(atts)})
	}
	a.Route = RouteConversation
	a.list.ScrollToEnd()
	return true
}

package views

// D-PENDING-NEEDSYOU: 待你处理 draws the count's items and only them. The tasks, the stopped
// lines and the partner's own questions already had their cards; what had none was an item that
// lives on an Auto (a routine Ducter paused, a held item with no task row) and a question whose
// card this Mac doesn't hold. Each now stands in 待你处理 as a question card: whose it is, what is
// asked in one line, and the way on as buttons, so a person who followed 「1 个待你处理」 sees which
// thing and what to do at once.

import (
	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// needsLoose splits the count's items that belong to no task (the 所有 / Other lens) into the
// cards that draw them: the partner's own open questions (their decision cards), another
// partner's (its ask row), and the rest (an Auto's item, a question this Mac holds no card for).
// Under core's truth these are the count's own items; without it, the old lists.
func (a *App) needsLoose(b store.Board) (pds []*store.DecisionState, others []protocol.PartnerAsk, rest []needItem) {
	if !a.underTruth() {
		return a.partnerDecisions(), a.otherAsks(), nil
	}
	open := map[string]*store.DecisionState{}
	for _, d := range a.S.OpenDecisions() {
		open[d.DecisionID] = d
	}
	for _, it := range a.needsYouIn(b, true) {
		switch {
		case it.dec != nil:
			if d := open[it.dec.DecisionID]; d != nil && d.TaskID == "" {
				// D385: a plan card shows inside its group's card while that stands.
				if d.Src != nil && d.Src.Kind == "plan" && a.handGroup(d.Src.GroupID) != nil {
					continue
				}
				pds = append(pds, d)
				continue
			}
			if p := a.partnerByID(it.partner); p != nil && a.manyPartners() && it.partner != a.shownPartnerID() {
				others = append(others, protocol.PartnerAsk{Persona: it.partner, DecisionID: it.dec.DecisionID, Question: firstNonEmpty(it.line, it.dec.Question)})
				continue
			}
			rest = append(rest, it)
		case it.ask != nil:
			if p := a.partnerByID(it.partner); p != nil && a.manyPartners() && it.partner != a.shownPartnerID() {
				others = append(others, *it.ask)
				continue
			}
			rest = append(rest, it)
		case it.keep != "":
			rest = append(rest, it)
		}
	}
	return
}

// keepSheetOf is the Auto an item lives on, from the snapshot.
func (a *App) keepSheetOf(id string) *protocol.KeepSheet {
	if a.S.OnHand == nil || id == "" {
		return nil
	}
	for i := range a.S.OnHand.Keeps {
		if k := &a.S.OnHand.Keeps[i]; k.ID == id || (k.RoutineID != "" && k.RoutineID == id) {
			return k
		}
	}
	return nil
}

// needsItemCard is one item of 待你处理 that has no card of its own: the question card's shape
// (the needs-you surface on its ledge), whose it is, what is asked in one line, why in at most
// two, and its buttons.
func (a *App) needsItemCard(c *ui.Context, it needItem) {
	t := a.T
	keepID := firstNonEmpty(it.keep, it.keepOf)
	k := a.keepSheetOf(keepID)
	card := ui.Column(c.Key("ni:"+it.key())).Padding(t.S5, t.S5).Gap(t.S3).Radius(t.RadiusXL).Background(t.NeedsYou.Surface).
		Shadow(0, t.Raised.Y, 0, 0, t.NeedsYou.Ledge)
	a.doorCard(c, card, it.key()) // D535: the door that opened it finds it here
	paused := k != nil && k.Life == "paused" && it.need == "routine"
	card.Children(func() {
		// Whose: the Auto's name, a link to its page (as a Keep's own ask, D650), else the partner.
		ui.Row(c.Key("who")).Gap(t.S2).AlignItems(ui.Center).Children(func() {
			if k != nil {
				if a.quietButton(c, "ni-keep:"+k.ID, k.Title, a.L.T("keep.open", k.Title), true, 1) {
					a.openKeep(k.ID)
				}
				return
			}
			a.avatar(c, theme.NeedsYou, 28)
			name := a.S.PersonaName
			if p := a.partnerByID(it.partner); p != nil {
				name = p.Name
			}
			uiText(c.Key("name"), name).FontSize(t.SM).FontWeight(700).TextColor(t.InkSoft).SingleLine()
		})
		// What is asked, in one line; why under it, at most two.
		ask, why := it.line, ""
		if paused {
			ask, why = a.L.T("needs.keep.paused"), firstNonEmpty(it.line, k.PausedWhy)
		}
		if ask == "" {
			ask = a.L.T("needs.ask.generic")
		}
		a.askQuestion(c, keepTail(autospace(ask))).MaxLines(2) // the question card's own words
		if why != "" {
			uiText(c.Key("why"), keepWords(autospace(why))).FontSize(t.SM).LineHeight(a.leading(1.5)).TextColor(t.InkSoft).MaxLines(2)
		}
		ui.Row(c.Key("acts")).Gap(t.S2).Wrap().Padding(t.S4-t.S3, 0, 0, 0).Children(func() {
			switch {
			case paused:
				a.actKeepButton(c, "keep:"+k.ID+":resume", a.L.T("keep.resume"), a.L.T("keep.act.resuming"), k.Title, btnPrimary, 40, t.NeedsYou.Surface, k.ID, "resume", "")
				if a.buttonFor(c, a.L.T("needs.keep.look"), k.Title, btnText, 40, t.NeedsYou.Surface) {
					a.openKeep(k.ID)
				}
			case k != nil:
				if a.buttonFor(c, a.L.T("needs.keep.open"), k.Title, btnSecondary, 40, t.NeedsYou.Surface) {
					a.openKeep(k.ID)
				}
			default:
				// A question this Mac holds no card for: it is answered where it was asked.
				if a.buttonFor(c, a.L.T("needs.ask.go"), ask, btnSecondary, 40, t.NeedsYou.Surface) {
					if it.partner != "" && it.partner != a.shownPartnerID() && a.partnerByID(it.partner) != nil {
						a.SwitchPartner(it.partner)
					}
					a.Route = RouteConversation
				}
			}
		})
	})
}

// doorLineWords is the conversation's door in words: with one item, which thing waits (its
// name), so the person knows before the tap; with more, how many.
func (a *App) doorLineWords(items []needItem) string {
	if len(items) != 1 {
		return a.L.T("door.line", len(items))
	}
	if name := a.needName(items[0]); name != "" {
		return a.L.T("door.line.one", clipQuote(name, 18))
	}
	return a.L.T("door.line", 1)
}

// needName is an item's own name: its task's title, its line's group, its Auto's.
func (a *App) needName(it needItem) string {
	switch {
	case it.task != nil:
		return it.task.Title()
	case it.group != "":
		if g := a.handGroup(it.group); g != nil {
			return g.Name
		}
	case it.keep != "" || it.keepOf != "":
		if k := a.keepSheetOf(firstNonEmpty(it.keep, it.keepOf)); k != nil {
			return k.Title
		}
	}
	return ""
}

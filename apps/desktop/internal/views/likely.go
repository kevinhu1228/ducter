package views

// D1068: the tasks the person is most likely to open next have their newest
// window fetched ahead (task_history with ahead), so an open paints from what
// the store holds. Needs you first, then the ones that reported or worked
// lately, newest first; at most likelyN. Mirrors packages/protocol's
// likelyOpens.

import (
	"sort"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

const (
	likelyN      = 4
	likelyWithin = 2 * time.Hour
	aheadAfter   = 1500 * time.Millisecond
)

func likelyOpens(o *protocol.OnHand, now time.Time) []string {
	if o == nil {
		return nil
	}
	away := map[string]bool{}
	for _, id := range o.Away {
		away[id] = true
	}
	at := func(s string) time.Time { t, _ := time.Parse(time.RFC3339Nano, s); return t }
	cards := make([]protocol.TaskCard, 0, len(o.Tasks))
	for _, c := range o.Tasks {
		if !away[c.TaskID] {
			cards = append(cards, c)
		}
	}
	sort.SliceStable(cards, func(i, j int) bool { return at(cards[i].UpdatedAt).After(at(cards[j].UpdatedAt)) })
	var need, lately []string
	for _, c := range cards {
		switch {
		case c.Attention == protocol.NeedsYou:
			need = append(need, c.TaskID)
		case now.Sub(at(c.UpdatedAt)) < likelyWithin && (c.Attention == protocol.Working || c.LastReport != nil):
			lately = append(lately, c.TaskID)
		}
	}
	out := append(need, lately...)
	if len(out) > likelyN {
		out = out[:likelyN]
	}
	return out
}

// aheadSoon fetches the likely tasks' newest windows a moment after the
// screen settles. Tests without a window fetch ahead only when aheadInTests.
func (a *App) aheadSoon() {
	if a.aheadOwed || (a.Win == nil && !a.aheadInTests) {
		return
	}
	a.aheadOwed = true
	a.later(func() {
		if a.Win != nil {
			time.Sleep(aheadAfter)
		}
	}, func() {
		a.aheadOwed = false
		if !a.S.Welcomed {
			return
		}
		for _, id := range likelyOpens(a.S.OnHand, a.Now()) {
			t := a.S.Task(id)
			if t != nil && (t.HistoryLoaded || t.HistPending) {
				continue
			}
			a.S.HistoryAsked(id, historyFirst)
			a.send(protocol.TaskHistoryReq{T: "task_history", TaskID: id, Limit: historyFirst, Ahead: true})
		}
	})
}

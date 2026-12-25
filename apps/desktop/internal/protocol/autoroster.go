package protocol

import (
	"math"
	"slices"
	"strings"
)

// D1153: the Auto page is who is on duty. The Mac's port of
// packages/protocol/src/auto-roster.ts: which sheets are Autos, their order,
// and each row's mark, when it is back, what it brought and the one thing
// wrong. Both pass packages/protocol/fixtures/auto-roster.json.

// IsAuto: a standing job; a task that follows one thing is that task.
func (k *KeepSheet) IsAuto() bool { return k.Duty != "following" }

// AutoBack is when an Auto is back: next (At), until (At, paused), work,
// arrives, changes, or "".
type AutoBack struct {
	Kind string `json:"kind"`
	At   string `json:"at,omitempty"`
}

// AutoFact is a row's one fact: asks (Text), asksN (N), stopped (Text),
// failing (N), failed (At) or late.
type AutoFact struct {
	Kind string `json:"kind"`
	Text string `json:"text,omitempty"`
	N    int    `json:"n,omitempty"`
	At   string `json:"at,omitempty"`
}

// AutoRow is one Auto's row. Mark: needs, bad, work, on or paused. Said is
// what it last brought (with At), else what it is for.
type AutoRow struct {
	ID   string    `json:"id"`
	Mark string    `json:"mark"`
	Back AutoBack  `json:"back"`
	Said KeepLine  `json:"said"`
	Fact *AutoFact `json:"fact,omitempty"`
}

func autoFact(k *KeepSheet) *AutoFact {
	h := k.Health
	switch {
	case k.Life == "paused" && k.PausedBy == "system" && k.PausedWhy != "":
		return &AutoFact{Kind: "stopped", Text: k.PausedWhy}
	case k.Asks == 1 && k.Asking != "":
		return &AutoFact{Kind: "asks", Text: k.Asking}
	case k.Asks > 0:
		return &AutoFact{Kind: "asksN", N: k.Asks}
	case k.Life != "on":
		return nil
	case h != nil && h.State == "failing":
		n := h.Fails
		if n == 0 {
			n = 3
		}
		return &AutoFact{Kind: "failing", N: n}
	case k.FailedAt != "":
		return &AutoFact{Kind: "failed", At: k.FailedAt}
	case h != nil && h.State == "late":
		return &AutoFact{Kind: "late"}
	}
	return nil
}

func autoBack(k *KeepSheet) AutoBack {
	has := func(kind string) bool {
		return slices.ContainsFunc(k.Wakes, func(w KeepWake) bool { return w.Kind == kind })
	}
	switch {
	case k.Life == "paused" && k.PausedUntil != "":
		return AutoBack{Kind: "until", At: k.PausedUntil}
	case k.Life != "on":
		return AutoBack{}
	case k.Running:
		return AutoBack{Kind: "work"}
	case k.NextAt != "" && (has("at") || has("every") || !has("changes")):
		return AutoBack{Kind: "next", At: k.NextAt}
	case has("arrives"):
		return AutoBack{Kind: "arrives"}
	case has("changes"):
		return AutoBack{Kind: "changes"}
	}
	return AutoBack{}
}

// AutoRowOf is one Auto's row.
func AutoRowOf(k *KeepSheet) AutoRow {
	f := autoFact(k)
	r := AutoRow{ID: k.ID, Mark: "on", Back: autoBack(k), Said: KeepLine{Text: k.Purpose}, Fact: f}
	if k.Brought != nil {
		r.Said = *k.Brought
	}
	switch {
	case f != nil && (f.Kind == "stopped" || f.Kind == "asks" || f.Kind == "asksN"):
		r.Mark = "needs"
	case k.Life != "on":
		r.Mark = "paused"
	case k.Running:
		r.Mark = "work"
	case f != nil:
		r.Mark = "bad"
	}
	return r
}

// AutoEntry is a sheet with its row.
type AutoEntry struct {
	K   *KeepSheet
	Row AutoRow
}

// AutoRoster is the page: what needs the person first, then those on duty in
// the person's order (else by name), the paused ones apart, and its counts.
type AutoRoster struct {
	Rows, Paused       []AutoEntry
	OnDuty, Needs, Bad int
}

// AutoRosterOf is the page for these sheets; order is the order the person
// dragged them into in the sidebar.
func AutoRosterOf(keeps []KeepSheet, order []string) AutoRoster {
	pos := func(id string) int {
		if i := slices.Index(order, id); i >= 0 {
			return i
		}
		return math.MaxInt
	}
	var all []AutoEntry
	for i := range keeps {
		if k := &keeps[i]; k.IsAuto() && (k.Life == "on" || k.Life == "paused") {
			all = append(all, AutoEntry{K: k, Row: AutoRowOf(k)})
		}
	}
	slices.SortStableFunc(all, func(x, y AutoEntry) int {
		if a, b := pos(x.K.ID), pos(y.K.ID); a != b {
			if a < b {
				return -1
			}
			return 1
		}
		return strings.Compare(strings.ToLower(x.K.Title), strings.ToLower(y.K.Title))
	})
	var r AutoRoster
	var rest []AutoEntry
	for _, e := range all {
		if e.K.Life == "on" {
			r.OnDuty++
		}
		switch e.Row.Mark {
		case "needs":
			r.Needs++
			r.Rows = append(r.Rows, e)
		case "paused":
			r.Paused = append(r.Paused, e)
		default:
			if e.Row.Fact != nil {
				r.Bad++
			}
			rest = append(rest, e)
		}
	}
	r.Rows = append(r.Rows, rest...)
	return r
}

// AutosOnDuty is the number beside Auto wherever it is counted.
func AutosOnDuty(keeps []KeepSheet) int { return AutoRosterOf(keeps, nil).OnDuty }

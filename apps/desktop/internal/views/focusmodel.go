package views

// D1092: 专注 / Focus as data: the desks (each pinned task, and each pinned group with its columns
// of tabs), which desk a task stands on, which tab is in front, and a tab moved. Pure; the web lays
// the same (apps/web/src/focus-model.ts, packages/protocol/src/sidebar.ts).

import (
	"slices"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// focusColsMax is the most columns a group has.
const focusColsMax = 3

// desk is one pinned thing opened in Focus.
type desk struct {
	key   string // "task:<id>" or "group:<id>"
	group *protocol.TaskGroup
	cols  [][]string // its columns, whole, whatever the window's width
}

func (d *desk) all() []string { return slices.Concat(d.cols...) }

func (d *desk) has(id string) bool { return slices.Contains(d.all(), id) }

// cleanCols: each task once, no empty column, the ones past three folded into the last.
func cleanCols(cols [][]string) [][]string {
	seen := map[string]bool{}
	var out [][]string
	for _, c := range cols {
		var ids []string
		for _, id := range c {
			if id != "" && !seen[id] {
				seen[id] = true
				ids = append(ids, id)
			}
		}
		switch {
		case len(ids) == 0:
		case len(out) < focusColsMax:
			out = append(out, ids)
		default:
			out[focusColsMax-1] = append(out[focusColsMax-1], ids...)
		}
	}
	return out
}

// layCols is a group's columns from what was kept and who is in it now. Never arranged: a column a
// task, the rest as tabs in the last. Arranged: who left is gone, who joined is a tab at the end.
func layCols(kept [][]string, members []string) [][]string {
	each := func() [][]string {
		var one [][]string
		for _, id := range members {
			one = append(one, []string{id})
		}
		return cleanCols(one)
	}
	var here [][]string
	for _, c := range kept {
		here = append(here, slices.DeleteFunc(slices.Clone(c), func(id string) bool { return !slices.Contains(members, id) }))
	}
	cols := cleanCols(here)
	if len(cols) == 0 {
		return each()
	}
	placed := slices.Concat(cols...)
	for _, id := range members {
		if !slices.Contains(placed, id) {
			cols[len(cols)-1] = append(cols[len(cols)-1], id)
		}
	}
	return cols
}

// desksOf is the pinned tasks and groups as desks, in the person's order; an empty group is none yet.
func desksOf(sv *protocol.SidebarView, groups []protocol.TaskGroup) []desk {
	var out []desk
	for _, p := range sv.Pins {
		switch p.Kind {
		case "task":
			out = append(out, desk{key: "task:" + p.ID, cols: [][]string{{p.ID}}})
		case "group":
			i := slices.IndexFunc(groups, func(g protocol.TaskGroup) bool { return g.ID == p.ID })
			if i < 0 {
				continue
			}
			var ids []string
			for _, m := range groups[i].Members {
				if m.TaskID != "" {
					ids = append(ids, m.TaskID)
				}
			}
			if len(ids) > 0 {
				out = append(out, desk{key: "group:" + p.ID, group: &groups[i], cols: layCols(sv.Layouts[p.ID], ids)})
			}
		}
	}
	return out
}

// deskOf is the desk a task stands on: the one in front when it is there too, else its group's,
// else its own.
func deskOf(ds []desk, id, last string) *desk {
	var found *desk
	for i := range ds {
		if !ds[i].has(id) {
			continue
		}
		if ds[i].key == last {
			return &ds[i]
		}
		if found == nil || (found.group == nil && ds[i].group != nil) {
			found = &ds[i]
		}
	}
	return found
}

// shownCol is a column as drawn: its tabs, and the one in front.
type shownCol struct {
	tabs  []string
	front string
}

// shownCols are the columns a width shows: the ones past it fold into the last one's tabs. The
// opened task is in front of its own; elsewhere the one this Mac looked at last (recent: newest last).
func shownCols(cols [][]string, room int, open string, recent []string) []shownCol {
	room = max(1, room)
	if len(cols) > room {
		cols = append(slices.Clone(cols[:room-1]), slices.Concat(cols[room-1:]...))
	}
	var out []shownCol
	for _, tabs := range cols {
		s := shownCol{tabs: tabs, front: tabs[0]}
		if slices.Contains(tabs, open) {
			s.front = open
		} else {
			for i := len(recent) - 1; i >= 0; i-- {
				if slices.Contains(tabs, recent[i]) {
					s.front = recent[i]
					break
				}
			}
		}
		out = append(out, s)
	}
	return out
}

// tabTo is where a tab goes: before or after another (in that one's column), or a new column.
type tabTo struct {
	before, after string
	column        bool
}

func (to tabTo) none() bool { return to == tabTo{} }

// moveTab is the columns after a tab moved; the same when nothing would change.
func moveTab(cols [][]string, id string, to tabTo) [][]string {
	alone := false
	rest := make([][]string, len(cols))
	for i, c := range cols {
		alone = alone || (len(c) == 1 && c[0] == id)
		rest[i] = slices.DeleteFunc(slices.Clone(c), func(x string) bool { return x == id })
	}
	if to.column {
		if len(cols) >= focusColsMax && !alone {
			return cols
		}
		return cleanCols(append(rest, []string{id}))
	}
	next, off := to.before, 0
	if next == "" {
		next, off = to.after, 1
	}
	if next == "" || next == id {
		return cols
	}
	for i, c := range rest {
		if at := slices.Index(c, next); at >= 0 {
			rest[i] = slices.Insert(c, at+off, id)
			return cleanCols(rest)
		}
	}
	return cols
}

// tabNeighbour takes the front when a tab leaves: the next in its column, the one before, else the
// nearest column's.
func tabNeighbour(cols [][]string, id string) string {
	for i, c := range cols {
		at := slices.Index(c, id)
		switch {
		case at < 0:
			continue
		case at+1 < len(c):
			return c[at+1]
		case at > 0:
			return c[at-1]
		case i > 0:
			return cols[i-1][0]
		case i+1 < len(cols):
			return cols[i+1][0]
		}
		return ""
	}
	return ""
}

// The ways of looking at Tasks (D662, D1092).
const (
	lookOverview = "overview"
	lookList     = "list"
	lookFocus    = "focus"
)

// looksOf is every way of looking offered now, in ⌘2's order.
func looksOf(list, focus bool) []string {
	out := []string{lookOverview}
	if list {
		out = append(out, lookList)
	}
	if focus {
		out = append(out, lookFocus)
	}
	return out
}

// stepLook is ⌘2 one on (1), ⌘1 one back (-1); "" past an end.
func stepLook(looks []string, cur string, by int) string {
	i := max(0, slices.Index(looks, cur)) + by
	if i < 0 || i >= len(looks) {
		return ""
	}
	return looks[i]
}

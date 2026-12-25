package views

import "github.com/wey-gu/ducter/apps/desktop/internal/protocol"

// D1144: the one card at an opened task's composer covers who does it, which
// model and which computer. What it may offer, read from the home's
// candidates (换谁来做's ranking) and the agents' model lists. No drawing here:
// composertune.go draws it; the web's twin is steer.ts.

// steerDraft is what the card is set to and not yet moved to: another agent,
// or another computer.
type steerDraft struct {
	harness, model, device string
	cand                   protocol.Candidate
}

// steerNow: a candidate that can take the task now; a computer that is asleep
// or away can't be moved to until it is back.
func steerNow(c protocol.Candidate) bool { return c.Blocked == "" && c.Waits == "" }

// steerCurrent is the row that does it now (nil: not heard).
func steerCurrent(list []protocol.Candidate) *protocol.Candidate {
	for i := range list {
		if list[i].Current {
			return &list[i]
		}
	}
	return nil
}

// steerAgents are the agents on one computer, one row each: the one doing it
// first, then as the home ranks them; an agent with several models listed
// stands once, by its first row that can.
func steerAgents(list []protocol.Candidate, device string) []protocol.Candidate {
	var out []protocol.Candidate
	for _, c := range list {
		if c.Device != device {
			continue
		}
		k := -1
		for i := range out {
			if out[i].Harness == c.Harness {
				k = i
			}
		}
		switch {
		case k < 0:
			out = append(out, c)
		case c.Current || (!steerNow(out[k]) && !out[k].Current && steerNow(c)):
			out[k] = c
		}
	}
	for i := range out {
		if out[i].Current && i > 0 {
			cur := out[i]
			copy(out[1:i+1], out[:i])
			out[0] = cur
			break
		}
	}
	return out
}

// steerDoer is who would do it on a computer: the same agent (on the same
// model when listed) when it can, else the home's first choice there; nil when
// nobody can now.
func steerDoer(list []protocol.Candidate, device, harness, model string) *protocol.Candidate {
	var same, first *protocol.Candidate
	for i := range list {
		c := &list[i]
		if c.Device != device || !(steerNow(*c) || c.Current) {
			continue
		}
		if c.Harness == harness {
			if c.Model == model {
				return c
			}
			if same == nil {
				same = c
			}
		}
		if first == nil {
			first = c
		}
	}
	if same != nil {
		return same
	}
	return first
}

// steerRow is one row of the computers page: who would do it there, or the
// row whose reason says why not.
type steerRow struct {
	dev  *protocol.DeviceView
	doer *protocol.Candidate
	no   *protocol.Candidate
}

func steerComputers(devs []protocol.DeviceView, list []protocol.Candidate, harness, model string) []steerRow {
	out := make([]steerRow, 0, len(devs))
	for i := range devs {
		r := steerRow{dev: &devs[i]}
		if r.dev.State != protocol.DeviceUnreachable {
			r.doer = steerDoer(list, r.dev.ID, harness, model)
		}
		if r.doer == nil {
			for j := range list {
				if list[j].Device != r.dev.ID {
					continue
				}
				if r.no == nil || (r.no.Harness != harness && list[j].Harness == harness) {
					r.no = &list[j]
				}
			}
		}
		out = append(out, r)
	}
	return out
}

// steerModels are an agent's models on a computer, for a move not made yet
// (none: it lists none; its own default).
func steerModels(rows []protocol.AgentModels, harness, device string) []protocol.ModelChoice {
	var any *protocol.AgentModels
	for i := range rows {
		if rows[i].Harness != harness {
			continue
		}
		if rows[i].Device == device {
			return rows[i].Models
		}
		if rows[i].Device == "" && any == nil {
			any = &rows[i]
		}
	}
	if any != nil {
		return any.Models
	}
	return nil
}

// steerDraftOf is the draft after a choice; nil when it is back to who and
// where it is now.
func steerDraftOf(cur *protocol.Candidate, cand protocol.Candidate, model string) *steerDraft {
	if cur != nil && cand.Harness == cur.Harness && cand.Device == cur.Device {
		return nil
	}
	return &steerDraft{harness: cand.Harness, model: model, device: cand.Device, cand: cand}
}

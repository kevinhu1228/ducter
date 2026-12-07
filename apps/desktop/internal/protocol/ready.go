package protocol

// D-PENDING-READY (design/auto-ready.md): 准备好了吗 / Ready check, as an
// Auto's page and a computer's card carry it (packages/protocol/src/auto-ready.ts).

// ReadyFix is who makes a missing need ready ("me": Ducter's task there;
// "you": only the person), and the one line to run and where it runs.
type ReadyFix struct {
	By    string `json:"by"`
	Line  string `json:"line,omitempty"`
	Where string `json:"where,omitempty"`
}

// ReadyNeed is one need on one computer as the check found it.
type ReadyNeed struct {
	Computer string    `json:"computer"`
	Need     string    `json:"need"`
	OK       bool      `json:"ok"`
	Saw      string    `json:"saw,omitempty"`
	Fix      *ReadyFix `json:"fix,omitempty"`
}

// AutoReady is an Auto's readiness as its last check said it.
type AutoReady struct {
	// State: checking, ready, missing or failed.
	State  string      `json:"state"`
	At     string      `json:"at"`
	Why    string      `json:"why"`
	Needs  []ReadyNeed `json:"needs"`
	Error  string      `json:"error,omitempty"`
	Fixing []string    `json:"fixing,omitempty"`
	TaskID string      `json:"taskId,omitempty"`
}

// DeviceNotReady is an Auto a computer serves whose last check found
// something missing there: the card's quiet line.
type DeviceNotReady struct {
	KeepID string `json:"keepId"`
	Title  string `json:"title"`
	N      int    `json:"n"`
}

// KeepReadyAct is the page's 再查一次 / Check again (action ready_check) and
// the one Go on 我来 / I can do it (action ready_fix, with its computer).
type KeepReadyAct struct {
	T        string `json:"t"`
	ID       string `json:"id"`
	Action   string `json:"action"`
	Computer string `json:"computer,omitempty"`
	ClientID string `json:"clientId,omitempty"`
}

// ReadyByComputer groups the missing needs by computer, in the order the
// computers first appear (the web's readyByComputer).
func ReadyByComputer(needs []ReadyNeed) []ReadyGroup {
	var out []ReadyGroup
	for _, n := range needs {
		if n.OK {
			continue
		}
		i := -1
		for j := range out {
			if out[j].Computer == n.Computer {
				i = j
				break
			}
		}
		if i < 0 {
			out = append(out, ReadyGroup{Computer: n.Computer})
			i = len(out) - 1
		}
		out[i].Needs = append(out[i].Needs, n)
	}
	return out
}

// ReadyGroup is one computer's missing needs.
type ReadyGroup struct {
	Computer string
	Needs    []ReadyNeed
}

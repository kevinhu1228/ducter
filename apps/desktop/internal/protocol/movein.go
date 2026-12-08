package protocol

// D869 phase 2: 从 ChatGPT 带进来 / Bring in from ChatGPT, in the conversation
// (design/from-another-ai.md; packages/protocol/src/move-in.ts). A ChatGPT
// export the person sends is read on the home into one partner-level card
// (Decision.MoveIn); how the reading and the Go went is the move_in event,
// keyed by the message that carried the file (the latest per message wins).

// KindMoveIn is how a sent ChatGPT export went.
const KindMoveIn = "move_in"

// MoveInSection is one kind on the card: its line and up to three examples.
type MoveInSection struct {
	Kind     string   `json:"kind"`
	Line     string   `json:"line"`
	Examples []string `json:"examples"`
}

// MoveInAsk is the card's content, in the person's language when it was read.
type MoveInAsk struct {
	From     string          `json:"from"`
	Media    string          `json:"media"`
	More     []string        `json:"more,omitempty"`
	Head     string          `json:"head"`
	Sections []MoveInSection `json:"sections"`
	Note     string          `json:"note"`
}

// MoveIn is the move_in event: reading, empty, failed, ready, bringing, done.
type MoveIn struct {
	MsgSeq     int64  `json:"msgSeq"`
	Media      string `json:"media"`
	Name       string `json:"name,omitempty"`
	From       string `json:"from,omitempty"` // chatgpt (absent) or claude (D-PENDING-CLAUDEAIIN)
	State      string `json:"state"`
	DecisionID string `json:"decisionId,omitempty"`
	Line       string `json:"line,omitempty"`
	NoMem      bool   `json:"noMem,omitempty"`
}

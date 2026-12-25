package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1150: a check mark is earned: a test the task only says it ran has none.
func TestProofMarkIsEarned(t *testing.T) {
	for _, kind := range []string{"test", "ci", "diff", "file", "log"} {
		for check, want := range map[string]string{"": "", "verified": "tick", "missing": "cross"} {
			ev := protocol.EvidenceRef{Kind: kind, Label: "42 tests pass", Ref: "bun test", Check: check}
			if got := proofMark(ev); got != want {
				t.Errorf("%s checked %q: %q, want %q", kind, check, got, want)
			}
		}
	}
}

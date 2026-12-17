package views

import (
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestLikelyOpensNeedsYouThenLately(t *testing.T) {
	now := time.Date(2026, 12, 17, 12, 0, 0, 0, time.UTC)
	ago := func(d time.Duration) string { return now.Add(-d).Format(time.RFC3339Nano) }
	o := &protocol.OnHand{Tasks: []protocol.TaskCard{
		{TaskID: "old-done", Attention: protocol.Done, UpdatedAt: ago(5 * time.Hour), LastReport: &protocol.Report{}},
		{TaskID: "working", Attention: protocol.Working, UpdatedAt: ago(time.Minute)},
		{TaskID: "need-old", Attention: protocol.NeedsYou, UpdatedAt: ago(48 * time.Hour)},
		{TaskID: "reported", Attention: protocol.Done, UpdatedAt: ago(10 * time.Minute), LastReport: &protocol.Report{}},
		{TaskID: "need-new", Attention: protocol.NeedsYou, UpdatedAt: ago(time.Hour)},
		{TaskID: "gone", Attention: protocol.NeedsYou, UpdatedAt: ago(time.Second)},
		{TaskID: "queued", Attention: protocol.Queued, UpdatedAt: ago(time.Second)},
	}, Away: []string{"gone"}}
	got := likelyOpens(o, now)
	want := []string{"need-new", "need-old", "working", "reported"}
	if len(got) != len(want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("got %v, want %v", got, want)
		}
	}
}

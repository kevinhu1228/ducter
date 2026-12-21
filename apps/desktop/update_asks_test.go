package main

import (
	"testing"
	"time"
)

func TestUpdateAsksGoes(t *testing.T) {
	t0 := time.Date(2026, 12, 21, 10, 0, 0, 0, time.UTC)
	for _, c := range []struct {
		name               string
		begun, asked, busy bool
		last, now          time.Duration
		done               bool
	}{
		{"the swap has started", true, false, false, 0, 5 * time.Second, true},
		{"an ask waits", false, true, false, 0, 10 * time.Minute, false},
		{"a download runs", false, false, true, 0, 20 * time.Minute, false},
		{"never past the cap", false, true, true, 0, 31 * time.Minute, true},
		{"just asked and answered", false, false, false, 2 * time.Minute, 4 * time.Minute, false},
		{"nothing asked for a while", false, false, false, 0, 4 * time.Minute, true},
	} {
		if got := updateAsksDone(c.begun, c.asked, c.busy, t0, t0.Add(c.last), t0.Add(c.now)); got != c.done {
			t.Errorf("%s: done %v, want %v", c.name, got, c.done)
		}
	}
}

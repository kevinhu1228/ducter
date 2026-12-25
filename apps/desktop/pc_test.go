package main

import "testing"

// D1162: the first window fits the screen it opens on, at any scale.
func TestFirstWindowFits(t *testing.T) {
	for _, c := range []struct{ areaW, areaH, w, h int }{
		{1920, 1152, 1280, 860}, // 1920x1200 at 100%
		{1280, 752, 1264, 736},  // at 150%
		{960, 552, 944, 536},    // at 200%
		{0, 0, 1280, 860},       // no display said
	} {
		if w, h := fitIn(1280, 860, c.areaW, c.areaH); w != c.w || h != c.h {
			t.Errorf("%dx%d: %dx%d, want %dx%d", c.areaW, c.areaH, w, h, c.w, c.h)
		}
	}
}

package local

import (
	"os"
	"path/filepath"
	"testing"
)

// D1002: a working copy under .worktrees.noindex opens by the worktrees link.
func TestShownPathThroughTheLink(t *testing.T) {
	folder := t.TempDir()
	real := filepath.Join(folder, ".worktrees.noindex", "mem", "fix-x")
	if err := os.MkdirAll(real, 0o755); err != nil {
		t.Fatal(err)
	}
	if got := ShownPath(real); got != real {
		t.Fatalf("no link yet: got %s", got)
	}
	if err := os.Symlink(".worktrees.noindex", filepath.Join(folder, "worktrees")); err != nil {
		t.Fatal(err)
	}
	if got, want := ShownPath(real), filepath.Join(folder, "worktrees", "mem", "fix-x"); got != want {
		t.Fatalf("got %s want %s", got, want)
	}
	if got := ShownPath("/Users/a/dev/ducter"); got != "/Users/a/dev/ducter" {
		t.Fatalf("other paths stay: %s", got)
	}
}

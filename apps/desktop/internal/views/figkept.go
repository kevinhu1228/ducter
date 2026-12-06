package views

// #374: a partner's own figure is in the first frame on the Mac too. The
// frames fetched from the home are kept in the app's own folder, one
// folder per home and figure, beside the listing they were fetched for.
// The next time the home lists that figure the same way, the kept frames
// are drawn at once and the home's own replace them when they come; a
// figure the home no longer lists is let go. The kept frames are the same
// public art the web shows; nothing else is written.

import (
	"crypto/sha256"
	"encoding/hex"
	"image"
	"os"
	"path/filepath"
	"regexp"

	"github.com/wey-gu/ducter/apps/desktop/internal/media"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// keptSlug is a figure folder's name that is safe as a folder name here.
var keptSlug = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{0,63}$`)

// figKeptDir is where this home's figures are kept: "" when the app keeps
// none (a test, a bare `go run`).
func (a *App) figKeptDir(home media.Home) string {
	if a.FiguresDir == "" || home.Base == "" {
		return ""
	}
	sum := sha256.Sum256([]byte(home.Base))
	return filepath.Join(a.FiguresDir, hex.EncodeToString(sum[:8]))
}

// keptPath is one file of a kept figure.
func keptPath(dir, slug, name string) string { return filepath.Join(dir, slug, name) }

// loadKeptFigure is the kept frames of a figure whose listing is sig, or
// nil: nothing kept, kept for another listing, or no idle.
func loadKeptFigure(dir string, f protocol.CustomFigureInfo, sig string) map[string]image.Image {
	if !keptSlug.MatchString(f.Slug) {
		return nil
	}
	was, err := os.ReadFile(keptPath(dir, f.Slug, "listing.json"))
	if err != nil || string(was) != sig {
		return nil
	}
	out := map[string]image.Image{}
	for _, pose := range figurePoses(f) {
		data, err := os.ReadFile(keptPath(dir, f.Slug, pose+"."+f.Format))
		if err != nil || len(data) >= customFrameMax {
			continue
		}
		if img, err := media.Decode(data); err == nil {
			out[pose] = img
		}
	}
	if out["idle"] == nil {
		return nil
	}
	return out
}

// keepFigure keeps a figure's frames as fetched for its listing sig. The
// listing is written last, so a figure half kept is never read back.
func keepFigure(dir string, f protocol.CustomFigureInfo, sig string, raw map[string][]byte) {
	if !keptSlug.MatchString(f.Slug) || raw["idle"] == nil {
		return
	}
	at := filepath.Join(dir, f.Slug)
	_ = os.RemoveAll(at)
	if os.MkdirAll(at, 0o755) != nil {
		return
	}
	for pose, data := range raw {
		if os.WriteFile(keptPath(dir, f.Slug, pose+"."+f.Format), data, 0o644) != nil {
			return
		}
	}
	_ = os.WriteFile(keptPath(dir, f.Slug, "listing.json"), []byte(sig), 0o644)
}

// forgetKeptFigures lets go of the kept figures the home no longer lists.
func forgetKeptFigures(dir string, keep map[string]bool) {
	if dir == "" {
		return
	}
	ents, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range ents {
		if e.IsDir() && !keep[e.Name()] && keptSlug.MatchString(e.Name()) {
			_ = os.RemoveAll(filepath.Join(dir, e.Name()))
		}
	}
}

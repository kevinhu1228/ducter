package views

// D1083: a task whose working copy is on this Mac (folderHere) has its
// folders listed and its files read here, from this Mac's disk. Before, each
// went from the app to the home (on another computer), from the home to this
// Mac's worker, and back the same way: a file next to the app took seconds,
// longer whenever the home was busy. Changes, diffs and saves still go to the
// home (git and the write's version check live there); a save from a file
// read here first asks the home for the file and writes only if it is still
// the bytes that were opened (else the usual conflict).

import (
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// The home's own limits (packages/protocol/src/workbench.ts).
const (
	wbLocalReadCap  = 1024 * 1024
	wbLocalImageCap = 2 * 1024 * 1024
	wbLocalListCap  = 2000
	// wbHereVersion marks a version read on this Mac: the hash of the bytes
	// opened, not the home's version.
	wbHereVersion = "here:"
)

var wbLocalHidden = map[string]bool{".git": true, ".DS_Store": true}

var wbLocalImage = map[string]string{"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp", "svg": "image/svg+xml", "ico": "image/x-icon", "avif": "image/avif"}

// wbLocalRoot is the task's working copy when its files can be read here.
func (a *App) wbLocalRoot(taskID string) string {
	task := a.S.Task(taskID)
	if task == nil {
		return ""
	}
	p := task.Place()
	root := workFolder(p)
	if root == "" || !a.folderHere(p) {
		return ""
	}
	r, err := filepath.EvalSymlinks(root)
	if err != nil {
		return ""
	}
	if st, err := os.Stat(r); err != nil || !st.IsDir() {
		return ""
	}
	return r
}

// wbLocal answers a files or read op here; ok false sends it to the home.
func (a *App) wbLocal(taskID string, req protocol.WbRequest) (ans *protocol.WbAnswer, code string, ok bool) {
	if req.Op != "files" && req.Op != "read" {
		return nil, "", false
	}
	root := a.wbLocalRoot(taskID)
	if root == "" {
		return nil, "", false
	}
	switch req.Op {
	case "files":
		return wbLocalList(root, req.Path)
	default:
		return wbLocalRead(root, req.Path)
	}
}

// wbConfine is rel inside root (symlinks resolved), as the home's confine.
func wbConfine(root, rel string) (abs, clean string, code string) {
	clean = strings.Trim(rel, "/")
	if strings.ContainsRune(clean, 0) {
		return "", "", "outside"
	}
	for _, part := range strings.Split(clean, "/") {
		if part == ".." {
			return "", "", "outside"
		}
	}
	r, err := filepath.EvalSymlinks(filepath.Join(root, filepath.FromSlash(clean)))
	if err != nil {
		return "", "", "missing"
	}
	if r != root && !strings.HasPrefix(r, root+string(filepath.Separator)) {
		return "", "", "outside"
	}
	return r, clean, ""
}

// wbDucterData: Ducter's own folders on this Mac, never listed (a folder
// task over the home folder holds them).
func wbDucterData(full string) bool {
	home, err := os.UserHomeDir()
	if err != nil {
		return false
	}
	return full == filepath.Join(home, ".ducter") || full == filepath.Join(home, "Library", "Application Support", "Ducter")
}

func wbLocalList(root, rel string) (*protocol.WbAnswer, string, bool) {
	abs, clean, code := wbConfine(root, rel)
	if code != "" {
		return nil, code, true
	}
	ds, err := os.ReadDir(abs)
	if err != nil {
		return nil, "missing", true
	}
	entries := make([]protocol.WbEntry, 0, len(ds))
	for _, d := range ds {
		if wbLocalHidden[d.Name()] || wbDucterData(filepath.Join(abs, d.Name())) {
			continue
		}
		switch t := d.Type(); {
		case t&os.ModeSymlink != 0:
			entries = append(entries, protocol.WbEntry{Name: d.Name(), Kind: "l"})
		case d.IsDir():
			entries = append(entries, protocol.WbEntry{Name: d.Name(), Kind: "d"})
		case t.IsRegular():
			e := protocol.WbEntry{Name: d.Name(), Kind: "f"}
			if info, err := d.Info(); err == nil {
				e.Size = info.Size()
			}
			entries = append(entries, e)
		}
	}
	sort.SliceStable(entries, func(i, j int) bool {
		di, dj := entries[i].Kind == "d", entries[j].Kind == "d"
		if di != dj {
			return di
		}
		return naturalLess(strings.ToLower(entries[i].Name), strings.ToLower(entries[j].Name))
	})
	more := 0
	if len(entries) > wbLocalListCap {
		more = len(entries) - wbLocalListCap
		entries = entries[:wbLocalListCap]
	}
	return &protocol.WbAnswer{Op: "files", Path: clean, Entries: entries, More: more}, "", true
}

func wbLocalRead(root, rel string) (*protocol.WbAnswer, string, bool) {
	abs, clean, code := wbConfine(root, rel)
	if code != "" {
		return nil, code, true
	}
	st, err := os.Stat(abs)
	if err != nil || !st.Mode().IsRegular() {
		return nil, "missing", true
	}
	ext := strings.ToLower(strings.TrimPrefix(filepath.Ext(clean), "."))
	if mime := wbLocalImage[ext]; mime != "" && st.Size() <= wbLocalImageCap {
		b, err := os.ReadFile(abs)
		if err != nil {
			return nil, "missing", true
		}
		return &protocol.WbAnswer{Op: "read", Path: clean, Size: st.Size(), Version: wbHereOf(b), Image: "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(b), Binary: ext != "svg"}, "", true
	}
	if st.Size() > wbLocalReadCap {
		return &protocol.WbAnswer{Op: "read", Path: clean, Size: st.Size(), TooBig: true}, "", true
	}
	b, err := os.ReadFile(abs)
	if err != nil {
		return nil, "missing", true
	}
	ans := &protocol.WbAnswer{Op: "read", Path: clean, Size: st.Size(), Version: wbHereOf(b)}
	if head := b[:min(len(b), 8192)]; strings.IndexByte(string(head), 0) >= 0 || !utf8.Valid(b) {
		ans.Binary = true
		return ans, "", true
	}
	text := string(b)
	ans.Text = &text
	return ans, "", true
}

func wbHereOf(b []byte) string {
	sum := sha256.Sum256(b)
	return wbHereVersion + hex.EncodeToString(sum[:])
}

// naturalLess orders names as the home does (numbers by their value).
func naturalLess(x, y string) bool {
	for x != "" && y != "" {
		cx, cy := x[0], y[0]
		if isDigit(cx) && isDigit(cy) {
			i, j := 0, 0
			for i < len(x) && isDigit(x[i]) {
				i++
			}
			for j < len(y) && isDigit(y[j]) {
				j++
			}
			nx, ny := strings.TrimLeft(x[:i], "0"), strings.TrimLeft(y[:j], "0")
			if len(nx) != len(ny) {
				return len(nx) < len(ny)
			}
			if nx != ny {
				return nx < ny
			}
			x, y = x[i:], y[j:]
			continue
		}
		if cx != cy {
			return cx < cy
		}
		x, y = x[1:], y[1:]
	}
	return len(x) < len(y)
}

func isDigit(c byte) bool { return c >= '0' && c <= '9' }

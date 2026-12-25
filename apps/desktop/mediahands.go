package main

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/egoist/mygo"
	"github.com/egoist/mygo/transfer"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/media"
)

// mediaHands is the app's hands for pictures on macOS (D206): the open
// panel, the pasteboard, Downloads, and the home pictures go to and come
// from (the client's target, so a home elsewhere works as this Mac's).
type mediaHands struct {
	win *mygo.Window
	c   *client.Client
	// shelf keeps the files and pictures fetched, on this Mac (D1094).
	shelf *media.Shelf
}

// mediaShelf is the app's cache folder for them, half a gigabyte at most.
func mediaShelf() *media.Shelf {
	dir, err := os.UserCacheDir()
	if err != nil {
		return nil
	}
	name := ownBundleID()
	if onPC {
		name = "Ducter" // D1162: beside the app's log
	}
	return media.NewShelf(filepath.Join(dir, name, "media"), 512<<20)
}

func (h mediaHands) Home() media.Home {
	url, token := h.c.Target()
	return media.Home{Base: media.HTTPBase(url), Token: token, Shelf: h.shelf}
}

// PickFiles (D259): the panel offers every file, pictures among them; a
// picture is made ready on the Mac, anything else goes as it is.
func (h mediaHands) PickFiles(title string) ([]string, error) {
	return mygo.Dialog.Open(mygo.OpenDialogOptions{Parent: h.win, Title: title, Message: title, Multiple: true})
}

func (h mediaHands) PastedImage() ([]byte, string, bool) {
	return pastedPicture(mygo.Clipboard.ReadFormat)
}

// pastedPicture (D1124) is the picture a copy put on the pasteboard, whichever
// kind the app gave: many give only a JPEG (a photo from an iPhone) or a GIF.
// A GIF comes first, so one that moves keeps moving; mygo makes a TIFF a PNG.
func pastedPicture(read func(transfer.Format) ([]byte, error)) ([]byte, string, bool) {
	for _, f := range []struct {
		format transfer.Format
		name   string
	}{
		{"image/gif", "Pasted.gif"},
		{transfer.PNG, "Pasted.png"},
		{"image/jpeg", "Pasted.jpg"},
		{"image/webp", "Pasted.webp"},
		{"image/heic", "Pasted.heic"},
	} {
		if b, err := read(f.format); err == nil && len(b) > 0 {
			return b, f.name, true
		}
	}
	return nil, "", false
}

// PastedFiles are files copied in Finder, any kind (D259); folders stay out.
func (h mediaHands) PastedFiles() []string {
	files, err := mygo.Clipboard.ReadFiles()
	if err != nil {
		return nil
	}
	var out []string
	for _, f := range files {
		if st, err := os.Stat(f); err == nil && !st.IsDir() {
			out = append(out, f)
		}
	}
	return out
}

func (h mediaHands) CopyImage(png []byte) error {
	return mygo.Clipboard.Write(transfer.New(transfer.NewItem(transfer.Bytes(transfer.PNG, png))))
}

func (h mediaHands) Save(name string, data []byte) (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	dir := filepath.Join(home, "Downloads")
	ext := filepath.Ext(name)
	base := strings.TrimSuffix(name, ext)
	p := filepath.Join(dir, name)
	for i := 2; ; i++ {
		if _, err := os.Stat(p); os.IsNotExist(err) {
			break
		}
		p = filepath.Join(dir, base+" "+strconv.Itoa(i)+ext)
	}
	return p, os.WriteFile(p, data, 0o644)
}

// Reveal (D578): Show in Finder, the file selected in a Finder window.
func (h mediaHands) Reveal(path string) { mygo.Shell.ShowItemInFolder(path) }

// OpenLocal (D239): a kind Ducter can't show (a PDF, a deck) opens in its
// Mac app from a copy in this user's own temporary folder (0700, the file
// 0600), never from the home's address in a browser. The copy is named as
// the task named it, so Preview's title says it.
func (h mediaHands) OpenLocal(name string, data []byte) error {
	dir, err := os.MkdirTemp("", "ducter-file-")
	if err != nil {
		return err
	}
	p := filepath.Join(dir, filepath.Base(name))
	if err := os.WriteFile(p, data, 0o600); err != nil {
		return err
	}
	return mygo.Shell.OpenPath(p)
}

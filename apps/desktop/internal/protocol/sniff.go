package protocol

import (
	"bytes"
	"net/http"
	"unicode/utf8"
)

// fileTypes are FILE_TYPES in packages/protocol/src/media.ts.
var fileTypes = map[string]string{
	"pdf": "application/pdf", "txt": "text/plain", "md": "text/markdown", "csv": "text/csv", "json": "application/json",
	"html": "text/html", "svg": "image/svg+xml", "zip": "application/zip", "mp4": "video/mp4", "mov": "video/quicktime",
	"m4a": "audio/mp4", "mp3": "audio/mpeg", "wav": "audio/wav", "aac": "audio/aac",
	"docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	"xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	"pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}

// SniffFile is what a file on this Mac is, by its first bytes and its name,
// as the home says it (sniffSent in core/src/media.ts): a picture by its
// bytes, a kind Ducter shows by its name, else text when it reads as text,
// else inert bytes.
func SniffFile(head []byte, name string) string {
	if t := http.DetectContentType(head); IsImageType(t) {
		return t
	}
	t := fileTypes[extOf(name)]
	switch {
	case t == "application/pdf" && !bytes.HasPrefix(head, []byte("%PDF")):
		t = ""
	case extOf(name) == "zip" || extOf(name) == "docx" || extOf(name) == "xlsx" || extOf(name) == "pptx":
		if !bytes.HasPrefix(head, []byte("PK")) {
			t = ""
		}
	}
	if t != "" {
		return t
	}
	b := head[:min(len(head), 8192)]
	if len(b) > 0 && bytes.IndexByte(b, 0) < 0 {
		for cut := 0; cut < utf8.UTFMax && cut < len(b); cut++ { // a character cut at the edge is no reason to call it binary
			if utf8.Valid(b[:len(b)-cut]) {
				return "text/plain"
			}
		}
	}
	return "application/octet-stream"
}

package views

import (
	"regexp"
	"strings"
)

// D1198: what a task is told by the partner has two voices in one text: the
// person's words, put in by code, whole, and the partner's own note beside
// them. The port of packages/protocol/src/marked-note.ts (readMarks); keep
// them in step (TestReadMarks, and the transcript fixture's cases).

type marked struct {
	words []string
	came  []string
	note  string
	rest  string
}

var (
	markOpen = regexp.MustCompile(`<(user-words|came-in|partner-note)((?: [a-z]+(?:="[^"\n]*")?)*)>\n`)
	markHead = regexp.MustCompile(`^\([^\n]*\)(?:\n|$)`)
)

func unsafeMarks(s string) string { return strings.ReplaceAll(s, "<\u200b", "<") }

// readMarks is a text's voices; ok=false when it carries none of the marks.
func readMarks(text string) (m marked, ok bool) {
	if !strings.Contains(text, "<user-words") && !strings.Contains(text, "<came-in>") && !strings.Contains(text, "<partner-note>") {
		return m, false
	}
	var rest strings.Builder
	for {
		at := markOpen.FindStringSubmatchIndex(text)
		if at == nil {
			rest.WriteString(text)
			break
		}
		ok = true
		rest.WriteString(text[:at[0]])
		tag, body := text[at[2]:at[3]], text[at[1]:]
		// The Log may keep only the start of a long text: a mark with no end runs to the end.
		if end := strings.Index(body, "\n</"+tag+">"); end >= 0 {
			text = strings.TrimLeft(body[end+len("\n</"+tag+">"):], "\n")
			body = body[:end]
		} else {
			text = ""
		}
		switch tag {
		case "user-words":
			m.words = append(m.words, unsafeMarks(body))
		case "came-in":
			m.came = append(m.came, unsafeMarks(markHead.ReplaceAllString(body, "")))
		default:
			body = unsafeMarks(markHead.ReplaceAllString(body, ""))
			if m.note != "" {
				body = m.note + "\n\n" + body
			}
			m.note = body
		}
	}
	m.rest = strings.TrimSpace(rest.String())
	return m, ok
}

// theirs: the person said or handed over some of it.
func (m marked) theirs() bool { return len(m.words)+len(m.came) > 0 }

// voices is what the person said and handed over as the text, and the
// partner's note beside it; with nothing of theirs, the note is the text
// (voices in transcript.ts). What code adds after both is plumbing, never shown.
func (m marked) voices() (text string, full int, note string) {
	if m.note != "" {
		note, _ = clipWords(briefShown(m.note))
	}
	if !m.theirs() {
		if m.note == "" {
			text, full = clipWords(m.rest)
		} else {
			text, full = clipWords(briefShown(m.note))
		}
		return text, full, ""
	}
	text, full = clipWords(strings.Join(append(append([]string{}, m.words...), m.came...), "\n\n"))
	return text, full, note
}

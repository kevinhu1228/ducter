package views

import (
	"fmt"
	"strings"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D831 (design/auto-as-code.md §5.5): how a bound Auto stands against its
// file, in the design's own words. This is the one quiet line under
// 规则写在 / Rules live in; a difference is never called drift or a spec here.

// specPart is one piece of that line: words, or a link to a page elsewhere
// (a pull request) whose label is the words.
type specPart struct {
	text string
	href string
}

// shortCommit is a commit as a line says it: its first seven characters.
func shortCommit(s string) string {
	if len(s) > 7 {
		return s[:7]
	}
	return s
}

// specFields names the fields that differ, each its own element, joined by
// the words' own separator (never a dot).
func (a *App) specFields(fields []string) []specPart {
	out := make([]specPart, 0, len(fields)*2)
	for i, f := range fields {
		if i > 0 {
			out = append(out, specPart{text: a.L.T("keep.file.st.sep")})
		}
		out = append(out, specPart{text: a.L.FieldWord(f)})
	}
	return out
}

// specAround fills a sentence's one %s with the parts that say what differs.
func (a *App) specAround(key string, inner ...specPart) []specPart {
	words := a.L.T(key)
	for i := 0; i+1 < len(words); i++ {
		if words[i] == '%' && words[i+1] == 's' {
			out := []specPart{}
			if i > 0 {
				out = append(out, specPart{text: words[:i]})
			}
			out = append(out, inner...)
			if rest := words[i+2:]; rest != "" {
				out = append(out, specPart{text: rest})
			}
			return out
		}
	}
	return []specPart{{text: words}}
}

// specStanding says how one Auto stands against its file, "Runs as written"
// when there is no difference; nothing when the difference isn't the file's
// (the person paused it, it is quiet, it ended).
func (a *App) specStanding(s *protocol.KeepSpecFact) []specPart {
	st := s.Standing
	if st == nil {
		return nil
	}
	pr := func(n int) []specPart {
		if n <= 0 {
			return nil
		}
		return []specPart{{text: fmt.Sprintf("PR #%d", n), href: fmt.Sprintf("https://github.com/%s/pull/%d", s.Repo, n)}}
	}
	switch st.Kind {
	case "asWritten":
		return []specPart{{text: a.L.T("keep.file.st.asWritten")}}
	case "changedHere":
		if st.PR > 0 {
			return a.specAround("keep.file.st.changedHere", pr(st.PR)...)
		}
		return []specPart{{text: a.L.T("keep.file.st.changedHereNoPr")}}
	case "keptAfterClose":
		return a.specAround("keep.file.st.keptAfterClose", pr(st.PR)...)
	case "foreign":
		return a.specAround("keep.file.st.foreign", pr(st.PR)...)
	case "fileNewer":
		if st.Waits == "notNow" {
			return a.specAround("keep.file.st.fileNewer.notNow", specPart{text: shortCommit(st.Commit)})
		}
		if st.Waits == "go" {
			return []specPart{{text: a.L.T("keep.file.st.fileNewer.go")}}
		}
		return []specPart{{text: a.L.T("keep.file.st.fileNewer.look")}}
	case "bothChanged":
		return a.specAround("keep.file.st.bothChanged", a.specFields(st.Fields)...)
	case "unreadable":
		line := "?"
		if st.Line > 0 {
			line = fmt.Sprint(st.Line)
		}
		return []specPart{{text: a.L.T("keep.file.st.unreadable", line, shortCommit(st.Commit))}}
	case "paused":
		switch st.Why {
		case "fileDeleted":
			if st.Commit != "" {
				return a.specAround("keep.file.st.paused.fileDeleted", specPart{text: shortCommit(st.Commit)})
			}
			return []specPart{{text: a.L.T("keep.file.st.paused.fileDeletedNoCommit")}}
		case "repoUnread":
			return []specPart{{text: a.L.T("keep.file.st.paused.repoUnread")}}
		case "renamedHome":
			return []specPart{{text: a.L.T("keep.file.st.paused.renamedHome")}}
		}
	case "moving":
		return a.specAround("keep.file.st.moving", specPart{text: st.To})
	}
	return nil
}

// specNote draws the standing line under the file row, on the card's text
// edge, with a PR as the shared quiet link. It carries the row group's
// hairline (the row above it is drawn without one).
func (a *App) specNote(c *ui.Context, key string, parts []specPart) {
	t := a.T
	// Plain pieces next to each other are one sentence: joined before layout, since a row of
	// texts drops the spaces at their edges ("at512572f"). Beside a link, an edge space becomes
	// a gap of its own.
	merged := []specPart{}
	for _, p := range parts {
		if n := len(merged); n > 0 && p.href == "" && merged[n-1].href == "" {
			merged[n-1].text += p.text
			continue
		}
		merged = append(merged, p)
	}
	gap := t.SM * 0.3
	ui.Column(c.Key("spec:"+key)).Margin(-8, 0, 0, 0).Padding(0, 0, 12, 0).BorderWidth(0, 0, 1, 0).BorderColor(t.LineSoft).Children(func() {
		ui.Row(c.Key("line")).Wrap().AlignItems(ui.Center).Children(func() {
			for i, p := range merged {
				if p.href == "" {
					words := autospace(p.text)
					var left, right float32
					if i > 0 && strings.HasPrefix(words, " ") {
						left = gap
					}
					if i+1 < len(merged) && strings.HasSuffix(words, " ") {
						right = gap
					}
					uiText(c.Key(fmt.Sprint("p", i)), keepWords(strings.TrimSpace(words))).FontSize(t.SM).TextColor(t.InkMuted).LineHeight(a.leading(1.5)).Margin(0, right, 0, left)
					continue
				}
				if a.quietLink(c, fmt.Sprint("pr", i), p.text, a.L.T("keep.rule.file")) {
					c.OpenURL(p.href)
				}
			}
		})
	})
}

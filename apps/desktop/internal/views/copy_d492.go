package views

import (
	"regexp"
	"strings"
	"time"

	"github.com/egoist/mygo/transfer"
	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/markdown/parser"
)

// D492: 拷贝 / Copy, a whole message, everywhere it can be read
// (design/conversation.md "Copying a message"). With a mouse, a pebble of
// its own beside every message in the conversation (after the reply's) and
// a button with the copy mark under a task's words (always under a finished
// turn's answer); right-click has it too. What goes to the clipboard is the
// Markdown as written, and the same message formatted beside it, so a rich
// editor keeps its headings, lists and bold and an editor or a terminal
// gets the source. The button pressed says 已拷贝 / Copied a moment in the
// done ink; a menu that closed says it in a toast.

// copiedFor is how long a copy button says 已拷贝.
const copiedFor = 1600 * time.Millisecond

// copiedState is the button that copied last, and when.
type copiedState struct {
	key string
	at  time.Time
}

// copyMessage puts the message src on the clipboard (D492) and marks key
// as just copied.
func (a *App) copyMessage(c *ui.Context, key, src string) {
	src = strings.TrimSpace(src)
	if src == "" {
		return
	}
	c.Services().WriteClipboardData(transfer.New(transfer.NewItem(
		transfer.Bytes(transfer.HTML, []byte(mdHTML(src))),
		transfer.Bytes(transfer.Text, []byte(src)),
	)))
	a.copied = copiedState{key, a.Now()}
}

// justCopied says key's button copied within copiedFor, and draws again
// when that ends.
func (a *App) justCopied(c *ui.Context, key string) bool {
	if a.copied.key != key {
		return false
	}
	left := copiedFor - a.Now().Sub(a.copied.at)
	if left <= 0 {
		return false
	}
	c.After(left)
	return true
}

// messageOf is the whole message r names, as written: the person's words,
// the partner's Markdown, an ack, a question's words, a find.
func (a *App) messageOf(r *replyTo) string {
	if r == nil || r.line {
		return ""
	}
	if r.findID != "" {
		return r.quote // a find's reply target carries its words whole (findBlock)
	}
	for _, e := range a.S.Channel {
		if e == nil || e.FirstSeq != r.seq {
			continue
		}
		switch {
		case e.User != nil:
			return e.User.Text
		case e.AI != nil:
			return a.shownAI(e.AI).Text
		case e.Job != nil && e.Job.Ack != nil:
			return e.Job.Ack.Text
		case e.Decision != nil:
			if d := a.S.Decisions[e.Decision.DecisionID]; d != nil {
				return firstNonEmpty(d.Said, d.Question, e.Decision.Question)
			}
			return e.Decision.Question
		}
	}
	return ""
}

// hoverCopy is the copy pebble beside a message, after the reply's (D492).
// Hidden, it keeps its place, so the bubble never shifts; a message of
// pictures alone has none.
func (a *App) hoverCopy(c *ui.Context, r *replyTo, show bool, side int) {
	if r == nil || a.rp.noPebble {
		return
	}
	text := a.messageOf(r)
	if strings.TrimSpace(text) == "" {
		return
	}
	key := "hover-copy:" + r.key()
	done := a.justCopied(c, key)
	if !show && !done {
		ui.Box(c.Key(key)).Size(pebbleSize, pebbleSize).Shrink(0).AccessHidden(true)
		return
	}
	a.copyPebble(c, key, text, side, done)
}

// copyPebble is the pebble itself, as the reply's: the copy mark, the
// check once it copied (D495: no word on it; 拷贝 / 已拷贝 is its label).
func (a *App) copyPebble(c *ui.Context, key, text string, side int, done bool) {
	t := a.T
	label := a.L.T("reply.copy")
	if done {
		label = a.L.T("reply.copied")
	}
	b := ui.Row(c.Key(key)).Height(pebbleSize).MinWidth(pebbleSize).Shrink(0).AlignItems(ui.Center).Justify(ui.Center).Gap(t.S1 + 1).
		Radius(pebbleSize / 2).Background(t.Surface).
		Role(ui.RoleButton).Focusable().Cursor(ui.CursorPointer).Label(label).Tooltip(label)
	on, down := b.Hovered() || b.FocusVisible(), b.Pressed()
	if down {
		b.Translate(0, 2).Shadow(0, 1, 0, 0, t.Line)
	} else {
		b.Shadow(0, 3, 0, 0, t.Line).Shadow(0, 4, 10, -3, t.Raised.Color)
	}
	if !c.Preferences().ReduceMotion {
		in := ui.Local(b, "in", func() bool { return false })
		p := ui.Pose{}
		if !*in {
			p, *in = ui.Pose{X: float32(-side) * 6, Scale: 0.82, Fade: 1}, true
			c.Invalidate()
		}
		b.AnimatePose(p, t.Bouncy)
	}
	ink, draw := t.InkMuted, drawCopy
	if on {
		ink = t.Accent
	}
	if done {
		ink, draw = t.Done.Ink, drawCheck
	}
	// D495: the mark alone, never a word, copied or not: 已拷贝 is the
	// drawn check in the done ink, its words the label and the tooltip.
	b.Children(func() {
		ui.Box(c).Size(16, 16).Shrink(0).Draw(draw(ink))
	})
	if b.Clicked() {
		a.copyMessage(c, key, text)
	}
}

// ---------- the message formatted, for the clipboard's HTML ----------

var (
	hTag   = regexp.MustCompile(`(\]\()?<([A-Za-z][A-Za-z0-9+.\-]*:)?`)
	hImg   = regexp.MustCompile(`<img src="[^"]*" alt="([^"]*)"[^>]*>`)
	hA     = regexp.MustCompile(`<a href="([^"]*)"[^>]*>`)
	hPre   = regexp.MustCompile(`(?s)<pre>.*?</pre>`)
	hBreak = regexp.MustCompile(`([^>\n]|</(?:a|strong|em|code|del)>)\n([^<\n]|<(?:a|strong|em|code|del)\b)`)
)

// hLess stands for a < that opens no link while the text is parsed.
const hLess = "\ue000"

// mdHTML is a message's Markdown as HTML, all of what the conversation
// draws (D1136): MyGo's own parser, the one the view reads with, so a
// table, a nested list or a quote pastes as one. Raw HTML in the message
// pastes as the text it is; a picture as its words; a link only when it is
// a web or mail address.
func mdHTML(src string) string {
	src = strings.NewReplacer("\r\n", "\n", "\x00", "", hLess, "").Replace(src)
	src = hTag.ReplaceAllStringFunc(src, func(m string) string {
		if strings.HasPrefix(m, "](") || strings.HasSuffix(m, ":") {
			return m
		}
		return hLess
	})
	d := parser.New(parser.GFM &^ parser.ExtTagFilter)
	d.Set(src)
	h := hImg.ReplaceAllString(d.HTML(), "$1")
	h = hA.ReplaceAllStringFunc(h, func(m string) string {
		u := strings.ToLower(hA.FindStringSubmatch(m)[1])
		if strings.HasPrefix(u, "http://") || strings.HasPrefix(u, "https://") || strings.HasPrefix(u, "mailto:") {
			return m
		}
		return "<a>"
	})
	// A line's end is a line's end, as the view draws it; code keeps its own.
	var b strings.Builder
	at := 0
	breaks := func(s string) string {
		for i := 0; i < 2; i++ { // a one-letter line shares its letter with the next match
			s = hBreak.ReplaceAllString(s, "$1<br>$2")
		}
		return s
	}
	for _, p := range hPre.FindAllStringIndex(h, -1) {
		b.WriteString(breaks(h[at:p[0]]))
		b.WriteString(h[p[0]:p[1]])
		at = p[1]
	}
	b.WriteString(breaks(h[at:]))
	return strings.TrimSpace(strings.ReplaceAll(b.String(), hLess, "&lt;"))
}

package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/voice"
)

// D876: a turn said aloud in a talk goes marked spoken, so the partner answers to be
// heard; a typed message never carries the mark.
func TestTalkTurnSentSpoken(t *testing.T) {
	app, sent := iaApp(t, i18n.ZH)
	app.Status = client.Connected
	app.talkRun(voice.TalkEffect{Do: "send", Text: "我那几个任务怎么样了"})
	app.SendMessage("再说一句")
	var got []protocol.Send
	for _, f := range *sent {
		if s, ok := f.(protocol.Send); ok && s.T == "send" {
			got = append(got, s)
		}
	}
	if len(got) != 2 || !got[0].Spoken || got[0].Text != "我那几个任务怎么样了" || got[1].Spoken {
		t.Fatalf("sends %#v", got)
	}
}

// Words hold-to-talk put in the composer go marked dictated (a name may be misheard);
// typed words after them don't, and a talk's turn stays spoken, never both.
func TestDictatedWordsSentMarked(t *testing.T) {
	app, sent := iaApp(t, i18n.ZH)
	app.Status = client.Connected
	app.vox.filled = "把 Memory Leak 发个 rc"
	app.SendMessage("把 Memory Leak 发个 rc")
	app.voiceSent("把 Memory Leak 发个 rc")
	app.SendMessage("typed")
	var got []protocol.Send
	for _, f := range *sent {
		if s, ok := f.(protocol.Send); ok && s.T == "send" {
			got = append(got, s)
		}
	}
	if len(got) != 2 || !got[0].Dictated || got[0].Spoken || got[1].Dictated {
		t.Fatalf("sends %#v", got)
	}
}

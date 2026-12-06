package views

import (
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D869 phase 2: 从 ChatGPT 带进来 / From ChatGPT on the Mac: the card's
// kinds and examples, Go as the person's own tap, the reading and
// nothing-found lines under the message, the folded done line, memory off's
// way to Settings › Memory, and Settings › Import's row. The words are the
// home's (packages/core/src/imports/move-in.ts) for a fake export.

func moveInAsk(lang i18n.Lang) *protocol.MoveInAsk {
	return &protocol.MoveInAsk{
		From: "chatgpt", Media: "m_export", Head: appWords(lang, "从 ChatGPT 带进来", "From ChatGPT"),
		Sections: []protocol.MoveInSection{
			{Kind: "memories", Line: appWords(lang, "它记下的 4 件关于你的事：放进你的记忆，照当时记下的样子。", "4 things it noted about you: they go to your memory, as noted then."), Examples: []string{"Prefers slides with one idea each and large type.", "Teaches chemistry at a high school in Hangzhou.", "Has a daughter named Mia (9) who plays violin; her recital is in late September."}},
			{Kind: "instructions", Line: appWords(lang, "你告诉它的关于你、以及想要它怎么回答：记成你喜欢的做法。", "What you told it about you and how to answer: kept as how you like things done."), Examples: []string{appWords(lang, "关于你：", "About you: ") + "I teach high-school chemistry in Hangzhou. My daughter Mia is nine and plays violin.", appWords(lang, "怎么回答：", "How to answer: ") + "Answer in Chinese unless I write English. Keep short answers short, no bullet lists."}},
			{Kind: "tasks", Line: appWords(lang, "3 个定时任务：带进来是草稿，每个都等你点「好」才开始；其中 1 个的时间要你再说一次。", "3 scheduled tasks: each comes in as a draft and starts only after its own Go; 1 needs its time said again."), Examples: []string{"Water the plants", "Violin practice check" + appWords(lang, "：每周一、周三、周五 18:30", ": Mon, Wed and Fri at 18:30"), "Morning news" + appWords(lang, "：每天 8:00", ": every day at 8:00")}},
			{Kind: "conversations", Line: appWords(lang, "3 段对话（2025 年 3 月到2026 年 10 月）：先留在这台电脑上。", "3 conversations, Mar 2025 to Oct 2026: they stay on this computer for now.")},
		},
		Note: appWords(lang, "只放进你自己的记忆，不发给任何人；你点「好」之前什么都不会跑。", "It goes only to your own memory. Nothing is sent to anyone, and nothing runs until you say Go."),
	}
}

func moveInEvents(lang i18n.Lang, state string) []protocol.LogEvent {
	evs := []protocol.LogEvent{
		mev(1, 20*time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: appWords(lang, "早。今天想先弄点什么？", "Morning. What would you like to start with today?")}),
		mev(2, 3*time.Minute, "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: appWords(lang, "我以前一直用 ChatGPT，这是它的导出", "I used ChatGPT until now. Here's its export"), Media: []protocol.MediaRef{{ID: "m_export", Type: "application/zip", Bytes: 5120, Name: "chatgpt-export-2026-12-06.zip", K: "k"}}}),
	}
	mi := func(n int64, b protocol.MoveIn) protocol.LogEvent {
		return mev(n, 3*time.Minute, "channel", protocol.OriginSystem, protocol.KindMoveIn, b)
	}
	evs = append(evs, mi(3, protocol.MoveIn{MsgSeq: 2, Media: "m_export", State: "reading"}))
	switch state {
	case "reading":
		return evs
	case "empty":
		return append(evs, mi(4, protocol.MoveIn{MsgSeq: 2, Media: "m_export", State: "empty", Line: appWords(lang, "这份导出里没有可以带进来的记忆、说明或定时任务。", "That export holds no notes, instructions or scheduled tasks to bring in.")}))
	}
	d := protocol.Decision{DecisionID: "d_movein", Question: moveInAsk(lang).Head, GoLabel: appWords(lang, "带进来", "Bring them in"), HoldLabel: appWords(lang, "先不", "Not now"), DefaultOption: "hold", MoveIn: moveInAsk(lang)}
	evs = append(evs,
		mev(4, 3*time.Minute, "channel", protocol.OriginSystem, protocol.KindDecision, d),
		mi(5, protocol.MoveIn{MsgSeq: 2, Media: "m_export", State: "ready", DecisionID: "d_movein"}),
		mev(6, 3*time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{ReplyTo: 2, Text: appWords(lang, "读完了，能带进来的在上面，你点了才放进记忆。ChatGPT 的导出里没有它存下的记忆清单。想要全的，跟 ChatGPT 说这句，把回答贴给我：「把你记得的关于我的事都列出来，一行一条，带上日期。」", "Read it. What can come over is above; nothing goes in until you say so. ChatGPT's export doesn't include its saved memories as a list. For the rest, say this to ChatGPT and paste me the answer: \"List everything you remember about me, one per line, with the date.\"")}),
	)
	switch state {
	case "done":
		evs = append(evs,
			mev(7, time.Minute, "channel", protocol.OriginUser, protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d_movein", Option: "go", By: "user"}),
			mi(8, protocol.MoveIn{MsgSeq: 2, Media: "m_export", State: "done", DecisionID: "d_movein", Line: appWords(lang, "已放进你的记忆：它记下的 4 件关于你的事，还有你喜欢的做法。2 个定时任务是草稿，各自等你点「好」。「Water the plants」的时间要你再说一次：这种节奏 Ducter 没法照原样定。", "In your memory now: 4 things it noted about you, and how you like things done. 2 scheduled tasks are drafts waiting for their own Go. Say when again for Water the plants: Ducter can't keep that rhythm the same way.")}),
		)
	case "nomem":
		evs = append(evs,
			mev(7, time.Minute, "channel", protocol.OriginUser, protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d_movein", Option: "go", By: "user"}),
			mi(8, protocol.MoveIn{MsgSeq: 2, Media: "m_export", State: "done", DecisionID: "d_movein", NoMem: true, Line: appWords(lang, "还什么都没放进去：记忆是关着的。在 设置 › 记忆 里打开，再在下面的卡片上带进来。", "Nothing went in yet: memory is off. Turn it on in Settings › Memory, then bring them in on the card below.")}),
		)
	}
	return evs
}

func moveInApp(t *testing.T, lang i18n.Lang, state string) (*App, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.LocaleFixed = true
	app.Receive(protocol.ServerFrame{T: "events", Events: moveInEvents(lang, state)})
	return app, sent
}

func moveInTester(app *App, w, h int, dark bool) *ui.Tester {
	tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetScale(2)
	tt.SetDark(dark)
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	for i := 0; i < 4; i++ {
		tt.Frame()
		tt.Advance(400 * time.Millisecond)
	}
	return tt
}

func TestMoveInCard(t *testing.T) {
	app, sent := moveInApp(t, i18n.ZH, "ready")
	tt := moveInTester(app, 1150, 1100, false)
	ask := moveInAsk(i18n.ZH)
	for _, want := range []string{ask.Head, ask.Sections[0].Line, ask.Sections[0].Examples[0], ask.Note, "带进来", "先不"} {
		if !hasText(tt, autospace(want)) && !hasText(tt, want) {
			t.Errorf("no %q in %q", want, tt.Texts())
		}
	}
	*sent = nil
	if err := tt.Click(spoken(app.L, "带进来", ask.Head)); err != nil {
		if err := tt.Click("带进来"); err != nil {
			t.Fatalf("no Bring them in: %v", err)
		}
	}
	tt.Frame()
	went := false
	for _, f := range *sent {
		if d, ok := f.(protocol.Decide); ok && d.DecisionID == "d_movein" && d.Option == "go" {
			went = true
		}
	}
	if !went {
		t.Errorf("Bring them in sent no Go: %v", *sent)
	}
}

func TestMoveInLines(t *testing.T) {
	for state, want := range map[string]string{
		"reading": "正在读这份 ChatGPT 导出…",
		"empty":   "这份导出里没有可以带进来的记忆、说明或定时任务。",
		"done":    "已放进你的记忆：它记下的 4 件关于你的事，还有你喜欢的做法。",
		"nomem":   "去打开记忆",
	} {
		app, _ := moveInApp(t, i18n.ZH, state)
		tt := moveInTester(app, 1150, 1000, false)
		found := false
		for _, s := range tt.Texts() {
			if s == want || s == autospace(want) || len(s) > len(want) && (s[:len(want)] == want || s[:len(autospace(want))] == autospace(want)) {
				found = true
			}
		}
		if !found {
			t.Errorf("%s: no %q in %q", state, want, tt.Texts())
		}
		if state == "done" && hasText(tt, autospace(moveInAsk(i18n.ZH).Note)) {
			t.Errorf("done: the card did not fold")
		}
	}
}

// TestMoveInShots writes the Mac's shots: the card's states at 1000 and
// 1400, zh and en, light and dark, the card 2x, and Settings › Import's row.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/consumer-import/mac go test ./internal/views -run MoveInShots
func TestMoveInShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, width := range []int{1000, 1400} {
				for _, state := range []string{"reading", "ready", "done", "empty", "nomem"} {
					app, _ := moveInApp(t, lang, state)
					tt := moveInTester(app, width, 900, dark)
					name := fmt.Sprintf("mac-%s-%d-%s-%s", state, width, lang, mode)
					shotTester(t, tt, name)
					if r, ok := tt.Find(moveInAsk(lang).Head); ok && state != "reading" && state != "empty" {
						kit2Crop(t, tt, width, int(r.X)-40, int(r.Y)-40, int(r.W)+600, 760, name+"-card@2x")
					}
				}
				app, _ := iaApp(t, lang)
				app.LocaleFixed = true
				app.Media = newFakeHome(t)
				app.Receive(protocol.ServerFrame{T: "imports", Imports: &protocol.ImportsFrame{}})
				app.openTab(TabImport)
				shotTester(t, moveInTester(app, width, 900, dark), fmt.Sprintf("mac-settings-%d-%s-%s", width, lang, mode))
			}
		}
	}
}

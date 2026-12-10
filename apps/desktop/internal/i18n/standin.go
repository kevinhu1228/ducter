package i18n

// D965: 按你说过的答 / Answered as you said (working name;
// research/307 §5; glossary: design/product-model.md). The same keys and
// words as the web (apps/web/src/i18n-standin.ts).

var zhStandIn = Table{
	"standin.resolved":  "按你说过的答了：%s",
	"standin.said":      "你说过：「%s」",
	"standin.undo":      "撤回",
	"standin.back":      "撤回了，这个问题等你自己答",
	"standin.undo.sent": "撤回了。任务不会按这个答案做，问题回到你这里；这类问题我以后先备好答案，等你点头",
	"standin.row":       "按你说过的答",
	"standin.row.line":  "任务问到你已经答过的事，就用你的原话替你答，标明是替你答的，随时能撤回。花钱、删东西、放过检查、要你本人点头的，从不替你答。",
	"said.standin.on":   "好，任务再问到你答过的事，我按你说过的答，你在 替你做过的 里能看到、能撤回。",
	"said.standin.off":  "好，任务的问题都留给你自己答。",
	"did.l.sent.answer": "替你回了「%s」的提问",
	"did.go.standin":    "按你说过的：「%s」",
}

var enStandIn = Table{
	"standin.resolved":  "Answered as you said: %s",
	"standin.said":      "You said: “%s”",
	"standin.undo":      "Take back",
	"standin.back":      "Taken back; this one is yours to answer",
	"standin.undo.sent": "Taken back. The task won't act on it, and the question is yours again. Next time a question like this comes, I'll have an answer ready for your OK.",
	"standin.row":       "Answered as you said",
	"standin.row.line":  "When a task asks something you already answered, Ducter answers in your own words, says it answered for you, and you can take it back. It never answers spending, deleting, skipping a check, or anything that needs your own OK.",
	"said.standin.on":   "Got it. When a task asks something you already answered, I'll answer as you said; you'll see it in Done for you and can take it back.",
	"said.standin.off":  "Got it. Tasks' questions all stay with you.",
	"did.l.sent.answer": "Answered a question from “%s” for you",
	"did.go.standin":    "As you said: “%s”",
}

func init() {
	for k, v := range zhStandIn {
		zh[k] = v
	}
	for k, v := range enStandIn {
		en[k] = v
	}
}

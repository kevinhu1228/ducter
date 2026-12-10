package i18n

// D-PENDING-DECIDEPORT: 用 Jev 判断 / Decide with Jev in Settings › 聊天软件, offered only
// once E3 has passed. The same keys and words as the web (apps/web/src/i18n-channels.ts).

var zhDecide = Table{
	"decide.head":            "是给谁的",
	"decide.row":             "用 Jev 判断",
	"decide.line":            "群里的消息该不该交给你的 Auto，现在由你自己的 AI 来判断。打开后改由 TypeSafe 的 Jev 判断，更快，这些消息会发给 TypeSafe。",
	"decide.on":              "群里要判断的消息会发给 TypeSafe 的 Jev。关掉就回到你自己的 AI。",
	"decide.key":             "你的 TypeSafe 密钥",
	"decide.key.placeholder": "粘贴密钥",
	"decide.key.save":        "存好",
	"decide.key.kept":        "密钥存在这台电脑上，只用来问 Jev。",
	"decide.key.forget":      "移除密钥",
	"decide.key.forget.ask":  "移除后 Jev 就关了，要再粘贴一次才能打开。",
	"said.decide.on":         "好，之后由 Jev 来判断。",
	"said.decide.off":        "好，回到你自己的 AI 来判断。",
	"said.decide.key.on":     "密钥存好了，可以打开了。",
	"said.decide.key.off":    "密钥移除了，Jev 也关了。",
}

var enDecide = Table{
	"decide.head":            "Who it's for",
	"decide.row":             "Decide with Jev",
	"decide.line":            "Your own AI decides whether a group message is work for one of your Autos. Turn this on to have TypeSafe's Jev decide instead: faster, and those messages go to TypeSafe.",
	"decide.on":              "Group messages that need deciding go to TypeSafe's Jev. Turn it off to go back to your own AI.",
	"decide.key":             "Your TypeSafe key",
	"decide.key.placeholder": "Paste your key",
	"decide.key.save":        "Save",
	"decide.key.kept":        "Your key stays on this computer and is only used to ask Jev.",
	"decide.key.forget":      "Remove key",
	"decide.key.forget.ask":  "Removing it turns Jev off; you'd paste it again to turn it back on.",
	"said.decide.on":         "OK, Jev decides from now on.",
	"said.decide.off":        "OK, back to your own AI.",
	"said.decide.key.on":     "Key saved. You can turn it on now.",
	"said.decide.key.off":    "Key removed, and Jev is off.",
}

func init() {
	for k, v := range zhDecide {
		zh[k] = v
	}
	for k, v := range enDecide {
		en[k] = v
	}
}

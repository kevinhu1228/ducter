package i18n

// D969, D1022: 小判断交给 / Quick calls go to in Settings › 伙伴 › 更多, wherever quick
// calls are made. The same keys and words as the web (apps/web/src/i18n-channels.ts).

var zhDecide = Table{
	"decide.row":             "小判断",
	"decide.who":             "交给谁",
	"decide.pick.model":      "你最便宜的模型",
	"decide.pick.jev":        "Jev（预览）",
	"decide.line":            "私信该给哪个伙伴、群里的 @ 是不是交给 Auto、线程里的回复算不算同意，这些小判断都交给它。",
	"decide.on":              "要判断的消息会发给 TypeSafe 的 Jev，它更快。换回你最便宜的模型，就不再发给 TypeSafe。",
	"decide.pick.gemini":     "Gemini（实验功能）",
	"decide.on.gemini":       "要判断的消息会发给 Google 的 Gemini。用免费的密钥，Google 可能会用这些消息改进它的产品；付费的不会。换回你最便宜的模型，就不再发给 Google。",
	"decide.need.jev":        "先粘贴你的 TypeSafe 密钥。存好以后，要判断的消息会发给 TypeSafe 的 Jev；在那之前什么都不变。",
	"decide.need.gemini":     "先粘贴你的 Gemini 密钥。存好以后，要判断的消息会发给 Google 的 Gemini；在那之前什么都不变。用免费的密钥，Google 可能会用这些消息改进它的产品；付费的不会。",
	"decide.key":             "你的 %s 密钥",
	"decide.key.placeholder": "粘贴密钥",
	"decide.key.save":        "存好并使用",
	"decide.key.kept":        "你的 %s 密钥存在这台电脑上，只用来做这些小判断。",
	"decide.key.forget":      "移除密钥",
	"decide.key.forget.ask":  "移除后小判断回到你最便宜的模型，要用 %s 得再粘贴一次。",
	"decide.key.forget.idle": "移除后，要用 %s 得再粘贴一次。",
	"said.decide.on":         "好，之后小判断交给 %s。",
	"said.decide.off":        "好，小判断回到你最便宜的模型。",
	"said.decide.key.off":    "密钥移除了，小判断回到你最便宜的模型。",
	"said.decide.key.gone":   "好，%s 的密钥移除了。",
}

var enDecide = Table{
	"decide.row":             "Quick calls",
	"decide.who":             "Made by",
	"decide.pick.model":      "Your cheapest model",
	"decide.pick.jev":        "Jev (preview)",
	"decide.line":            "Which partner a DM is for, whether a group @ is work for an Auto, whether a thread reply means yes: these small calls go here.",
	"decide.on":              "Messages to be judged go to TypeSafe's Jev, which is faster. Switch back to your cheapest model and they stop going to TypeSafe.",
	"decide.pick.gemini":     "Gemini (experimental)",
	"decide.on.gemini":       "Messages to be judged go to Google's Gemini. With a free key, Google may use them to improve its products; with a paid one it doesn't. Switch back to your cheapest model and they stop going to Google.",
	"decide.need.jev":        "Paste your TypeSafe key first. Once it's saved, messages to be judged go to TypeSafe's Jev; until then nothing changes.",
	"decide.need.gemini":     "Paste your Gemini key first. Once it's saved, messages to be judged go to Google's Gemini; until then nothing changes. With a free key, Google may use them to improve its products; with a paid one it doesn't.",
	"decide.key":             "Your %s key",
	"decide.key.placeholder": "Paste your key",
	"decide.key.save":        "Save and use it",
	"decide.key.kept":        "Your %s key stays on this computer and is only used for these quick calls.",
	"decide.key.forget":      "Remove key",
	"decide.key.forget.ask":  "Quick calls go back to your cheapest model; you'd paste the key again to use %s.",
	"decide.key.forget.idle": "You'd paste the key again to use %s.",
	"said.decide.on":         "OK, quick calls go to %s from now on.",
	"said.decide.off":        "OK, quick calls are back on your cheapest model.",
	"said.decide.key.off":    "Key removed. Quick calls are back on your cheapest model.",
	"said.decide.key.gone":   "OK, the %s key is removed.",
}

func init() {
	for k, v := range zhDecide {
		zh[k] = v
	}
	for k, v := range enDecide {
		en[k] = v
	}
}

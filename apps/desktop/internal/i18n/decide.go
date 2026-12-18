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
	"decide.nokey":           "私信该给哪个伙伴、群里的 @ 是不是交给 Auto、线程里的回复算不算同意，这些小判断现在都交给你最便宜的模型。想换成 TypeSafe 的 Jev，先粘贴你的密钥。",
	"decide.key":             "你的 TypeSafe 密钥",
	"decide.key.placeholder": "粘贴密钥",
	"decide.key.save":        "存好",
	"decide.key.kept":        "密钥存在这台电脑上，只用来问 Jev。",
	"decide.key.forget":      "移除密钥",
	"decide.key.forget.ask":  "移除后小判断回到你最便宜的模型，要用 Jev 得再粘贴一次。",
	"said.decide.on":         "好，之后小判断交给 Jev。",
	"said.decide.off":        "好，小判断回到你最便宜的模型。",
	"said.decide.key.on":     "密钥存好了，现在可以选 Jev。",
	"said.decide.key.off":    "密钥移除了，小判断回到你最便宜的模型。",
}

var enDecide = Table{
	"decide.row":             "Quick calls",
	"decide.who":             "Made by",
	"decide.pick.model":      "Your cheapest model",
	"decide.pick.jev":        "Jev (preview)",
	"decide.line":            "Which partner a DM is for, whether a group @ is work for an Auto, whether a thread reply means yes: these small calls go here.",
	"decide.on":              "Messages to be judged go to TypeSafe's Jev, which is faster. Switch back to your cheapest model and they stop going to TypeSafe.",
	"decide.nokey":           "Which partner a DM is for, whether a group @ is work for an Auto, whether a thread reply means yes: your cheapest model makes these small calls now. To use TypeSafe's Jev instead, paste your key first.",
	"decide.key":             "Your TypeSafe key",
	"decide.key.placeholder": "Paste your key",
	"decide.key.save":        "Save",
	"decide.key.kept":        "Your key stays on this computer and is only used to ask Jev.",
	"decide.key.forget":      "Remove key",
	"decide.key.forget.ask":  "Quick calls go back to your cheapest model; you'd paste the key again to use Jev.",
	"said.decide.on":         "OK, quick calls go to Jev from now on.",
	"said.decide.off":        "OK, quick calls are back on your cheapest model.",
	"said.decide.key.on":     "Key saved. You can pick Jev now.",
	"said.decide.key.off":    "Key removed. Quick calls are back on your cheapest model.",
}

func init() {
	for k, v := range zhDecide {
		zh[k] = v
	}
	for k, v := range enDecide {
		en[k] = v
	}
}

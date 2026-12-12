# Stage 常见问题

[English](faq.md) · **中文** · [日本語](faq.ja.md)

## Stage 是什么？

很多 AI 角色，同一个舞台。一个舞台上最多放 30 个角色（浏览器里 15 个），它们互相聊天，也和你直播间的弹幕、和你聊。
可以通过 OBS 直播，录成 16:9 或 9:16 的视频，也可以用面部捕捉亲自演一个角色。

## 免费吗？

应用免费、开源（Apache-2.0）。AI 可以用下面任意一种：

- 你电脑上的模型：不用 key，不花钱（[本机模型](local-models.zh-CN.md)）；
- 你自己的 key（阿里云百炼、OpenAI、DeepSeek 等）：费用付给那家服务商；
- 你的 livliv.ai 帐号，按积分。

浏览器里打开 [livliv.ai/stage](https://livliv.ai/stage)，什么都不用设置就能看演示。

## 一定要 key 吗？

不用。可以看演示，或者在桌面版里用本机模型：台词用 [Ollama 或 LM Studio](local-models.zh-CN.md)，声音用
[Voicebox 或 Kokoro](local-models.zh-CN.md#声音)。

## 支持哪些模型和声音？

台词：阿里云百炼（通义千问）、OpenAI、DeepSeek、Kimi、智谱、硅基流动、OpenRouter、Ollama，或任何 OpenAI 兼容接口
（LM Studio、vLLM 等）。
声音：阿里云百炼、OpenAI、硅基流动、Aniwaffle、本机的 Voicebox 和 Kokoro、系统自带朗读（免费），或 livliv.ai。

## 能用自己的角色吗？

能：VRM、PNGTuber（至少两张图），或者 [livliv.ai](https://livliv.ai) 的 `.livliv` 模型包。人设可以从 SillyTavern 和
AIRI 的角色卡导入。

## 精选角色能用在我的直播和视频里吗？

能。个人的直播和视频都可以，包括平台收入、广告分成、打赏和商单。请署名「角色：LivLiv（livliv.ai）」。公司或组织使用
要先写邮件取得同意。详见[角色许可](../stage/public/characters/LICENSE.md)。

## 会有东西离开我的电脑吗？

只有发给你选的服务商的内容。用本机模型和本机声音时，对话内容都不出你的电脑。Stage 不收集使用数据。见
[隐私](../README.zh-CN.md#隐私)。

## 为什么打开时系统会提示风险？

1.0 的安装包还没有签名。[试一试](../README.zh-CN.md#试一试)里写了 macOS 和 Windows 第一次怎么打开。

## 和其他 AI 虚拟主播项目有什么不同？

Stage 是为「多个角色同台」做的。下表根据各项目自己的 README、文档、发布说明和许可证整理，核对日期 **2026-12-12**。
「文档未提及」是我们在它的文档里没找到，不代表做不到。有错或过时，欢迎
[提 issue](https://github.com/livliv-dev/vtuber-stage/issues)，我们会改。

| | LivLiv Stage | [AIRI](https://github.com/moeru-ai/airi) | [Open-LLM-VTuber](https://github.com/Open-LLM-VTuber/Open-LLM-VTuber) | [AITuberKit](https://github.com/tegnike/aituber-kit) |
|---|---|---|---|---|
| 多个 AI 角色互相聊天 | 能，一个舞台最多 30 个（浏览器里 15 个） | 文档未提及（在角色之间切换） | 能，群聊 | 文档未提及 |
| 不填自己的 key，在浏览器里试 | 能，[livliv.ai/stage](https://livliv.ai/stage) | 能，需登录，用 AIRI 的额度 | 没有官方在线版（网页版需自己部署） | 有演示站（据 v2.78.0 发布说明） |
| Ollama / LM Studio | 都支持 | 都支持 | 都支持 | 都支持 |
| 读取的直播弹幕 | Twitch | 文档未提及（支持 Discord、Telegram 等） | B 站（实验性） | YouTube |
| 应用内录视频 | 能，16:9 或 9:16 | 文档未提及 | 文档未提及 | 文档未提及 |
| 桌面应用 | macOS、Windows | Windows、macOS、Linux（还有 Android、iOS） | Windows、macOS | 没有安装包（自己运行的网页应用） |
| 代码许可 | Apache-2.0 | MIT | 服务端 MIT；网页端和桌面端用它自己的许可 | 它自己的许可，商用需付费授权 |

Stage 也和其中几个一起用：内置了 [AIRI](airi.md) 的核心来做记忆；AITuberKit 能通过
[LivLiv Player](https://github.com/livliv-dev/player) 显示 LivLiv 的角色。

## 谁在做 Stage？

[LivLiv](https://livliv.ai)，也就是做 [LivLiv Player](https://github.com/livliv-dev/player) 的团队。欢迎来
[Discord](https://discord.gg/ac5qF36T2H) 或 [X](https://x.com/livliv_ai) 打招呼。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/livliv-stage-wordmark-white.svg">
    <img alt="LivLiv Stage" src="media/livliv-stage-wordmark-2000.png" width="360">
  </picture>
</p>

<h3 align="center">很多 AI 角色，同一个舞台。</h3>

<p align="center">
  它们互相聊天，也和弹幕、和你聊。可以直播、录成视频，也可以亲自上台演一个。
</p>

<p align="center">
  <a href="https://livliv.ai/stage"><img src="media/button-try-zh.svg" alt="浏览器直接试，不用 key" height="44"></a>
  <a href="https://github.com/livliv-dev/vtuber-stage/releases/latest"><img src="media/button-download-zh.svg" alt="下载桌面版（macOS / Windows）" height="44"></a>
</p>

<p align="center"><a href="README.md">English</a> · <b>中文</b> · <a href="README.ja.md">日本語</a></p>

<p align="center"><img src="media/demo.gif" alt="Ruri、Nana 和 Konatsu 在同一个舞台上聊天，带对话气泡" width="720"></p>

## 1.0 新功能

Stage 按「你来做什么」重新整理了一遍。[下载 1.0](https://github.com/livliv-dev/vtuber-stage/releases/latest)。

- **从目标开始**：**我来演**、**AI 来开播**、**和角色聊天**、**做一段视频**，每个目标只列它需要的准备，一个按钮开始
- **本机免费的声音**：接入 [Voicebox](https://voicebox.sh)（桌面版）
- **导入角色卡**：支持 SillyTavern 和 AIRI

## 其他功能

- 一张舞台最多 30 个角色（浏览器里 15 个）：LivLiv、VRM、PNGTuber，自带 24 个精选角色
- 角色之间对话、回应 Twitch 弹幕，有记忆（[Project AIRI](https://github.com/moeru-ai/airi)）和实时通话
- 面捕、OBS 输出、录视频、游戏连接和 Neuro SDK

AI 可以用你自己的模型密钥（OpenAI、通义千问、DeepSeek 等），也可以用不需要密钥的[本机模型](#不用密钥的本机模型)，或者 livliv.ai 帐号。

常见问题，以及 Stage 和其他 AI 虚拟主播项目有什么不同：[常见问题](docs/faq.zh-CN.md)。

## 试一试

- **桌面版**（macOS、Windows）：[下载 1.0](https://github.com/livliv-dev/vtuber-stage/releases/latest)（[备用下载](https://downloads.livliv.ai/stage/index.html)）
- **在线（网页版，功能受限）**：[livliv.ai/stage](https://livliv.ai/stage)
- **从源码运行**：见[开发](#开发)

桌面版暂时还没有签名，第一次打开时：

- **macOS**：右键点按应用，选「打开」。macOS 15 及以上：先打开一次，再到「系统设置 → 隐私与安全性」点「仍要打开」。
  也可以用一行命令安装，不用这一步：`curl -fsSL https://livliv.ai/stage/install.sh | bash`
- **Windows**：浏览器拦下载时，选「保留」。SmartScreen 提示「Windows 已保护你的电脑」时，点「更多信息 → 仍要运行」。
  如果「智能应用控制」直接拦下、没有这个按钮，可以先用 [livliv.ai/stage](https://livliv.ai/stage)，
  或者在「Windows 安全中心 → 应用和浏览器控制 → 智能应用控制设置」里把它关掉。

## 上手三步

1. 打开 Stage，选一个目标。它的准备清单会告诉你还缺什么。
2. 演示免费，不用任何设置：点「先看一段演示」。
3. 想让角色出声：在「设置 → 连接」里填一个带声音的密钥（OpenAI、通义千问等），或者用 [Voicebox](https://voicebox.sh)，
   在你的电脑上免费发声（桌面版）。

## 不用密钥的本机模型

桌面版可以用你电脑上的模型，不需要任何密钥。装好 [Ollama](https://ollama.com)，下载一个模型（`ollama pull qwen3`），
然后在「设置 → 连接 → 文字模型」里选「Ollama」，挑好模型，点「保存」。[LM Studio](https://lmstudio.ai) 也可以：
打开它的本地服务器，选「其他」，填上接口地址 `http://localhost:1234/v1` 和模型名。声音再用 [Voicebox](https://voicebox.sh)，
对话就完全不会离开你的电脑。Kokoro 声音、浏览器里怎么用，见 [docs/local-models.zh-CN.md](docs/local-models.zh-CN.md)。

<p align="center"><img src="media/editor.jpg" alt="Stage 1.0：Sena、Nana 和 Kai 同台，Nana 正在说话" width="720"></p>

## 角色

精选角色有[单独的许可](stage/public/characters/LICENSE.md)。用「导入」放上你自己的角色：[livliv.ai](https://livliv.ai) 的模型包（`.livliv`）、
VRM 或 PNGTuber。

## 隐私

- **密钥**：桌面版把密钥和 livliv.ai 登录用系统加密保存（macOS 钥匙串、Windows DPAPI）；网页版存在浏览器里这个网站的存储中。
  每个密钥只发给它自己的服务商。
- **对话内容**发给你选的服务商（你自己的，或你打开的 livliv.ai）：每句台词用到的人设、聊天和记忆，按住说话的录音，
  实时通话的声音，以及你让角色看的窗口。
- **面捕**在你的电脑上完成。
- **没有遥测**：Stage 不收集使用数据。
- **检查更新**：桌面版每天向 GitHub 查一次本仓库的最新版本（`releases/latest`），不带任何标识，有新版本时只显示一个链接。
  可在 设置 → 通用 → 关于 里关掉。

## Project LivLiv

我们希望，创造角色这件事能属于每一个人。

我们正在开源 AI 角色创作工具链、[播放器与播放协议](https://github.com/livliv-dev/player)，还有[一方舞台，让你创作的角色与大家见面](https://github.com/livliv-dev/vtuber-stage)。

欢迎来 [Discord](https://discord.gg/ac5qF36T2H) 聊聊角色创作，也可以在 [X（Twitter）](https://x.com/livliv_ai) 上关注我们。

## 开发

需要 Node.js 22.18 或更新版本。

```sh
git clone https://github.com/livliv-dev/vtuber-stage
cd vtuber-stage
npm --prefix stage ci && npm --prefix stage run dev            # 网页版，http://127.0.0.1:5222
npm --prefix desktop ci && npm --prefix desktop run stage:dev  # 桌面版（stage:mac、stage:win 打安装包）
```

测试：`npm --prefix stage run check && npm --prefix stage test`、`npm --prefix desktop test`、`npm --prefix collab test`；
浏览器测试是 [stage/package.json](stage/package.json) 里的 `test:*` 脚本。每个 PR 都会在 GitHub Actions 上跑这些测试。
AI 聊天和记忆见 [docs/ai-conversations.md](docs/ai-conversations.md)，实时通话见 [docs/realtime-voice.md](docs/realtime-voice.md)，
内置 AIRI 见 [docs/airi.md](docs/airi.md)，Neuro SDK 桥接见 [neuro/README.md](neuro/README.md)，本机控制接口见 [docs/stage-api.md](docs/stage-api.md)，
好友联播见 [collab/README.md](collab/README.md)。欢迎贡献：[CONTRIBUTING.md](CONTRIBUTING.md)。
安全问题：[SECURITY.md](SECURITY.md)。

## 许可

代码采用 [Apache License 2.0](LICENSE)。内置的 [AIRI 核心](vendor/airi-core/LICENSE)和它的[依赖](vendor/airi-core/DEPENDENCY-NOTICES.txt)有各自的许可。
精选角色有[自己的许可](stage/public/characters/LICENSE.md)。
你的版本可以继续用 LivLiv 的名字和标志，只要不自称官方版本，见 [TRADEMARKS.md](TRADEMARKS.md)。

# 本机模型：不用 key，不上云

[English](local-models.md) · **中文** · [日本語](local-models.ja.md)

桌面版（macOS、Windows）里，角色可以用你电脑上的模型想台词、说话。台词用本机模型，声音也用本机的，对话内容就完全不出
你的电脑，也不花钱。

## 台词

### Ollama

1. 装好 [Ollama](https://ollama.com)，下载一个模型：`ollama pull qwen3`
2. 在 Stage 里打开「设置 → 连接 → 文字模型」，选「Ollama」，挑好模型，点「保存」。

### LM Studio

1. 在 [LM Studio](https://lmstudio.ai) 里下载一个模型，打开它的本地服务器（「Developer」页）。
2. 在 Stage 里打开「设置 → 连接 → 文字模型」，选「其他」，填上 `http://localhost:1234/v1` 和 LM Studio 里显示的
   模型名。密钥留空，点「保存」。

电脑上其他 OpenAI 兼容的服务（比如 llama.cpp 的 server、vLLM）也一样选「其他」：填它以 `/v1` 结尾的地址和模型名。

## 声音

### Voicebox

[Voicebox](https://voicebox.sh) 是在你电脑上运行的免费配音工具。装好并打开它：Stage 启动时、或者打开声音设置时会
自动找到它，角色就用它的音色说话（预设音色，或者你在 Voicebox 里克隆的声音）。Voicebox 也能听懂你对着麦克风说的话，
按住说话也不需要别的服务。每个角色用哪个音色，在角色卡的「人设和声音」里选。

### Kokoro

在电脑上运行 [Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI)（端口 8880），然后在
「设置 → 连接 → 声音与语音识别」里选「Kokoro」。

### 系统朗读

每台电脑都能用自带的声音念台词，免费，不用设置：在角色卡里选「系统朗读」。声音朴素一些，嘴型按节奏动，不跟着声音。

## 在浏览器里

[livliv.ai/stage](https://livliv.ai/stage) 不提供本机模型：网页没法像桌面版那样连到你电脑上的服务。如果你
[自己运行网页版](../README.zh-CN.md#开发)，让 Ollama 允许这个页面调用它就能用：启动时把 `OLLAMA_ORIGINS` 设成页面的
地址。Voicebox 只能在桌面版里用。

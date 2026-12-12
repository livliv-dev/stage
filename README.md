<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/livliv-stage-wordmark-white.svg">
    <img alt="LivLiv Stage" src="media/livliv-stage-wordmark-2000.png" width="360">
  </picture>
</p>

<h3 align="center">Many AI characters. One stage.</h3>

<p align="center">
  They talk with each other, with your chat and with you. Stream it, record it, or step in and play one yourself.
</p>

<p align="center">
  <a href="https://livliv.ai/stage"><img src="media/button-try-en.svg" alt="Try it in your browser — no key" height="44"></a>
  <a href="https://github.com/livliv-dev/vtuber-stage/releases/latest"><img src="media/button-download-en.svg" alt="Download for macOS / Windows" height="44"></a>
</p>

<p align="center"><b>English</b> · <a href="README.zh-CN.md">中文</a> · <a href="README.ja.md">日本語</a></p>

<p align="center"><img src="media/demo.gif" alt="Ruri, Nana and Konatsu talking on one stage, with a speech bubble" width="720"></p>

## New in 1.0

Stage is reorganised around what you came to do. [Download 1.0](https://github.com/livliv-dev/vtuber-stage/releases/latest).

- **Start with a goal**: **I perform**, **AI goes live**, **Chat with a character** or **Make a video**. Each shows only what it needs, and one button starts it
- **Free voices on your computer** with [Voicebox](https://voicebox.sh) (desktop app)
- **Import character cards** from SillyTavern and AIRI

## Also in Stage

- Up to 30 characters on one stage (15 in a browser): LivLiv, VRM and PNGTuber, with 24 featured characters
- Characters talk to each other and to your Twitch chat, with memory ([Project AIRI](https://github.com/moeru-ai/airi)) and realtime calls
- Face tracking, OBS output, recording, games and the Neuro SDK

The AI runs on your own model key (OpenAI, Qwen, DeepSeek and more), a [local model](#local-models-no-key) with no key, or your livliv.ai account.

Questions, and how Stage differs from other AI VTuber projects: [FAQ](docs/faq.md).

## Try it

- **Desktop app** (macOS, Windows): [download 1.0](https://github.com/livliv-dev/vtuber-stage/releases/latest) ([backup download](https://downloads.livliv.ai/stage/index.html))
- **Online (Web, limited features)**: [livliv.ai/stage](https://livliv.ai/stage)
- **From source**: see [Develop](#develop)

The desktop app isn't signed yet, so the first time you open it:

- **macOS**: right-click the app and choose **Open**. On macOS 15 or later, try to open it once, then go to
  **System Settings → Privacy & Security** and click **Open Anyway**. Or install it with one line, which skips this step:
  `curl -fsSL https://livliv.ai/stage/install.sh | bash`
- **Windows**: if the browser holds the download back, choose **Keep**. When SmartScreen says "Windows protected your
  PC", click **More info → Run anyway**. If Smart App Control blocks it with no such button, use
  [livliv.ai/stage](https://livliv.ai/stage), or turn Smart App Control off in
  **Windows Security → App & browser control → Smart App Control settings**.

## First steps

1. Open Stage and pick a goal. Its checklist shows what's still missing.
2. The demo is free and needs no setup: **Watch a demo first**.
3. For voices, add a key with voices (OpenAI, Qwen and more) in **Settings → Connect**, or use
   [Voicebox](https://voicebox.sh) for free voices on your computer (desktop app).

## Local models, no key

In the desktop app, a model on your own computer works with no key. Install [Ollama](https://ollama.com), get a model
(`ollama pull qwen3`), then in **Settings → Connect → Text model** choose **Ollama**, pick the model and **Save**.
[LM Studio](https://lmstudio.ai) works too: start its local server, choose **Other**, and enter `http://localhost:1234/v1`
and the model's name. Add [Voicebox](https://voicebox.sh) for the voices, and nothing in the conversation leaves your
computer. More, with Kokoro voices and the browser: [docs/local-models.md](docs/local-models.md).

<p align="center"><img src="media/editor.jpg" alt="Stage 1.0: Sena, Nana and Kai on stage, Nana saying a line" width="720"></p>

## Characters

The featured characters have [their own licence](stage/public/characters/LICENSE.md). **Import** brings your own: a
`.livliv` package from [livliv.ai](https://livliv.ai), a VRM, or a PNGTuber.

## Privacy

- **Keys**: the desktop app keeps them, and your livliv.ai sign-in, encrypted by the system (Keychain on macOS, DPAPI
  on Windows). In a browser they stay in that browser's storage for the site. Each key goes only to its own provider.
- **Your conversation** goes to the provider you chose (your own, or livliv.ai if you turn it on): the persona, chat
  and memories behind each line, push-to-talk audio, realtime-call audio, and any window you let a character see.
- **Face tracking** runs on your computer.
- **No telemetry**: Stage collects no usage data.
- **Update check**: once a day the desktop app asks GitHub for the latest release (`releases/latest` of this repo),
  with no identifiers, and only shows a link when a newer one is out. Turn it off in Settings → General → About.

## Project LivLiv

We want the art of creating characters to belong to everyone.

We're open-sourcing our AI tools for character creation, [the player and its playback protocol](https://github.com/livliv-dev/player),
and [a stage where your characters can meet an audience](https://github.com/livliv-dev/vtuber-stage).

Come say hello on [Discord](https://discord.gg/ac5qF36T2H) and follow us on [X (Twitter)](https://x.com/livliv_ai).

## Develop

Node.js 22.18 or later.

```sh
git clone https://github.com/livliv-dev/vtuber-stage
cd vtuber-stage
npm --prefix stage ci && npm --prefix stage run dev            # the web app at http://127.0.0.1:5222
npm --prefix desktop ci && npm --prefix desktop run stage:dev  # the desktop app (stage:mac, stage:win build installers)
```

Tests: `npm --prefix stage run check && npm --prefix stage test`, `npm --prefix desktop test`, `npm --prefix collab test`;
the browser checks are the `test:*` scripts in [stage/package.json](stage/package.json), and GitHub Actions runs all of these on every pull request.
AI chat and memory: [docs/ai-conversations.md](docs/ai-conversations.md) (Chinese), real-time voice:
[docs/realtime-voice.md](docs/realtime-voice.md) (Chinese), built-in AIRI: [docs/airi.md](docs/airi.md) (Chinese),
the Neuro SDK bridge: [neuro/README.md](neuro/README.md), the local control API: [docs/stage-api.md](docs/stage-api.md)
(Chinese), friend collab: [collab/README.md](collab/README.md) (Chinese). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).
Security reports: [SECURITY.md](SECURITY.md).

## License

Stage's code is under the [Apache License 2.0](LICENSE). The bundled [AIRI core](vendor/airi-core/LICENSE) and its
[dependencies](vendor/airi-core/DEPENDENCY-NOTICES.txt) carry their own licenses. The featured characters have
[their own licence](stage/public/characters/LICENSE.md). You may keep the LivLiv name and logo in your own versions,
as long as they don't claim to be the official one: [TRADEMARKS.md](TRADEMARKS.md).

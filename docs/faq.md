# Stage FAQ

**English** · [中文](faq.zh-CN.md) · [日本語](faq.ja.md)

## What is Stage?

Many AI characters, one stage. Put up to 30 characters on a stage (15 in a browser) and they talk with each other,
with your stream's chat and with you. Stream it through OBS, record it as a 16:9 or 9:16 video, or step in and play a
character yourself with face tracking.

## Is it free?

The app is free and open source (Apache-2.0). The AI runs on one of these:

- a model on your own computer: no key, no cost ([local models](local-models.md));
- your own key (OpenAI, Qwen, DeepSeek and more): you pay that provider;
- your livliv.ai account, with points.

In a browser, [livliv.ai/stage](https://livliv.ai/stage) has a demo you can watch with nothing set up.

## Do I need a key?

No. Watch the demo, or use a local model in the desktop app: [Ollama or LM Studio](local-models.md) for the words,
[Voicebox or Kokoro](local-models.md#voices) for the voices.

## Which models and voices work?

Words: Qwen (Alibaba Cloud Bailian), OpenAI, DeepSeek, Kimi, Zhipu, SiliconFlow, OpenRouter, Ollama, or any
OpenAI-compatible API (LM Studio, vLLM and so on).
Voices: Qwen, OpenAI, SiliconFlow, Aniwaffle, Voicebox and Kokoro on your computer, the system's own voice (free), or
livliv.ai.

## Can I bring my own character?

Yes: a VRM, a PNGTuber (two or more images), or a `.livliv` package from [livliv.ai](https://livliv.ai). Character
cards from SillyTavern and AIRI bring the personality.

## Can I use the featured characters in my streams and videos?

Yes, for your own streams and videos, including the platform's income, ad revenue, tips and sponsorships. Credit
"Characters: LivLiv (livliv.ai)". A company or organisation needs to ask us first. The details are in
[the characters' licence](../stage/public/characters/LICENSE.md).

## Does anything leave my computer?

Only what goes to the providers you chose. With a local model and local voices, nothing in the conversation leaves
your computer. Stage collects no usage data. See [Privacy](../README.md#privacy).

## Why does my computer warn me when I open it?

The 1.0 app isn't signed yet. [Try it](../README.md#try-it) shows how to open it on macOS and Windows, one time.

## How is Stage different from other AI VTuber projects?

Stage is made for several characters on one stage. Here is what we found in each project's own README, docs, release
notes and licence on **2026-12-12**. "Not in its docs" means we didn't find it written there, not that it can't be
done. Something wrong or out of date? [Open an issue](https://github.com/livliv-dev/vtuber-stage/issues) and we'll fix
it.

| | LivLiv Stage | [AIRI](https://github.com/moeru-ai/airi) | [Open-LLM-VTuber](https://github.com/Open-LLM-VTuber/Open-LLM-VTuber) | [AITuberKit](https://github.com/tegnike/aituber-kit) |
|---|---|---|---|---|
| Several AI characters talking with each other | Yes, up to 30 on one stage (15 in a browser) | Not in its docs (you switch between characters) | Yes, group chat | Not in its docs |
| Try it in a browser without your own key | Yes, [livliv.ai/stage](https://livliv.ai/stage) | Yes, signed in, with AIRI's credits | No hosted version (you host the web version) | A demo site, per its v2.78.0 release notes |
| Ollama / LM Studio | Both | Both | Both | Both |
| Live chat it reads | Twitch | Not in its docs (Discord, Telegram and others) | Bilibili (experimental) | YouTube |
| Records video in the app | Yes, 16:9 or 9:16 | Not in its docs | Not in its docs | Not in its docs |
| Desktop app | macOS, Windows | Windows, macOS, Linux (and Android, iOS) | Windows, macOS | None packaged (a web app you run) |
| Code licence | Apache-2.0 | MIT | Server MIT; web and desktop clients under their own licence | Its own licence; commercial use needs a paid licence |

Stage works with some of them too: [AIRI](airi.md)'s core is built in for memory, and AITuberKit can show LivLiv
characters through [LivLiv Player](https://github.com/livliv-dev/player).

## Who makes Stage?

[LivLiv](https://livliv.ai), the team behind [LivLiv Player](https://github.com/livliv-dev/player). Say hello on
[Discord](https://discord.gg/ac5qF36T2H) or [X](https://x.com/livliv_ai).

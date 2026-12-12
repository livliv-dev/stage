# Local models: no key, no cloud

**English** · [中文](local-models.zh-CN.md) · [日本語](local-models.ja.md)

In the desktop app (macOS, Windows), the characters can think and speak with models on your own computer. With a
local model for the words and a local voice, nothing in the conversation leaves your computer, and nothing costs
money.

## Words

### Ollama

1. Install [Ollama](https://ollama.com) and get a model: `ollama pull qwen3`
2. In Stage, open **Settings → Connect → Text model**, choose **Ollama**, pick the model and **Save**.

### LM Studio

1. In [LM Studio](https://lmstudio.ai), download a model and start its local server (the **Developer** tab).
2. In Stage, open **Settings → Connect → Text model**, choose **Other** and enter `http://localhost:1234/v1` and the
   model's name, as LM Studio shows it. Leave the key empty and **Save**.

**Other** works the same way for any OpenAI-compatible server on your computer, such as llama.cpp's server or vLLM:
its address, ending in `/v1`, and the model's name.

## Voices

### Voicebox

[Voicebox](https://voicebox.sh) is a free voice studio that runs on your computer. Install it and open it: Stage finds
it when it starts, or when you open the voice settings, and the characters speak in its voices (a preset, or a voice
you cloned in Voicebox). Voicebox also hears what you say into the microphone, so push-to-talk needs no service either.
Each character's voice is in its card, under **Persona and voice**.

### Kokoro

Run [Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI) on your computer (it listens on port 8880), then in
**Settings → Connect → Voices and speech recognition** choose **Kokoro**.

### The system's voice

Every computer can read lines aloud with its own voice, for free and with no setup: choose **System speech** in a
character's card. It sounds plainer, and the mouth follows a rhythm rather than the sound.

## In a browser

[livliv.ai/stage](https://livliv.ai/stage) doesn't offer local models: a web page can't reach the servers on your
computer the way the desktop app can. If you [run the web version yourself](../README.md#develop), Ollama works once it
lets the page call it: start it with `OLLAMA_ORIGINS` set to the page's address. Voicebox works in the desktop app
only.

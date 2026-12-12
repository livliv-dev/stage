# Stage よくある質問

[English](faq.md) · [中文](faq.zh-CN.md) · **日本語**

## Stage とは？

たくさんの AI キャラクター、ひとつのステージ。ひとつのステージに最大 30 体（ブラウザでは 15 体）のキャラクターを並べると、
キャラクター同士で、配信のコメントと、そしてあなたと会話します。OBS で配信したり、16:9 や 9:16 の動画に録画したり、
フェイストラッキングで自分がキャラクターを演じることもできます。

## 無料ですか？

アプリは無料のオープンソース（Apache-2.0）です。AI は次のどれかで動きます。

- 自分のパソコンで動くモデル：キー不要、費用なし（[ローカルモデル](local-models.ja.md)）
- 自分のキー（OpenAI、Qwen、DeepSeek など）：費用はそのサービスに支払います
- livliv.ai のアカウント（ポイント制）

ブラウザで [livliv.ai/stage](https://livliv.ai/stage) を開けば、何も設定せずにデモを見られます。

## キーは必要ですか？

いりません。デモを見るか、デスクトップ版でローカルモデルを使えます。セリフは [Ollama か LM Studio](local-models.ja.md)、
声は [Voicebox か Kokoro](local-models.ja.md#声) で。

## どのモデルと声が使えますか？

セリフ：Qwen（Alibaba Cloud Bailian）、OpenAI、DeepSeek、Kimi、Zhipu、SiliconFlow、OpenRouter、Ollama、または
OpenAI 互換の API（LM Studio、vLLM など）。
声：Qwen、OpenAI、SiliconFlow、Aniwaffle、パソコン上の Voicebox と Kokoro、OS の読み上げ（無料）、または livliv.ai。

## 自分のキャラクターを使えますか？

使えます。VRM、PNGTuber（画像 2 枚以上）、または [livliv.ai](https://livliv.ai) の `.livliv` パッケージ。人格は
SillyTavern と AIRI のキャラクターカードから読み込めます。

## 厳選キャラクターを自分の配信や動画に使えますか？

使えます。個人の配信・動画なら、プラットフォームの収益、広告収入、投げ銭、案件も含めて OK です。「キャラクター：LivLiv
（livliv.ai）」とクレジットしてください。企業・団体での利用は事前にメールでご相談ください。詳しくは
[キャラクターのライセンス](../stage/public/characters/LICENSE.md)へ。

## パソコンの外に何か送られますか？

送られるのは、自分で選んだサービスへの内容だけです。ローカルモデルとローカルの声を使えば、会話はパソコンの外に出ません。
Stage は利用データを集めません。[プライバシー](../README.ja.md#プライバシー)もどうぞ。

## 開くときに警告が出るのはなぜ？

1.0 のアプリはまだ署名していません。macOS と Windows での初回の開き方は[試してみる](../README.ja.md#試してみる)に
あります。

## ほかの AI VTuber プロジェクトとの違いは？

Stage は「複数のキャラクターが同じステージに立つ」ために作っています。下の表は各プロジェクト自身の README、ドキュメント、
リリースノート、ライセンスから **2026-12-12** にまとめたものです。「記載なし」はドキュメントに見つからなかったという意味で、
できないという意味ではありません。誤りや古い情報があれば [issue](https://github.com/livliv-dev/vtuber-stage/issues) で
お知らせください。

| | LivLiv Stage | [AIRI](https://github.com/moeru-ai/airi) | [Open-LLM-VTuber](https://github.com/Open-LLM-VTuber/Open-LLM-VTuber) | [AITuberKit](https://github.com/tegnike/aituber-kit) |
|---|---|---|---|---|
| 複数の AI キャラクター同士の会話 | できる。1 ステージ最大 30 体（ブラウザでは 15 体） | 記載なし（キャラクターを切り替える方式） | できる（グループチャット） | 記載なし |
| 自分のキーなしでブラウザで試す | できる。[livliv.ai/stage](https://livliv.ai/stage) | できる。ログインして AIRI のクレジットで | 公式のオンライン版なし（Web 版はセルフホスト） | デモサイトあり（v2.78.0 のリリースノートより） |
| Ollama / LM Studio | 両方 | 両方 | 両方 | 両方 |
| 読み込む配信コメント | Twitch | 記載なし（Discord、Telegram などに対応） | bilibili（実験的） | YouTube |
| アプリ内で動画を録画 | できる。16:9 か 9:16 | 記載なし | 記載なし | 記載なし |
| デスクトップアプリ | macOS、Windows | Windows、macOS、Linux（Android、iOS も） | Windows、macOS | パッケージなし（自分で動かす Web アプリ） |
| コードのライセンス | Apache-2.0 | MIT | サーバーは MIT、Web・デスクトップのクライアントは独自ライセンス | 独自ライセンス。商用は有償ライセンスが必要 |

いくつかとは一緒にも使えます。Stage には記憶のために [AIRI](airi.md) のコアが入っていて、AITuberKit は
[LivLiv Player](https://github.com/livliv-dev/player) で LivLiv のキャラクターを表示できます。

## 誰が作っていますか？

[LivLiv](https://livliv.ai)、[LivLiv Player](https://github.com/livliv-dev/player) を作っているチームです。
[Discord](https://discord.gg/ac5qF36T2H) や [X](https://x.com/livliv_ai) で気軽に声をかけてください。

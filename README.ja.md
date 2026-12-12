<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="media/livliv-stage-wordmark-white.svg">
    <img alt="LivLiv Stage" src="media/livliv-stage-wordmark-2000.png" width="360">
  </picture>
</p>

<h3 align="center">たくさんの AI キャラクター、ひとつのステージ。</h3>

<p align="center">
  キャラクター同士で、配信のコメントと、そしてあなたと会話します。配信も録画もでき、自分で演じることもできます。
</p>

<p align="center">
  <a href="https://livliv.ai/stage"><img src="media/button-try-ja.svg" alt="ブラウザですぐ試す（キー不要）" height="44"></a>
  <a href="https://github.com/livliv-dev/vtuber-stage/releases/latest"><img src="media/button-download-ja.svg" alt="デスクトップ版をダウンロード" height="44"></a>
</p>

<p align="center"><a href="README.md">English</a> · <a href="README.zh-CN.md">中文</a> · <b>日本語</b></p>

<p align="center"><img src="media/demo.gif" alt="Ruri、Nana、Konatsu がひとつのステージで会話する様子（吹き出し付き）" width="720"></p>

## 1.0 の新機能

Stage を「何をしたいか」から組み立て直しました。[1.0 をダウンロード](https://github.com/livliv-dev/vtuber-stage/releases/latest)。

- **やりたいことから始める**：**自分で演じる**、**AI が配信**、**キャラと話す**、**動画を作る**。必要な準備だけが表示され、ボタンひとつで開始
- **このコンピューター上の無料の声**：[Voicebox](https://voicebox.sh) に対応（デスクトップ版）
- **キャラクターカードの読み込み**：SillyTavern と AIRI に対応

## そのほかの機能

- ひとつのステージに最大 30 体（ブラウザでは 15 体）：LivLiv、VRM、PNGTuber。厳選キャラクター 24 体付き
- キャラクター同士の掛け合い、Twitch コメントへの返事、記憶（[Project AIRI](https://github.com/moeru-ai/airi)）とリアルタイム通話
- フェイストラッキング、OBS 出力、録画、ゲーム接続、Neuro SDK

AI は自分のモデルの API キー（OpenAI、Qwen、DeepSeek など）、キー不要の[ローカルモデル](#キー不要のローカルモデル)、または livliv.ai アカウントで動きます。

よくある質問と、ほかの AI VTuber プロジェクトとの違い：[よくある質問](docs/faq.ja.md)。

## 試してみる

- **デスクトップ版**（macOS、Windows）：[1.0 をダウンロード](https://github.com/livliv-dev/vtuber-stage/releases/latest)（[予備のダウンロード](https://downloads.livliv.ai/stage/index.html)）
- **オンライン（Web版・機能制限あり）**：[livliv.ai/stage](https://livliv.ai/stage)
- **ソースから**：[開発](#開発)を参照

デスクトップ版はまだ署名していないので、初めて開くときは次のとおりです。

- **macOS**：アプリを右クリックして「開く」を選びます。macOS 15 以降は、
  一度開こうとしてから「システム設定 → プライバシーとセキュリティ」で「このまま開く」をクリックします。
  1 行でインストールすれば、この手順はいりません：
  `curl -fsSL https://livliv.ai/stage/install.sh | bash`
- **Windows**：ブラウザがダウンロードを止めたら「保存」を選びます。SmartScreen の「Windows によって PC が保護されました」が出たら、
  「詳細情報 → 実行」をクリックします。スマート アプリ コントロールにブロックされてこのボタンがない場合は、
  [livliv.ai/stage](https://livliv.ai/stage) を使うか、「Windows セキュリティ → アプリとブラウザー コントロール →
  スマート アプリ コントロールの設定」でオフにしてください。

## はじめの 3 ステップ

1. Stage を開いて、やりたいことを選びます。準備リストに、足りないものが表示されます。
2. デモは無料で、設定もいりません：「まずデモを見る」。
3. 声を出すには、「設定 → 接続」で声のあるサービスのキー（OpenAI、Qwen など）を入れるか、
   [Voicebox](https://voicebox.sh) でこのコンピューター上の無料の声を使います（デスクトップ版）。

## キー不要のローカルモデル

デスクトップ版は、自分のコンピューター上のモデルでも動きます。API キーはいりません。
[Ollama](https://ollama.com) を入れてモデルを取得し（`ollama pull qwen3`）、「設定 → 接続 → テキストモデル」で「Ollama」を選び、モデルを選んで「保存」します。
[LM Studio](https://lmstudio.ai) も使えます：ローカルサーバーを起動し、「その他」を選んで、APIエンドポイント
`http://localhost:1234/v1` とモデル名を入力します。声も [Voicebox](https://voicebox.sh) にすれば、会話はこのコンピューターの外に出ません。
Kokoro の声やブラウザでの使い方は [docs/local-models.ja.md](docs/local-models.ja.md) へ。

<p align="center"><img src="media/editor.jpg" alt="Stage 1.0：Sena、Nana、Kai が同じステージに。Nana が話しているところ" width="720"></p>

## キャラクター

厳選キャラクターには[専用のライセンス](stage/public/characters/LICENSE.md)があります。自分のキャラクターは「インポート」から：
[livliv.ai](https://livliv.ai) のモデルパッケージ（`.livliv`）、VRM、PNGTuber。

## プライバシー

- **キー**：デスクトップ版は、キーと livliv.ai のログインをシステムの暗号化（macOS のキーチェーン、Windows の DPAPI）で保存します。
  ブラウザでは、そのサイト用のブラウザのストレージに保存されます。キーはそれぞれのサービスにだけ送られます。
- **会話の内容**は、選んだサービス（自分のサービス、またはオンにした livliv.ai）に送られます：各セリフのためのキャラクター設定・会話・記憶、
  押して話す音声、リアルタイム通話の音声、キャラクターに見せたウィンドウ。
- **フェイストラッキング**はこのコンピューターの中で処理します。
- **テレメトリーなし**：Stage は利用データを集めません。
- **アップデートの確認**：デスクトップ版は 1 日 1 回、GitHub にこのリポジトリの最新リリース（`releases/latest`）を問い合わせます。
  識別情報は送らず、新しい版があるときにリンクを表示するだけです。設定 → 一般 → 概要 でオフにできます。

## Project LivLiv

誰もが、思い描いたキャラクターをかたちにできるように。それが私たちの願いです。

AI を使ったキャラクター制作のツール群、[プレイヤーとその再生プロトコル](https://github.com/livliv-dev/player)、そして[キャラクターをお披露目できる舞台](https://github.com/livliv-dev/vtuber-stage)をオープンソース化しています。

ぜひ [Discord](https://discord.gg/ac5qF36T2H) に遊びに来てください。[X（Twitter）](https://x.com/livliv_ai) でも LivLiv をフォローしてもらえたらうれしいです。

## 開発

Node.js 22.18 以降が必要です。

```sh
git clone https://github.com/livliv-dev/vtuber-stage
cd vtuber-stage
npm --prefix stage ci && npm --prefix stage run dev            # Web 版、http://127.0.0.1:5222
npm --prefix desktop ci && npm --prefix desktop run stage:dev  # デスクトップ版（stage:mac と stage:win でインストーラーを作成）
```

テスト：`npm --prefix stage run check && npm --prefix stage test`、`npm --prefix desktop test`、`npm --prefix collab test`。
ブラウザのテストは [stage/package.json](stage/package.json) の `test:*` スクリプトです。プルリクエストごとに GitHub Actions がこれらを実行します。
AI チャットと記憶は [docs/ai-conversations.md](docs/ai-conversations.md)（中国語）、リアルタイム通話は [docs/realtime-voice.md](docs/realtime-voice.md)（中国語）、
内蔵の AIRI は [docs/airi.md](docs/airi.md)（中国語）、Neuro SDK ブリッジは [neuro/README.md](neuro/README.md)、
ローカル制御 API は [docs/stage-api.md](docs/stage-api.md)（中国語）、フレンドコラボは [collab/README.md](collab/README.md)（中国語）にあります。
コントリビュートは [CONTRIBUTING.md](CONTRIBUTING.md)、
セキュリティの報告は [SECURITY.md](SECURITY.md) へ。

## ライセンス

コードは [Apache License 2.0](LICENSE) で公開しています。同梱の [AIRI コア](vendor/airi-core/LICENSE)と[その依存パッケージ](vendor/airi-core/DEPENDENCY-NOTICES.txt)には、
それぞれのライセンスがあります。厳選キャラクターには[独自のライセンス](stage/public/characters/LICENSE.md)があります。
LivLiv の名前とロゴは、公式版を名乗らない限り、あなたのバージョンでもそのまま使えます：[TRADEMARKS.md](TRADEMARKS.md)。

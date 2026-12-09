# プライバシー（infoman-suit lite / lite スマホ版 / lab）

infoman-suit にはサーバーがありません。開発者が利用者のデータを受け取ることはありません。

## 保存するもの（利用者のブラウザの中だけ）

| | lite | lab |
|---|---|---|
| API キー（AI ごとに別々） | 拡張機能の保存領域（`chrome.storage.local`） | 初期設定はタブを閉じると消える（`sessionStorage`）。「このブラウザに保存する」をオンにした場合だけ `localStorage` |
| 分析した記事 | URL・タイトル・判定した分野などの履歴（最大200件） | — |
| 問いと記録 | — | 問い、集めた資料、道筋、決定の記録（`localStorage`） |

どちらも、設定画面からいつでも消せます（lite は「履歴を消す」、lab は「このブラウザの lab のデータをすべて消す」）。拡張機能を削除すると lite のデータも消えます。

## 送るもの（利用者がボタンを押したときだけ、選んだ AI の API へ）

- **lite:** 分析を押したページの URL・タイトル・サイト名・公開日・選択中の文字・本文の抜粋（最大8000字）。案内を押したときは、記事のテーマと主張の要約。
- **lab:** 問い（β）と、集めた資料の情報。

送り先は、設定で選んだ AI の API だけです（Claude: `api.anthropic.com`、ChatGPT: `api.openai.com`、Gemini: `generativelanguage.googleapis.com`）。各社でのデータの扱いは、[Anthropic](https://www.anthropic.com/legal/privacy)・[OpenAI](https://openai.com/policies/privacy-policy)・[Google](https://policies.google.com/privacy) のプライバシーポリシーと API の利用規約に従います（Gemini の無料枠は、入力が製品改善に使われることがあります）。

「ページを開くたびに自動で分析する」（lite の設定、初期値はオフ）をオンにした場合は、開いた http/https のページごとに上記が送られます。

## lite スマホ版（Web 版）

- 保存するもの: API キー（初期設定は「このブラウザに保存する」がオン。オフにするとタブを閉じると消える）、設定、分析した記事の履歴。すべて `localStorage` で、このブラウザの中だけです。設定の「このブラウザの lite のデータをすべて消す」で消せます。
- 送るもの: 分析を押したとき（または共有メニューから開いたとき）に、記事の URL を選んだ AI の API に送ります。AI（Anthropic のサーバー）がそのページを取得して読みます。本文を貼った場合は、貼った本文（最大8000字）を送ります。
- 共有メニューのショートカットは、記事の URL を lite のページのアドレス（`?q=`）に付けて開くだけです。ページを開くとすぐにアドレスから消します。

## 拡張機能の権限（lite）

| 権限 | 使い道 |
|---|---|
| `sidePanel` | サイドパネルを表示する |
| `storage` | 設定と履歴を保存する |
| `tabs` | いま開いているタブの URL とタイトルを表示する |
| `scripting`, `activeTab` | 分析を押したとき、そのページの本文を読む |
| `https://api.anthropic.com/*`, `https://api.openai.com/*`, `https://generativelanguage.googleapis.com/*` | 選んだ AI の API を呼ぶ |
| 任意: 各サイト | 初めてのサイトで分析するとき、そのサイトだけ許可を求める |

広告、アクセス解析、外部のトラッキングは使っていません。

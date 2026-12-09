# 構成と設計

## 原則

1. **決めるのは人間。** AI は位置・資料・道筋を示すだけ。採用・除外・納得・結論の確定は、すべて人間のボタン操作でしか起きない。
2. **記録に残す。** lab では、人間の決定と AI の提案をすべて時刻つきで記録し、書き出せる。
3. **実在する資料だけ。** 資料と URL は Claude の Web 検索ツールの結果から取る。モデルが返した URL が実際の検索結果に無ければ「検索結果で確認できなかった URL」と表示する（`verifyUrls`）。
4. **サーバーを持たない。** ブラウザから利用者自身のキーで Claude API を直接呼ぶ（`anthropic-dangerous-direct-browser-access` ヘッダー）。データはブラウザの中にだけ残る。

## フォルダ

```
shared/claude.js      AI クライアント（Claude / ChatGPT / Gemini。元のファイル）
lite/                 Chrome 拡張（Manifest V3）。このフォルダがそのまま拡張機能になる
  manifest.json
  background.js       ツールバーのボタンでサイドパネルを開く
  sidepanel.html/css/js
  lib/claude.js       shared/claude.js のコピー
  lib/prompts.js      分析と案内のプロンプト
lite-web/             lite のスマホ版（Web 版）。GitHub Pages の /lite/ に置く
  index.html, styles.css, manifest.webmanifest（ホーム画面に追加用）
  js/app.js           画面と操作。?q= / ?url= / ?text= で開かれると、そのまま分析する
  js/fetchprompt.js   Web 取得ツールで記事を読ませるプロンプトと、共有された文から URL を取り出す処理
  js/prompts.js       lite/lib/prompts.js のコピー
  js/claude.js        shared/claude.js のコピー
lab/                  静的 Web アプリ。GitHub Pages のトップに置く
  index.html, styles.css
  js/app.js           画面と操作
  js/prompts.js       α・COA/COAA・再分岐のプロンプト
  js/map.js           α の4分野マップ（SVG）
  js/store.js         localStorage への保存
  js/export.js        Markdown / JSON の書き出し
  js/claude.js        shared/claude.js のコピー
  assets/sample.json  架空の資料によるサンプル
tests/                Playwright による通しテスト（API はモック）
scripts/sync-shared.mjs  shared/claude.js を両方にコピー（--check で差分検出）
```

## AI の切り替え（Claude / ChatGPT / Gemini）

`callClaude({ provider, ... })` が `provider`（`claude` | `openai` | `gemini`、省略は `claude`）で呼び先を切り替え、どの会社でも同じ形 `{ text, searchResults, fetchResults, usage }` を返します。アプリ側のコードは会社を意識しません。キーとモデル名は AI ごとに保存します。

| | Claude | ChatGPT（OpenAI） | Gemini |
| --- | --- | --- | --- |
| エンドポイント | `POST api.anthropic.com/v1/messages` | `POST api.openai.com/v1/responses` | `POST generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` |
| 認証 | `x-api-key` | `Authorization: Bearer` | `x-goog-api-key` |
| Web 検索 | `web_search_20250305` | `{"type":"web_search"}` | `{"google_search":{}}` |
| 記事の読み込み | `web_fetch_20250910`（beta ヘッダー） | `web_search` の open_page | `{"url_context":{}}` |
| 出典 | 検索結果・citations の URL | `url_citation` と検索の sources | `groundingChunks`（中継リンク＋サイト名） |

- Gemini の出典は中継リンクでサイト名しか分からないため、`verifyUrls` は URL 一致に加えて「ホスト名がサイト名と一致」でも確認済みとする（Claude / ChatGPT は URL 一致のみ）。
- ChatGPT / Gemini は思考トークンが出力上限に含まれるため、`maxTokens` に余裕（+6000 / +4000）を足している。
- ChatGPT は Chat Completions 専用のモデルには未対応（Responses API を使うため）。

## Claude API の使い方（Claude を選んだとき）

- エンドポイント: `POST https://api.anthropic.com/v1/messages`
- Web 検索: ツール `{"type": "web_search_20250305", "name": "web_search", "max_uses": N}`
  - lite の案内: 最大3回、lab の「集める」: 設定値（初期8回）、lab の「資料を足す」: 最大3回
- 長い検索で `stop_reason: "pause_turn"` が返ったら、返ってきた内容を assistant として付けて続きを頼む（最大4往復）
- 返答は最後の ```` ```json ```` ブロックを読む。壊れていたら、ツールなしで「JSONだけで出し直して」と1回だけ頼む
- Web 取得（スマホ版 lite）: ツール `{"type": "web_fetch_20250910", "name": "web_fetch", "max_uses": 1, "max_content_tokens": 20000}` と、ヘッダー `anthropic-beta: web-fetch-2025-09-10`。取得に失敗したら判定せず、本文の貼り付けを案内する
- モデルは設定で選べる（初期値: lite は `claude-haiku-5-5`、lab は `claude-sonnet-5-5`）。任意のモデル名も入れられる

## lab のデータ（1つの問い）

```js
{
  id, createdAt, updatedAt, sample?,
  beta:  { question, intent, prior },
  alpha: { nodes: [{ id: 'L1-01', field, title, publisher, url, date, summary, claim,
                     verified, excluded, userAdded }],
           relations: [{ a, b, type: 'similar'|'opposing'|'deepens', note }] },
  coas:  { COA:  { title, stance, why, steps: [{ claim, nodes: [id] }], conclusion, weakness },
           COAA: { 同じ形 } },
  logic: { base: 'COA'|'COAA', steps: [{ claim, nodes, source: 'COA'|'COAA'|'rebranch',
                                          status: 'pending'|'agreed'|'disputed', note }],
           conclusion, gaps },
  gamma: { text, decidedAt },
  opened: { [nodeId]: 回数 },      // 人間が開いた資料（閲覧の偏りの計算に使う）
  log:   [{ ts, actor: 'human'|'ai', text }]
}
```

- 資料の ID はアプリが振る（`L{分野}-{連番}`）。モデルには `n1, n2…` の仮の名前で返させ、関係もその名前で受けてから付け替える。
- COA / COAA と再分岐のステップが挙げる資料 ID は、実在するものだけを残す。
- 「集め直す」「道筋を出し直す」をすると、採用中の論理と結論は外れる（記録は残る）。

## 再分岐

「納得できない」を押したステップ i について、人間は2つから選ぶ。

- **ここから別の筋道を出す（AI）:** 納得済みのステップ 0..i-1 と、納得できなかったステップ、人間が書いた理由を渡し、i から先を組み直させる。
- **もう一方の道筋に切り替える:** i から先を、もう一方（COA なら COAA）のステップに差し替える。AI は呼ばない。

どちらも、人間の判断と AI の提案を別々の行として記録する。

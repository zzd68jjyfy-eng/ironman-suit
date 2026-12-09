# infoman-suit

*infoman-suit = Information + Man + Suit。情報空間を飛ぶための、人が着るスーツ。*

**情報空間を、自分の意思で飛ぶ。**

おすすめに流されるうちに、似た情報だけに囲まれていく（フィルターバブル、エコーチェンバー）。infoman-suit は、その流れの舵を人の手に取り戻すための道具です。AI は「いまどこにいるか」と「どこへ行けるか」を示すだけで、何を採るかは人間が決めます。

| | infoman-suit **lite** | infoman-suit **lab** |
|---|---|---|
| 使う場面 | 毎日のネットサーフィン | 深く考えるとき |
| 形 | Chrome 拡張（サイドパネル）と、スマホ用の Web 版 | ブラウザで動く Web アプリ |
| できること | 読んでいる記事が4分野のどこにあるか、最近の閲覧の偏り、反対の立場・一次資料・別の分野への案内 | 問い（β）→ 4分野の資料（α）→ 2つの道筋（COA / COAA）→ 人間が採用・再分岐 → 結論（γ）。すべての決定を記録 |

### 4つの分野

| | 分野 | 例 |
|---|---|---|
| L1 | 学術・一次資料 | 論文、統計、公的機関の一次データ |
| L2 | 市場・家計実態 | 業界・企業の情報、価格や家計の実態 |
| L3 | 国内規範・政策制度 | 法律、省庁・自治体の方針、審議会 |
| L4 | 世論・ナラティブ | SNS、ブログ、動画、論説、まとめ記事 |

分野は「何について書いているか」ではなく「その情報源自体がどの種類か」で決めます。

---

## lab を使う

**すぐ試す:** 公開されている lab（https://zzd68jjyfy-eng.github.io/ironman-suit/ ）を開き、「サンプルを開く」を押します。サンプルは架空の資料で、API キーなしで COA / COAA の採用・納得・切り替えを試せます。

**自分の問いで使う:**

1. 右上の ⚙ で使う AI（Claude / ChatGPT / Gemini）を選び、その API キーを入れる（[Claude Console](https://console.anthropic.com/) / [OpenAI Platform](https://platform.openai.com/api-keys) / [Google AI Studio](https://aistudio.google.com/apikey) で発行）
2. 「＋ 新しい問い」で β を立てる
3. 「情報空間を集める」— AI が Web 検索で4分野の実在する資料を集める（検索結果に無かった URL には印がつく）
4. 資料を開く・除外する・分野を付け替える・自分の資料を足す（ここは人間の仕事）
5. 「2つの道筋を出す」— COA（順当な道筋）と COAA（別の可能な道筋）が並ぶ
6. どちらかを **人間が** 採用。ステップごとに「納得」か「納得できない」
7. 納得できなければ、理由を書いて「ここから別の筋道を出す」か、もう一方の道筋に切り替える
8. すべてに納得したら、結論（γ）を自分の言葉で確定
9. 「書き出す」で Markdown（読む用）か JSON（読み込み直す用）に

![lab](docs/images/lab.png)

## lite を使う（スマホ・iPhone）

iPhone の Chrome や Safari は Chrome 拡張機能を読み込めないので、スマホには Web 版の lite があります。インストールは不要です。

1. https://zzd68jjyfy-eng.github.io/ironman-suit/lite/ を開き、⚙ に API キーを入れる
2. 記事の URL を貼って「この記事の位置を見る」。Claude が記事を読み込んで分野を判定します
3. 読み込めないページ（JavaScript で表示するサイト、ログイン・有料のページ）は、本文をコピーして「本文を貼って分析する」に貼る

**共有メニューから1タップで使う:** 「ショートカット」アプリで「infoman-suit で見る」を作ると、Chrome・Safari・X などの共有ボタンから記事を直接 lite に渡せます。作り方は lite の画面右上の **?** に載っています（URL エンコード → テキスト `https://zzd68jjyfy-eng.github.io/ironman-suit/lite/?q=` ＋ エンコードされたテキスト → URL を開く）。

Safari の共有ボタン →「ホーム画面に追加」で、アプリのように置けます。

## lite を使う（パソコンの Chrome）

![lite](docs/images/lite.png)

1. このリポジトリをダウンロード（緑の「Code」→「Download ZIP」）して展開するか、[Releases](../../releases) から `infoman-suit-lite-*.zip` を取って展開
2. Chrome で `chrome://extensions` を開き、右上の「デベロッパー モード」をオン
3. 「パッケージ化されていない拡張機能を読み込む」で `lite` フォルダを選ぶ
4. ツールバーの infoman-suit アイコンを押すとサイドパネルが開く。⚙ から API キーを設定
5. 記事のページで「この記事の位置を見る」。偏りが見えたら、「反対の立場」「公式見解・一次資料」「別の分野」で、自分で選んで飛ぶ

初めてのサイトで分析するとき、「このサイトのデータの読み取り」の許可を求められることがあります。許可したサイトの本文だけを、分析ボタンを押したときに読みます。

---

## API キーと費用、データの扱い

- lite も lab も、使う人が **自分の API キー**（Claude / ChatGPT（OpenAI）/ Gemini のどれか）を入れて使います。利用料はそのキーの持ち主に請求されます。Web 検索は検索1回ごとにも料金がかかります。
- Web 検索・記事の読み込みは各社の機能を使います（Claude: web_search / web_fetch、ChatGPT: Responses API の web_search、Gemini: Google 検索グラウンディング / URL コンテキスト）。API の組織設定やプラン（Gemini の無料枠など）で無効なことがあります。
- Gemini は検索結果の出典が「サイト名つきの中継リンク」で返るため、AI が示した URL の確認は「同じサイトの結果があるか」で行います（Claude / ChatGPT は URL そのもので確認）。
- キー・履歴・問いと記録は、使っている人のブラウザの中にだけ保存されます。サーバーはありません。ブラウザから直接、選んだ AI の API（`api.anthropic.com` / `api.openai.com` / `generativelanguage.googleapis.com`）に送るのは、ボタンを押したときの記事の抜粋・問い・資料の情報だけです。詳しくは [PRIVACY.md](PRIVACY.md)。
- lab のキーは、初期設定ではタブを閉じると消えます（設定で「このブラウザに保存する」をオンにすると残ります）。共用のパソコンでは保存しないでください。
- モデルは設定で変えられます（初期値は lite が各社の「速い・安い」モデル、lab が「標準」モデル。Claude なら Haiku 5.5 / Sonnet 5.5）。各社のモデル名は変わりやすいので、設定の「モデル名を直接指定」に好きなモデル名を入れられます。AI ごとにキーが別々に保存されます。
- ChatGPT / Gemini 対応は、実際の API には未接続のテスト（模擬の応答）で確認しています。つながらないときは、設定のモデル名・キー・Web 検索の有効化を確認してください。

## 自分で動かす・開発する

ビルドは不要です。どちらも素の HTML / CSS / JavaScript（ES modules）です。

```bash
git clone https://github.com/zzd68jjyfy-eng/ironman-suit.git
cd infoman-suit
python3 -m http.server 8777
# lab:  http://localhost:8777/lab/
# lite（スマホ版）: http://localhost:8777/lite-web/
# lite: chrome://extensions から lite フォルダを読み込む
```

API を呼ぶ部分は `shared/claude.js` が元で、`lite/lib/`・`lab/js/`・`lite-web/js/` にコピーしています（拡張機能はフォルダの外のファイルを読めず、Web 版はフォルダごとに公開するため）。lite の判定と案内のプロンプト（`lite/lib/prompts.js`）もスマホ版にコピーしています。直したら `node scripts/sync-shared.mjs` でコピーを更新してください。

テスト（API はモックに差し替えて、β から γ まで通します）:

```bash
pip install playwright && playwright install chromium
python3 -m http.server 8777 &
python3 tests/lab.e2e.py
python3 tests/lite.e2e.py
python3 tests/lite-web.e2e.py
python3 tests/providers.e2e.py
node tests/providers.test.mjs
```

構成と設計の考え方は [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)、公開の手順は [docs/PUBLISHING.md](docs/PUBLISHING.md) にあります。

## ライセンス

[MIT](LICENSE)


---

## English summary

**infoman-suit** helps people notice and steer out of filter bubbles. AI shows where you are and where you could go; a human decides what to adopt.

- **lite** — a Chrome side-panel extension, plus a phone web version (`/lite/` on GitHub Pages) that reads articles with Claude's web fetch tool and can be opened from the iOS share sheet via a Shortcut. Classifies the article you are reading into four fields (L1 academic & primary sources, L2 markets & household reality, L3 norms, policy & institutions, L4 public opinion & narratives), shows your recent reading bias, and finds opposite views, primary sources, or other fields via Claude's web search.
- **lab** — a static web app (GitHub Pages). β question → α four-field source map gathered by web search → two reasoned paths (COA / COAA) → a human adopts, agrees step by step, or re-branches → γ conclusion. Every decision is logged and exportable as Markdown or JSON.

Both run entirely in the browser with your own API key (Claude, ChatGPT/OpenAI or Gemini). No server, no tracking. MIT licensed.

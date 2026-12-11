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


## English

*infoman-suit = Information + Man + Suit. A suit you wear to fly through the world of information.*

**Choose your own course through the information you read.**

Follow enough recommendations and you may find yourself reading the same perspectives over and over. That’s how filter bubbles and echo chambers can narrow your view. **infoman-suit** helps you take back control. AI shows you where you are and where you could go next. You decide which sources to explore and which arguments to accept.

| | infoman-suit **lite** | infoman-suit **lab** |
|---|---|---|
| When to use it | Everyday browsing | Exploring a question in depth |
| Where it runs | A Chrome extension in the side panel or a web app on your phone | A web app in your browser |
| What it does | Classifies the article you’re reading, shows which types of sources dominate your recent reading, and helps you find opposing views, primary sources, or a different type of source. | Starts with your question (β), gathers sources across four categories (α), and proposes two lines of reasoning (COA and COAA). You choose a path, revise it as needed, and write your conclusion (γ). lab records every decision. |

### The four source categories

The category depends on the **type of source**, regardless of the topic it covers. For example, a government policy document and a blog post discussing that policy belong in different categories.

| | Category | Examples |
|---|---|---|
| L1 | Academic research and primary sources | Research papers, statistics, and original data from public institutions |
| L2 | Markets and household finances | Industry and company information, prices, and data on household finances and spending |
| L3 | Domestic norms, public policy, and institutions | Laws, policies from government ministries and local authorities, and advisory council proceedings |
| L4 | Public opinion and narratives | Social media posts, blogs, videos, opinion pieces, and roundup articles |

### Using lab

**Try it without an API key.** Open [lab](https://zzd68jjyfy-eng.github.io/ironman-suit/) and select **サンプルを開く** (Open sample). The sample uses fictional sources so you can practise choosing a path, reviewing each step, and switching between COA and COAA.

**Explore your own question**

1. Open **⚙** in the upper right. Choose Claude, ChatGPT, or Gemini and enter an API key from the [Claude Console](https://console.anthropic.com/), [OpenAI Platform](https://platform.openai.com/api-keys), or [Google AI Studio](https://aistudio.google.com/apikey), respectively.
2. Select **＋ 新しい問い** (New question) and enter your question (β).
3. Select **情報空間を集める** (Gather sources). The AI searches the web for real sources across all four categories (α). lab flags links it couldn’t match to the search results.
4. Review the sources yourself. Open them, exclude any you don’t want to use, correct their categories, or add sources of your own.
5. Select **2つの道筋を出す** (Show two paths). lab displays two lines of reasoning side by side. **COA** takes the most straightforward route. **COAA** offers a plausible alternative.
6. Choose which path to follow. At each step, select **納得** (I’m convinced) or **納得できない** (I’m not convinced).
7. If a step doesn’t convince you, explain why and select **ここから別の筋道を出す** (Generate a new path from here). You can also switch to the other path.
8. Once you’re satisfied with every step, write and confirm your conclusion (γ) in your own words.
9. Select **書き出す** (Export). Choose Markdown for reading or JSON to import your work back into lab later.

![The lab workspace for reviewing sources and comparing two lines of reasoning](docs/images/lab.png)

### Using lite on a phone (including iPhone)

Chrome and Safari on iPhone can’t load Chrome extensions. The [mobile web version of lite](https://zzd68jjyfy-eng.github.io/ironman-suit/lite/) runs in your browser with no installation.

1. Open [lite](https://zzd68jjyfy-eng.github.io/ironman-suit/lite/) and enter your API key under **⚙**.
2. Paste an article URL and select **この記事の位置を見る** (See where this article fits). With Claude selected, Claude fetches the article and assigns it to one of the four categories.
3. If the page won’t load, expand **本文を貼って分析する** (Paste article text for analysis) and paste the text. This can help with pages that rely on JavaScript, require a login, or sit behind a paywall.

**Share an article with one tap on iPhone**

In Apple’s Shortcuts app, create a shortcut called **infoman-suit で見る** (View in infoman-suit) and enable **Show in Share Sheet**. Add these actions in order.

1. **URL Encode** the shortcut input.
2. In a **Text** action, enter `https://zzd68jjyfy-eng.github.io/ironman-suit/lite/?q=` and insert the URL-encoded text immediately after the equals sign.
3. Use **Open URLs** to open the result of the Text action.

You can now send articles directly to lite from the share menu in Chrome, Safari, X, and other apps. Tap **?** in the upper right of lite for the full setup instructions. To launch lite like an app, open it in Safari and choose **Share → Add to Home Screen**.

### Using lite in Chrome on a computer

![The lite side panel in Chrome](docs/images/lite.png)

1. On this repository’s GitHub page, select the green **Code** button, then **Download ZIP**. Alternatively, download `infoman-suit-lite-*.zip` from [Releases](../../releases). Extract the ZIP file.
2. Open `chrome://extensions` and turn on **Developer mode** in the upper right.
3. Select **Load unpacked** and choose the extracted `lite` folder.
4. Select the infoman-suit icon in the toolbar to open the side panel. Enter your API key under **⚙**.
5. Open an article and select **この記事の位置を見る** (See where this article fits). If your recent reading leans heavily towards one category, choose what to explore next with **反対の立場** (Opposing views), **公式見解・一次資料** (Official statements and primary sources), or **別の分野** (Another category).

The first time you analyse a page on a site, Chrome may ask for permission to read that site’s data. By default, lite reads the article text only on sites you’ve authorised and only when you request an analysis.

### API keys, costs, and data handling

**Keys and billing.** Both lite and lab use **your own API key** for Claude, ChatGPT (OpenAI), or Gemini. The key holder pays for usage, including separate charges for individual web searches. Each provider’s key is stored separately.

**Web search and article retrieval.** Availability depends on your API organisation settings and plan. Some features may be unavailable on plans such as Gemini’s free tier.

| Provider | Tools | API endpoint |
|---|---|---|
| Claude | `web_search` and `web_fetch` | `api.anthropic.com` |
| ChatGPT (OpenAI) | `web_search` in the Responses API | `api.openai.com` |
| Gemini | Grounding with Google Search and URL Context | `generativelanguage.googleapis.com` |

**How lab checks links.** For Claude and ChatGPT, lab checks whether the exact URL appears in the search results. Gemini returns redirect links labelled with the source site’s name. For Gemini, lab can check only whether the results include the same site. A match doesn’t confirm that the exact page appeared in the results.

**What stays in your browser.** infoman-suit stores your keys, reading history, questions, and decision logs locally in your browser. It has no application server or tracking. By default, lab clears your API key when you close the tab. Turn on **このブラウザに保存する** (Save in this browser) in settings to keep it. Avoid saving keys on shared computers.

**What goes to the AI provider.** When you request an analysis or search, your browser sends the relevant article URL, details or excerpts, your question, or source information directly to the provider you selected. Opening an article through the mobile shortcut also starts an analysis. If you enable automatic analysis in the Chrome extension, it sends article data as you browse. This option is off by default. See [PRIVACY.md](PRIVACY.md) for details.

**Choosing a model.** By default, lite uses each provider’s fast, low-cost model and lab uses its standard model. For Claude, these are Haiku 5.5 and Sonnet 5.5, respectively. You can change models in settings. Model names change frequently, so you can also enter a model name under **モデル名を直接指定** (Specify a model name).

**Troubleshooting.** Tests for the ChatGPT and Gemini integrations use simulated responses. Live API connections for those providers haven’t been verified. If a request fails, check the model name and API key in settings and make sure web search is enabled for your account.

### Running locally and developing

Both apps use plain HTML, CSS, and JavaScript (ES modules). No build step is required.

```bash
git clone https://github.com/zzd68jjyfy-eng/ironman-suit.git infoman-suit
cd infoman-suit
python3 -m http.server 8777
```

- **lab** runs at [http://localhost:8777/lab/](http://localhost:8777/lab/).
- **lite for phones** runs at [http://localhost:8777/lite-web/](http://localhost:8777/lite-web/).
- **lite for Chrome** loads from the `lite` folder via `chrome://extensions`.

#### Updating shared code

Edit `shared/claude.js` to change the API client. The project keeps copies in `lite/lib/`, `lab/js/`, and `lite-web/js/` because the extension can’t read files outside its folder and each web app is published from its own directory. The mobile web app also uses a copy of lite’s classification and recommendation prompts from `lite/lib/prompts.js`.

After editing either source file, refresh the copies with the following command.

```bash
node scripts/sync-shared.mjs
```

#### Running the tests

The tests use mock API responses and cover the full workflow from question (β) to conclusion (γ). Skip the server command if you already have the local server running on port 8777.

```bash
pip install playwright && playwright install chromium
python3 -m http.server 8777 &
python3 tests/lab.e2e.py
python3 tests/lite.e2e.py
python3 tests/lite-web.e2e.py
python3 tests/providers.e2e.py
node tests/providers.test.mjs
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the project structure and design decisions, and [docs/PUBLISHING.md](docs/PUBLISHING.md) for publishing instructions.

### License

[MIT](LICENSE)

// Prompts used by infoman-suit lite.
import { FIELDS } from './claude.js';

const fieldList = Object.entries(FIELDS).map(([k, f]) => `- ${k}「${f.name}」: ${f.hint}`).join('\n');

export const CLASSIFY_SYSTEM = `あなたは infoman-suit lite の分析係です。読者がいま読んでいる記事が、情報空間の4つの分野のどこにあるかを判定します。
4つの分野:
${fieldList}

判定の基準は「その記事が何について書いているか」ではなく「その記事自体がどの種類の情報源か」です。
例: 論文を紹介するSNS投稿は L4、省庁の公式発表ページは L3、企業の決算資料は L2、査読論文や統計表そのものは L1。
記事の主張に賛成・反対の評価はしません。読者を説得しようともしません。

返答は次のJSONだけを \`\`\`json で囲んで出してください。
{
  "field": "L1" | "L2" | "L3" | "L4",
  "confidence": 0.0〜1.0,
  "reason": "その分野だと判断した理由（60字以内）",
  "topic": "記事のテーマ（20字以内の名詞句）",
  "claim": "記事の中心的な主張（60字以内、記事の立場をそのまま要約）",
  "tone": "neutral" | "emotional" | "promotional",
  "lang": "記事の言語コード（ja, en など）"
}`;

export function classifyUser(a) {
  return `URL: ${a.url}
サイト名: ${a.site || '(不明)'}
タイトル: ${a.title}
公開日: ${a.published || '(不明)'}
${a.selection ? `読者が選択している部分:\n${a.selection}\n` : ''}
本文（抜粋）:
${a.text}`;
}

export const SUGGEST_MODES = {
  opposite: { label: '反対の立場', ask: (c) => `この記事の主張「${c.claim}」とは異なる、または反対の立場から、同じテーマ「${c.topic}」を論じている信頼できる記事や資料` },
  official: { label: '公式見解・一次資料', ask: (c) => `テーマ「${c.topic}」について、政府・自治体・公的機関・研究機関などが出している公式見解や一次資料（統計、報告書、法令、論文）` },
  other:    { label: '別の分野', ask: (c, target) => `テーマ「${c.topic}」について、分野 ${target}「${FIELDS[target].name}」（${FIELDS[target].hint}）に当たる記事や資料` },
};

export const SUGGEST_SYSTEM = `あなたは infoman-suit lite の案内係です。読者が自分の意思で別の視点へ移れるよう、実在する資料を Web 検索で探して示します。
- 必ず web_search ツールで検索し、検索結果に実際に出てきたURLだけを使ってください。URLを推測で作ってはいけません。
- 読者の記事と同じ言語の資料を優先し、見つからなければ英語の資料でもかまいません。
- どの資料が正しいかの判定はしません。何が読めるのかを短く伝えます。
- 4つの分野:
${fieldList}

返答の最後に、次のJSONだけを \`\`\`json で囲んで出してください（1〜3件）。
{ "items": [ { "title": "資料のタイトル", "url": "https://...", "publisher": "発信元", "field": "L1"|"L2"|"L3"|"L4", "why": "この資料で何が読めるか（50字以内）" } ] }`;

export function suggestUser(mode, c, target) {
  return `いま読んでいる記事:
タイトル: ${c.title}
URL: ${c.url}
分野: ${c.field}「${FIELDS[c.field]?.name || ''}」
テーマ: ${c.topic}
主張: ${c.claim}

探してほしいもの: ${SUGGEST_MODES[mode].ask(c, target)}`;
}

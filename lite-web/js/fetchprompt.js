// Extra prompt for the lite web version: the article is read by the AI's web fetch / URL tool,
// because a web page on a phone cannot read another app's page.
import { CLASSIFY_SYSTEM } from './prompts.js';

export const FETCH_CLASSIFY_SYSTEM = `${CLASSIFY_SYSTEM.replace(/返答は次のJSONだけを[\s\S]*$/, '')}
まず、使えるWeb取得機能（URLを開く機能）で、指定されたURLのページ本文を1回だけ取得してください。
取得できなかった場合（エラー、ログインが必要、本文が空など）は、推測で判定せず、JSONの field を null にし、reason に取得できなかった理由を書いてください。

返答の最後に、次のJSONだけを \`\`\`json で囲んで出してください。
{
  "title": "ページのタイトル",
  "site": "サイト名・発信元",
  "field": "L1" | "L2" | "L3" | "L4" | null,
  "confidence": 0.0〜1.0,
  "reason": "その分野だと判断した理由（60字以内）",
  "topic": "記事のテーマ（20字以内の名詞句）",
  "claim": "記事の中心的な主張（60字以内、記事の立場をそのまま要約）",
  "tone": "neutral" | "emotional" | "promotional",
  "lang": "記事の言語コード（ja, en など）"
}`;

export function fetchClassifyUser(url, note) {
  return `次のURLの記事を web_fetch で取得し、分野を判定してください。
URL: ${url}${note ? `\n共有されたときに一緒に付いていた文: ${note.slice(0, 600)}` : ''}`;
}

/** Splits text shared from another app into a URL and the remaining text. */
export function parseShared(q) {
  const s = String(q || '').trim();
  const m = s.match(/https?:\/\/[^\s<>"'「」]+/);
  const url = m ? m[0].replace(/[)。、,.]+$/, '') : '';
  const rest = (m ? s.replace(m[0], ' ') : s).replace(/\s+/g, ' ').trim();
  return { url, text: rest };
}

// ironman-suit shared Claude API client.
// The canonical copy lives in shared/. scripts/sync-shared.mjs copies it into
// lite/lib/ and lab/js/ (a Chrome extension cannot import files outside its folder).
//
// Calls the Claude Messages API directly from the browser with the user's own key.
// The key never leaves the user's browser except in requests to api.anthropic.com.

export const API_URL = 'https://api.anthropic.com/v1/messages';
export const API_VERSION = '2023-06-01';
export const WEB_SEARCH_TOOL = 'web_search_20250305';
export const WEB_FETCH_TOOL = 'web_fetch_20250910';
export const WEB_FETCH_BETA = 'web-fetch-2025-09-10';

export const MODELS = [
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5（標準）' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5（速い・安い）' },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5（高精度）' },
];

/** The four fields of the information space (α). */
export const FIELDS = {
  L1: { name: '学術・一次資料', en: 'Academic & primary sources', color: '#00f0ff',
        hint: '論文、統計、公的機関の一次データ、研究機関の報告書' },
  L2: { name: '市場・家計実態', en: 'Markets & household reality', color: '#ffaa00',
        hint: '企業・業界の情報、価格や家計・現場の実態、経済データの報道' },
  L3: { name: '国内規範・政策制度', en: 'Norms, policy & institutions', color: '#7ac4ff',
        hint: '法律、省庁・自治体の方針、審議会、制度の解説' },
  L4: { name: '世論・ナラティブ', en: 'Public opinion & narratives', color: '#ff7ab8',
        hint: 'SNS、ブログ、動画、論説・コラム、まとめ記事、口コミ' },
};

export class ClaudeError extends Error {
  constructor(message, { status, type, retryable } = {}) {
    super(message);
    this.name = 'ClaudeError';
    this.status = status; this.type = type; this.retryable = !!retryable;
  }
}

function friendly(status, type, msg) {
  if (status === 401) return 'APIキーが正しくありません。設定を確認してください。';
  if (status === 403) return 'このAPIキーでは使えない機能です（Web検索が組織で無効になっている可能性があります）。';
  if (status === 404) return `モデルが見つかりません。設定でモデル名を確認してください。（${msg}）`;
  if (status === 429) return '利用上限に達しました。少し待ってから再試行してください。';
  if (status === 529 || status >= 500) return 'Claude API が混み合っています。少し待ってから再試行してください。';
  return msg || `Claude API エラー（${status} ${type || ''}）`;
}

/**
 * One Messages API request, continuing automatically when a long web-search
 * turn is paused (stop_reason "pause_turn").
 * Returns { text, content, searchResults: [{url,title,page_age}], usage }.
 */
export async function callClaude({ apiKey, model, system, messages, maxTokens = 4096,
                                   webSearch = 0, webFetch = 0, fetchMaxTokens = 20000, signal, fetchImpl = fetch }) {
  if (!apiKey) throw new ClaudeError('APIキーが設定されていません。', { type: 'no_key' });
  const toolList = [];
  if (webSearch > 0) toolList.push({ type: WEB_SEARCH_TOOL, name: 'web_search', max_uses: webSearch });
  if (webFetch > 0) toolList.push({ type: WEB_FETCH_TOOL, name: 'web_fetch', max_uses: webFetch, max_content_tokens: fetchMaxTokens });
  const tools = toolList.length ? toolList : undefined;
  let msgs = messages.slice();
  const allContent = [];
  const usage = { input_tokens: 0, output_tokens: 0, web_search_requests: 0 };

  for (let round = 0; round < 4; round++) {
    let res;
    try {
      res = await fetchImpl(API_URL, {
        method: 'POST',
        signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': API_VERSION,
          'anthropic-dangerous-direct-browser-access': 'true',
          ...(webFetch > 0 ? { 'anthropic-beta': WEB_FETCH_BETA } : {}),
        },
        body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: msgs, ...(tools ? { tools } : {}) }),
      });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new ClaudeError('Claude API に接続できませんでした。ネットワークを確認してください。', { retryable: true });
    }
    let data;
    try { data = await res.json(); } catch { data = {}; }
    if (!res.ok) {
      const t = data?.error?.type, m = data?.error?.message;
      throw new ClaudeError(friendly(res.status, t, m), { status: res.status, type: t, retryable: res.status === 429 || res.status >= 500 });
    }
    allContent.push(...(data.content || []));
    if (data.usage) {
      usage.input_tokens += data.usage.input_tokens || 0;
      usage.output_tokens += data.usage.output_tokens || 0;
      usage.web_search_requests += data.usage.server_tool_use?.web_search_requests || 0;
    }
    if (data.stop_reason === 'pause_turn') {
      msgs = [...messages, { role: 'assistant', content: allContent.slice() }];
      continue;
    }
    break;
  }

  const text = allContent.filter(b => b.type === 'text').map(b => b.text).join('');
  const searchResults = [];
  const fetchResults = [];
  for (const b of allContent) {
    if (b.type === 'web_fetch_tool_result') {
      const c = b.content || {};
      if (c.type === 'web_fetch_result') fetchResults.push({ url: c.url, ok: true, title: c.content?.title || '' });
      else fetchResults.push({ url: '', ok: false, error: c.error_code || 'unknown' });
    }
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
      for (const r of b.content) if (r.type === 'web_search_result') searchResults.push({ url: r.url, title: r.title, page_age: r.page_age || null });
    }
    if (b.type === 'text' && Array.isArray(b.citations)) {
      for (const c of b.citations) if (c.url) searchResults.push({ url: c.url, title: c.title || '', page_age: null });
    }
  }
  return { text, content: allContent, searchResults: dedupeByUrl(searchResults), fetchResults, usage };
}

export function dedupeByUrl(list) {
  const seen = new Set(); const out = [];
  for (const r of list) { const k = normUrl(r.url); if (!k || seen.has(k)) continue; seen.add(k); out.push(r); }
  return out;
}

export function normUrl(u) {
  try { const x = new URL(u); x.hash = ''; return (x.host.replace(/^www\./, '') + x.pathname.replace(/\/$/, '') + x.search).toLowerCase(); }
  catch { return ''; }
}

/** Pull the last JSON object out of a model reply (```json fences or bare braces). */
export function extractJson(text) {
  const fences = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map(m => m[1]);
  const candidates = fences.length ? fences.reverse() : [];
  const first = text.indexOf('{'), last = text.lastIndexOf('}');
  if (first >= 0 && last > first) candidates.push(text.slice(first, last + 1));
  for (const c of candidates) {
    try { return JSON.parse(c.trim()); } catch { /* try next */ }
    try { return JSON.parse(c.trim().replace(/,\s*([}\]])/g, '$1')); } catch { /* try next */ }
  }
  throw new ClaudeError('AIの返答を読み取れませんでした。もう一度お試しください。', { type: 'bad_json', retryable: true });
}

/** callClaude + extractJson, with one repair round if the JSON is broken. */
export async function callClaudeJson(opts) {
  const r = await callClaude(opts);
  try { return { ...r, json: extractJson(r.text) }; }
  catch (e) {
    const fix = await callClaude({ ...opts, webSearch: 0, maxTokens: opts.maxTokens || 4096, messages: [
      ...opts.messages,
      { role: 'assistant', content: r.text || '(no text)' },
      { role: 'user', content: '直前の返答を、指定したJSONの形だけで、```json で囲んで出し直してください。説明文は不要です。' },
    ] });
    return { ...r, json: extractJson(fix.text) };
  }
}

/** Marks each item.url as verified if it appeared in the actual web search results. */
export function verifyUrls(items, searchResults) {
  const known = new Set(searchResults.map(r => normUrl(r.url)));
  for (const it of items) it.verified = !!(it.url && known.has(normUrl(it.url)));
  return items;
}

// infoman-suit shared AI client (Claude / ChatGPT / Gemini).
// The canonical copy lives in shared/. scripts/sync-shared.mjs copies it into
// lite/lib/ and lab/js/ (a Chrome extension cannot import files outside its folder).
// (The file keeps its old name, claude.js, so imports in the apps stay the same.)
//
// Calls the chosen provider's API directly from the browser with the user's own key.
// The key never leaves the user's browser except in requests to that provider's API host.

export const API_URL = 'https://api.anthropic.com/v1/messages';
export const API_VERSION = '2023-06-01';
export const WEB_SEARCH_TOOL = 'web_search_20250305';
export const WEB_FETCH_TOOL = 'web_fetch_20250910';
export const WEB_FETCH_BETA = 'web-fetch-2025-09-10';
const OPENAI_URL = 'https://api.openai.com/v1/responses';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

/**
 * Providers the user can pick. models[0] = standard, models[1] = fast/cheap, models[2] = high accuracy.
 * Model names change often: every app also has a free-text "model name" field that overrides these.
 */
export const PROVIDERS = {
  claude: {
    label: 'Claude（Anthropic）', short: 'Claude', host: 'api.anthropic.com',
    keyUrl: 'https://console.anthropic.com/', keyName: 'Claude Console', keyHint: 'sk-ant-...',
    searchNote: '組織の設定で Web 検索（と Web 取得）が有効になっている必要があります。',
    models: [
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5（標準）' },
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5（速い・安い）' },
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5（高精度）' },
    ],
  },
  openai: {
    label: 'ChatGPT（OpenAI）', short: 'OpenAI', host: 'api.openai.com',
    keyUrl: 'https://platform.openai.com/api-keys', keyName: 'OpenAI Platform', keyHint: 'sk-...',
    searchNote: 'Web 検索は OpenAI の Responses API の web_search を使います（利用料がかかります）。',
    models: [
      { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol（標準）' },
      { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna（速い・安い）' },
      { id: 'gpt-6.2-astra', label: 'GPT-6.2 Astra（高精度）' },
    ],
  },
  gemini: {
    label: 'Gemini（Google）', short: 'Gemini', host: 'generativelanguage.googleapis.com',
    keyUrl: 'https://aistudio.google.com/apikey', keyName: 'Google AI Studio', keyHint: 'AIza...',
    searchNote: 'Web 検索は Google 検索によるグラウンディングを使います（無料枠では使えない場合があります）。',
    models: [
      { id: 'gemini-flash-latest', label: 'Gemini Flash（標準）' },
      { id: 'gemini-flash-lite-latest', label: 'Gemini Flash-Lite（速い・安い）' },
      { id: 'gemini-pro-latest', label: 'Gemini Pro（高精度）' },
    ],
  },
};
export const DEFAULT_PROVIDER = 'claude';
export const providerOf = (p) => PROVIDERS[p] || PROVIDERS[DEFAULT_PROVIDER];
export const modelsFor = (p) => providerOf(p).models;
/** kind: 'main' (standard) or 'fast' (cheap) */
export const defaultModel = (p, kind = 'main') => modelsFor(p)[kind === 'fast' ? 1 : 0].id;
/** Short HTML note about where the key goes and how to get one (static strings only). */
export const keyNote = (p) => { const v = providerOf(p);
  return `キーは ${v.host} への通信にだけ使われます。キーは <a href="${v.keyUrl}" target="_blank" rel="noopener">${v.keyName}</a> で発行できます。${v.searchNote}`; };
/** Back-compat: the Claude list. */
export const MODELS = PROVIDERS.claude.models;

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

function friendly(provider, status, type, msg) {
  const n = providerOf(provider).short;
  if (status === 401 || (provider === 'gemini' && status === 400 && /API key not valid|API_KEY_INVALID/i.test(msg || ''))) return 'APIキーが正しくありません。設定のAIの種類とキーを確認してください。';
  if (status === 403) return `このAPIキーでは使えない機能です（${n} の Web 検索・URL 取得が無効、またはお住まいの地域・無料枠では使えない可能性があります）。`;
  if (status === 404) return `モデルが見つかりません。設定でモデル名を確認してください。（${msg}）`;
  if (status === 429) return '利用上限に達しました。少し待ってから再試行してください（利用枠・残高もご確認ください）。';
  if (status === 529 || status >= 500) return `${n} API が混み合っています。少し待ってから再試行してください。`;
  return msg || `${n} API エラー（${status} ${type || ''}）`;
}

const textOf = (c) => (typeof c === 'string' ? c : (c || []).filter((b) => b.type === 'text').map((b) => b.text).join(''));

async function post(provider, url, headers, body, signal, fetchImpl) {
  let res;
  try {
    res = await fetchImpl(url, { method: 'POST', signal, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ClaudeError(`${providerOf(provider).short} API に接続できませんでした。ネットワークを確認してください。`, { retryable: true });
  }
  let data;
  try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) {
    const e = data?.error || {};
    const t = e.type || e.status || e.code, m = e.message;
    throw new ClaudeError(friendly(provider, res.status, t, m), { status: res.status, type: t, retryable: res.status === 429 || res.status >= 500 });
  }
  return data;
}

/**
 * One request to the chosen provider (opts.provider: 'claude' | 'openai' | 'gemini'; default 'claude').
 * Returns { text, content, searchResults: [{url,title,page_age}], fetchResults, usage } for every provider.
 */
export async function callClaude(opts) {
  const provider = PROVIDERS[opts.provider] ? opts.provider : DEFAULT_PROVIDER;
  if (!opts.apiKey) throw new ClaudeError('APIキーが設定されていません。', { type: 'no_key' });
  const fn = provider === 'openai' ? callOpenAI : provider === 'gemini' ? callGemini : callAnthropic;
  return fn({ fetchImpl: fetch, ...opts, provider });
}

/** Anthropic Messages API, continuing automatically when a long web-search turn is paused (pause_turn). */
async function callAnthropic({ apiKey, model, system, messages, maxTokens = 4096,
                               webSearch = 0, webFetch = 0, fetchMaxTokens = 20000, signal, fetchImpl }) {
  const toolList = [];
  if (webSearch > 0) toolList.push({ type: WEB_SEARCH_TOOL, name: 'web_search', max_uses: webSearch });
  if (webFetch > 0) toolList.push({ type: WEB_FETCH_TOOL, name: 'web_fetch', max_uses: webFetch, max_content_tokens: fetchMaxTokens });
  const tools = toolList.length ? toolList : undefined;
  let msgs = messages.slice();
  const allContent = [];
  const usage = { input_tokens: 0, output_tokens: 0, web_search_requests: 0 };

  for (let round = 0; round < 4; round++) {
    const data = await post('claude', API_URL, {
      'x-api-key': apiKey,
      'anthropic-version': API_VERSION,
      'anthropic-dangerous-direct-browser-access': 'true',
      ...(webFetch > 0 ? { 'anthropic-beta': WEB_FETCH_BETA } : {}),
    }, { model, max_tokens: maxTokens, system, messages: msgs, ...(tools ? { tools } : {}) }, signal, fetchImpl);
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


/** OpenAI Responses API (web_search tool). Chat-completions-only models are not supported. */
async function callOpenAI({ apiKey, model, system, messages, maxTokens = 4096, webSearch = 0, webFetch = 0, signal, fetchImpl }) {
  const body = {
    model, instructions: system,
    input: messages.map((m) => ({ role: m.role, content: textOf(m.content) })),
    // reasoning tokens count toward this limit, so leave headroom
    max_output_tokens: maxTokens + 6000,
    // Pages are opened through web_search too (open_page action); there is no separate fetch tool.
    ...(webSearch > 0 || webFetch > 0 ? { tools: [{ type: 'web_search' }], include: ['web_search_call.action.sources'] } : {}),
  };
  const data = await post('openai', OPENAI_URL, { authorization: `Bearer ${apiKey}` }, body, signal, fetchImpl);
  const out = Array.isArray(data.output) ? data.output : [];
  let text = ''; const searchResults = []; const fetchResults = [];
  for (const it of out) {
    if (it.type === 'message') {
      for (const c of it.content || []) {
        if (c.type === 'output_text') {
          text += c.text || '';
          for (const a of c.annotations || []) if (a.type === 'url_citation' && a.url) searchResults.push({ url: a.url, title: a.title || '', page_age: null });
        } else if (c.type === 'refusal') throw new ClaudeError('AIが回答を拒否しました。内容を変えて試してください。', { type: 'refusal' });
      }
    } else if (it.type === 'web_search_call') {
      const a = it.action || {};
      for (const s of a.sources || []) if (s.url) searchResults.push({ url: s.url, title: s.title || '', page_age: null });
      if (a.type === 'open_page' && a.url) fetchResults.push({ url: a.url, ok: true, title: '' });
    }
  }
  if (webFetch > 0 && !fetchResults.length) {
    const cited = searchResults[0];
    fetchResults.push(cited ? { url: cited.url, ok: true, title: cited.title } : { url: '', ok: false, error: 'not_opened' });
  }
  const u = data.usage || {};
  return { text, content: out, searchResults: dedupeByUrl(searchResults), fetchResults,
    usage: { input_tokens: u.input_tokens || 0, output_tokens: u.output_tokens || 0,
      web_search_requests: out.filter((x) => x.type === 'web_search_call').length } };
}

/** Gemini generateContent (google_search grounding + url_context). */
async function callGemini({ apiKey, model, system, messages, maxTokens = 4096, webSearch = 0, webFetch = 0, signal, fetchImpl }) {
  const tools = [];
  if (webSearch > 0) tools.push({ google_search: {} });
  if (webFetch > 0) tools.push({ url_context: {} });
  const body = {
    systemInstruction: { parts: [{ text: system || '' }] },
    contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: textOf(m.content) }] })),
    // thinking tokens count toward this limit, so leave headroom
    generationConfig: { maxOutputTokens: maxTokens + 4000 },
    ...(tools.length ? { tools } : {}),
  };
  const url = `${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent`;
  const data = await post('gemini', url, { 'x-goog-api-key': apiKey }, body, signal, fetchImpl);
  const cand = (data.candidates || [])[0];
  if (!cand) {
    const why = data.promptFeedback?.blockReason;
    throw new ClaudeError(why ? `Gemini が内容を受け付けませんでした（${why}）。` : 'Gemini から返答が得られませんでした。', { type: 'blocked' });
  }
  const parts = cand.content?.parts || [];
  const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('');
  const gm = cand.groundingMetadata || cand.grounding_metadata || {};
  const searchResults = [];
  // Search results come back as redirect links whose "title" is the site's domain, so keep the domain for verifyUrls.
  for (const c of gm.groundingChunks || gm.grounding_chunks || []) {
    if (c.web?.uri) searchResults.push({ url: c.web.uri, title: c.web.title || '', domain: c.web.title || '', page_age: null });
  }
  const um = cand.urlContextMetadata || cand.url_context_metadata || {};
  const fetchResults = [];
  for (const m of um.urlMetadata || um.url_metadata || []) {
    const u = m.retrievedUrl || m.retrieved_url || '';
    const st = m.urlRetrievalStatus || m.url_retrieval_status || '';
    const ok = /SUCCESS/.test(st);
    fetchResults.push(ok ? { url: u, ok: true, title: '' } : { url: u, ok: false, error: st.replace('URL_RETRIEVAL_STATUS_', '').toLowerCase() || 'unknown' });
    if (ok && u) searchResults.push({ url: u, title: '', page_age: null });
  }
  if (webFetch > 0 && !fetchResults.length) fetchResults.push({ url: '', ok: false, error: 'not_opened' });
  const u = data.usageMetadata || {};
  return { text, content: parts, searchResults: dedupeByUrl(searchResults), fetchResults,
    usage: { input_tokens: u.promptTokenCount || 0, output_tokens: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0),
      web_search_requests: (gm.webSearchQueries || gm.web_search_queries || []).length } };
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

/**
 * Marks each item.url as verified if it appeared in the actual web search results.
 * Gemini only returns redirect links labelled with the site's domain, so for those the domain has to match.
 */
export function verifyUrls(items, searchResults) {
  const known = new Set(searchResults.map((r) => normUrl(r.url)));
  const domains = searchResults.map((r) => (r.domain || '').toLowerCase().replace(/^www\./, '')).filter(Boolean);
  const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
  for (const it of items) {
    const h = hostOf(it.url);
    it.verified = !!(it.url && (known.has(normUrl(it.url)) || (h && domains.some((d) => h === d || h.endsWith('.' + d)))));
  }
  return items;
}

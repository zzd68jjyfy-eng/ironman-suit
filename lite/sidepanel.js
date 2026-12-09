import { callClaudeJson, verifyUrls, PROVIDERS, providerOf, modelsFor, defaultModel, keyNote, FIELDS, ClaudeError } from './lib/claude.js';
import { CLASSIFY_SYSTEM, classifyUser, SUGGEST_SYSTEM, suggestUser, SUGGEST_MODES } from './lib/prompts.js';

const $ = (id) => document.getElementById(id);
const FIELD_KEYS = ['L1', 'L2', 'L3', 'L4'];
const DEFAULTS = { provider: 'claude', keys: {}, model: 'claude-haiku-5-5', modelCustom: '', autoAnalyze: false, keep: 30 };

/* ---------- environment: Chrome extension, or a plain page for development/tests ---------- */
const isExt = typeof chrome !== 'undefined' && !!chrome.storage?.local;
const store = {
  async get(key, def) {
    if (isExt) { const r = await chrome.storage.local.get(key); return r[key] ?? def; }
    try { const v = localStorage.getItem('ims-lite:' + key); return v ? JSON.parse(v) : def; } catch { return def; }
  },
  async set(key, val) {
    if (isExt) return chrome.storage.local.set({ [key]: val });
    localStorage.setItem('ims-lite:' + key, JSON.stringify(val));
  },
};

async function activeTab() {
  if (!isExt) return window.__devTab || { id: 0, url: location.href, title: document.title };
  const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return t;
}

// Runs inside the web page: pulls out the readable text of the article.
function extractArticle() {
  const meta = (sel) => document.querySelector(sel)?.getAttribute('content') || '';
  const root = document.querySelector('article') || document.querySelector('main') || document.querySelector('[role=main]') || document.body;
  const parts = [];
  root.querySelectorAll('h1,h2,h3,p,li,blockquote').forEach((el) => {
    if (el.closest('nav,footer,aside,form,header [role=navigation]')) return;
    const t = (el.innerText || '').replace(/\s+/g, ' ').trim();
    if (t.length >= 25) parts.push(t);
  });
  let text = parts.join('\n');
  if (text.length < 300) text = (root.innerText || '').replace(/\n{3,}/g, '\n\n');
  return {
    url: location.href,
    title: meta('meta[property="og:title"]') || document.title || '',
    site: meta('meta[property="og:site_name"]') || location.hostname,
    published: meta('meta[property="article:published_time"]') || meta('meta[name="date"]') || '',
    lang: document.documentElement.lang || '',
    selection: String(window.getSelection() || '').slice(0, 1500),
    text: text.slice(0, 8000),
  };
}

async function readPage(tab) {
  if (!isExt) return window.__devArticle || extractArticle();
  if (!/^https?:/.test(tab.url || '')) throw new ClaudeError('このページ（ブラウザの設定画面など）は分析できません。記事のページで開いてください。');
  const run = () => chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractArticle });
  try {
    const [r] = await run();
    return r.result;
  } catch {
    // No access yet: ask for permission on this site (needs the click that got us here).
    const origin = new URL(tab.url).origin + '/*';
    const ok = await chrome.permissions.request({ origins: [origin] }).catch(() => false);
    if (!ok) throw new ClaudeError('このサイトの本文を読む許可がありません。許可すると分析できます。');
    const [r] = await run();
    return r.result;
  }
}

/* ---------- state ---------- */
let settings = { ...DEFAULTS };
let history = [];
let current = null;     // { tab, analysis }
let busy = false;

const model = () => settings.modelCustom.trim() || settings.model;
const apiKey = () => settings.keys?.[settings.provider] || '';
const ai = () => ({ provider: settings.provider, apiKey: apiKey(), model: model() });

function show(view) {
  for (const v of ['viewWelcome', 'viewMain', 'viewSettings']) $(v).hidden = v !== view;
}
function status(kind) { $('statusDot').className = 'dot' + (kind ? ' ' + kind : ''); }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/* ---------- drawing ---------- */
function drawQuad(field, hist) {
  const pos = { L1: [50, 50], L2: [150, 50], L3: [50, 150], L4: [150, 150] };
  let s = '';
  FIELD_KEYS.forEach((k) => {
    const [x, y] = pos[k], c = FIELDS[k].color, on = k === field;
    s += `<rect x="${x - 47}" y="${y - 47}" width="94" height="94" rx="6" fill="${c}" fill-opacity="${on ? .16 : .05}" stroke="${c}" stroke-opacity="${on ? .9 : .35}"/>`;
    s += `<text x="${x - 40}" y="${y - 32}" fill="${c}" font-size="13" font-family="ui-monospace,monospace" font-weight="700">${k}</text>`;
  });
  // faint dots: earlier articles
  hist.slice(0, 40).forEach((h, i) => {
    const p = pos[h.field]; if (!p) return;
    const a = (i * 2.399) % (Math.PI * 2), r = 10 + (i * 7) % 30;
    s += `<circle cx="${p[0] + Math.cos(a) * r}" cy="${p[1] + 6 + Math.sin(a) * r * .8}" r="2.4" fill="#f2f7fa" fill-opacity=".35"/>`;
  });
  if (field && pos[field]) {
    const [x, y] = pos[field];
    s += `<circle cx="${x}" cy="${y + 6}" r="15" fill="none" stroke="#00f0ff" stroke-opacity=".5"><animate attributeName="r" values="9;20;9" dur="2.4s" repeatCount="indefinite"/><animate attributeName="stroke-opacity" values=".7;0;.7" dur="2.4s" repeatCount="indefinite"/></circle>`;
    s += `<circle cx="${x}" cy="${y + 6}" r="7" fill="#00f0ff" style="filter:drop-shadow(0 0 6px #00f0ff)"/>`;
  }
  $('quad').innerHTML = s;
}

function biasStats() {
  const recent = history.slice(0, settings.keep);
  const n = recent.length, counts = Object.fromEntries(FIELD_KEYS.map((k) => [k, 0]));
  recent.forEach((h) => { if (counts[h.field] !== undefined) counts[h.field]++; });
  const pct = Object.fromEntries(FIELD_KEYS.map((k) => [k, n ? Math.round(counts[k] / n * 100) : 0]));
  const top = FIELD_KEYS.reduce((a, b) => (pct[b] > pct[a] ? b : a), 'L1');
  const least = FIELD_KEYS.reduce((a, b) => (counts[b] < counts[a] ? b : a), 'L1');
  return { n, pct, top, least };
}

function drawBias() {
  const { n, pct, top, least } = biasStats();
  $('biasBars').innerHTML = FIELD_KEYS.map((k) => `
    <div class="bias-row"><span style="color:${FIELDS[k].color}">${k} ${FIELDS[k].name}</span>
      <span class="bias-bar"><i style="width:${pct[k]}%;background:${FIELDS[k].color}"></i></span>
      <span class="bias-pct">${pct[k]}%</span></div>`).join('');
  if (n < 3) $('biasNote').textContent = `分析した記事が増えると、偏りが見えてきます（いま ${n} 件）。`;
  else if (pct[top] >= 60) $('biasNote').innerHTML = `最近の ${n} 件のうち <b>${pct[top]}%</b> が「${FIELDS[top].name}」です。いちばん少ないのは「${FIELDS[least].name}」。`;
  else $('biasNote').textContent = `最近の ${n} 件は、分野が比較的ばらけています。`;
  $('btnOther').textContent = `別の分野（${FIELDS[least].name}）`;
  $('btnOther').dataset.target = least;
}

function drawHistory() {
  $('histCount').textContent = history.length ? `(${history.length})` : '';
  $('histList').innerHTML = history.slice(0, 50).map((h) =>
    `<li><span class="tag" style="color:${FIELDS[h.field]?.color || '#999'}">${esc(h.field)}</span><a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.title || h.url)}</a></li>`).join('');
}

function drawResult(a) {
  $('resultCard').hidden = !a; $('jumpCard').hidden = !a;
  if (!a) { drawQuad(null, history); return; }
  const f = FIELDS[a.field] || { name: '?', color: '#999' };
  $('fieldBadge').textContent = `${a.field} ${f.name}`;
  $('fieldBadge').style.color = f.color;
  $('reason').textContent = a.reason || '';
  $('resultMeta').textContent = `確からしさ ${Math.round((a.confidence ?? 0) * 100)}% ・ ${a.tone === 'emotional' ? '感情に訴える書き方' : a.tone === 'promotional' ? '宣伝・誘導の色が強い' : '落ち着いた書き方'}`;
  $('claim').textContent = a.claim || '';
  drawQuad(a.field, history.filter((h) => h.url !== a.url));
}

async function refreshTab() {
  const tab = await activeTab();
  if (!tab) return;
  const cached = history.find((h) => h.url === tab.url);
  current = { tab, analysis: cached || null };
  $('pageTitle').textContent = tab.title || '(タイトルなし)';
  $('pageDomain').textContent = host(tab.url) || tab.url || '';
  $('analyzeErr').hidden = true;
  $('suggestBox').innerHTML = '';
  $('btnAnalyze').textContent = cached ? 'もう一度分析する' : 'この記事の位置を見る';
  drawResult(cached);
  if (!cached && settings.autoAnalyze && apiKey() && /^https?:/.test(tab.url || '')) analyze();
}

/* ---------- actions ---------- */
async function analyze() {
  if (busy || !current) return;
  busy = true; status('busy');
  $('btnAnalyze').disabled = true; $('btnAnalyze').textContent = '分析中…'; $('analyzeErr').hidden = true;
  try {
    const page = await readPage(current.tab);
    const { json } = await callClaudeJson({
      ...ai(), system: CLASSIFY_SYSTEM, maxTokens: 800,
      messages: [{ role: 'user', content: classifyUser(page) }],
    });
    if (!FIELDS[json.field]) throw new ClaudeError('分野を判定できませんでした。');
    const a = { url: page.url, title: page.title || current.tab.title, domain: host(page.url), ts: Date.now(),
      field: json.field, confidence: Number(json.confidence) || 0, reason: json.reason, topic: json.topic,
      claim: json.claim, tone: json.tone, lang: json.lang };
    history = [a, ...history.filter((h) => h.url !== a.url)].slice(0, 200);
    await store.set('history', history);
    current.analysis = a;
    drawResult(a); drawBias(); drawHistory();
    status('');
  } catch (e) {
    $('analyzeErr').textContent = e.message || String(e); $('analyzeErr').hidden = false; status('err');
  } finally {
    busy = false; $('btnAnalyze').disabled = false;
    $('btnAnalyze').textContent = current?.analysis ? 'もう一度分析する' : 'この記事の位置を見る';
  }
}

async function suggest(mode, target) {
  const a = current?.analysis; if (!a || busy) return;
  busy = true; status('busy');
  document.querySelectorAll('.jump-btns .btn').forEach((b) => { b.disabled = true; });
  $('suggestBox').innerHTML = `<div class="loading">「${SUGGEST_MODES[mode].label}」の資料を探しています</div>`;
  try {
    const { json, searchResults } = await callClaudeJson({
      ...ai(), system: SUGGEST_SYSTEM, maxTokens: 2000, webSearch: 3,
      messages: [{ role: 'user', content: suggestUser(mode, a, target) }],
    });
    const items = verifyUrls((json.items || []).filter((i) => i && i.url).slice(0, 3), searchResults);
    if (!items.length) { $('suggestBox').innerHTML = '<div class="loading">見つかりませんでした。別のボタンも試してください。</div>'; return; }
    $('suggestBox').innerHTML = items.map((i) => {
      const f = FIELDS[i.field];
      return `<a class="sug" href="${esc(i.url)}" target="_blank" rel="noopener">
        <div class="sug-title">${esc(i.title)}</div>
        <div class="sug-meta">${f ? `<span class="tag" style="color:${f.color}">${esc(i.field)} ${esc(f.name)}</span>` : ''}${esc(i.publisher || host(i.url))}${i.verified ? '' : ' ・ <span class="unverified">検索結果で確認できなかったURL</span>'}</div>
        <div class="sug-why">${esc(i.why)}</div></a>`;
    }).join('');
    status('');
  } catch (e) {
    $('suggestBox').innerHTML = `<p class="err">${esc(e.message || e)}</p>`; status('err');
  } finally {
    busy = false; document.querySelectorAll('.jump-btns .btn').forEach((b) => { b.disabled = false; });
  }
}

/* ---------- settings ---------- */
let draftKeys = {};
let prevProvider = 'claude';
function fillModels(provider, selected) {
  const list = modelsFor(provider);
  $('setModel').innerHTML = list.map((m) => `<option value="${m.id}">${esc(m.label)}</option>`).join('');
  $('setModel').value = list.some((m) => m.id === selected) ? selected : list[1].id;
}
function fillProvider(provider) {
  $('setProvider').value = provider;
  $('setKey').value = draftKeys[provider] || ''; $('setKey').placeholder = providerOf(provider).keyHint;
  $('setKeyLabel').textContent = providerOf(provider).short + ' API キー';
  $('setKeyNote').innerHTML = 'キーはこのブラウザの中（拡張機能の保存領域）にだけ保存されます。' + keyNote(provider);
}
function openSettings() {
  draftKeys = { ...(settings.keys || {}) }; prevProvider = settings.provider;
  $('setProvider').innerHTML = Object.entries(PROVIDERS).map(([id, v]) => `<option value="${id}">${esc(v.label)}</option>`).join('');
  fillProvider(settings.provider); fillModels(settings.provider, settings.model);
  $('setModelCustom').value = settings.modelCustom;
  $('setAuto').checked = settings.autoAnalyze;
  $('setKeep').value = settings.keep;
  show('viewSettings');
}
$('setProvider').onchange = () => {
  draftKeys[prevProvider] = $('setKey').value.trim();
  const p = $('setProvider').value; prevProvider = p;
  fillProvider(p); fillModels(p, defaultModel(p, 'fast')); $('setModelCustom').value = '';
};
async function saveSettings() {
  const provider = $('setProvider').value;
  draftKeys[provider] = $('setKey').value.trim();
  settings = { ...settings, provider, keys: draftKeys, model: $('setModel').value,
    modelCustom: $('setModelCustom').value.trim(), autoAnalyze: $('setAuto').checked,
    keep: Math.max(5, Math.min(200, Number($('setKeep').value) || 30)) };
  await store.set('settings', settings);
  enterMain();
}
function enterMain() {
  if (!apiKey()) return show('viewWelcome');
  show('viewMain'); drawBias(); drawHistory(); refreshTab();
}

/* ---------- wiring ---------- */
$('btnSettings').onclick = openSettings;
$('btnWelcomeSettings').onclick = openSettings;
$('btnSave').onclick = saveSettings;
$('btnCancel').onclick = enterMain;
$('btnAnalyze').onclick = analyze;
$('btnClearHist').onclick = async () => { history = []; await store.set('history', history); drawBias(); drawHistory(); drawResult(current?.analysis); };
document.querySelectorAll('.jump-btns .btn').forEach((b) => { b.onclick = () => suggest(b.dataset.mode, b.dataset.target); });

if (isExt) {
  chrome.tabs.onActivated.addListener(() => { if (!$('viewMain').hidden) refreshTab(); });
  chrome.tabs.onUpdated.addListener((id, info, tab) => {
    if (info.status === 'complete' && tab.active && current?.tab?.id === id && !$('viewMain').hidden) refreshTab();
  });
}

(async () => {
  settings = { ...DEFAULTS, ...(await store.get('settings', {})) };
  if (settings.apiKey) { settings.keys = { ...settings.keys, claude: settings.keys?.claude || settings.apiKey }; delete settings.apiKey; await store.set('settings', settings); }
  history = await store.get('history', []);
  enterMain();
})();

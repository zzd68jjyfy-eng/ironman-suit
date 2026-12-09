import { callClaudeJson, verifyUrls, PROVIDERS, providerOf, modelsFor, defaultModel, keyNote, FIELDS, ClaudeError } from './claude.js';
import { CLASSIFY_SYSTEM, classifyUser, SUGGEST_SYSTEM, suggestUser, SUGGEST_MODES } from './prompts.js';
import { FETCH_CLASSIFY_SYSTEM, fetchClassifyUser, parseShared } from './fetchprompt.js';

const $ = (id) => document.getElementById(id);
const FIELD_KEYS = ['L1', 'L2', 'L3', 'L4'];
const P = 'ims-litew:';
const DEFAULTS = { provider: 'claude', model: 'claude-haiku-5-5', modelCustom: '', keep: 30, remember: true };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

/* ---------- storage (this browser only) ---------- */
const read = (k, d) => { try { const v = localStorage.getItem(P + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch { /* full */ } };
let settings = { ...DEFAULTS, ...read('settings', {}) };
function loadKeys() {
  let k = null;
  try { k = settings.remember ? read('keys', null) : JSON.parse(sessionStorage.getItem(P + 'keys') || 'null'); } catch { k = null; }
  if (!k) { const old = (settings.remember ? read('key', '') : sessionStorage.getItem(P + 'key')) || ''; k = old ? { claude: old } : {}; }
  return k;
}
let keys = loadKeys();
let apiKey = keys[settings.provider] || '';
let history = read('history', []);
let current = null;   // the latest analysis
let busy = false;

function saveKey() {
  localStorage.removeItem(P + 'key'); sessionStorage.removeItem(P + 'key');
  const has = Object.values(keys).some(Boolean);
  if (settings.remember) { write('keys', keys); sessionStorage.removeItem(P + 'keys'); }
  else { localStorage.removeItem(P + 'keys'); if (has) sessionStorage.setItem(P + 'keys', JSON.stringify(keys)); else sessionStorage.removeItem(P + 'keys'); }
}
const model = () => settings.modelCustom.trim() || settings.model;

function show(view) { for (const v of ['viewWelcome', 'viewMain', 'viewSettings', 'viewHelp']) $(v).hidden = v !== view; window.scrollTo(0, 0); }
function status(kind) { $('statusDot').className = 'dot' + (kind ? ' ' + kind : ''); }

/* ---------- drawing (same as the extension) ---------- */
function drawQuad(field, hist) {
  const pos = { L1: [50, 50], L2: [150, 50], L3: [50, 150], L4: [150, 150] };
  let s = '';
  FIELD_KEYS.forEach((k) => {
    const [x, y] = pos[k], c = FIELDS[k].color, on = k === field;
    s += `<rect x="${x - 47}" y="${y - 47}" width="94" height="94" rx="6" fill="${c}" fill-opacity="${on ? .16 : .05}" stroke="${c}" stroke-opacity="${on ? .9 : .35}"/>`;
    s += `<text x="${x - 40}" y="${y - 32}" fill="${c}" font-size="13" font-family="ui-monospace,monospace" font-weight="700">${k}</text>`;
  });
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
  $('histList').innerHTML = history.slice(0, 50).map((h, i) =>
    `<li><span class="tag" style="color:${FIELDS[h.field]?.color || '#999'}">${esc(h.field)}</span><a href="#" data-i="${i}">${esc(h.title || h.url || '貼り付けた本文')}</a></li>`).join('');
  $('histList').querySelectorAll('a').forEach((a) => a.onclick = (e) => { e.preventDefault(); current = history[+a.dataset.i]; drawResult(current); window.scrollTo(0, 0); });
}

function drawResult(a) {
  $('resultCard').hidden = !a; $('jumpCard').hidden = !a;
  $('pageTitle').textContent = a?.title || '';
  $('pageDomain').innerHTML = a?.url ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(host(a.url))}</a>` : '';
  $('suggestBox').innerHTML = '';
  if (!a) { drawQuad(null, history); return; }
  const f = FIELDS[a.field] || { name: '?', color: '#999' };
  $('fieldBadge').textContent = `${a.field} ${f.name}`;
  $('fieldBadge').style.color = f.color;
  $('reason').textContent = a.reason || '';
  $('resultMeta').textContent = `確からしさ ${Math.round((a.confidence ?? 0) * 100)}% ・ ${a.tone === 'emotional' ? '感情に訴える書き方' : a.tone === 'promotional' ? '宣伝・誘導の色が強い' : '落ち着いた書き方'}`;
  $('claim').textContent = a.claim || '';
  drawQuad(a.field, history.filter((h) => h !== a));
}

/* ---------- actions ---------- */
function fail(msg, openText) {
  $('analyzeErr').textContent = msg; $('analyzeErr').hidden = false; status('err');
  if (openText) $('textBox').open = true;
}

async function analyze() {
  if (busy) return;
  const { url: urlFromField, text: extra } = parseShared($('inUrl').value);
  const url = urlFromField;
  const text = $('inText').value.trim();
  if (!url && text.length < 80) return fail('記事の URL を入れるか、本文を貼り付けてください。');
  busy = true; status('busy'); $('analyzeErr').hidden = true;
  $('btnAnalyze').disabled = true; $('btnAnalyze').textContent = url && text.length < 80 ? '記事を読み込んで分析中…' : '分析中…';
  try {
    let json, title = '', site = '';
    if (text.length >= 80) {
      // The person pasted the article text: no fetching needed.
      ({ json } = await callClaudeJson({ provider: settings.provider, apiKey, model: model(), system: CLASSIFY_SYSTEM, maxTokens: 800,
        messages: [{ role: 'user', content: classifyUser({ url: url || '(URLなし)', title: '', site: host(url), text: text.slice(0, 8000) }) }] }));
    } else {
      const r = await callClaudeJson({ provider: settings.provider, apiKey, model: model(), system: FETCH_CLASSIFY_SYSTEM, maxTokens: 1200, webFetch: 1,
        messages: [{ role: 'user', content: fetchClassifyUser(url, extra) }] });
      json = r.json;
      const fetched = r.fetchResults.find((x) => x.ok);
      if (!fetched || !json.field) {
        const why = r.fetchResults.find((x) => !x.ok)?.error;
        throw new ClaudeError(`このページは読み込めませんでした${why ? `（${why}）` : ''}。JavaScript で表示するサイトや、ログイン・有料のページは読み込めないことがあります。記事の本文をコピーして、下の「本文を貼って分析する」に貼ってください。`, { type: 'fetch_failed' });
      }
      title = json.title || fetched.title || ''; site = json.site || '';
    }
    if (!FIELDS[json.field]) throw new ClaudeError('分野を判定できませんでした。');
    const a = { url, title: title || json.title || (url ? host(url) : '貼り付けた本文'), site, ts: Date.now(), field: json.field,
      confidence: Number(json.confidence) || 0, reason: json.reason, topic: json.topic, claim: json.claim, tone: json.tone, lang: json.lang };
    history = [a, ...history.filter((h) => !(url && h.url === url))].slice(0, 200);
    write('history', history);
    current = a; drawResult(a); drawBias(); drawHistory(); status('');
    $('resultCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    fail(e.message || String(e), e.type === 'fetch_failed');
  } finally {
    busy = false; $('btnAnalyze').disabled = false; $('btnAnalyze').textContent = 'この記事の位置を見る';
  }
}

async function suggest(mode, target) {
  const a = current; if (!a || busy) return;
  busy = true; status('busy');
  document.querySelectorAll('.jump-btns .btn').forEach((b) => { b.disabled = true; });
  $('suggestBox').innerHTML = `<div class="loading">「${SUGGEST_MODES[mode].label}」の資料を探しています</div>`;
  try {
    const { json, searchResults } = await callClaudeJson({ provider: settings.provider, apiKey, model: model(), system: SUGGEST_SYSTEM, maxTokens: 2000, webSearch: 3,
      messages: [{ role: 'user', content: suggestUser(mode, { ...a, url: a.url || '(貼り付けた本文)' }, target) }] });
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

/* ---------- settings & help ---------- */
let draftKeys = {}, prevProvider = 'claude';
function fillModels(provider, selected) {
  const list = modelsFor(provider);
  $('setModel').innerHTML = list.map((m) => `<option value="${m.id}">${esc(m.label)}</option>`).join('');
  $('setModel').value = list.some((m) => m.id === selected) ? selected : list[1].id;
}
function fillProvider(provider) {
  $('setProvider').value = provider;
  $('setKey').value = draftKeys[provider] || ''; $('setKey').placeholder = providerOf(provider).keyHint;
  $('setKeyLabel').textContent = providerOf(provider).short + ' API キー';
  $('setKeyNote').innerHTML = 'キーはこのブラウザの中にだけ保存されます。自分専用のスマホでだけ保存してください。' + keyNote(provider);
}
function openSettings() {
  draftKeys = { ...keys }; prevProvider = settings.provider;
  $('setProvider').innerHTML = Object.entries(PROVIDERS).map(([id, v]) => `<option value="${id}">${esc(v.label)}</option>`).join('');
  fillProvider(settings.provider); fillModels(settings.provider, settings.model);
  $('setRemember').checked = settings.remember;
  $('setModelCustom').value = settings.modelCustom; $('setKeep').value = settings.keep;
  show('viewSettings');
}
$('setProvider').onchange = () => {
  draftKeys[prevProvider] = $('setKey').value.trim();
  const p = $('setProvider').value; prevProvider = p;
  fillProvider(p); fillModels(p, defaultModel(p, 'fast')); $('setModelCustom').value = '';
};
function saveSettings() {
  const provider = $('setProvider').value;
  draftKeys[provider] = $('setKey').value.trim();
  keys = draftKeys; apiKey = keys[provider] || '';
  settings = { ...settings, provider, remember: $('setRemember').checked, model: $('setModel').value, modelCustom: $('setModelCustom').value.trim(),
    keep: Math.max(5, Math.min(200, Number($('setKeep').value) || 30)) };
  write('settings', settings); saveKey(); enterMain();
}
function enterMain() { if (!apiKey) return show('viewWelcome'); show('viewMain'); drawBias(); drawHistory(); drawResult(current); }

const shareBase = new URL('./?q=', location.href).href;
$('shortcutBase').textContent = shareBase;
$('btnCopyBase').onclick = async () => {
  try { await navigator.clipboard.writeText(shareBase); $('btnCopyBase').textContent = 'コピーしました'; }
  catch { $('btnCopyBase').textContent = '長押しでコピー'; }
};

$('btnSettings').onclick = openSettings;
$('btnWelcomeSettings').onclick = openSettings;
$('btnHelp').onclick = () => show('viewHelp');
$('btnWelcomeHelp').onclick = () => show('viewHelp');
$('btnHelpBack').onclick = enterMain;
$('btnSave').onclick = saveSettings;
$('btnCancel').onclick = enterMain;
$('btnAnalyze').onclick = analyze;
$('inUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); analyze(); } });
$('btnPaste').onclick = async () => {
  try { const t = await navigator.clipboard.readText(); if (t) $('inUrl').value = t.trim(); }
  catch { $('inUrl').focus(); fail('貼り付けを許可できませんでした。入力欄を長押しして「ペースト」を選んでください。'); }
};
$('btnClearHist').onclick = () => { history = []; write('history', history); drawBias(); drawHistory(); drawResult(current); };
$('btnWipe').onclick = () => {
  if (!confirm('このブラウザに保存した lite のデータ（履歴・API キー・設定）をすべて消します。元に戻せません。')) return;
  Object.keys(localStorage).filter((k) => k.startsWith(P)).forEach((k) => localStorage.removeItem(k));
  sessionStorage.removeItem(P + 'key'); location.replace(location.pathname);
};
document.querySelectorAll('.jump-btns .btn').forEach((b) => { b.onclick = () => suggest(b.dataset.mode, b.dataset.target); });

/* ---------- opened from the share menu (?q=, ?url=, ?text=) ---------- */
const params = new URLSearchParams(location.search);
const shared = params.get('q') || params.get('url') || params.get('text') || '';
enterMain();
if (shared) {
  window.history.replaceState(null, '', location.pathname);   // a reload will not analyze again
  const { url, text } = parseShared(shared);
  $('inUrl').value = url || '';
  if (!url && text) { $('inText').value = text; $('textBox').open = true; }
  if (apiKey && (url || text.length >= 80)) analyze();
}
window.__litew = { get history() { return history; }, get current() { return current; } };

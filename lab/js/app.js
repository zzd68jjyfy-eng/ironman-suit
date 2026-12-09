import { callClaudeJson, verifyUrls, PROVIDERS, providerOf, modelsFor, defaultModel, keyNote, FIELDS } from './claude.js';
import { ALPHA_SYSTEM, alphaUser, alphaMoreUser, COA_SYSTEM, coaUser, REBRANCH_SYSTEM, rebranchUser } from './prompts.js';
import { load, save, wipe, newInquiry, uid } from './store.js';
import { drawMap } from './map.js';
import { toMarkdown, download, safeName } from './export.js';

const $ = (id) => document.getElementById(id);
const FK = ['L1', 'L2', 'L3', 'L4'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hhmm = (ms) => new Date(ms).toLocaleTimeString('ja-JP', { hour12: false });
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

const state = load();
let selected = null;      // selected node id
let disputing = null;     // index of the step whose dispute form is open
let busy = false;

const cur = () => state.inquiries.find((q) => q.id === state.currentId) || null;
const model = () => state.settings.modelCustom.trim() || state.settings.model;
const live = (inq) => inq.alpha.nodes.filter((n) => !n.excluded);

function persist(inq) { if (inq) inq.updatedAt = Date.now(); save(state); }
function log(inq, actor, text) { inq.log.push({ ts: Date.now(), actor, text }); }

let toastT = 0;
function toast(msg, err) {
  const t = $('toast'); t.textContent = msg; t.className = 'on' + (err ? ' err' : '');
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, err ? 5200 : 2600);
}

function needKey() {
  if (state.apiKey) return false;
  toast('AI の API キーを設定してください（右上の ⚙）。', true); openSettings(); return true;
}

async function withBusy(btn, fn) {
  if (busy) return; busy = true;
  btn?.classList.add('busy'); if (btn) btn.disabled = true;
  try { await fn(); }
  catch (e) { console.error(e); toast(e.message || String(e), true); }
  finally { busy = false; btn?.classList.remove('busy'); if (btn) btn.disabled = false; render(); }
}

/* ======================= rendering ======================= */
function stage(inq) {
  if (!inq) return 'beta';
  if (inq.gamma) return 'done';
  if (inq.logic) return inq.logic.steps.every((s) => s.status === 'agreed') ? 'gamma' : 'logic';
  if (inq.coas) return 'logic';
  if (inq.alpha.nodes.length) return 'coa';
  return 'alpha';
}

function renderPath(inq) {
  const order = ['beta', 'alpha', 'coa', 'logic', 'gamma'], st = stage(inq);
  const idx = st === 'done' ? 5 : order.indexOf(st);
  document.querySelectorAll('.pn').forEach((el) => {
    const i = order.indexOf(el.dataset.step);
    el.classList.toggle('done', i < idx); el.classList.toggle('now', i === idx);
  });
}

function gauge(el, counts) {
  const n = FK.reduce((a, k) => a + counts[k], 0);
  el.innerHTML = FK.map((k) => {
    const p = n ? Math.round(counts[k] / n * 100) : 0;
    return `<div class="gauge-row"><span style="color:${FIELDS[k].color}">${k} ${esc(FIELDS[k].name.split('・')[0])}</span><span class="gbar"><i style="width:${p}%;background:${FIELDS[k].color}"></i></span><span class="gpct">${p}%</span></div>`;
  }).join('') + (n ? '' : '<div class="empty">まだありません</div>');
}

function renderBeta(inq) {
  const list = [...state.inquiries].sort((a, b) => b.updatedAt - a.updatedAt);
  $('inqList').innerHTML = list.length ? list.map((q) => `
    <div class="icard${q.id === state.currentId ? ' sel' : ''}" data-id="${q.id}">
      <div class="q">${esc(q.beta.question)}</div>
      ${q.beta.intent ? `<div class="sub">決めたいこと：${esc(q.beta.intent)}</div>` : ''}
      <div class="meta"><span>${q.sample ? 'サンプル ・ ' : ''}${q.alpha.nodes.length}件の資料 ・ ${q.gamma ? '結論あり' : q.logic ? '検討中' : '準備中'}</span><button class="del" data-del="${q.id}" title="この問いを消す">消す</button></div>
    </div>`).join('') : '<div class="empty">「＋ 新しい問い」から始めます。試すだけなら「サンプルを開く」。</div>';
  $('inqList').querySelectorAll('.icard').forEach((c) => c.onclick = (e) => {
    if (e.target.dataset.del) return;
    state.currentId = c.dataset.id; selected = null; disputing = null; persist(); render();
  });
  $('inqList').querySelectorAll('[data-del]').forEach((b) => b.onclick = () => {
    const q = state.inquiries.find((x) => x.id === b.dataset.del);
    if (!q || !confirm(`「${q.beta.question}」を消します。記録も消え、元に戻せません。`)) return;
    state.inquiries = state.inquiries.filter((x) => x !== q);
    if (state.currentId === q.id) state.currentId = state.inquiries[0]?.id || null;
    persist(); render();
  });
  const c1 = Object.fromEntries(FK.map((k) => [k, 0])), c2 = { ...c1 };
  if (inq) {
    live(inq).forEach((n) => c1[n.field]++);
    for (const [id, times] of Object.entries(inq.opened || {})) { const n = inq.alpha.nodes.find((x) => x.id === id); if (n) c2[n.field] += times; }
  }
  gauge($('fieldGauge'), c1); gauge($('readGauge'), c2);
}

function route(inq) {
  if (!inq?.logic) return [];
  const out = [];
  inq.logic.steps.forEach((s) => s.nodes.forEach((id) => { if (!out.includes(id)) out.push(id); }));
  return out;
}

function renderAlpha(inq) {
  $('btnGather').textContent = inq?.alpha.nodes.length ? '集め直す' : '情報空間を集める';
  $('btnGather').disabled = !inq; $('btnAddSource').disabled = !inq;
  drawMap($('map'), inq, { selected, route: route(inq), onSelect: (id) => { selected = id; render(); } });
  $('mapEmpty').hidden = !!inq?.alpha.nodes.length;
  $('mapEmpty').innerHTML = !inq ? 'β で問いを作ると、ここに情報空間が広がります。'
    : '「情報空間を集める」で、AI が4つの分野から実在する資料を Web 検索で集めます。<br>自分で見つけた資料は「＋ 資料を足す」から入れられます。';
  const n = inq?.alpha.nodes.find((x) => x.id === selected);
  if (!n) {
    $('inspector').innerHTML = inq?.alpha.nodes.length ? '<div class="empty">ノードを押すと、資料の中身が見られます。除外や分野の付け替えも、ここで人間が決めます。</div>' : '';
    return;
  }
  const f = FIELDS[n.field];
  $('inspector').innerHTML = `
    <h4>[${esc(n.id)}] ${esc(n.title)}</h4>
    <div class="imeta"><span class="tag" style="color:${f.color}">${n.field} ${esc(f.name)}</span>${esc(n.publisher || host(n.url) || '発信元不明')}${n.date ? ' ・ ' + esc(n.date) : ''}
      ${n.userAdded ? ' ・ 人間が追加' : n.sample ? ' ・ <span class="warn">サンプル用の架空の資料</span>' : n.url && !n.verified ? ' ・ <span class="warn">検索結果で確認できなかったURL</span>' : ''}
      ${n.excluded ? ' ・ <span class="warn">除外中</span>' : ''}</div>
    <div>${esc(n.summary)}</div>
    ${n.claim ? `<div class="iclaim">主張：${esc(n.claim)}</div>` : ''}
    <div class="row" style="margin-top:6px">
      ${n.url ? `<a class="btn small" id="insOpen" href="${esc(n.url)}" target="_blank" rel="noopener">資料を開く</a>` : ''}
      <button class="btn small ${n.excluded ? '' : 'amber'}" id="insEx">${n.excluded ? '除外をやめる' : 'この資料を除外する'}</button>
      <select id="insField" class="btn small" title="分野を付け替える">${FK.map((k) => `<option value="${k}"${k === n.field ? ' selected' : ''}>${k} ${esc(FIELDS[k].name)}</option>`).join('')}</select>
    </div>`;
  if ($('insOpen')) $('insOpen').onclick = () => { inq.opened[n.id] = (inq.opened[n.id] || 0) + 1; persist(inq); renderBeta(inq); };
  $('insEx').onclick = () => {
    n.excluded = !n.excluded; log(inq, 'human', `[${n.id}] を${n.excluded ? '除外した' : '除外から戻した'}`); persist(inq); render();
  };
  $('insField').onchange = (e) => {
    const old = n.field; n.field = e.target.value;
    log(inq, 'human', `[${n.id}] の分野を ${old} から ${n.field} に付け替えた`); persist(inq); render();
  };
}

const chips = (ids, inq) => ids.map((id) => {
  const n = inq.alpha.nodes.find((x) => x.id === id);
  return `<button class="nchip" data-node="${esc(id)}" style="color:${n ? FIELDS[n.field].color : '#888'}" title="${esc(n?.title || '見つからない資料')}">${esc(id)}</button>`;
}).join('');

function renderCoa(inq) {
  $('btnCoa').disabled = !inq || live(inq).length < 3;
  $('btnCoa').textContent = inq?.coas ? '道筋を出し直す' : '2つの道筋を出す';
  if (!inq?.coas) {
    $('coaGrid').innerHTML = `<div class="empty" style="grid-column:1/-1">${inq && live(inq).length >= 3 ? '資料がそろいました。「2つの道筋を出す」で、COA（順当な道筋）と COAA（別の可能な道筋）が並びます。' : 'α に資料が3件以上そろうと、2つの道筋を出せます。'}</div>`;
    return;
  }
  $('coaGrid').innerHTML = ['COA', 'COAA'].map((k) => {
    const c = inq.coas[k]; if (!c) return '';
    const adopted = inq.logic?.base === k;
    return `<div class="coa ${k.toLowerCase()}${adopted ? ' adopted' : ''}">
      <div class="ct">${k} ・ ${k === 'COA' ? '順当な道筋' : '別の可能な道筋'}</div>
      <h4>${esc(c.title)}</h4>
      <div>${esc(c.stance)}</div>
      <div class="why">${esc(c.why)}</div>
      <ol>${c.steps.map((s) => `<li>${esc(s.claim)} ${chips(s.nodes, inq)}</li>`).join('')}</ol>
      <div class="weak">説明しきれていない点：${esc(c.weakness || '—')}</div>
      <button class="btn ${k === 'COA' ? '' : 'amber'}" data-adopt="${k}">${adopted ? '採用中（人間が決定）' : inq.logic ? `${k} に選び直す` : `この ${k} を採用（人間が決定）`}</button>
    </div>`;
  }).join('');
  $('coaGrid').querySelectorAll('[data-adopt]').forEach((b) => b.onclick = () => adopt(b.dataset.adopt));
}

function renderLogic(inq) {
  const L = inq?.logic;
  if (!L) { $('logic').innerHTML = `<div class="empty">${inq?.coas ? 'どちらかの道筋を採用すると、ここに論理が展開されます。採用ボタンを押すのは、AI ではなく人間です。' : ''}</div>`; $('gamma').innerHTML = ''; return; }
  $('logic').innerHTML = L.steps.map((s, i) => `
    <div class="lstep ${s.status}${s.source === 'rebranch' ? ' rebranch' : ''}">
      <div class="lh"><span>STEP ${i + 1} ・ ${s.source === 'rebranch' ? '再分岐で組み直し' : s.source}</span><span>${s.status === 'agreed' ? '納得' : s.status === 'disputed' ? '納得できない' : '未確認'}</span></div>
      <div class="lc">${esc(s.claim)} ${chips(s.nodes, inq)}</div>
      ${s.note ? `<div class="muted small">メモ：${esc(s.note)}</div>` : ''}
      ${disputing === i ? `
        <textarea id="dispReason" rows="2" placeholder="どこが納得できないか（AI が組み直すときに使います）"></textarea>
        <div class="row">
          <button class="btn small ok" id="btnRebranch">ここから別の筋道を出す（AI）</button>
          <button class="btn small amber" id="btnSwitch">${L.base === 'COA' ? 'COAA' : 'COA'} の筋道に切り替える</button>
          <button class="btn small ghost" id="btnDispCancel">やめる</button>
        </div>` : inq.gamma ? '' : `
        <div class="row">
          <button class="btn small ok" data-agree="${i}" ${s.status === 'agreed' ? 'disabled' : ''}>納得</button>
          <button class="btn small danger" data-dispute="${i}">納得できない</button>
        </div>`}
    </div>`).join('') + (L.conclusion ? `<div class="muted small">この道筋の結論：${esc(L.conclusion)}</div>` : '') + (L.gaps ? `<div class="muted small warn">まだ確かめること：${esc(L.gaps)}</div>` : '');
  $('logic').querySelectorAll('[data-agree]').forEach((b) => b.onclick = () => agree(+b.dataset.agree));
  $('logic').querySelectorAll('[data-dispute]').forEach((b) => b.onclick = () => { disputing = +b.dataset.dispute; render(); $('dispReason')?.focus(); });
  if (disputing !== null && $('btnRebranch')) {
    $('btnRebranch').onclick = () => rebranch(disputing, $('dispReason').value.trim(), $('btnRebranch'));
    $('btnSwitch').onclick = () => switchPath(disputing, $('dispReason').value.trim());
    $('btnDispCancel').onclick = () => { disputing = null; render(); };
  }
  renderGamma(inq);
}

function renderGamma(inq) {
  const L = inq.logic, all = L.steps.every((s) => s.status === 'agreed');
  if (inq.gamma) {
    $('gamma').innerHTML = `<div class="gamma"><h4>γ 結論（人間が確定 ・ ${hhmm(inq.gamma.decidedAt)}）</h4><div class="final">${esc(inq.gamma.text)}</div>
      <div class="row end"><button class="btn small ghost" id="btnReopen">結論を考え直す</button><button class="btn small" id="btnExport2">書き出す</button></div></div>`;
    $('btnReopen').onclick = () => { log(inq, 'human', '確定した結論を考え直すことにした'); inq.gamma = null; persist(inq); render(); };
    $('btnExport2').onclick = () => $('dlgExport').showModal();
    return;
  }
  if (!all) { $('gamma').innerHTML = ''; return; }
  $('gamma').innerHTML = `<div class="gamma"><h4>γ 結論を書く</h4>
    <div class="muted small">すべてのステップに納得しました。結論は、あなたの言葉で確定します（下書きはこの道筋の結論です）。</div>
    <textarea id="gammaText">${esc(L.conclusion || '')}</textarea>
    <div class="row end"><button class="btn ok" id="btnDecide">この結論で確定する</button></div></div>`;
  $('btnDecide').onclick = () => {
    const text = $('gammaText').value.trim(); if (!text) return toast('結論を書いてください。', true);
    inq.gamma = { text, decidedAt: Date.now() }; log(inq, 'human', `γ 結論を確定した：${text.slice(0, 60)}${text.length > 60 ? '…' : ''}`);
    persist(inq); render(); toast('結論を確定しました。記録に残りました。');
  };
}

function renderAudit(inq) {
  const items = inq?.log || [];
  $('audit').innerHTML = items.length ? items.map((e, i) => `<li class="${i === items.length - 1 && e.actor === 'human' ? 'hl' : ''}"><span>${hhmm(e.ts)}</span><span class="who-${e.actor}">${e.actor === 'human' ? 'HUMAN' : 'AI'}</span><span>${esc(e.text)}</span></li>`).join('')
    : '<li><span></span><span></span><span>まだ記録はありません。</span></li>';
  $('audit').parentElement.scrollTop = 1e6;
}

function render() {
  const inq = cur();
  renderPath(inq); renderBeta(inq); renderAlpha(inq); renderCoa(inq); renderLogic(inq); renderAudit(inq);
  document.querySelectorAll('.nchip').forEach((c) => c.onclick = () => { selected = c.dataset.node; render(); });
  $('btnExport').disabled = !inq;
}

/* ======================= actions ======================= */
function nextId(inq, field) {
  let i = 1; const ids = new Set(inq.alpha.nodes.map((n) => n.id));
  while (ids.has(`${field}-${String(i).padStart(2, '0')}`)) i++;
  return `${field}-${String(i).padStart(2, '0')}`;
}

function mergeNodes(inq, json, searchResults) {
  const keyMap = {}; const added = [];
  for (const raw of json.nodes || []) {
    if (!raw || !FIELDS[raw.field] || !raw.title) continue;
    const n = { id: nextId(inq, raw.field), field: raw.field, title: String(raw.title).slice(0, 200), publisher: raw.publisher || '',
      url: /^https?:\/\//.test(raw.url || '') ? raw.url : '', date: raw.date || '', summary: raw.summary || '', claim: raw.claim || '', excluded: false };
    keyMap[raw.key || n.id] = n.id; inq.alpha.nodes.push(n); added.push(n);
  }
  verifyUrls(added, searchResults);
  const known = new Set(inq.alpha.nodes.map((n) => n.id));
  for (const r of json.relations || []) {
    const a = keyMap[r.a] || r.a, b = keyMap[r.b] || r.b;
    if (known.has(a) && known.has(b) && a !== b && ['similar', 'opposing', 'deepens'].includes(r.type)) inq.alpha.relations.push({ a, b, type: r.type, note: r.note || '' });
  }
  return added;
}

async function gather() {
  const inq = cur(); if (!inq || needKey()) return;
  const hasLogic = !!inq.logic;
  if (inq.alpha.nodes.some((n) => !n.userAdded) && !confirm(`AI が集めた資料を入れ替えます。人間が足した資料は残ります。${hasLogic ? '\n採用中の道筋と結論はいったん外れます（記録は残ります）。' : ''}`)) return;
  await withBusy($('btnGather'), async () => {
    const r = await callClaudeJson({ provider: state.settings.provider, apiKey: state.apiKey, model: model(), system: ALPHA_SYSTEM, maxTokens: 8000,
      webSearch: state.settings.searches, messages: [{ role: 'user', content: alphaUser(inq.beta) }] });
    const keep = inq.alpha.nodes.filter((n) => n.userAdded), keepIds = new Set(keep.map((n) => n.id));
    inq.alpha = { nodes: keep, relations: inq.alpha.relations.filter((x) => keepIds.has(x.a) && keepIds.has(x.b)) };
    const added = mergeNodes(inq, r.json, r.searchResults);
    if (!added.length) throw new Error('資料を集められませんでした。問いを具体的にして、もう一度お試しください。');
    if (hasLogic || inq.coas) { inq.coas = null; inq.logic = null; inq.gamma = null; }
    const per = FK.map((k) => `${k}:${added.filter((n) => n.field === k).length}`).join(' ');
    log(inq, 'ai', `情報空間 α を集めた（${added.length}件 ${per}、Web検索 ${r.usage.web_search_requests}回）`);
    selected = null; persist(inq);
    toast(`${added.length}件の資料を集めました。気になる資料を開き、不要なものは除外できます。`);
  });
}

async function addSource(mode, data) {
  const inq = cur(); if (!inq) return;
  if (mode === 'manual') {
    if (!data.title) return toast('タイトルを入れてください。', true);
    const n = { id: nextId(inq, data.field), field: data.field, title: data.title, publisher: host(data.url), url: data.url || '',
      date: '', summary: data.summary || '', claim: '', excluded: false, userAdded: true, verified: false };
    inq.alpha.nodes.push(n); log(inq, 'human', `資料 [${n.id}] を自分で足した：${n.title}`);
    selected = n.id; persist(inq); render(); return;
  }
  if (needKey()) return;
  await withBusy($('btnAddSource'), async () => {
    const r = await callClaudeJson({ provider: state.settings.provider, apiKey: state.apiKey, model: model(), system: ALPHA_SYSTEM, maxTokens: 4000, webSearch: 3,
      messages: [{ role: 'user', content: alphaMoreUser(inq.beta, data.field, inq.alpha.nodes) }] });
    const added = mergeNodes(inq, r.json, r.searchResults);
    if (!added.length) throw new Error('この分野では資料が見つかりませんでした。');
    log(inq, 'ai', `分野 ${data.field} の資料を ${added.length} 件足した（${added.map((n) => n.id).join(', ')}）`);
    selected = added[0].id; persist(inq);
  });
}

function cleanPath(c, ids) {
  if (!c || !Array.isArray(c.steps)) return null;
  const steps = c.steps.map((s) => ({ claim: String(s.claim || ''), nodes: (s.nodes || []).filter((id) => ids.has(id)) })).filter((s) => s.claim);
  return steps.length ? { title: c.title || '', stance: c.stance || '', why: c.why || '', steps, conclusion: c.conclusion || '', weakness: c.weakness || '' } : null;
}

async function genCoa() {
  const inq = cur(); if (!inq || needKey()) return;
  if (inq.logic && !confirm('道筋を出し直すと、採用中の論理はいったん外れます（記録は残ります）。')) return;
  await withBusy($('btnCoa'), async () => {
    const nodes = live(inq), ids = new Set(nodes.map((n) => n.id));
    const r = await callClaudeJson({ provider: state.settings.provider, apiKey: state.apiKey, model: model(), system: COA_SYSTEM, maxTokens: 4000,
      messages: [{ role: 'user', content: coaUser(inq.beta, nodes) }] });
    const COA = cleanPath(r.json.COA, ids), COAA = cleanPath(r.json.COAA, ids);
    if (!COA || !COAA) throw new Error('2つの道筋を作れませんでした。もう一度お試しください。');
    if (inq.logic) log(inq, 'human', '道筋を出し直すことにした（採用中の論理を外した）');
    inq.coas = { COA, COAA }; inq.logic = null; inq.gamma = null; disputing = null;
    log(inq, 'ai', `COA「${COA.title}」と COAA「${COAA.title}」を示した`);
    persist(inq);
  });
}

function adopt(k) {
  const inq = cur(); const c = inq?.coas?.[k]; if (!c) return;
  const prev = inq.logic?.base;
  if (prev === k) return;
  inq.logic = { base: k, steps: c.steps.map((s) => ({ ...s, nodes: [...s.nodes], source: k, status: 'pending', note: '' })), conclusion: c.conclusion, gaps: '' };
  inq.gamma = null; disputing = null;
  log(inq, 'human', prev ? `${prev} から ${k}「${c.title}」に選び直した` : `${k}「${c.title}」を採用した`);
  persist(inq); render();
}

function agree(i) {
  const inq = cur(); const s = inq.logic.steps[i];
  s.status = 'agreed'; log(inq, 'human', `STEP ${i + 1} に納得した`);
  persist(inq); render();
}

async function rebranch(i, reason, btn) {
  const inq = cur(); if (needKey()) return;
  const L = inq.logic, kept = L.steps.slice(0, i), disputed = L.steps[i];
  await withBusy(btn, async () => {
    const nodes = live(inq), ids = new Set(nodes.map((n) => n.id));
    const r = await callClaudeJson({ provider: state.settings.provider, apiKey: state.apiKey, model: model(), system: REBRANCH_SYSTEM, maxTokens: 3000,
      messages: [{ role: 'user', content: rebranchUser(inq.beta, nodes, kept, disputed, reason) }] });
    const steps = (r.json.steps || []).map((s) => ({ claim: String(s.claim || ''), nodes: (s.nodes || []).filter((id) => ids.has(id)), source: 'rebranch', status: 'pending', note: '' })).filter((s) => s.claim);
    if (!steps.length) throw new Error('組み直せませんでした。理由を少し具体的にして、もう一度お試しください。');
    log(inq, 'human', `STEP ${i + 1} に納得できなかった${reason ? `：${reason}` : ''}`);
    L.steps = [...kept, ...steps]; L.conclusion = r.json.conclusion || L.conclusion; L.gaps = r.json.gaps || '';
    log(inq, 'ai', `STEP ${i + 1} から先を、別の筋道で組み直した（${steps.length}ステップ）`);
    disputing = null; persist(inq);
  });
}

function switchPath(i, reason) {
  const inq = cur(); const L = inq.logic, other = L.base === 'COA' ? 'COAA' : 'COA', o = inq.coas[other];
  const from = Math.min(i, o.steps.length - 1);
  log(inq, 'human', `STEP ${i + 1} に納得できず、${other} の筋道に切り替えた${reason ? `：${reason}` : ''}`);
  L.steps = [...L.steps.slice(0, i), ...o.steps.slice(from).map((s) => ({ ...s, nodes: [...s.nodes], source: other, status: 'pending', note: '' }))];
  L.conclusion = o.conclusion; L.gaps = ''; disputing = null;
  persist(inq); render();
}

/* ======================= dialogs & misc ======================= */
let draftKeys = {}, prevProvider = 'claude';
function fillModels(f, provider, selected) {
  const list = modelsFor(provider);
  f.model.innerHTML = list.map((m) => `<option value="${m.id}">${esc(m.label)}</option>`).join('');
  f.model.value = list.some((m) => m.id === selected) ? selected : list[0].id;
}
function fillProvider(f, provider) {
  f.provider.value = provider;
  f.apiKey.value = draftKeys[provider] || ''; f.apiKey.placeholder = providerOf(provider).keyHint;
  $('setKeyLabel').textContent = providerOf(provider).short + ' API キー';
  $('setKeyNote').innerHTML = 'このページの運営者を含め、ほかのどこにも送られません。' + keyNote(provider);
}
function openSettings() {
  const f = $('formSettings');
  draftKeys = { ...state.keys }; prevProvider = state.settings.provider;
  f.provider.innerHTML = Object.entries(PROVIDERS).map(([id, v]) => `<option value="${id}">${esc(v.label)}</option>`).join('');
  fillProvider(f, state.settings.provider); fillModels(f, state.settings.provider, state.settings.model);
  f.remember.checked = state.settings.remember;
  f.modelCustom.value = state.settings.modelCustom; f.searches.value = state.settings.searches;
  $('dlgSettings').showModal();
}
$('formSettings').provider.addEventListener('change', () => {
  const f = $('formSettings');
  draftKeys[prevProvider] = f.apiKey.value.trim();
  const p = f.provider.value; prevProvider = p;
  fillProvider(f, p); fillModels(f, p, defaultModel(p, 'main')); f.modelCustom.value = '';
});
$('dlgSettings').addEventListener('close', () => {
  if ($('dlgSettings').returnValue !== 'ok') return;
  const f = $('formSettings'), provider = f.provider.value;
  draftKeys[provider] = f.apiKey.value.trim();
  state.keys = draftKeys; state.apiKey = state.keys[provider] || '';
  state.settings = { ...state.settings, provider, remember: f.remember.checked, model: f.model.value, modelCustom: f.modelCustom.value.trim(),
    searches: Math.max(1, Math.min(20, Number(f.searches.value) || 8)) };
  persist(); toast('設定を保存しました。');
});
$('btnWipe').onclick = () => {
  if (!confirm('このブラウザに保存した lab のデータ（問い・記録・APIキー）をすべて消します。元に戻せません。')) return;
  wipe(); location.reload();
};

$('btnNew').onclick = () => { $('formNew').reset(); $('dlgNew').showModal(); };
$('dlgNew').addEventListener('close', () => {
  if ($('dlgNew').returnValue !== 'ok') return;
  const f = $('formNew'), question = f.question.value.trim(); if (!question) return;
  const inq = newInquiry({ question, intent: f.intent.value.trim(), prior: f.prior.value.trim() });
  log(inq, 'human', `問いを立てた：${question}`);
  state.inquiries.push(inq); state.currentId = inq.id; selected = null; disputing = null; persist(inq); render();
});

$('btnAddSource').onclick = () => { $('formSource').reset(); $('dlgSource').showModal(); };
$('dlgSource').addEventListener('close', () => {
  const v = $('dlgSource').returnValue; if (v !== 'manual' && v !== 'ai') return;
  const f = $('formSource');
  addSource(v, { field: f.field.value, title: f.title.value.trim(), url: f.url.value.trim(), summary: f.summary.value.trim() });
});

$('btnGather').onclick = gather;
$('btnCoa').onclick = genCoa;
$('btnSettings').onclick = openSettings;
$('btnExport').onclick = () => $('dlgExport').showModal();
$('btnExportMd').onclick = () => { const q = cur(); if (q) download(`infoman-suit-lab_${safeName(q.beta.question)}.md`, toMarkdown(q), 'text/markdown'); };
$('btnExportJson').onclick = () => { const q = cur(); if (q) download(`infoman-suit-lab_${safeName(q.beta.question)}.json`, JSON.stringify({ format: 'infoman-suit-lab', version: 1, inquiry: q }, null, 2), 'application/json'); };
$('btnImport').onclick = () => $('fileImport').click();
$('fileImport').onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  try {
    const data = JSON.parse(await file.text()); const q = data.inquiry || data;
    if (!q?.beta?.question || !q.alpha) throw new Error();
    q.id = uid(); q.opened ||= {}; q.log ||= [];
    q.log.push({ ts: Date.now(), actor: 'human', text: `ファイル「${file.name}」から読み込んだ` });
    state.inquiries.push(q); state.currentId = q.id; selected = null; persist(q); render(); toast('読み込みました。');
  } catch { toast('infoman-suit lab の JSON ではないようです。', true); }
};
$('btnSample').onclick = async () => {
  try {
    const q = await (await fetch('assets/sample.json')).json();
    q.id = uid(); q.createdAt = q.updatedAt = Date.now(); q.log = [{ ts: Date.now(), actor: 'human', text: 'サンプルを開いた（資料は説明用の架空のもの）' }];
    state.inquiries.push(q); state.currentId = q.id; selected = null; persist(q); render();
    toast('サンプルを開きました。COA か COAA を採用して、納得・再分岐を試せます。');
  } catch { toast('サンプルを読み込めませんでした。', true); }
};

if (!state.currentId && state.inquiries.length) state.currentId = state.inquiries[0].id;
render();
window.__lab = { state, render };   // for debugging and tests

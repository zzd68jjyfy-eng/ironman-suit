// γ: writes an inquiry out as Markdown (to read) or JSON (to load again).
import { FIELDS } from './claude.js';

const t = (ms) => new Date(ms).toLocaleString('ja-JP', { hour12: false });

export function toMarkdown(inq) {
  const nodes = inq.alpha.nodes;
  const ref = (ids) => ids.map((id) => `[${id}]`).join(' ');
  const L = [];
  L.push(`# ${inq.beta.question}`, '', `ironman-suit lab の記録（${t(Date.now())} 書き出し）`, '');
  L.push('## β 探究の意図', '', `- 問い: ${inq.beta.question}`);
  if (inq.beta.intent) L.push(`- 決めたいこと: ${inq.beta.intent}`);
  if (inq.beta.prior) L.push(`- 探究を始めたときの考え: ${inq.beta.prior}`);
  L.push('');
  if (inq.gamma?.text) L.push('## γ 結論（人間が確定）', '', inq.gamma.text, '', `確定: ${t(inq.gamma.decidedAt)}`, '');
  if (inq.logic) {
    L.push(`## 採用した論理（${inq.logic.base} をもとに）`, '');
    inq.logic.steps.forEach((s, i) => {
      const mark = s.status === 'agreed' ? '納得' : s.status === 'disputed' ? '納得できない' : '未確認';
      L.push(`${i + 1}. ${s.claim} ${ref(s.nodes)}（${mark}${s.source === 'rebranch' ? '・再分岐で組み直し' : ''}）`);
      if (s.note) L.push(`   - 人間のメモ: ${s.note}`);
    });
    if (inq.logic.conclusion) L.push('', `この道筋の結論: ${inq.logic.conclusion}`);
    if (inq.logic.gaps) L.push('', `まだ確かめること: ${inq.logic.gaps}`);
    L.push('');
  }
  if (inq.coas) {
    L.push('## COA / COAA（AI が示した2つの道筋）', '');
    for (const k of ['COA', 'COAA']) {
      const c = inq.coas[k]; if (!c) continue;
      L.push(`### ${k}: ${c.title}`, '', c.stance, '', `- なぜ: ${c.why}`);
      c.steps.forEach((s, i) => L.push(`- ${i + 1}. ${s.claim} ${ref(s.nodes)}`));
      L.push(`- 結論: ${c.conclusion}`, `- 説明しきれていない点: ${c.weakness || '—'}`, '');
    }
  }
  L.push('## α 情報空間の資料', '');
  for (const f of Object.keys(FIELDS)) {
    const list = nodes.filter((n) => n.field === f); if (!list.length) continue;
    L.push(`### ${f} ${FIELDS[f].name}`, '');
    list.forEach((n) => {
      const flags = [n.excluded ? '人間が除外' : '', n.userAdded ? '人間が追加' : '', n.url && !n.verified && !n.userAdded ? 'URL未確認' : ''].filter(Boolean).join('・');
      L.push(`- **[${n.id}]** ${n.url ? `[${n.title}](${n.url})` : n.title} ／ ${n.publisher || '発信元不明'}${n.date ? ` ／ ${n.date}` : ''}${flags ? `（${flags}）` : ''}`);
      if (n.summary) L.push(`  - ${n.summary}`);
    });
    L.push('');
  }
  L.push('## 決定の記録', '', '| 時刻 | 誰が | 内容 |', '|---|---|---|');
  inq.log.forEach((e) => L.push(`| ${t(e.ts)} | ${e.actor === 'human' ? '人間' : 'AI'} | ${String(e.text).replace(/\|/g, '\\|')} |`));
  L.push('', '---', '', 'AI は資料と道筋を示しただけで、採否と結論は人間が決めました。');
  return L.join('\n');
}

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const safeName = (s) => String(s).replace(/[\\/:*?"<>|#&'\s]+/g, '_').slice(0, 40) || 'inquiry';

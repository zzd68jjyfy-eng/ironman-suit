// α: draws the 4-field information space as an SVG map.
import { FIELDS } from './claude.js';

const W = 800, H = 560, G = 10;
const QUAD = {
  L1: { x: G, y: G }, L2: { x: W / 2 + G / 2, y: G },
  L3: { x: G, y: H / 2 + G / 2 }, L4: { x: W / 2 + G / 2, y: H / 2 + G / 2 },
};
const QW = W / 2 - G * 1.5, QH = H / 2 - G * 1.5;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }

/** Where each node sits: spread in a grid inside its quadrant, with a little stable jitter. */
export function layout(nodes) {
  const pos = {};
  for (const f of Object.keys(QUAD)) {
    const list = nodes.filter((n) => n.field === f);
    const cols = list.length <= 4 ? 2 : 3, rows = Math.max(1, Math.ceil(list.length / cols));
    list.forEach((n, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const cx = QUAD[f].x + QW * ((c + .5) / cols), cy = QUAD[f].y + 34 + (QH - 46) * ((r + .5) / rows);
      pos[n.id] = [cx + (hash(n.id) - .5) * QW / cols * .35, cy + (hash(n.id + 'y') - .5) * (QH - 46) / rows * .3];
    });
  }
  return pos;
}

function curve(a, b, bend = .18) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1];
  return `M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${(mx - dy * bend).toFixed(1)},${(my + dx * bend).toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`;
}

/**
 * @param svg      the <svg> element
 * @param inq      the inquiry
 * @param opts     { selected, route: [nodeId...], onSelect(id) }
 */
export function drawMap(svg, inq, { selected, route = [], onSelect } = {}) {
  const nodes = inq?.alpha?.nodes || [];
  const rel = inq?.alpha?.relations || [];
  const pos = layout(nodes);
  const counts = Object.fromEntries(Object.keys(QUAD).map((f) => [f, nodes.filter((n) => n.field === f && !n.excluded).length]));
  let s = `<defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;

  for (const [f, q] of Object.entries(QUAD)) {
    const c = FIELDS[f].color;
    s += `<rect x="${q.x}" y="${q.y}" width="${QW}" height="${QH}" rx="8" fill="${c}" fill-opacity=".045" stroke="${c}" stroke-opacity=".38"/>`;
    s += `<text x="${q.x + 12}" y="${q.y + 22}" fill="${c}" font-size="13" font-weight="700" font-family="ui-monospace,monospace">${f} // ${esc(FIELDS[f].name)}</text>`;
    s += `<text x="${q.x + QW - 12}" y="${q.y + 22}" fill="${c}" fill-opacity=".7" font-size="11" text-anchor="end" font-family="ui-monospace,monospace">${counts[f]}件</text>`;
  }

  const isEx = (id) => nodes.find((n) => n.id === id)?.excluded;
  for (const r of rel) {
    const a = pos[r.a], b = pos[r.b]; if (!a || !b) continue;
    const st = r.type === 'opposing' ? { c: '#ffaa00', d: '7 5', w: 2.2, cls: 'opp' } : r.type === 'deepens' ? { c: '#b39dff', d: '2 5', w: 2, cls: '' } : { c: '#00f0ff', d: '4 4', w: 1.6, cls: '' };
    const dim = isEx(r.a) || isEx(r.b) ? ' excluded' : '';
    s += `<path d="${curve(a, b)}" fill="none" stroke="${st.c}" stroke-width="${st.w}" stroke-dasharray="${st.d}" stroke-opacity=".75" class="${st.cls}${dim}"><title>${esc(r.note || r.type)}</title></path>`;
  }

  const rpts = route.map((id) => pos[id]).filter(Boolean);
  if (rpts.length > 1) {
    let d = `M${rpts[0][0].toFixed(1)},${rpts[0][1].toFixed(1)}`;
    for (let i = 1; i < rpts.length; i++) d += ' ' + curve(rpts[i - 1], rpts[i], .12).replace(/^M\S+\s/, '');
    s += `<path d="${d}" fill="none" stroke="#4ade80" stroke-width="4" stroke-linecap="round" stroke-opacity=".9" filter="url(#glow)"/>`;
  }

  nodes.forEach((n) => {
    const p = pos[n.id]; if (!p) return;
    const c = FIELDS[n.field].color, sel = n.id === selected, onRoute = route.includes(n.id);
    s += `<g class="node${n.excluded ? ' excluded' : ''}" data-id="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.id + ' ' + n.title)}">`;
    s += `<circle cx="${p[0]}" cy="${p[1] + 8}" r="26" fill="transparent"/>`;
    if (sel) s += `<circle cx="${p[0]}" cy="${p[1]}" r="20" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.5"/>`;
    s += `<circle class="core" cx="${p[0]}" cy="${p[1]}" r="${onRoute ? 11 : 9}" fill="${onRoute ? '#4ade80' : c}" fill-opacity="${onRoute ? 1 : .9}" ${onRoute || sel ? 'filter="url(#glow)"' : ''}/>`;
    if (n.userAdded) s += `<circle cx="${p[0]}" cy="${p[1]}" r="14" fill="none" stroke="${c}" stroke-dasharray="2 3"/>`;
    if (n.excluded) s += `<path d="M${p[0] - 9},${p[1] - 9} L${p[0] + 9},${p[1] + 9} M${p[0] + 9},${p[1] - 9} L${p[0] - 9},${p[1] + 9}" stroke="#ff7ab8" stroke-width="3"/>`;
    s += `<text class="ntext" x="${p[0]}" y="${p[1] + 26}" text-anchor="middle">${esc(n.id)}</text><title>${esc(n.title)}</title></g>`;
  });

  svg.innerHTML = s;
  svg.querySelectorAll('.node').forEach((g) => {
    const pick = () => onSelect?.(g.dataset.id);
    g.addEventListener('click', pick);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
  });
}

// Everything lab keeps lives in this browser (localStorage). Nothing is sent anywhere
// except the requests the user triggers to the chosen AI provider (Claude / OpenAI / Gemini).
const KEY = 'ims-lab:v1';
const KEY_SESSION = 'ims-lab:key';

export const DEFAULT_SETTINGS = { provider: 'claude', model: 'claude-sonnet-5-5', modelCustom: '', searches: 8, remember: false };

export function load() {
  let data = {};
  try { data = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { data = {}; }
  const settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  let keys = {};
  if (settings.remember) keys = data.keys || (data.apiKey ? { claude: data.apiKey } : {});
  else {
    const raw = sessionStorage.getItem(KEY_SESSION) || '';
    try { keys = JSON.parse(raw || 'null') || {}; } catch { keys = raw ? { claude: raw } : {}; }
  }
  // older versions stored a single Claude key as a plain string
  if (typeof keys === 'string') keys = { claude: keys };
  return { settings, keys, apiKey: keys[settings.provider] || '', inquiries: data.inquiries || [], currentId: data.currentId || null };
}

export function save(state) {
  const out = { settings: state.settings, inquiries: state.inquiries, currentId: state.currentId };
  const keys = { ...(state.keys || {}), [state.settings.provider]: state.apiKey || '' };
  state.keys = keys;
  const has = Object.values(keys).some(Boolean);
  if (state.settings.remember) out.keys = keys;
  else if (has) sessionStorage.setItem(KEY_SESSION, JSON.stringify(keys));
  else sessionStorage.removeItem(KEY_SESSION);
  try { localStorage.setItem(KEY, JSON.stringify(out)); }
  catch { /* storage full: keep working in memory */ }
}

export function wipe() { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY_SESSION); }

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function newInquiry({ question, intent = '', prior = '' }) {
  const now = Date.now();
  return {
    id: uid(), createdAt: now, updatedAt: now,
    beta: { question, intent, prior },
    alpha: { nodes: [], relations: [] },
    coas: null,        // { COA, COAA }
    logic: null,       // { base, steps: [{claim, nodes, source, status, note}], conclusion, gaps }
    gamma: null,       // { text, decidedAt }
    opened: {},        // nodeId -> times the human opened it
    log: [],
  };
}

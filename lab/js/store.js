// Everything lab keeps lives in this browser (localStorage). Nothing is sent anywhere
// except the requests the user triggers to api.anthropic.com.
const KEY = 'ims-lab:v1';
const KEY_SESSION = 'ims-lab:key';

export const DEFAULT_SETTINGS = { model: 'claude-sonnet-5-5', modelCustom: '', searches: 8, remember: false };

export function load() {
  let data = {};
  try { data = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { data = {}; }
  const settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  const apiKey = (settings.remember ? data.apiKey : sessionStorage.getItem(KEY_SESSION)) || '';
  return { settings, apiKey, inquiries: data.inquiries || [], currentId: data.currentId || null };
}

export function save(state) {
  const out = { settings: state.settings, inquiries: state.inquiries, currentId: state.currentId };
  if (state.settings.remember) out.apiKey = state.apiKey;
  else if (state.apiKey) sessionStorage.setItem(KEY_SESSION, state.apiKey);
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

// Copies shared/claude.js into each app, because a Chrome extension
// cannot import files from outside its own folder.
//   node scripts/sync-shared.mjs          → copy
//   node scripts/sync-shared.mjs --check  → fail if a copy is out of date (used in CI)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'shared/claude.js'), 'utf8');
const targets = ['lite/lib/claude.js', 'lab/js/claude.js'];
const check = process.argv.includes('--check');
let stale = 0;
for (const t of targets) {
  const p = join(root, t);
  let cur = '';
  try { cur = readFileSync(p, 'utf8'); } catch { /* missing */ }
  if (cur === src) continue;
  if (check) { console.error(`out of date: ${t} (run: node scripts/sync-shared.mjs)`); stale++; }
  else { writeFileSync(p, src); console.log(`updated ${t}`); }
}
process.exit(stale ? 1 : 0);

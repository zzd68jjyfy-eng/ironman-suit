// Copies shared code into each app (shared/claude.js everywhere, lite's prompts into the
// lite web version), because a Chrome extension cannot import files outside its folder
// and each app is published from its own folder.
//   node scripts/sync-shared.mjs          → copy
//   node scripts/sync-shared.mjs --check  → fail if a copy is out of date (used in CI)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// [source, copy]
const pairs = [
  ['shared/claude.js', 'lite/lib/claude.js'],
  ['shared/claude.js', 'lab/js/claude.js'],
  ['shared/claude.js', 'lite-web/js/claude.js'],
  ['lite/lib/prompts.js', 'lite-web/js/prompts.js'],
];
const check = process.argv.includes('--check');
let stale = 0;
for (const [from, t] of pairs) {
  const src = readFileSync(join(root, from), 'utf8');
  const p = join(root, t);
  let cur = '';
  try { cur = readFileSync(p, 'utf8'); } catch { /* missing */ }
  if (cur === src) continue;
  if (check) { console.error(`out of date: ${t} (run: node scripts/sync-shared.mjs)`); stale++; }
  else { writeFileSync(p, src); console.log(`updated ${t}`); }
}
process.exit(stale ? 1 : 0);

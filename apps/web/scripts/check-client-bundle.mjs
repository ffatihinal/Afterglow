// Threat model T11: fail if anything server-only leaks into the JavaScript sent to browsers.
// Run after `next build`: node scripts/check-client-bundle.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../.next/static', import.meta.url).pathname;
const forbidden = [
  // secret configuration names (their presence means server config code reached the client)
  'SUPABASE_SECRET_KEY',
  'VAPID_PRIVATE_KEY',
  'CRON_SECRET',
  'RATE_LIMIT_SALT',
  // secret value shapes
  'sb_secret_',
  // server-only modules
  'createSupabaseDb',
  'hit_rate_limit',
  'manage_token_hash',
];

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (p.endsWith('.js')) yield p;
  }
}

let scanned = 0;
const hits = [];
for (const f of files(root)) {
  scanned++;
  const text = readFileSync(f, 'utf8');
  for (const word of forbidden) if (text.includes(word)) hits.push(`${f}: ${word}`);
}
if (scanned === 0) {
  console.error('No client bundle found. Run `next build` first.');
  process.exit(2);
}
if (hits.length) {
  console.error(`Server-only content found in the client bundle:\n${hits.join('\n')}`);
  process.exit(1);
}
console.log(`Client bundle clean: ${scanned} files scanned, ${forbidden.length} patterns.`);

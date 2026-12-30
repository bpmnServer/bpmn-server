#!/usr/bin/env node
// A vendored copy of @omnibuilder/ui checks itself: `node <copy>/verify.mjs` (copied there as verify.mjs by
// scripts/vendor.mjs). Every file VENDOR.json lists is there with its sha256, and no other file is: the copy is the
// release unchanged. A product runs it in its tests; it needs nothing but Node.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

/** The problems of the copy in `dir`, each said plainly; none when it is the release unchanged. */
export function verify(dir) {
  let record;
  try { record = JSON.parse(fs.readFileSync(path.join(dir, 'VENDOR.json'), 'utf8')); } catch { return [`${dir}: no VENDOR.json`]; }
  const problems = [];
  const listed = record.files || {};
  for (const [rel, hash] of Object.entries(listed)) {
    const file = path.join(dir, rel);
    if (!fs.existsSync(file)) { problems.push(`${rel}: missing`); continue; }
    if (crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== hash) problems.push(`${rel}: changed`);
  }
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(r);
      else if (!(r in listed) && r !== 'VENDOR.json' && r !== 'verify.mjs') problems.push(`${r}: not in the release`);
    }
  };
  walk('');
  if (problems.length === 0 && record.version && path.basename(path.resolve(dir)) !== record.version) problems.push(`the folder is not named for its version, ${record.version}`);
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const problems = verify(dir);
  let record = {}; try { record = JSON.parse(fs.readFileSync(path.join(dir, 'VENDOR.json'), 'utf8')); } catch { /* said */ }
  if (problems.length) { console.error(`${record.name || 'the copy'} ${record.version || ''}: not the release unchanged\n${problems.map((p) => `  ${p}`).join('\n')}`); process.exit(1); }
  console.log(`${record.name} ${record.version}: the release unchanged (${record.tag || `commit ${String(record.commit).slice(0, 8)}, untagged`})`);
}

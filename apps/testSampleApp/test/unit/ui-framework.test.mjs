// OWF takes the Omnibuilder UI framework (@omnibuilder/ui) as a copy by version, and depends on no other product
// (the framework's docs/versions.md and architecture.md, 1).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../packages/bpmn-web');
const vendor = path.join(web, 'ui', 'vendor', 'omnibuilder-ui');

test('each copy of @omnibuilder/ui under ui/vendor/ is its release unchanged', () => {
  const versions = fs.readdirSync(vendor).filter((v) => fs.statSync(path.join(vendor, v)).isDirectory());
  assert.ok(versions.length >= 1, 'a copy is there');
  for (const v of versions) {
    const out = execFileSync(process.execPath, [path.join(vendor, v, 'verify.mjs')], { encoding: 'utf8' });
    assert.match(out, /the release unchanged/, v);
  }
});

/** The specifiers a module imports or requires. */
function importsOf(text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const out = [];
  for (const re of [/\bimport\s+(?:[\w*{}\s,$]+\s+from\s+)?['"]([^'"]+)['"]/g, /\bexport\s+[\w*{}\s,$]+\s+from\s+['"]([^'"]+)['"]/g, /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g, /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g]) {
    for (const m of code.matchAll(re)) out.push(m[1]);
  }
  return out;
}
function modules(dir) {
  const out = [];
  for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['node_modules', 'dist', 'vendor'].includes(e.name)) out.push(...modules(abs)); }
    else if (/\.(m?js|ts|tsx)$/.test(e.name) && !/\.min\.js$/.test(e.name)) out.push(abs);
  }
  return out;
}

test('bpmn-web imports no other product: nothing of MDE (its runtime, pages or Workbench), and the framework only through its copy', () => {
  const problems = [];
  for (const folder of ['src', 'ui', 'modeler/src', 'scripts']) {
    for (const file of modules(path.join(web, folder))) {
      for (const spec of importsOf(fs.readFileSync(file, 'utf8'))) {
        if (/^@omnibuilder\//.test(spec) || /(^|\/)mde\/packages\//.test(spec)) problems.push(`${path.relative(web, file)}: ${spec}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

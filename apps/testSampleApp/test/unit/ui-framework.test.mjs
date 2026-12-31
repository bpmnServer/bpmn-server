// OWF takes the Omnibuilder UI framework (@omnibuilder/ui) as a copy by version, and depends on no other product
// (the framework's docs/versions.md and architecture.md, 1). Its styles are on the framework's design tokens: no CSS
// file of OWF's own has a raw colour (the framework's plan, phase 1), and every page loads the tokens from the copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../packages/bpmn-web');
const vendor = path.join(web, 'ui', 'vendor', 'omnibuilder-ui');

/** The copy OWF uses: the one version under ui/vendor/omnibuilder-ui/. */
const VERSION = '0.14.0';
const TOKENS = `/ui/vendor/omnibuilder-ui/${VERSION}/src/tokens/tokens.css`;
const ALIASES = '/ui/theme/owf.css';

test('each copy of @omnibuilder/ui under ui/vendor/ is its release unchanged', () => {
  const versions = fs.readdirSync(vendor).filter((v) => fs.statSync(path.join(vendor, v)).isDirectory());
  assert.ok(versions.length >= 1, 'a copy is there');
  for (const v of versions) {
    const out = execFileSync(process.execPath, [path.join(vendor, v, 'verify.mjs')], { encoding: 'utf8' });
    assert.match(out, /the release unchanged/, v);
  }
});

test(`the copy in use is ${VERSION}, and no other is kept (a copy nothing uses is removed)`, () => {
  assert.deepEqual(fs.readdirSync(vendor).filter((v) => fs.statSync(path.join(vendor, v)).isDirectory()), [VERSION]);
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

// ---- the design tokens ----

/** OWF's own style sheets: each on the tokens, no raw colour. */
const OWN = [
  // the /ui/ shell, its pages and the Task List
  'ui/ui.css', 'ui/form.css', 'ui/tree.css', 'ui/theme/owf.css',
  // OWF's pages as plugins of the host app (ui/plugins/)
  'ui/plugins/catalog/catalog.css', 'ui/plugins/welcome/welcome.css', 'ui/plugins/tasks/tasks.css', 'ui/plugins/cases/cases.css',
  'ui/page/analytics.css', 'ui/page/catalog.css', 'ui/page/design.css', 'ui/page/designer.css',
  'ui/page/page-customizer.css', 'ui/page/panels.css', 'ui/page/widgets.css',
  'ui/tasks/tasklist.css',
  // the editors' chrome and the marks we draw on a diagram (built into public/modeler/)
  'modeler/src/modeler.css', 'modeler/src/decision.css', 'modeler/src/instance/instance.css',
  'modeler/src/instance/timeline.css', 'modeler/src/report/report.css', 'modeler/src/simulation/simulation.css',
  // the pug pages' own sheets, and the one that puts their libraries on the tokens
  'public/stylesheets/app.css', 'public/stylesheets/dashboards.css', 'public/stylesheets/embed.css',
  'public/stylesheets/environment.css', 'public/stylesheets/guide.css', 'public/stylesheets/instance-details.css',
  'public/stylesheets/integration.css', 'public/stylesheets/label-filter.css', 'public/stylesheets/list-columns.css',
  'public/stylesheets/main.css', 'public/stylesheets/workbench-home.css', 'public/stylesheets/workflow.css',
  'public/stylesheets/tokens-override.css',
  'public/query.css',
];

/** Style sheets that are not ours: left as they ship (their colours, where they show, come from tokens-override.css,
 *  ui/theme/owf.css's bpmn-io variables, or a diagram kept light). A path ending in / is a folder. */
const THIRD_PARTY = {
  'ui/vendor/': 'the UI framework\'s copy (@omnibuilder/ui): the tokens themselves, checked by its verify.mjs',
  'ui/page/vendor/properties-panel.css': '@bpmn-io/properties-panel\'s sheet, copied for the catalog\'s editor; its --bio-* variables are set from the tokens in ui/theme/owf.css',
  'public/stylesheets/bootstrap.min.css': 'Bootstrap 3, as it ships (the pug pages); covered by tokens-override.css',
  'public/stylesheets/bootstrap-theme.min.css': 'Bootstrap 3\'s theme, as it ships; its gradients taken off by tokens-override.css',
  'public/stylesheets/jquery-ui.css': 'jQuery UI, as it ships; covered by tokens-override.css',
  'public/stylesheets/jquery-ui.theme.css': 'jQuery UI\'s theme, as it ships; covered by tokens-override.css',
  'public/stylesheets/diagram-js.css': 'diagram-js (bpmn-js), the pug pages\' diagrams: a diagram keeps bpmn-js\'s colours',
  'public/stylesheets/bpmn/': 'bpmn-js, diagram-js and bpmn-font as they ship (the classic editor\'s copies)',
  'public/vendor/': 'bpmn-js, diagram-js, bpmn-js-properties-panel and bpmn-font as they ship (the classic editor)',
  'public/bpmn-font/': 'bpmn-font as it ships (icon glyphs; no colour)',
  'public/modeler/': 'built by modeler/build.mjs (not in git): bpmn-js\'s and dmn-js\'s sheets with ours from modeler/src, which are checked',
};

/** Raw colours left in OWF's own sheets, each with its reason. Keep this short. */
const EXCEPTIONS = [
  { file: 'modeler/src/simulation/simulation.css', value: 'hsl(…)', text: /^background: hsl\(var\(--h, 210\) 55% 42%\)$/,
    why: 'a person\'s avatar on the close-up: a hue worked out from their name (stage.js sets --h), data and not a theme colour; white initials read on it in both themes' },
];

function cssFiles(dir, rel = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { if (!['node_modules', 'dist'].includes(e.name)) out.push(...cssFiles(dir, r)); }
    else if (e.name.endsWith('.css')) out.push(r);
  }
  return out;
}
const thirdParty = (f) => Object.keys(THIRD_PARTY).find((k) => (k.endsWith('/') ? f.startsWith(k) : f === k));
const { rawColors } = await import(pathToFileURL(path.join(vendor, VERSION, 'src', 'tools', 'raw-colors.js')).href);

test('every style sheet in bpmn-web is either OWF\'s own (on the tokens) or a third party\'s, with a reason', () => {
  const unknown = cssFiles(web).filter((f) => !OWN.includes(f) && !thirdParty(f));
  assert.deepEqual(unknown, [], 'a new sheet: add it to OWN (and put it on the tokens), or to THIRD_PARTY with a reason');
  for (const f of OWN) assert.ok(fs.existsSync(path.join(web, f)), `${f} is listed but not there`);
  for (const f of OWN) assert.ok(!thirdParty(f), `${f} is listed both as ours and as a third party's`);
});

test('no CSS file of OWF\'s own has a raw colour outside the tokens (the exceptions named, with their reasons)', () => {
  const found = [];
  const used = new Set();
  for (const f of OWN) {
    for (const c of rawColors(fs.readFileSync(path.join(web, f), 'utf8'))) {
      const ex = EXCEPTIONS.find((e) => e.file === f && e.value === c.value && e.text.test(c.text));
      if (ex) { used.add(ex); continue; }
      found.push(`${f}:${c.line}  ${c.text}  (${c.value})`);
    }
  }
  assert.deepEqual(found, [], 'use a token: var(--ui-color-…), or an alias in ui/theme/owf.css made from tokens');
  assert.deepEqual(EXCEPTIONS.filter((e) => !used.has(e)).map((e) => e.file), [], 'an exception no longer needed: take it out');
});

test('OWF\'s aliases (ui/theme/owf.css) are made only from the tokens', () => {
  const css = fs.readFileSync(path.join(web, 'ui/theme/owf.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const defs = [...css.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)];
  assert.ok(defs.length > 0);
  for (const [, name, value] of defs) {
    const rest = value.replace(/var\(--(?:ui|owf)-[\w-]+\)/g, '').replace(/color-mix\(in srgb,|transparent|\d+(\.\d+)?%|[(),\s]/g, '');
    assert.equal(rest, '', `${name}: ${value.trim()}`);
  }
});

test('every page loads the tokens from the copy, then OWF\'s aliases, before its other style sheets', () => {
  const pages = [
    // the /ui/ shell and its pages
    'ui/index.html', 'ui/page/index.html', 'ui/page/analytics.html', 'ui/page/design.html', 'ui/page/page-customizer.html',
    'ui/tasks/index.html', 'public/query.html',
    // the pug pages: every layout's head (base.pug), the editors, the classic editor, the instance viewer
    'src/views/includes/head.pug', 'src/views/modeler.pug', 'src/views/decision.pug', 'src/views/modeler-classic.pug',
    'src/views/InstanceViewer.ts',
  ];
  for (const p of pages) {
    const text = fs.readFileSync(path.join(web, p), 'utf8');
    const sheets = [...text.matchAll(/(?:rel=["']stylesheet["'][^\n]*?href=|href=)(?:asset\()?["']([^"']+\.css)["']/g)].map((m) => m[1]);
    assert.equal(sheets[0], TOKENS, `${p}: the tokens first (${sheets.join(', ')})`);
    assert.equal(sheets[1], ALIASES, `${p}: OWF's aliases second`);
  }
  assert.ok(fs.existsSync(path.join(web, TOKENS.replace(/^\/ui\//, 'ui/'))), 'the copy has tokens.css');
  // the libraries' colours: the override sheet after them, wherever Bootstrap is loaded
  for (const p of ['src/views/includes/head.pug', 'src/views/modeler-classic.pug', 'src/views/InstanceViewer.ts']) {
    const text = fs.readFileSync(path.join(web, p), 'utf8');
    const at = (s) => text.lastIndexOf(s);
    assert.ok(at('tokens-override.css') > at('bootstrap-theme.min.css') && at('tokens-override.css') > at('jquery-ui.theme.css'), `${p}: tokens-override.css after the libraries`);
  }
  // served to everyone (the sign-in page too), not behind /ui's sign-in
  const app = fs.readFileSync(path.join(web, 'src/app.ts'), 'utf8');
  assert.match(app, /router\.use\('\/ui\/vendor', express\.static/);
  assert.match(app, /router\.use\('\/ui\/theme', express\.static/);
});

test('a diagram keeps bpmn-js\'s colours: its container is kept light in a dark page (data-theme="light")', () => {
  for (const [file, mark] of [
    ['ui/pages/catalog.js', 'id="catalog-figure" data-theme="light"'],
    ['ui/page/catalog.js', 'id="canvas" data-theme="light"'],
    ['ui/tasks/tasklist.js', 'class="diagram" data-theme="light"'],
    ['src/views/modeler.pug', '#js-canvas.modeler-canvas(data-theme="light")'],
    ['src/views/decision.pug', '#js-decision.decision-canvas(data-theme="light")'],
    ['src/views/InstanceDetails.pug', '.instance-diagram(data-theme="light")'],
    ['modeler/src/history/HistoryPanel.js', "'data-theme': 'light'"],
  ]) assert.ok(fs.readFileSync(path.join(web, file), 'utf8').includes(mark), `${file}: ${mark}`);
});

// @features: catalog, ui-shell
// The 3.9 shell (/ui/): its files, the person, and the Workbench's data (the tree, the tests) and runs, for designers.
// The sample file (ui/fixtures/workbench.json) has the shape the server answers: the page reads either.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { startWebApp, why, exitIfAlone } from '../support/webApp.mjs';

const UI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../packages/bpmn-web/ui');
let web, designer, staff;

test.before(async () => {
  web = await startWebApp({ isolated: true });
  designer = await web.login('designer');
  staff = await web.login('staff');
  // a model's scenarios: one that passes, one that fails
  fs.writeFileSync(path.join(web.definitionsPath, 'leave-request.feature'), [
    'Feature: leave-request',
    '  Scenario: It starts and waits',
    '    When @start process:leave-request at element:Requested as :i',
    '    Then @check :i status is "running"',
    '  Scenario: It is over at once',
    '    When @start process:leave-request at element:Requested as :i',
    '    Then @check :i status is "end"', ''].join('\n'));
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('its files, signed in; the person and what they may open', async () => {
  const page = await designer.get('/ui/');
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /shell\.js/);
  assert.equal((await designer.get('/ui/pages/workbench.js')).status, 200);
  const me = JSON.parse((await designer.get('/ui/data/me')).text);
  assert.equal(me.userName, 'designer');
  assert.equal(me.may.design, true);
  assert.equal(JSON.parse((await staff.get('/ui/data/me')).text).may.design, false);
});

test('the Workbench: designers only; the tree by kind, each test with its node and last result', async () => {
  assert.equal((await staff.get('/ui/data/workbench')).status, 403);
  const res = await designer.get('/ui/data/workbench');
  assert.equal(res.status, 200, why(res));
  const data = JSON.parse(res.text);
  assert.deepEqual(data.tree.map(g => g.id), ['processes', 'policies', 'decisions', 'connectors', 'integration']);
  const models = data.tree[0].kids;
  assert.ok(models.length > 0 && models.every(m => m.id === `model:${m.name}` && m.href.startsWith('/model/edit/')));
  assert.ok(data.tests.length > 0, 'the sample app has scenarios');
  for (const t of data.tests) {
    assert.ok(['passed', 'failed', 'not-run'].includes(t.result), t.id);
    assert.ok(data.tree.some(g => g.kids.some(k => k.id === t.node)), `${t.id} is under a node of the tree`);
  }
});

test('each artifact\'s lifecycle: its steps\' states from its check, its tests, its description', async () => {
  const data = JSON.parse((await designer.get('/ui/data/workbench')).text);
  const steps = ['design', 'develop', 'test', 'document', 'review'];
  for (const group of data.tree) for (const a of group.kids) {
    const life = data.lifecycle[a.id];
    assert.ok(life, `${a.id} has a lifecycle`);
    for (const d of steps) assert.ok(['not', 'prog', 'attn', 'done', 'na'].includes(life[d]?.s), `${a.id} ${d}`);
  }
  const model = data.lifecycle['model:leave-request'];
  assert.notEqual(model.test.s, 'not', 'it has scenarios');
  assert.equal(data.lifecycle['model:leave-request'].review.s, 'not', 'no reviews yet');
});

test('run a node\'s tests: the results and the run kept', async () => {
  const before = JSON.parse((await designer.get('/ui/data/workbench')).text);
  const node = before.tests.find(t => t.category === 'process').node;
  const ran = await designer.request('POST', '/ui/data/workbench/run', { json: { node } });
  assert.equal(ran.status, 200, why(ran));
  const after = JSON.parse(ran.text);
  const mine = after.tests.filter(t => t.node === node);
  assert.equal(after.ran.passed + after.ran.failed, mine.length, 'each of its tests ran');
  assert.ok(mine.every(t => t.result !== 'not-run' && t.at));
  assert.equal(after.runs[0].scope, node.slice('model:'.length));
  assert.equal((await staff.request('POST', '/ui/data/workbench/run', { json: { node } })).status, 403);
});

test('the sample file has the shape the server answers', async () => {
  const sample = JSON.parse(fs.readFileSync(path.join(UI, 'fixtures/workbench.json'), 'utf8'));
  const live = JSON.parse((await designer.get('/ui/data/workbench')).text);
  for (const key of ['app', 'tree', 'tests', 'lifecycle', 'runs']) assert.ok(key in sample && key in live, key);
  assert.deepEqual(Object.keys(Object.values(sample.lifecycle)[0]).sort(), Object.keys(Object.values(live.lifecycle)[0]).sort());
  const keys = o => Object.keys(o).filter(k => !['at', 'why', 'instanceId'].includes(k)).sort();
  assert.deepEqual(keys(sample.tests[0]), keys(live.tests[0]));
  assert.deepEqual(Object.keys(sample.tree[0].kids[0]).sort(), Object.keys(live.tree[0].kids[0]).sort());
});

test('Administration: administrators only; the running system, and its acts', async () => {
  const admin = await web.login('admin');
  assert.equal((await designer.get('/ui/data/admin')).status, 403);
  const res = await admin.get('/ui/data/admin');
  assert.equal(res.status, 200, why(res));
  const data = JSON.parse(res.text);
  for (const key of ['server', 'counts', 'failed', 'hung', 'locks', 'outbox', 'users', 'connectors']) assert.ok(key in data, key);
  assert.ok(typeof data.counts.running === 'number' && Array.isArray(data.failed) && Array.isArray(data.outbox.problems));
  const released = await admin.request('POST', '/ui/data/admin/action', { json: { act: 'release' } });
  assert.equal(released.status, 200, why(released));
  assert.equal(JSON.parse(released.text).done, 'All locks released');
  assert.equal((await admin.request('POST', '/ui/data/admin/action', { json: { act: 'nothing' } })).status, 400);
  assert.equal((await designer.request('POST', '/ui/data/admin/action', { json: { act: 'release' } })).status, 403);
  const sample = JSON.parse(fs.readFileSync(path.join(UI, 'fixtures/admin.json'), 'utf8'));
  assert.deepEqual(Object.keys(sample).filter(k => k !== 'about').sort(), Object.keys(data).sort(), 'the sample has the shape');
});

test('today\'s pages framed in the shell: served without their menu bar', async () => {
  assert.equal((await designer.get('/ui/pages/frame.js')).status, 200);
  const alone = await designer.get('/dashboard/settings');
  assert.match(alone.text, /class="navbar/, 'by itself: its menu bar');
  const framed = await designer.get('/dashboard/settings', { headers: { 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'same-origin' } });
  assert.equal(framed.status, 200, why(framed));
  assert.doesNotMatch(framed.text, /class="navbar/, 'framed by this site: none');
});

test("an application's place in the shell (ui-shell.json): its brand, home, sections (pages by group), and only the new pages with classic false", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shell-')), 'ui-shell.json');
  fs.writeFileSync(file, JSON.stringify({
    brand: 'Acme', home: '/acme/', account: '/acme/account', signOut: '/logout', classic: false,
    sections: [
      { title: 'Acme', pages: [{ label: 'Orders', to: '/acme/orders' }, { label: 'Staff only', to: '/acme/staff', groups: ['staff'] }, { label: 'Elsewhere', to: '//evil.example/' }] },
      { title: 'Empty for them', pages: [{ label: 'Managers', to: '/acme/managers', groups: ['manager'] }] },
    ],
  }));
  const before = process.env.UI_SHELL;
  process.env.UI_SHELL = file;
  try {
    const me = JSON.parse((await staff.get('/ui/data/me')).text);
    assert.equal(me.shell.brand, 'Acme');
    assert.equal(me.shell.home, '/acme/');
    assert.equal(me.shell.classic, false);
    assert.deepEqual(me.shell.sections, [{ title: 'Acme', pages: [{ label: 'Orders', to: '/acme/orders' }, { label: 'Staff only', to: '/acme/staff' }] }],
      "a page for their groups, not another site's, a section with nothing left for them not there");
    fs.unlinkSync(file);
    assert.equal(JSON.parse((await staff.get('/ui/data/me')).text).shell, null, 'none: the shell is OWF\'s alone');
  }
  finally { if (before === undefined) delete process.env.UI_SHELL; else process.env.UI_SHELL = before; }
});

test("a site that is only a catalog (ui-shell.json): its home a page of the shell's, only the places it names", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shell-')), 'ui-shell.json');
  fs.writeFileSync(file, JSON.stringify({ brand: 'Catalog', home: '#catalog', classic: false, places: ['catalog', 'nowhere'] }));
  const before = process.env.UI_SHELL;
  process.env.UI_SHELL = file;
  try {
    const me = JSON.parse((await designer.get('/ui/data/me')).text);
    assert.equal(me.shell.home, '#catalog');
    assert.deepEqual(me.shell.places, ['catalog'], 'only OWF\'s places, by name');
    fs.writeFileSync(file, JSON.stringify({ home: '#javascript:alert(1)' }));
    assert.equal(JSON.parse((await designer.get('/ui/data/me')).text).shell.home, null, 'a page of the shell\'s by its name only');
  }
  finally { if (before === undefined) delete process.env.UI_SHELL; else process.env.UI_SHELL = before; }
});

test("the catalog: designers only; each model's name, category, keywords, description, scenarios, files; its diagram", async () => {
  fs.writeFileSync(path.join(web.definitionsPath, 'Catalogued.bpmn'), `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="D" targetNamespace="t">
  <bpmn:process id="Catalogued" name="A catalogued model" owf:category="Finance" owf:keywords="invoices, approval" isExecutable="true">
    <bpmn:documentation>What it does.</bpmn:documentation>
    <bpmn:startEvent id="S" /><bpmn:endEvent id="E" /><bpmn:sequenceFlow id="f" sourceRef="S" targetRef="E" />
  </bpmn:process></bpmn:definitions>`);
  fs.writeFileSync(path.join(web.definitionsPath, 'Catalogued.feature'), 'Feature: Catalogued\n  Scenario: It ends\n    When @start process:Catalogued as :i\n');
  assert.equal((await staff.get('/ui/data/catalog')).status, 403);
  const { models } = JSON.parse((await designer.get('/ui/data/catalog')).text);
  const m = models.find(x => x.name === 'Catalogued');
  assert.deepEqual(m, { name: 'Catalogued', title: 'A catalogued model', description: 'What it does.', category: 'Finance',
    keywords: ['invoices', 'approval'], scenarios: ['It ends'], files: ['Catalogued.bpmn', 'Catalogued.feature'] });
  assert.ok(models.every(x => Array.isArray(x.keywords) && x.title), 'every model, keywords or none');
  // its diagram, drawn from its layout (a model with none has no diagram)
  const svg = await designer.get('/ui/data/catalog/diagram/leave-request');
  assert.equal(svg.status, 200, why(svg));
  assert.match(svg.text, /<svg/);
  assert.equal((await designer.get('/ui/data/catalog/diagram/Nothing')).status, 404);
  // the sample file has the shape the server answers
  const sample = JSON.parse(fs.readFileSync(path.join(UI, 'fixtures/catalog.json'), 'utf8'));
  assert.deepEqual(Object.keys(sample.models[0]).sort(), Object.keys(m).sort());
});

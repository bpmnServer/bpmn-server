// @features: catalog, ui-shell, users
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
  // a model's scenarios: one that passes, one that fails (a person starts it: says who)
  fs.writeFileSync(path.join(web.definitionsPath, 'leave-request.feature'), [
    'Feature: leave-request',
    '  Scenario: It starts and waits',
    '    Given user:sam @login',
    '    When @start process:leave-request at element:Requested as :i',
    '    Then @check :i status is "running"',
    '  Scenario: It is over at once',
    '    Given user:sam @login',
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

test("a site's home page (ui-shell.json welcome): what the site is for, its points, its links (the other site too)", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ui-shell-')), 'ui-shell.json');
  const before = process.env.UI_SHELL;
  process.env.UI_SHELL = file;
  try {
    fs.writeFileSync(file, JSON.stringify({ home: '#catalog', welcome: {
      title: 'The model catalog', text: ['Models with their tests.', 'Read them, run them.'], points: ['Find a model', 'Simulate it'],
      links: [{ label: 'Try a model', href: 'https://try.example.com/' }, { label: 'The catalog', href: '#catalog' }, { label: 'bad', href: 'javascript:alert(1)' }, { label: 'none' }],
      start: 'Open the catalog' } }));
    const me = JSON.parse((await designer.get('/ui/data/me')).text);
    assert.deepEqual(me.shell.welcome, { title: 'The model catalog', text: ['Models with their tests.', 'Read them, run them.'], points: ['Find a model', 'Simulate it'],
      links: [{ label: 'Try a model', href: 'https://try.example.com/' }, { label: 'The catalog', href: '#catalog' }], start: 'Open the catalog' }, 'links to web addresses or pages of the shell only');
    // none: no home page
    fs.writeFileSync(file, JSON.stringify({ home: '#catalog' }));
    assert.equal(JSON.parse((await designer.get('/ui/data/me')).text).shell.welcome, null);
    fs.writeFileSync(file, JSON.stringify({ home: '#catalog', welcome: { text: 'one paragraph' } }));
    assert.deepEqual(JSON.parse((await designer.get('/ui/data/me')).text).shell.welcome, { title: null, text: ['one paragraph'], points: [], links: [], start: null });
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
    assert.equal(me.shell.menu, true, 'a menu unless it says not');
    fs.writeFileSync(file, JSON.stringify({ home: '#catalog', classic: false, places: ['catalog'], menu: false }));
    assert.equal(JSON.parse((await designer.get('/ui/data/me')).text).shell.menu, false, 'menu: false (a guest then has none)');
    fs.writeFileSync(file, JSON.stringify({ brand: 'Catalog', home: '#catalog', classic: false, places: ['catalog', 'nowhere'] }));
    // only the new pages: the site's root is the shell (?owf: today's first page still)
    const root = await designer.get('/');
    assert.equal(root.status, 302);
    assert.match(root.headers.get('location') ?? '', /^\/ui\/$/);
    assert.notEqual((await designer.get('/?owf')).status, 302);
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
  fs.writeFileSync(path.join(web.definitionsPath, 'Catalogued.feature'), 'Feature: Catalogued\n  Scenario: It ends\n    Given user:sam @login\n    When @start process:Catalogued as :i\n');
  assert.equal((await staff.get('/ui/data/catalog')).status, 403);
  const { models } = JSON.parse((await designer.get('/ui/data/catalog')).text);
  const m = models.find(x => x.name === 'Catalogued');
  const { features, ...rest } = m;
  assert.deepEqual(rest, { name: 'Catalogued', title: 'A catalogued model', description: 'What it does.', category: 'Finance',
    keywords: ['invoices', 'approval'], scenarios: ['It ends'], policies: [], tested: {}, files: ['Catalogued.bpmn', 'Catalogued.feature'] });
  // the catalog repository keeps a model's description, category and tags in its page's front matter (<name>.md): read
  // there when the model does not say them itself; the model's own win
  fs.writeFileSync(path.join(web.definitionsPath, 'FromPage.bpmn'), `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="D3" targetNamespace="t">
  <bpmn:process id="FromPage" name="From its page" isExecutable="true"><bpmn:startEvent id="S" /></bpmn:process></bpmn:definitions>`);
  fs.writeFileSync(path.join(web.definitionsPath, 'FromPage.md'), `---
type: workflow
title: "From its page"
description: "Says what it does: \\"quoted\\" too."
tags: ["access management", IAM, "approval"]
category: "IT"
objects: [model/subjects/request/request/request.md]
---

# From its page
`);
  fs.writeFileSync(path.join(web.definitionsPath, 'Catalogued.md'), '---\ndescription: "Not this"\ncategory: Other\ntags: [other]\n---\n');
  const read = JSON.parse((await designer.get('/ui/data/catalog')).text).models;
  const fromPage = read.find(x => x.name === 'FromPage');
  assert.deepEqual([fromPage.description, fromPage.category, fromPage.keywords], ['Says what it does: "quoted" too.', 'IT', ['access management', 'IAM', 'approval']]);
  const own = read.find(x => x.name === 'Catalogued');
  assert.deepEqual([own.description, own.category, own.keywords], ['What it does.', 'Finance', ['invoices', 'approval']], 'the model\'s own win');
  // a model that attaches a policy (owf:policy): it, and its files with its tests
  fs.mkdirSync(path.join(web.definitionsPath, 'policies'), { recursive: true });
  fs.writeFileSync(path.join(web.definitionsPath, 'policies', 'Catalog check.rules'), 'Policy: Catalog check\n\nRule: Who\n  on <task created>\n  then <assign> to role \"HR\"\n');
  fs.writeFileSync(path.join(web.definitionsPath, 'policies', 'Catalog check.rules.feature'), 'Feature: Catalog check\n');
  fs.writeFileSync(path.join(web.definitionsPath, 'CatalogPolicy.bpmn'), `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="D2" targetNamespace="t">
  <bpmn:process id="CatalogPolicy" isExecutable="true"><bpmn:startEvent id="S" /><bpmn:userTask id="T" owf:policy="Catalog check, Not there" /><bpmn:endEvent id="E" />
    <bpmn:sequenceFlow id="f1" sourceRef="S" targetRef="T" /><bpmn:sequenceFlow id="f2" sourceRef="T" targetRef="E" /></bpmn:process></bpmn:definitions>`);
  const withPolicy = JSON.parse((await designer.get('/ui/data/catalog')).text).models.find(x => x.name === 'CatalogPolicy');
  assert.deepEqual(withPolicy.policies, ['Catalog check'], 'the ones there');
  // the policies, each with what it says it is (the comment above "Policy:") and the models that attach it
  fs.writeFileSync(path.join(web.definitionsPath, 'policies', 'Catalog check.rules'),
    '# Who checks the catalog: HR.\n# Attached to CatalogPolicy.\nPolicy: Catalog check\n\nRule: Who\n  on <task created>\n  then <assign> to role "HR"\n');
  fs.writeFileSync(path.join(web.definitionsPath, 'policies', 'Catalog check.rules.feature'),
    'Feature: Catalog check\n  Scenario: HR has it\n    Given a task with "x" = 1\n    When the task is created\n    Then it is assigned to "HR"\n\n'
    + '  Scenario: Not someone else\n    Given a task with "x" = 1\n    When the task is created\n    Then it is assigned to "Ops"\n');
  const listed = JSON.parse((await designer.get('/ui/data/catalog')).text).policies.find(x => x.name === 'Catalog check');
  assert.deepEqual(listed, { name: 'Catalog check', description: 'Who checks the catalog: HR. Attached to CatalogPolicy.', models: ['CatalogPolicy'] });
  // one policy: its rules, its tests run here (each scenario passed or not, why), the models that attach it, its files
  const policy = JSON.parse((await designer.get('/ui/data/catalog/policy/' + encodeURIComponent('Catalog check'))).text);
  assert.equal(policy.name, 'Catalog check');
  assert.match(policy.source, /Rule: Who/);
  assert.deepEqual(policy.models, [{ name: 'CatalogPolicy', title: 'CatalogPolicy' }]);
  assert.deepEqual(policy.tests.scenarios.map(x => [x.name, x.passed]), [['HR has it', true], ['Not someone else', false]]);
  assert.match(policy.tests.scenarios[1].failures.join(' '), /Ops/);
  assert.deepEqual(policy.files, ['policies/Catalog check.rules', 'policies/Catalog check.rules.feature']);
  assert.equal((await designer.get('/ui/data/catalog/policy/Nothing')).status, 404);
  assert.equal((await designer.get('/ui/data/catalog/policy/' + encodeURIComponent('../Catalogued'))).status, 404);
  // its history: its kept versions, as a model's (policies/.history/<name>/)
  assert.deepEqual(JSON.parse((await designer.get('/ui/data/catalog/policy-history/' + encodeURIComponent('Catalog check'))).text).versions, []);
  const keptPolicy = path.join(web.definitionsPath, 'policies', '.history', 'Catalog check');
  fs.mkdirSync(keptPolicy, { recursive: true });
  fs.writeFileSync(path.join(keptPolicy, '0001.catalog%20abc1234.bpmn'), 'Policy: Catalog check (first)');
  assert.deepEqual(JSON.parse((await designer.get('/ui/data/catalog/policy-history/' + encodeURIComponent('Catalog check'))).text).versions.map(v => [v.version, v.savedBy]), [[1, 'catalog abc1234']]);
  assert.equal((await designer.get('/ui/data/catalog/policy-history/' + encodeURIComponent('Catalog check') + '/1')).text, 'Policy: Catalog check (first)');
  assert.equal((await designer.get('/ui/data/catalog/policy-history/' + encodeURIComponent('Catalog check') + '/2')).status, 404);
  assert.equal((await designer.get('/ui/data/catalog/policy-history/Nothing')).status, 404);
  fs.rmSync(path.join(web.definitionsPath, 'policies', '.history'), { recursive: true, force: true });
  assert.deepEqual(withPolicy.files, ['CatalogPolicy.bpmn', 'policies/Catalog check.rules', 'policies/Catalog check.rules.feature']);
  const rules = await designer.get('/ui/data/catalog/file/' + encodeURIComponent('policies/Catalog check.rules'));
  assert.equal(rules.status, 200);
  assert.match(rules.text, /Policy: Catalog check/);
  assert.equal((await designer.get('/ui/data/catalog/file/' + encodeURIComponent('policies/../Catalogued.bpmn'))).status, 404);
  assert.equal((await designer.get('/ui/data/catalog/file/' + encodeURIComponent('policies/x.bpmn'))).status, 404);
  assert.ok(Array.isArray(features) && features.length > 0, 'the BPMN features it uses');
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

test('guests (GUEST_ACCESS): a visitor not signed in reaches the shell and its catalog, nothing else; without it, sign in', async () => {
  const before = process.env.GUEST_ACCESS;
  try {
    const visitor = web.client();
    process.env.GUEST_ACCESS = 'true';
    const me = JSON.parse((await visitor.get('/ui/data/me')).text);
    assert.equal(me.guest, true);
    assert.deepEqual([me.may.design, me.may.catalog, me.may.administer], [false, true, false]);
    assert.equal((await visitor.get('/ui/data/catalog')).status, 200);
    assert.equal((await visitor.get('/ui/')).status, 200);
    for (const url of ['/ui/data/workbench', '/ui/data/admin', '/ui/tasks/', '/model/list', '/dashboard', '/instanceDetails?id=x']) {
      const res = await visitor.get(url);
      assert.equal(res.status, 302, url);
      assert.match(res.location, /\/login$/, url);
    }
    delete process.env.GUEST_ACCESS;
    const res = await web.client().get('/ui/data/catalog');
    assert.equal(res.status, 302, 'no guests: sign in');
  }
  finally { if (before === undefined) delete process.env.GUEST_ACCESS; else process.env.GUEST_ACCESS = before; }
});

test("the catalog's files, a model as an OWF package, and Simulate: one scenario run apart, its steps in order, nothing kept", async () => {
  // Catalogued (written by the test above) and its feature
  const file = await designer.get('/ui/data/catalog/file/Catalogued.bpmn');
  assert.equal(file.status, 200);
  assert.match(file.text, /A catalogued model/);
  assert.equal((await designer.get('/ui/data/catalog/file/..%2Fsecret.bpmn')).status, 404);
  assert.equal((await designer.get('/ui/data/catalog/file/x.txt')).status, 404);
  const pkg = await designer.get('/ui/data/catalog/package/Catalogued');
  assert.equal(pkg.status, 200);
  assert.match(pkg.headers.get('content-type') ?? '', /zip/);
  const cases = (await web.server?.dataStore?.findInstances?.({ name: 'Catalogued' }, 'summary').catch?.(() => null)) ?? null;
  const sim = await designer.request('POST', '/ui/data/catalog/simulate', { json: { name: 'Catalogued', scenario: 'It ends' } });
  assert.equal(sim.status, 200, why(sim));
  assert.equal(sim.body.scenario, 'It ends');
  assert.equal(sim.body.ok, true, JSON.stringify(sim.body));
  assert.deepEqual(sim.body.steps.filter(s => !/Flow/.test(s.type)).map(s => s.elementId), ['S', 'E']);
  if (cases) assert.equal(((await web.server.dataStore.findInstances({ name: 'Catalogued' }, 'summary')) ?? []).length, cases.length, 'no case kept');
  assert.equal((await designer.request('POST', '/ui/data/catalog/simulate', { json: { name: 'Nothing', scenario: 'x' } })).status, 404);

  // the run, as a case's page shows one: its Simulate (started with ?simulate), its items; read-only, no guide
  assert.ok(sim.body.runId, 'the run kept a while for its page');
  const page = await designer.get(`/ui/data/catalog/run/${sim.body.runId}?simulate`);
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /Scenario run/);
  assert.match(page.text, /id="startSimulation"/);
  assert.match(page.text, /nothing kept/);
  assert.doesNotMatch(page.text, /href="\/guide\//, 'a guest of the catalog cannot open the guide');
  const normalized = await designer.get(`/ui/data/catalog/run/${sim.body.runId}?format=json`);
  assert.equal(normalized.status, 200, why(normalized));
  const modelViewRun = JSON.parse(normalized.text);
  assert.deepEqual(Object.keys(modelViewRun.selectedRun).sort(), ['data', 'id', 'instance', 'items', 'logs', 'rationale', 'stories', 'timeline']);
  assert.equal(modelViewRun.kind, 'simulation');
  assert.ok(Array.isArray(modelViewRun.selectedRun.items));
  assert.equal((await designer.get('/ui/data/catalog/run/not-a-run')).status, 404);
  // the Report tab: the editor's report of the model
  const report = await designer.get('/ui/data/catalog/report/Catalogued');
  assert.equal(report.status, 200);
  assert.match(report.text, /data-report-source="model-report"/);
  assert.match(report.text, /A catalogued model/);
  assert.equal((await designer.get('/ui/data/catalog/report/Nothing')).status, 404);
  // taking a model: its package for an install you have, installing OWF (@omniworkflow/owf), or contributing (the
  // catalog's GitHub upload page); one part, or all
  const take = await designer.get('/ui/data/catalog/take/Catalogued');
  assert.equal(take.status, 200);
  assert.match(take.text, /data\/catalog\/package\/Catalogued/);
  assert.match(take.text, /npx @omniworkflow\/owf init my-workflows/);
  assert.match(take.text, /npx bpmn-server init my-workflows/, 'the older name works too');
  assert.match(take.text, /github\.com\/omniWorkflow\/catalog\/upload\/main\/models/);
  const install = (await designer.get('/ui/data/catalog/take/Catalogued?part=install')).text;
  assert.match(install, /my-workflows\/processes\/Catalogued\.bpmn/);
  assert.doesNotMatch(install, /upload\/main\/models/, 'Install alone');
  const contribute = (await designer.get('/ui/data/catalog/take/Catalogued?part=contribute&yours')).text;
  assert.match(contribute, /A new model/);
  assert.match(contribute, /A change to A catalogued model/, 'or a change to this one');
  assert.match(contribute, /edit\/main\/models\/Catalogued\.feature/, 'its tests changed on GitHub itself');
  assert.equal((await designer.get('/ui/data/catalog/take/Nothing')).status, 404);
  // the History tab: the model's versions, as the engine keeps them (.history/<name>/, the editor's History tab's), not git
  assert.deepEqual(JSON.parse((await designer.get('/ui/data/catalog/history/Catalogued')).text).versions, [], 'none kept yet');
  const kept = path.join(web.definitionsPath, '.history', 'Catalogued');
  fs.mkdirSync(kept, { recursive: true });
  fs.writeFileSync(path.join(kept, '0001.catalog%20abc1234.bpmn'), '<first/>');
  fs.writeFileSync(path.join(kept, '0002.bpmn'), '<second/>');
  const { versions } = JSON.parse((await designer.get('/ui/data/catalog/history/Catalogued')).text);
  assert.deepEqual(versions.map(v => [v.version, v.savedBy]), [[2, undefined], [1, 'catalog abc1234']], 'newest first, with who kept it');
  assert.ok(versions.every(v => !Number.isNaN(Date.parse(v.savedAt))));
  // a version, to read: the model as it was
  const first = await designer.get('/ui/data/catalog/history/Catalogued/1');
  assert.equal(first.status, 200);
  assert.equal(first.text, '<first/>');
  assert.equal((await designer.get('/ui/data/catalog/history/Catalogued/9')).status, 404);
  assert.equal((await designer.get('/ui/data/catalog/history/Catalogued/x')).status, 404);
  assert.equal((await designer.get('/ui/data/catalog/history/Nothing')).status, 404);
  fs.rmSync(kept, { recursive: true, force: true });
});

test("a shipped catalog's test cases: Simulate shows the recorded run while its model is unchanged, and runs it again when it is not", async () => {
  // a release bundle's run of Catalogued's scenario (test-cases/<model>/<scenario>.json, bpmn-web's own test-case file)
  const crypto = await import('node:crypto');
  const source = fs.readFileSync(path.join(web.definitionsPath, 'Catalogued.bpmn'), 'utf8');
  const folder = path.join(web.definitionsPath, 'test-cases', 'Catalogued');
  fs.mkdirSync(folder, { recursive: true });
  const recorded = (modelHash) => fs.writeFileSync(path.join(folder, 'It ends.json'), JSON.stringify({
    format: 'owf-test-case', version: 1, model: 'Catalogued', scenario: 'It ends', ranAt: '2026-12-01T10:00:00.000Z', ok: true, error: null,
    modelHash, source, instance: { id: 'recorded-1', name: 'Catalogued', status: 'end', data: {}, logs: [{ message: 'as shipped' }],
      items: [{ id: 'a', seq: 0, elementId: 'S', type: 'bpmn:StartEvent', status: 'end' }, { id: 'b', seq: 1, elementId: 'Shipped', name: 'As shipped', type: 'bpmn:Task', status: 'end' }] } }));
  try {
    recorded(crypto.createHash('sha256').update(source).digest('hex'));
    const m = JSON.parse((await designer.get('/ui/data/catalog')).text).models.find(x => x.name === 'Catalogued');
    assert.deepEqual(m.tested, { 'It ends': { ok: true, ranAt: '2026-12-01T10:00:00.000Z', current: true } }, 'the list says how each scenario last ran');
    const sim = await designer.request('POST', '/ui/data/catalog/simulate', { json: { name: 'Catalogued', scenario: 'It ends' } });
    assert.equal(sim.status, 200, why(sim));
    assert.deepEqual(sim.body.recorded, { ranAt: '2026-12-01T10:00:00.000Z' });
    assert.deepEqual(sim.body.steps.map(s => s.elementId), ['S', 'Shipped'], 'the shipped run, not a new one');
    // a try site's visitor (GUEST_ACCESS=viewer) simulates too: running saves nothing
    const guests = process.env.GUEST_ACCESS;
    process.env.GUEST_ACCESS = 'viewer';
    try {
      const visitor = web.client();
      await visitor.get('/ui/data/me');
      const seen = await visitor.request('POST', '/ui/data/catalog/simulate', { json: { name: 'Catalogued', scenario: 'It ends' } });
      assert.equal(seen.status, 200, why(seen));
    } finally { if (guests === undefined) delete process.env.GUEST_ACCESS; else process.env.GUEST_ACCESS = guests; }
    const run = JSON.parse((await designer.get(`/ui/data/catalog/run/${sim.body.runId}?format=json`)).text);
    assert.deepEqual(run.selectedRun.logs.map(l => l.message), ['as shipped'], 'with its logs');
    // asked for a live run, or the model changed since: it runs again
    const live = await designer.request('POST', '/ui/data/catalog/simulate', { json: { name: 'Catalogued', scenario: 'It ends', live: true } });
    assert.equal(live.body.recorded, undefined);
    assert.deepEqual(live.body.steps.filter(s => !/Flow/.test(s.type)).map(s => s.elementId), ['S', 'E']);
    recorded('an older model');
    const stale = await designer.request('POST', '/ui/data/catalog/simulate', { json: { name: 'Catalogued', scenario: 'It ends' } });
    assert.equal(stale.body.recorded, undefined, 'a run of an older model is not shown as this one');
    assert.equal(JSON.parse((await designer.get('/ui/data/catalog')).text).models.find(x => x.name === 'Catalogued').tested['It ends'].current, false);
  }
  finally { fs.rmSync(path.join(web.definitionsPath, 'test-cases', 'Catalogued'), { recursive: true, force: true }); }
});

test('oneScenario: the lines before the first scenario, and the one named', async () => {
  const { oneScenario } = await import('../../../../packages/bpmn-web/dist/routes/ui.js');
  const source = 'Feature: F\n  Background:\n    Given x\n  Scenario: One\n    When a\n  Scenario: Two\n    When b\n';
  assert.equal(oneScenario(source, 'Two'), 'Feature: F\n  Background:\n    Given x\n  Scenario: Two\n    When b\n');
  assert.match(oneScenario(source, 'none'), /Scenario: One/, 'none named: the first');
  // a scenario's tags are its own: the first's not in the header, the next's not left at the end (the parser refused a
  // tag at the end of the text: the catalog's Simulate answered 500 for each tagged scenario but the last)
  const tagged = 'Feature: F\n\n  @generated\n  Scenario: One\n    When a\n\n  @generated\n  Scenario: Two\n    When b\n';
  assert.equal(oneScenario(tagged, 'One'), 'Feature: F\n\n  @generated\n  Scenario: One\n    When a\n');
  assert.equal(oneScenario(tagged, 'Two'), 'Feature: F\n\n  @generated\n  Scenario: Two\n    When b\n');
});

test("Try: a site that names a catalog (CATALOG_URL) takes a model from it into its own, its tests too, and opens it", async () => {
  const before = { catalog: process.env.CATALOG_URL, guests: process.env.GUEST_ACCESS };
  try {
    process.env.CATALOG_URL = path.join(os.tmpdir(), 'no-catalog-here') + path.sep;
    assert.equal((await designer.get('/model/from-catalog?name=Catalogued')).status, 404, 'a catalog not there: none taken');
    // this server is the catalog too (its catalog.json): its catalog's files are open to guests
    process.env.CATALOG_URL = web.client().base;
    process.env.GUEST_ACCESS = 'true';
    const json = await web.client().get('/catalog.json');
    assert.equal(json.status, 307);
    assert.match(json.location, /\/ui\/catalog\.json$/);
    const listed = JSON.parse((await web.client().get('/ui/catalog.json')).text);
    assert.equal(listed.format, 'bpmn-server-catalog');
    const entry = listed.entries.find(e => e.name === 'Catalogued');
    assert.deepEqual([entry?.bpmn, entry?.feature], ['ui/data/catalog/file/Catalogued.bpmn', 'ui/data/catalog/file/Catalogued.feature']);
    fs.renameSync(path.join(web.definitionsPath, 'Catalogued.bpmn'), path.join(web.definitionsPath, 'Catalogued2.bpmn'));
    fs.renameSync(path.join(web.definitionsPath, 'Catalogued.feature'), path.join(web.definitionsPath, 'Catalogued2.feature'));
    const res = await designer.get('/model/from-catalog?name=Catalogued2');
    assert.equal(res.status, 302, why(res));
    assert.match(res.location, /\/model\/edit\/Catalogued2$/);
    // the try site's model editor: Install and Add to catalog (the take page's parts); none without a catalog named
    const editor = (await designer.get('/model/edit/Catalogued')).text;
    assert.match(editor, /href="\/ui\/data\/catalog\/take\/Catalogued\?part=contribute"[^>]*>Add to catalog</);
    assert.match(editor, /href="\/ui\/data\/catalog\/take\/Catalogued\?part=install"/);
    delete process.env.CATALOG_URL;
    assert.doesNotMatch((await designer.get('/model/edit/Catalogued')).text, />Add to catalog</);
    process.env.CATALOG_URL = web.client().base;
    assert.equal((await designer.get('/model/from-catalog?name=..%2Fx')).status, 400);
    assert.equal((await designer.get('/model/from-catalog?name=NotThere')).status, 404);
    // a visitor of a try site (GUEST_ACCESS=viewer): the catalog's model in the editor, saved nowhere; saving asks them to
    // sign in (the editor keeps their change meanwhile)
    process.env.GUEST_ACCESS = 'viewer';
    const visitor = web.client();
    const file = path.join(web.definitionsPath, 'Catalogued2.bpmn');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('What it does.', 'What it does, as the catalog has it.'));
    const at = fs.statSync(file).mtimeMs;
    const taken = await visitor.get('/model/from-catalog?name=Catalogued2');
    assert.equal(taken.status, 302, why(taken));
    assert.equal(taken.location.replace(/^https?:\/\/[^/]+/, ''), '/model/edit/Catalogued2?from=catalog');
    assert.equal(fs.statSync(file).mtimeMs, at, 'nothing saved');
    const page = await visitor.get('/model/edit/Catalogued2?from=catalog');
    assert.equal(page.status, 200, why(page));
    assert.match(page.text, /as the catalog has it/, "the catalog's model");
    const save = await visitor.request('POST', '/model/edit/Catalogued2', { json: { processId: 'Catalogued2', bpmn: '<x/>', svg: '<svg/>' } });
    assert.equal(save.status, 401, 'saving: sign in first');
    // running saves no model: a visitor runs a model's scenarios; a case asks them to sign in
    const ran = await visitor.request('POST', '/model/test/run', { json: { processName: 'Catalogued', all: true } });
    assert.equal(ran.status, 200, why(ran));
    assert.equal((await visitor.request('POST', '/ui/tasks/data/start', { json: { processName: 'Catalogued' } })).status, 401, 'a case: sign in first');
  }
  finally {
    for (const [k, v] of [['CATALOG_URL', before.catalog], ['GUEST_ACCESS', before.guests]]) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});

test('a designer guest (GUEST_ACCESS=designer, a try site): makes and runs models; settings and administration ask to sign in', async () => {
  const before = process.env.GUEST_ACCESS;
  try {
    process.env.GUEST_ACCESS = 'designer';
    const visitor = web.client();
    const me = JSON.parse((await visitor.get('/ui/data/me')).text);
    assert.equal(me.guest, true);
    assert.deepEqual([me.may.design, me.may.administer], [true, false]);
    assert.equal((await visitor.get('/model/list')).status, 200);
    assert.equal((await visitor.get('/ui/data/workbench')).status, 200);
    const settings = await visitor.get('/dashboard/settings');
    assert.equal(settings.status, 302);
    assert.match(settings.location, /\/login$/);
    assert.notEqual((await visitor.get('/ui/data/admin')).status, 200);
  }
  finally { if (before === undefined) delete process.env.GUEST_ACCESS; else process.env.GUEST_ACCESS = before; }
});

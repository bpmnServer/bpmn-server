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
    assert.equal(me.shell.menu, true, 'a menu unless it says not');
    fs.writeFileSync(file, JSON.stringify({ home: '#catalog', classic: false, places: ['catalog'], menu: false }));
    assert.equal(JSON.parse((await designer.get('/ui/data/me')).text).shell.menu, false, 'menu: false (a guest then has none)');
    fs.writeFileSync(file, JSON.stringify({ brand: 'Catalog', home: '#catalog', classic: false, places: ['catalog', 'nowhere'] }));
    // only the new pages: the site's root is the shell (?owf: the person's home on today's pages)
    const root = await designer.get('/');
    assert.equal(root.status, 302);
    assert.match(root.headers.get('location') ?? '', /^\/ui\/$/);
    const classicHome = await designer.get('/?owf');
    assert.equal(classicHome.status, 302);
    assert.match(classicHome.headers.get('location') ?? '', /^\/dashboard\/design$/);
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
  const { features, ...rest } = m;
  assert.deepEqual(rest, { name: 'Catalogued', title: 'A catalogued model', description: 'What it does.', category: 'Finance',
    keywords: ['invoices', 'approval'], scenarios: ['It ends'], policies: [], files: ['Catalogued.bpmn', 'Catalogued.feature'] });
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
  // the index the catalog's list reads: the same models, each with its parts and its scenarios' logs
  const index = JSON.parse((await designer.get('/ui/data/catalog/index')).text);
  assert.equal(index.format, 'owf-catalog-index');
  const entry = index.models.Catalogued;
  assert.deepEqual([entry.title, entry.category, entry.keywords], ['A catalogued model', 'Finance', ['invoices', 'approval']]);
  assert.deepEqual(entry.scenarios, { 'It ends': { log: 'none' } }, 'no log yet');
  assert.deepEqual(entry.parts, { tests: 1, logs: 0, policies: [], mocks: false, diagram: false });
  assert.deepEqual(index.models.CatalogPolicy.parts.policies, ['Catalog check']);
  assert.deepEqual(index.by.category.Finance, ['Catalogued']);
  assert.deepEqual(index.by.policy['Catalog check'], ['CatalogPolicy']);
  assert.equal((await staff.get('/ui/data/catalog/index')).status, 403);
  // the sample file has the shape the server answers
  const sample = JSON.parse(fs.readFileSync(path.join(UI, 'fixtures/catalog/index.json'), 'utf8'));
  assert.deepEqual(Object.keys(sample).sort(), Object.keys(index).sort());
  assert.deepEqual(Object.keys(Object.values(sample.models)[0]).sort(), Object.keys(entry).sort());
  assert.deepEqual(Object.keys(Object.values(sample.models)[0].parts).sort(), Object.keys(entry.parts).sort());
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

test("the catalog's files, a model as an OWF package, and Simulate: a scenario's log played, nothing run", async () => {
  // Catalogued (written by the test above) and its feature
  const file = await designer.get('/ui/data/catalog/file/Catalogued.bpmn');
  assert.equal(file.status, 200);
  assert.match(file.text, /A catalogued model/);
  assert.equal((await designer.get('/ui/data/catalog/file/..%2Fsecret.bpmn')).status, 404);
  assert.equal((await designer.get('/ui/data/catalog/file/x.txt')).status, 404);
  const pkg = await designer.get('/ui/data/catalog/package/Catalogued');
  assert.equal(pkg.status, 200);
  assert.match(pkg.headers.get('content-type') ?? '', /zip/);
  // Simulate reads the log: no log, nothing to play
  const logOf = (scenario, json = true) => designer.get(`/ui/data/catalog/log/Catalogued/${encodeURIComponent(scenario)}${json ? '?format=json' : '?simulate'}`);
  assert.equal((await logOf('It ends')).status, 404);
  assert.equal((await designer.request('POST', '/ui/data/catalog/simulate', { json: { name: 'Catalogued', scenario: 'It ends' } })).status, 404, 'nothing runs a scenario here');
  // its tests run where it is developed, and save the scenario's last run (test-cases/), as the Test tab does
  const { saveTestCases } = await import('../../../../packages/bpmn-web/dist/testing/testCases.js');
  const started = await web.bpmnServer.engine.start('Catalogued', {});
  await saveTestCases(web.definitionsPath, 'Catalogued', [{ name: 'It ends', runs: [{ at: '2026-12-20T09:12:00.000Z', instanceId: started.id, ok: true }] }],
    id => web.bpmnServer.dataStore.findInstance({ id }, 'full'));
  const index = JSON.parse((await designer.get('/ui/data/catalog/index')).text);
  assert.deepEqual(index.models.Catalogued.scenarios['It ends'], { log: 'current', ok: true, ranAt: '2026-12-20T09:12:00.000Z' });
  assert.equal(index.models.Catalogued.parts.logs, 1);
  const played = await logOf('It ends');
  assert.equal(played.status, 200, why(played));
  const log = JSON.parse(played.text);
  assert.equal(log.kind, 'log');
  assert.deepEqual([log.label, log.passed, log.current, log.ranAt], ['It ends', true, true, '2026-12-20T09:12:00.000Z']);
  assert.deepEqual(Object.keys(log.selectedRun).sort(), ['data', 'id', 'instance', 'items', 'logs', 'rationale', 'stories', 'timeline']);
  assert.deepEqual(log.selectedRun.items.filter(i => !/Flow/.test(i.type)).map(i => i.elementId), ['S', 'E'], 'its steps, in order');
  // as a case's page shows a run: its Simulate (started with ?simulate), its items; read-only, no guide
  const page = await logOf('It ends', false);
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /id="startSimulation"/);
  assert.doesNotMatch(page.text, /href="\/guide\//, 'a guest of the catalog cannot open the guide');
  assert.equal((await designer.get('/ui/data/catalog/log/Nothing/x')).status, 404);
  // a path in the names reads no other file: the model's name is its last part, the scenario's made a file name
  assert.equal((await designer.get('/ui/data/catalog/log/Catalogued/..%2F..%2FCatalogued.bpmn')).status, 404);
  // the model changed since: the log is out of date, still read as it ran
  const bpmn = path.join(web.definitionsPath, 'Catalogued.bpmn');
  fs.writeFileSync(bpmn, fs.readFileSync(bpmn, 'utf8') + '\n<!-- changed -->\n');
  assert.equal(JSON.parse((await designer.get('/ui/data/catalog/index')).text).models.Catalogued.scenarios['It ends'].log, 'out of date');
  assert.equal(JSON.parse((await logOf('It ends')).text).current, false);
  // the Report tab: the editor's report of the model; the History tab: its commits (none here: not a git folder of its own)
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
  const history = await designer.get('/ui/data/catalog/history/Catalogued');
  assert.equal(history.status, 200);
  assert.ok(Array.isArray(JSON.parse(history.text).commits));
  assert.equal((await designer.get('/ui/data/catalog/history/Nothing')).status, 404);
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

test("Try: a site that names a catalog (CATALOG_SITE_URL) takes a model from it into its own, its tests too, and opens it", async () => {
  const before = { catalog: process.env.CATALOG_SITE_URL, guests: process.env.GUEST_ACCESS };
  try {
    delete process.env.CATALOG_SITE_URL;
    assert.equal((await designer.get('/model/from-catalog?name=Catalogued')).status, 404, 'no catalog named: none taken');
    // this server is the catalog too: its catalog's files are open to guests
    process.env.CATALOG_SITE_URL = web.client().base;
    process.env.GUEST_ACCESS = 'true';
    fs.renameSync(path.join(web.definitionsPath, 'Catalogued.bpmn'), path.join(web.definitionsPath, 'Catalogued2.bpmn'));
    fs.renameSync(path.join(web.definitionsPath, 'Catalogued.feature'), path.join(web.definitionsPath, 'Catalogued2.feature'));
    const res = await designer.get('/model/from-catalog?name=Catalogued2');
    assert.equal(res.status, 302, why(res));
    assert.match(res.location, /\/model\/edit\/Catalogued2$/);
    // the try site's model editor: Install and Add to catalog (the take page's parts); none without a catalog named
    const editor = (await designer.get('/model/edit/Catalogued')).text;
    assert.match(editor, /href="\/ui\/data\/catalog\/take\/Catalogued\?part=contribute"[^>]*>Add to catalog</);
    assert.match(editor, /href="\/ui\/data\/catalog\/take\/Catalogued\?part=install"/);
    delete process.env.CATALOG_SITE_URL;
    assert.doesNotMatch((await designer.get('/model/edit/Catalogued')).text, />Add to catalog</);
    process.env.CATALOG_SITE_URL = web.client().base;
    assert.equal((await designer.get('/model/from-catalog?name=..%2Fx')).status, 400);
    assert.equal((await designer.get('/model/from-catalog?name=NotThere')).status, 404);
  }
  finally {
    for (const [k, v] of [['CATALOG_SITE_URL', before.catalog], ['GUEST_ACCESS', before.guests]]) if (v === undefined) delete process.env[k]; else process.env[k] = v;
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

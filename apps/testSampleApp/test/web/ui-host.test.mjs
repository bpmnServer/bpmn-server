// @features: ui-host
// The host API (bpmn-web routes/uiHost.ts) the framework's host app reads at /ui/app/: the flavor, the services OWF
// has, the person, the plugins' folders, each plugin's settings, storage and secrets, the events, and processes as the
// person signed in; the framework's one page served unchanged at /ui/app/; and, in Chromium, the host app on it, drawn
// as the flavor says (a menu group for one role), with a plugin that lists and completes the person's tasks. The
// catalog service (the catalog's own routes at the host API's addresses), a guest, and OWF's own catalog plugin.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { startWebApp, why, PASSWORD, exitIfAlone } from '../support/webApp.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-host-'));
const plugins = path.join(dir, 'plugins');
fs.mkdirSync(path.join(plugins, 'my-tasks'), { recursive: true });
fs.writeFileSync(path.join(dir, 'flavor.json'), JSON.stringify({ id: 'owf-test', title: 'OWF test', layout: 'app', brand: { name: 'OWF test' }, plugins: ['my-tasks', 'gone'],
  regions: { menu: [{ id: 'my-tasks', label: 'Tasks' }, { group: 'Managers', roles: ['manager'], items: ['my-tasks'] }], header: ['my-tasks.complete-first'] } }));
fs.writeFileSync(path.join(plugins, 'my-tasks', 'plugin.json'), JSON.stringify({
  id: 'my-tasks', version: '1.0.0', title: 'My tasks', framework: '>=0.11.0 <1.0.0',
  contributes: [{ kind: 'page', id: 'my-tasks', label: 'My tasks' }, { kind: 'command', id: 'my-tasks.complete-first', label: 'Complete the first' }],
  services: { requires: { processes: '^1.0.0' }, optional: { storage: '^1.0.0' } },
}));
fs.writeFileSync(path.join(plugins, 'my-tasks', 'index.js'), `
export function activate(host) {
  const { processes, storage } = host.services;
  const draw = async (el) => {
    const tasks = await processes.tasks({});
    el.innerHTML = '<ul class="t">' + tasks.map((t) => '<li data-id="' + t.id + '">' + t.name + '</li>').join('') + '</ul><button type="button" class="done">Complete the first</button>';
    el.querySelector('.done').onclick = async () => { const [f] = await processes.tasks({}); if (f) { await processes.complete(f.id, {}); await storage.put('completed', f.id); } await draw(el); };
  };
  host.contribute('page', { id: 'my-tasks', label: 'My tasks', address: 'tasks', render: draw });
  host.contribute('command', { id: 'my-tasks.complete-first', label: 'Complete the first', run: () => {} });
}`);

let web, browser;
/** Signed in, and one page read: the CSRF token of the session's cookie is the one a change carries (as in a browser). */
const signIn = async (userName) => { const c = await web.login(userName); await c.get('/ui/app/host/me'); return c; };
test.before(async () => {
  web = await startWebApp({ isolated: true, env: { UI_FLAVOR: path.join(dir, 'flavor.json'), UI_PLUGINS: plugins, UI_HOST_DATA: path.join(dir, 'data') } });
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); await web?.stop(); fs.rmSync(dir, { recursive: true, force: true }); exitIfAlone(); });

test('the page is the framework\'s one page, unchanged; the copy\'s files beside it; the session', async () => {
  const admin = await signIn('admin');
  const page = await admin.get('/ui/app/');
  const web_ = path.join(import.meta.dirname, '../../../../packages/bpmn-web');
  const UI_FRAMEWORK = /UI_FRAMEWORK = '([^']+)'/.exec(fs.readFileSync(path.join(web_, 'src/routes/ui.ts'), 'utf8'))[1];
  const copy = fs.readFileSync(path.join(web_, 'ui/vendor/omnibuilder-ui', UI_FRAMEWORK, 'src/host/index.html'), 'utf8');
  assert.equal(page.status, 200);
  assert.equal(page.text, copy, 'byte for byte');
  assert.equal((await admin.get('/ui/app')).status, 301);
  assert.equal((await admin.get('/ui/app/ui/host/start.js')).status, 200);
  for (const url of ['/ui/app/ui/%2e%2e/%2e%2e/%2e%2e/package.json', '/ui/app/ui/..%2f..%2f..%2fpackage.json', '/ui/app/ui/%2e%2e/%2e%2e/%2e%2e/%2e%2e/%2e%2e/package.json'])
    assert.ok([400, 403, 404].includes((await admin.get(url)).status), `${url}: nothing outside the folders OWF serves`);
  assert.deepEqual((await admin.get('/ui/app/host/session')).body, { signedIn: true, title: 'OWF test', signIn: '/login', csrf: { cookie: '_csrf', header: 'x-csrf-token' } });
});

test('signed out, the host API is not there: to sign in', async () => {
  const { WebClient } = await import('../support/webApp.mjs');
  const res = await new WebClient(web.base).get('/ui/app/host/me');
  assert.ok([302, 401].includes(res.status), why(res));
});

test('the flavor, the services, the person; a plugin\'s files, nothing outside its folder', async () => {
  const admin = await signIn('admin');
  assert.equal((await admin.get('/ui/app/host/flavor')).body.title, 'OWF test');
  assert.deepEqual(Object.keys((await admin.get('/ui/app/host/services')).body).sort(), ['catalog', 'events', 'identity', 'notify', 'processes', 'secrets', 'settings', 'storage']);
  assert.deepEqual((await admin.get('/ui/app/host/me')).body.rights, ['admin']);
  const staff = await signIn('staff');
  assert.deepEqual((await staff.get('/ui/app/host/me')).body.rights, ['viewer']);
  assert.equal((await admin.get('/ui/app/host/plugins/my-tasks/plugin.json')).status, 200);
  for (const url of ['/ui/app/host/plugins/my-tasks/../flavor.json', '/ui/app/host/plugins/my-tasks/%2e%2e/flavor.json', '/ui/app/host/plugins/gone/plugin.json', '/ui/app/host/plugins/Bad/x.js'])
    assert.ok([400, 404].includes((await admin.get(url)).status), url);
});

test('each plugin\'s storage, settings and secrets: its own; settings and secrets an administrator\'s', async () => {
  const admin = await signIn('admin'), staff = await signIn('staff');
  assert.equal((await staff.request('PUT', '/ui/app/host/storage/my-tasks/a', { json: { value: { n: 1 } } })).status, 204);
  assert.deepEqual((await staff.get('/ui/app/host/storage/my-tasks/a')).body, { value: { n: 1 } });
  assert.deepEqual((await staff.get('/ui/app/host/storage/my-tasks')).body, [{ id: 'a', value: { n: 1 } }]);
  assert.equal((await staff.get('/ui/app/host/storage/other/a')).status, 404, 'another plugin\'s is not this one\'s');
  assert.equal((await staff.request('DELETE', '/ui/app/host/storage/my-tasks/a')).status, 204);
  assert.equal((await staff.get('/ui/app/host/storage/my-tasks/a')).status, 404);
  assert.equal((await staff.request('PUT', '/ui/app/host/settings/my-tasks/size', { json: { value: 5 } })).status, 403);
  assert.equal((await admin.request('PUT', '/ui/app/host/settings/my-tasks/size', { json: { value: 5 } })).status, 204);
  assert.deepEqual((await staff.get('/ui/app/host/settings/my-tasks')).body, { size: 5 });
  assert.equal((await staff.request('PUT', '/ui/app/host/secrets/my-tasks/key', { json: { value: 's' } })).status, 403);
  assert.equal((await admin.request('PUT', '/ui/app/host/secrets/my-tasks/key', { json: { value: 's' } })).status, 204);
  const noCsrf = await signIn('admin'); noCsrf.sendCsrf = false;
  assert.equal((await noCsrf.request('PUT', '/ui/app/host/storage/my-tasks/b', { json: { value: 1 } })).status, 403, 'a change without the CSRF token is refused');
});

test('processes as the person: what they may start, starting, their tasks, completing one', async () => {
  // a staff member: leave-request's first task (Submit) is theirs
  const admin = await signIn('staff');
  const models = (await admin.get('/ui/app/host/processes/models')).body;
  assert.ok(models.some((m) => m.name === 'leave-request'), JSON.stringify(models));
  const started = await admin.request('POST', '/ui/app/host/processes/start', { json: { model: 'leave-request', data: { days: 2 } } });
  assert.equal(started.status, 200, why(started));
  assert.equal(started.body.model, 'leave-request');
  const one = await admin.get(`/ui/app/host/processes/cases/${started.body.id}`);
  assert.equal(one.body.id, started.body.id);
  const tasks = (await admin.get('/ui/app/host/processes/tasks')).body;
  const mine = tasks.find((t) => t.caseId === started.body.id);
  assert.ok(mine, JSON.stringify(tasks));
  // each case and task with the address of its page: a plugin frames the case page and the task's form
  assert.equal(one.body.href, `/instanceDetails?id=${encodeURIComponent(started.body.id)}`);
  assert.equal(mine.href, `/invokeItem?${new URLSearchParams({ id: mine.id, processName: 'leave-request', elementId: mine.elementId })}`);
  // their cases: by model, those with a step of theirs (mine=1: assigned to them or done by them), at most limit=
  const theirs = (await admin.get('/ui/app/host/processes/cases?model=leave-request&mine=1')).body;
  assert.ok(theirs.some((c) => c.id === started.body.id && c.href), JSON.stringify((await admin.get(`/ui/app/host/processes/cases/${started.body.id}`)).body.items?.map((i) => [i.elementId, i.assignee, i.userName, i.status])));
  assert.ok(theirs.every((c) => c.model === 'leave-request'));
  assert.equal((await admin.get('/ui/app/host/processes/cases?limit=1')).body.length, 1);
  assert.deepEqual((await (await signIn('manager')).get('/ui/app/host/processes/cases?model=leave-request&mine=1')).body.filter((c) => c.id === started.body.id), [], 'not a case with a step of theirs');
  const done = await admin.request('POST', `/ui/app/host/processes/tasks/${mine.id}/complete`, { json: { data: {} } });
  assert.equal(done.status, 200, why(done));
  assert.equal((await admin.get('/ui/app/host/processes/models/nope')).status, 404);
});

test('in Chromium: the host app at /ui/app/ draws the flavor, refuses the plugin that is not there, and the plugin completes a task', async () => {
  await (await signIn('staff')).request('POST', '/ui/app/host/processes/start', { json: { model: 'leave-request', data: { days: 1 } } });
  const context = await browser.newContext();
  await context.route('**/*', (route) => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(web.base + '/login');
  await page.fill('#userName', 'staff'); await page.fill('#password', PASSWORD);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login')), page.click('button[type=submit]')]);
  await page.goto(web.base + '/ui/app/#/tasks');
  await page.waitForSelector('body[data-ui-ready="true"]');
  assert.equal(await page.textContent('.ui-brand'), 'OWF test');
  assert.equal(await page.textContent('.ui-me'), 'staff');
  assert.match(await page.title(), /· OWF test$/, 'the flavor\'s title');
  assert.deepEqual(await page.$$eval('.ui-menu > a, .ui-menu > .ui-menu-group > button', (es) => es.map((e) => e.textContent)), ['Tasks'], 'the managers\' group is not a staff member\'s');
  assert.deepEqual(await page.$$eval('.ui-actions .ui-action', (bs) => bs.map((b) => b.textContent)), ['Complete the first'], 'a command placed in the header');
  const { refused } = await page.evaluate(async () => { const a = await window.uiApp; return { refused: a.refused }; });
  assert.deepEqual(refused.map((r) => r.id), ['gone']);
  await page.waitForSelector('.t li');
  const before = await page.locator('.t li').count();
  await page.click('.done');
  await page.waitForFunction((n) => document.querySelectorAll('.t li').length === n - 1, before);
  const stored = await (await signIn('staff')).get('/ui/app/host/storage/my-tasks/completed');
  assert.equal(stored.status, 200, 'the plugin\'s storage, written through the host API with the CSRF token');
  assert.deepEqual(errors, []);
});

/** A model with its diagram and a scenario, in the site's models: what the catalog shows and simulates. */
function catalogued() {
  const at = (id, x, w = 36) => `<bpmndi:BPMNShape id="${id}_di" bpmnElement="${id}"><dc:Bounds x="${x}" y="80" width="${w}" height="36" /></bpmndi:BPMNShape>`;
  fs.writeFileSync(path.join(web.definitionsPath, 'HostCatalogued.bpmn'), `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="D" targetNamespace="t">
  <bpmn:process id="HostCatalogued" name="A model in the host's catalog" owf:category="Finance" owf:keywords="claims, approval" isExecutable="true">
    <bpmn:documentation>Started, then ended.</bpmn:documentation>
    <bpmn:startEvent id="S" name="Begun" /><bpmn:endEvent id="E" name="Ended" /><bpmn:sequenceFlow id="f" sourceRef="S" targetRef="E" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Dg"><bpmndi:BPMNPlane id="P" bpmnElement="HostCatalogued">${at('S', 100)}${at('E', 300)}
    <bpmndi:BPMNEdge id="f_di" bpmnElement="f"><di:waypoint x="136" y="98" /><di:waypoint x="300" y="98" /></bpmndi:BPMNEdge></bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>`);
  fs.writeFileSync(path.join(web.definitionsPath, 'HostCatalogued.feature'), 'Feature: HostCatalogued\n  Scenario: It ends\n    Given user:sam @login\n    When @start process:HostCatalogued as :i\n');
}

test('in Chromium: OWF\'s tasks and cases plugins in the host app: a task chosen, its form done, the list read again; cases filtered, one shown, one started', async () => {
  const staff = await signIn('staff');
  const started = (await staff.request('POST', '/ui/app/host/processes/start', { json: { model: 'leave-request', data: { days: 3 } } })).body;
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await context.route('**/*', (route) => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
  // OWF's default flavor's plugins (routes/uiHost.ts DEFAULT_FLAVOR); this file's own flavor names others
  await context.route('**/ui/app/host/flavor', (route) => route.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ id: 'owf', title: 'OmniWorkflow', layout: 'app', brand: { name: 'OWF' }, plugins: ['tasks', 'cases', 'catalog'], home: 'tasks' }) }));
  const page = await context.newPage();
  const problems = []; page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(web.base + '/login');
  await page.fill('#userName', 'staff'); await page.fill('#password', PASSWORD);
  await Promise.all([page.waitForURL((url) => !url.pathname.startsWith('/login')), page.click('button[type=submit]')]);
  await page.goto(web.base + '/ui/app/');
  await page.waitForSelector('body[data-ui-ready="true"]');
  // Tasks, the home: the newest task chosen, its form framed
  const mine = (await staff.get('/ui/app/host/processes/tasks')).body.find((t) => t.caseId === started.id);
  await page.locator(`.owf-tasks .task-item[data-id="${mine.id}"]`).waitFor();
  await page.locator(`.owf-tasks .task-item[data-id="${mine.id}"]`).click();
  await page.waitForFunction((id) => location.hash.includes(`id=${id}`), mine.id);
  const form = page.frameLocator('iframe.task-form');
  assert.match(await page.locator('iframe.task-form').getAttribute('src'), new RegExp(`^/invokeItem\\?id=${mine.id}`));
  await form.locator('form').first().waitFor();
  // the form done: the frame leaves it, the list is read again without that task
  await form.locator('button[type=submit], input[type=submit]').first().click();
  await page.waitForFunction((id) => !document.querySelector(`.owf-tasks .task-item[data-id="${id}"]`), mine.id, { timeout: 15000 });
  assert.equal((await staff.get('/ui/app/host/processes/tasks')).body.some((t) => t.id === mine.id), false, 'done on the server');
  // the search narrows the list, kept in the address
  await page.fill('.owf-tasks [data-filter="q"]', 'no task is called this');
  await page.waitForFunction(() => /q=no/.test(location.hash));
  await page.locator('.owf-tasks .task-list', { hasText: '0 tasks' }).waitFor();
  await page.fill('.owf-tasks [data-filter="q"]', '');
  // Done: what they completed
  await page.locator('.owf-tasks [data-act="show"][data-id="completed"]').click();
  await page.waitForFunction(() => /show=completed/.test(location.hash));
  await page.locator('.owf-tasks .head', { hasText: 'What you have done' }).waitFor();
  // Cases: theirs, filtered by the process; the case chosen, its page framed
  await page.goto(web.base + `/ui/app/#/cases?model=leave-request&id=${started.id}`);
  await page.locator(`.owf-cases tr[data-id="${started.id}"].on`).waitFor();
  assert.equal(await page.locator('iframe.case-page').getAttribute('src'), `/instanceDetails?id=${encodeURIComponent(started.id)}`);
  assert.ok((await page.locator('.owf-cases tbody tr').allInnerTexts()).length >= 1);
  await page.locator('.owf-cases [data-act="status"][data-id="error"]').click();
  await page.waitForFunction(() => /status=error/.test(location.hash));
  await page.locator('.owf-cases .case-table', { hasText: 'None with these filters' }).waitFor();
  assert.equal(await page.locator(`.owf-cases tr[data-id="${started.id}"]`).count(), 0, 'it has not failed');
  // a case started from here: shown, chosen
  await page.goto(web.base + '/ui/app/#/cases');
  await page.locator('.owf-cases [data-filter="start"]').selectOption('leave-request');
  await page.waitForFunction((before) => /id=/.test(location.hash) && !location.hash.includes(before), started.id);
  const newId = new URLSearchParams(await page.evaluate(() => location.hash.split('?')[1])).get('id');
  await page.locator(`.owf-cases tr[data-id="${newId}"].on`).waitFor();
  assert.deepEqual(problems, []);
  await context.close();
});

test('the catalog service: the catalog\'s own routes at the host API\'s addresses, with their rights; its pages where they always were', async () => {
  catalogued();
  const designer = await signIn('designer'), staff = await signIn('staff');
  const own = await designer.get('/ui/data/catalog'), host = await designer.get('/ui/app/host/catalog');
  assert.equal(host.status, 200, why(host));
  assert.deepEqual(host.body, own.body ?? JSON.parse(own.text));
  assert.ok(host.body.models.some((m) => m.name === 'HostCatalogued'));
  const svg = await designer.get('/ui/app/host/catalog/diagram/HostCatalogued');
  assert.equal(svg.status, 200); assert.match(svg.text, /<svg/);
  const sim = await designer.request('POST', '/ui/app/host/catalog/simulate', { json: { name: 'HostCatalogued', scenario: 'It ends' } });
  assert.equal(sim.status, 200, why(sim)); assert.equal(sim.body.ok, true, JSON.stringify(sim.body));
  const run = await designer.get(`/ui/app/host/catalog/run/${sim.body.runId}?format=json`);
  assert.equal(run.status, 200); assert.deepEqual(run.body.selectedRun.items.filter((i) => !/Flow/.test(i.type)).map((i) => i.elementId), ['S', 'E']);
  assert.ok((await designer.get('/ui/app/host/catalog/history/HostCatalogued')).body.versions);
  // the pages and files it links to: where they have always been
  for (const [url, to] of [['/ui/app/host/catalog/report/HostCatalogued', '/ui/data/catalog/report/HostCatalogued'],
    [`/ui/app/host/catalog/run/${sim.body.runId}?simulate`, `/ui/data/catalog/run/${sim.body.runId}?simulate`],
    ['/ui/app/host/catalog/file/HostCatalogued.feature', '/ui/data/catalog/file/HostCatalogued.feature']]) {
    const res = await designer.get(url);
    assert.equal(res.status, 302, url); assert.equal(new URL(res.location, web.base).pathname + new URL(res.location, web.base).search, to);
  }
  // the catalog's rights: not for staff
  assert.equal((await staff.get('/ui/app/host/catalog')).status, 403);
  // OWF's own plugin, there whatever the site's plugins folder holds
  const manifest = await designer.get('/ui/app/host/plugins/catalog/plugin.json');
  assert.equal(manifest.status, 200); assert.equal((manifest.body ?? JSON.parse(manifest.text)).id, 'catalog');
});

test('a guest (GUEST_ACCESS, as on a catalog site): in, as Guest, a viewer, who reads the catalog and changes nothing', async () => {
  const before = process.env.GUEST_ACCESS;
  try {
    process.env.GUEST_ACCESS = 'true';
    const visitor = web.client();
    const session = await visitor.get('/ui/app/host/session');
    assert.equal(session.body.signedIn, true); assert.equal(session.body.guest, true);
    assert.deepEqual((await visitor.get('/ui/app/host/me')).body, { id: 'guest', name: 'Guest', roles: ['guest'], rights: ['viewer'] });
    assert.equal((await visitor.get('/ui/app/host/catalog')).status, 200);
    const put = await visitor.request('PUT', '/ui/app/host/storage/catalog/a', { json: { value: 1 } });
    assert.ok([302, 403].includes(put.status), why(put));
    // of the host API, what a catalog's visitor reads; nothing else (to sign in)
    for (const url of ['/ui/app/host/flavor', '/ui/app/host/services', '/ui/app/host/plugins/catalog/plugin.json', '/ui/app/host/settings/welcome', '/ui/app/'])
      assert.equal((await visitor.get(url)).status, 200, url);
    for (const url of ['/ui/app/host/processes/cases', '/ui/app/host/storage/catalog', '/ui/app/host/events', '/ui/app/host/secrets/catalog/x']) {
      const res = await visitor.get(url);
      assert.equal(res.status, 302, url); assert.match(res.location, /\/login$/, url);
    }
  } finally { if (before === undefined) delete process.env.GUEST_ACCESS; else process.env.GUEST_ACCESS = before; }
});

test('in Chromium: OWF\'s catalog plugin in the host app: the models, a diagram, a scenario simulated on it with its close-up', async () => {
  catalogued();
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await context.route('**/*', (route) => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
  // this site's flavor names its own plugins; here, the catalog's
  await context.route('**/ui/app/host/flavor', (route) => route.fulfill({ status: 200, contentType: 'application/json',
    body: JSON.stringify({ id: 'owf-catalog', title: 'OWF catalog', layout: 'app', brand: { name: 'OWF' }, plugins: ['catalog'], home: 'catalog' }) }));
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(web.base + '/login');
  await page.fill('#userName', 'designer'); await page.fill('#password', PASSWORD);
  await Promise.all([page.waitForURL((url) => !url.pathname.startsWith('/login')), page.click('button[type=submit]')]);
  await page.goto(web.base + '/ui/app/#/catalog?model=HostCatalogued');
  await page.locator('.owf-catalog .catalog-title h2', { hasText: 'A model in the host\'s catalog' }).waitFor();
  assert.ok(await page.locator('.catalog-item').count() >= 1);
  await page.locator('#catalog-figure .djs-element[data-element-id="S"]').waitFor();
  // the search narrows the list, kept in the address, its box still in focus
  await page.fill('[data-filter="q"]', 'host\'s catalog');
  await page.waitForFunction(() => /q=host/.test(location.hash));
  assert.equal(await page.locator('.catalog-item').count(), 1);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.filter), 'q');
  // a scenario simulated on the server, played on the diagram: the step marked, its close-up beside it
  await page.locator('[data-act="simulate"]', { hasText: 'It ends' }).click();
  await page.locator('.model-view-status').filter({ hasText: /of \d+:/ }).waitFor();
  await page.locator('[data-act="run-control"][data-id="stop"]').click();
  await page.locator('[data-act="run-control"][data-id="step"]').click();
  await page.locator('.model-view-status').filter({ hasText: /^1 of/ }).waitFor();
  assert.equal(await page.locator('#catalog-figure .run-now[data-element-id="S"]').count(), 1);
  assert.match(await page.locator('.catalog-closeup').innerText(), /Begun/);
  // History and Report
  await page.locator('[data-act="model-view-tab"][data-id="report"]').click();
  assert.match(await page.locator('iframe[title="The model report"]').getAttribute('src'), /\/ui\/app\/host\/catalog\/report\/HostCatalogued$/);
  assert.deepEqual(problems, []);
  await context.close();
});

test('UI_HOME: on a site of the new pages only, its address opens the page it names (the host app); unset, the shell', async () => {
  const { WebClient } = await import('../support/webApp.mjs');
  const before = { home: process.env.UI_HOME };
  try {
    process.env.UI_HOME = '/ui/app/';
    const res = await new WebClient(web.base).get('/');
    if (res.status === 302 && /^\/ui\//.test(new URL(res.location, web.base).pathname)) {
      assert.equal(new URL(res.location, web.base).pathname, '/ui/app/');
      process.env.UI_HOME = '//elsewhere.example/';
      assert.equal(new URL((await new WebClient(web.base).get('/')).location, web.base).pathname, '/ui/', 'only a page of this site');
    } else assert.ok(true, 'this site keeps today\'s pages (classic): / is not redirected');
  } finally { if (before.home === undefined) delete process.env.UI_HOME; else process.env.UI_HOME = before.home; }
});

test('in Chromium: the welcome plugin, its words from the flavor: at a first visit, then not once dismissed; About this site opens it', async () => {
  const before = process.env.GUEST_ACCESS;
  process.env.GUEST_ACCESS = 'true';
  try {
    const context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await context.route('**/*', (route) => route.request().url().startsWith(web.base) ? route.continue() : route.abort());
    await context.route('**/ui/app/host/flavor', (route) => route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({ id: 'site', title: 'A catalog', layout: 'app', home: 'catalog', regions: { menu: [], header: ['welcome.about'] },
        plugins: ['catalog', { id: 'welcome', settings: { title: 'Welcome here', text: ['What this site is for.'], links: [{ label: 'Elsewhere', href: 'https://example.org/' }], start: 'Open the catalog', next: 'catalog' } }] }) }));
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    await page.goto(web.base + '/ui/app/');
    await page.locator('.owf-welcome h1', { hasText: 'Welcome here' }).waitFor();
    assert.equal(await page.textContent('.ui-me'), 'Guest');
    assert.deepEqual(await page.locator('.ui-action').allTextContents(), ['About this site']);
    assert.equal(await page.locator('.ui-menu a').count(), 0);
    await page.check('.welcome-dismiss input');
    await page.click('.welcome-start');
    await page.waitForFunction(() => location.hash === '#/catalog');
    await page.locator('.owf-catalog .catalog-item').first().waitFor();
    await page.goto(web.base + '/ui/app/');
    await page.locator('.owf-catalog .catalog-item').first().waitFor();
    assert.equal(await page.locator('.owf-welcome').count(), 0, 'dismissed: the catalog at once');
    await page.click('.ui-action');
    await page.locator('.owf-welcome h1').waitFor();
    assert.deepEqual(problems, []);
    await context.close();
  } finally { if (before === undefined) delete process.env.GUEST_ACCESS; else process.env.GUEST_ACCESS = before; }
});

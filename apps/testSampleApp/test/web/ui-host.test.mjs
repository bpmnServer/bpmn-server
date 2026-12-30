// @features: ui-host
// The host API (bpmn-web routes/uiHost.ts) the framework's host app reads at /ui/app/: the flavor, the services OWF
// has, the person, the plugins' folders, each plugin's settings, storage and secrets, the events, and processes as the
// person signed in; the framework's one page served unchanged at /ui/app/; and, in Chromium, the host app on it, drawn
// as the flavor says (a menu group for one role), with a plugin that lists and completes the person's tasks.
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
  assert.deepEqual(Object.keys((await admin.get('/ui/app/host/services')).body).sort(), ['events', 'identity', 'notify', 'processes', 'secrets', 'settings', 'storage']);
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

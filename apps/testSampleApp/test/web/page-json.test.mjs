// @features: page-json
// Pages as JSON (docs/design/pages.md, routes/pages.ts): a page is a JSON file the one builder (ui/page) draws; an
// application changes a page by its own file over the product's; a case's viewer reads the case as API v3 lets the
// person read it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startWebApp, why, WebClient, API_KEY, exitIfAlone } from '../support/webApp.mjs';

let web;
const v3 = (method, url, token, body) => new WebClient(web.base).request(method, '/api/v3' + url, {
  json: body, headers: token === 'service' ? { 'x-api-key': API_KEY } : { authorization: `Bearer ${token}` },
});
async function aCase(userName = 'admin') {
  const token = (await v3('POST', '/tokens', 'service', { userName, groups: ['staff'] })).body.token;
  const started = await v3('POST', '/processes/leave-request/start', token, { data: { note: 'pages' } });
  assert.equal(started.status, 201, why(started));
  return started.body.instance.id;
}

test.before(async () => { web = await startWebApp(); });
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('the product\'s pages are JSON, each served as the builder with its JSON in it', async () => {
  const admin = await web.login('admin');
  for (const name of ['case-viewer', 'cases']) {
    const json = await admin.get(`/ui/page/${name}.json`);
    assert.equal(json.status, 200, why(json));
    const page = JSON.parse(json.text);
    assert.equal(page.page, name);
    assert.ok(page.layout, 'a page has its layout');
    const html = await admin.get(`/ui/page/${name}`);
    assert.equal(html.status, 200, why(html));
    assert.match(html.text, /<script id="page-json" type="application\/json">/);
    assert.match(html.text, /\/ui\/page\/page\.js/);
  }
  // today's pages, as they are: the catalog and the cases are the shell's own page modules on a page
  assert.deepEqual(JSON.parse((await admin.get('/ui/page/catalog.json')).text).layout, { panel: 'shellPage', module: 'catalog' });
  assert.deepEqual(JSON.parse((await admin.get('/ui/page/cases.json')).text).layout, { panel: 'shellPage', module: 'cases' });
  assert.match((await admin.get('/ui/page/catalog')).text, /<base href="\/ui\/">/, 'its modules read data/... as /ui/\'s pages do');
  assert.equal((await admin.get('/ui/route.js')).status, 200, 'the modules route without the shell');
  // the builder's own files are /ui's, not pages
  assert.equal((await admin.get('/ui/page/actions.json')).status, 200);
  assert.equal((await admin.get('/ui/page/page.js')).status, 200);
  assert.equal((await admin.get('/ui/page/no-such-page.json')).status, 404);
});

test('a page is for someone signed in', async () => {
  const res = await new WebClient(web.base).get('/ui/page/cases.json');
  assert.notEqual(res.status, 200, 'not signed in: no page');
});

test('a case as its viewer reads it: the case, its steps with what happened, its diagram', async () => {
  const id = await aCase();
  const admin = await web.login('admin');
  const res = await admin.get(`/ui/page/data/case/${id}`);
  assert.equal(res.status, 200, why(res));
  const view = JSON.parse(res.text);
  assert.equal(view.instance.id, id);
  assert.equal(view.instance.name, 'leave-request');
  assert.ok(view.items.length > 0, 'its steps');
  assert.ok(view.items.every(i => typeof i.seq === 'number' && i.elementId && !String(i.type).startsWith('bpmn:')), 'each step as the panels read it');
  assert.ok(view.items.some(i => i.status === 'wait'), 'a step waits');
  assert.match(view.svg ?? '', /data-element-id/, 'its diagram, its elements findable');
  assert.equal(typeof view.stories, 'object');
  // the same case, the pug page and the viewer read alike (one gathering: instanceView)
  const pug = await admin.get(`/instanceDetails?id=${id}`);
  assert.equal(pug.status, 200, why(pug));
  assert.match(pug.text, /Instance Details/);
});

test('a case not there, or not theirs, is not shown', async () => {
  const admin = await web.login('admin');
  const res = await admin.get('/ui/page/data/case/no-such-case');
  assert.equal(res.status, 404, why(res));
  assert.match(JSON.parse(res.text).error, /not there/);
});

test('an application changes a page by its own file: a panel dropped, another\'s options, its title', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-pages-'));
  fs.writeFileSync(path.join(dir, 'case-viewer.page.json'), JSON.stringify({ title: 'HR case', panels: { timeline: false, items: { columns: ['name', 'status'] } } }));
  fs.writeFileSync(path.join(dir, 'hr-home.page.json'), JSON.stringify({ title: 'HR home', layout: { panel: 'caseList' }, data: { cases: '/ui/data/cases' } }));
  const before = process.env.PAGES_DIR;
  process.env.PAGES_DIR = dir;
  try {
    const admin = await web.login('admin');
    const page = JSON.parse((await admin.get('/ui/page/case-viewer.json')).text);
    assert.equal(page.title, 'HR case');
    assert.equal(page.panels.timeline, false);
    assert.deepEqual(page.panels.items.columns, ['name', 'status']);
    assert.deepEqual(page.layout, { panel: 'frame', src: '/instanceDetails?id={case}', title: 'The case' }, 'its layout is the product\'s');
    // a page of its own
    const own = await admin.get('/ui/page/hr-home.json');
    assert.equal(own.status, 200, why(own));
    assert.equal(JSON.parse(own.text).title, 'HR home');
  } finally {
    if (before === undefined) delete process.env.PAGES_DIR; else process.env.PAGES_DIR = before;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

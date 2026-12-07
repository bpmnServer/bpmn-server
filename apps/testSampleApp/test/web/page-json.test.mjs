// @features: page-json
// Pages as JSON (docs/design/pages.md, routes/pages.ts): one codebase (ui/page/catalog.js: the agreed prototype's
// own code, with the panels' common controls, panels.js) draws each page, a JSON file naming its skin; an application changes a page by its own file over the product's; a case's
// page reads the case as API v3 lets the person read it.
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

test('the product\'s pages are JSON, each naming its skin, each served as the one codebase', async () => {
  const admin = await web.login('admin');
  const skins = {};
  for (const name of ['catalog', 'editor', 'cases', 'case-viewer']) {
    const json = await admin.get(`/ui/page/${name}.json`);
    assert.equal(json.status, 200, why(json));
    const page = JSON.parse(json.text);
    assert.equal(page.page, name);
    skins[name] = page.skin;
    const html = await admin.get(`/ui/page/${name}`);
    assert.equal(html.status, 200, why(html));
    assert.match(html.text, /src="catalog\.js"/);
    assert.match(html.text, /src="panels\.js"/);
  }
  assert.deepEqual(skins, { catalog: 'catalog', editor: 'editor', cases: 'cases', 'case-viewer': 'instance' });
  // the codebase's own files are /ui's, not pages
  for (const file of ['catalog.js', 'catalog.css', 'panels.js', 'panels.css', 'vendor/modeler-panel.js'])
    assert.equal((await admin.get('/ui/page/' + file)).status, 200, file);
  assert.equal((await admin.get('/ui/page/no-such-page.json')).status, 404);
});

// the prototype's code chooses its skin by the address (?skin=), not yet by the page's JSON (pages-decisions G4)
test('a page is served with its JSON in it, which chooses its skin', { todo: 'the pages read no page JSON yet: the next change to them' }, async () => {
  const admin = await web.login('admin');
  const html = await admin.get('/ui/page/editor');
  assert.match(html.text, /<script id="page-json" type="application\/json">/);
});

test('a page is for someone signed in', async () => {
  const res = await new WebClient(web.base).get('/ui/page/cases.json');
  assert.notEqual(res.status, 200, 'not signed in: no page');
});

test('a case as its page reads it: the case, its steps with what happened, its diagram, its model', async () => {
  const id = await aCase();
  const admin = await web.login('admin');
  const res = await admin.get(`/ui/page/data/case/${id}`);
  assert.equal(res.status, 200, why(res));
  const view = JSON.parse(res.text);
  assert.equal(view.instance.id, id);
  assert.equal(view.instance.name, 'leave-request');
  assert.ok(view.items.length > 0, 'its steps');
  assert.ok(view.items.every(i => typeof i.seq === 'number' && i.elementId && !String(i.type).startsWith('bpmn:')), 'each step as the pages read it');
  assert.ok(view.items.some(i => i.status === 'wait'), 'a step waits');
  assert.match(view.svg ?? '', /data-element-id/, 'its diagram, its elements findable');
  assert.match(view.source ?? '', /definitions/, 'its model, for its details and report');
  assert.equal(typeof view.stories, 'object');
  // the same case, the pug page and the page's data gathered alike (one gathering: instanceView)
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

test('an application changes a page by its own file: its title, its switches; or has a page of its own', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-pages-'));
  fs.writeFileSync(path.join(dir, 'case-viewer.page.json'), JSON.stringify({ title: 'HR case', switches: { simulate: false } }));
  fs.writeFileSync(path.join(dir, 'hr-cases.page.json'), JSON.stringify({ title: 'HR cases', skin: 'cases', layout: {} }));
  const before = process.env.PAGES_DIR;
  process.env.PAGES_DIR = dir;
  try {
    const admin = await web.login('admin');
    const page = JSON.parse((await admin.get('/ui/page/case-viewer.json')).text);
    assert.equal(page.title, 'HR case');
    assert.deepEqual(page.switches, { simulate: false });
    assert.equal(page.skin, 'instance', 'what it does not change is the product\'s');
    const own = await admin.get('/ui/page/hr-cases.json');
    assert.equal(own.status, 200, why(own));
    assert.equal(JSON.parse(own.text).skin, 'cases');
  } finally {
    if (before === undefined) delete process.env.PAGES_DIR; else process.env.PAGES_DIR = before;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

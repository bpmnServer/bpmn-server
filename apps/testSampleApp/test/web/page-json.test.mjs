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

// a page by its own address (/ui/page/<name>, the page list's Open): its JSON in it, which chooses its kind (catalog.js SERVED)
test('a page is served with its JSON in it, which chooses its skin', async () => {
  const admin = await web.login('admin');
  for (const [name, skin] of [['editor', 'editor'], ['cases', 'cases'], ['case-viewer', 'instance'], ['catalog', 'catalog']]) {
    const html = (await admin.get(`/ui/page/${name}`)).text;
    const json = JSON.parse(html.match(/<script id="page-json" type="application\/json">(.*?)<\/script>/s)?.[1] ?? 'null');
    assert.equal(json?.skin, skin, name);
  }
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

// the page designer (docs/design/pages-decisions.md B3): an administrator saves a page's layout as the application's
test('the designer: an administrator saves a page\'s layout as the application\'s, and takes it back to the product\'s', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-design-'));
  fs.writeFileSync(path.join(dir, 'cases.page.json'), JSON.stringify({ title: 'Our cases' }));
  const before = process.env.PAGES_DIR;
  process.env.PAGES_DIR = dir;
  try {
    const admin = await web.login('admin');
    assert.deepEqual(JSON.parse((await admin.get('/ui/page/data/me')).text).admin, true);
    const layout = { columns: 12, blocks: [
      { panel: 'caseList', x: 0, y: 0, w: 4, h: 2 }, { panels: ['instanceInfo', 'instanceData'], together: true, x: 4, y: 0, w: 8 },
      { panels: ['timeline', 'items'], x: 4, y: 1, w: 8 } ] };
    const saved = await admin.request('PUT', '/ui/page/cases.json', { json: layout });
    assert.equal(saved.status, 200, why(saved));
    const file = JSON.parse(fs.readFileSync(path.join(dir, 'cases.page.json'), 'utf8'));
    assert.equal(file.title, 'Our cases', 'the application\'s other keys kept');
    assert.deepEqual(file.blocks.map(b => b.panel ?? b.panels.join('+')), ['caseList', 'instanceInfo+instanceData', 'timeline+items']);
    const page = JSON.parse((await admin.get('/ui/page/cases.json')).text);
    assert.equal(page.blocks.length, 3, 'the page is the saved layout');
    assert.equal(page.skin, 'cases', 'what it does not change is the product\'s');
    // refused: a panel the registry does not name; two blocks over each other; outside the grid
    for (const [bad, says] of [
      [{ blocks: [{ panel: 'noSuchPanel', x: 0, y: 0, w: 12 }] }, /noSuchPanel/],
      [{ blocks: [{ panel: 'caseList', x: 0, y: 0, w: 6 }, { panel: 'items', x: 3, y: 0, w: 6 }] }, /over each other/],
      [{ blocks: [{ panel: 'caseList', x: 8, y: 0, w: 6 }] }, /inside 12 columns/],
      [{ blocks: [{ panel: 'items', x: 0, y: 0, w: 6 }, { panels: ['timeline', 'items'], x: 6, y: 0, w: 6 }] }, /on the page already/] ]) {
      const res = await admin.request('PUT', '/ui/page/cases.json', { json: bad });
      assert.equal(res.status, 400, why(res));
      assert.match(JSON.parse(res.text).error, says);
    }
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'cases.page.json'), 'utf8')).blocks.length, 3, 'a refused layout changes nothing');
    // back to the product's layout: the application's other keys stay
    const back = await admin.request('DELETE', '/ui/page/cases.json');
    assert.equal(back.status, 200, why(back));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'cases.page.json'), 'utf8')), { title: 'Our cases' });
    assert.ok(JSON.parse(back.text).blocks.length > 3, 'the product\'s layout');
  } finally {
    if (before === undefined) delete process.env.PAGES_DIR; else process.env.PAGES_DIR = before;
  }
});

test('the designer is for administrators: a designer may not save a page\'s layout', async () => {
  const designer = await web.login('designer');
  assert.equal(JSON.parse((await designer.get('/ui/page/data/me')).text).admin, false);
  const res = await designer.request('PUT', '/ui/page/cases.json', { json: { blocks: [{ panel: 'caseList', x: 0, y: 0, w: 12 }] } });
  assert.ok([302, 401, 403].includes(res.status), why(res));
});

test('the page customizer: every page listed with where its layout comes from; a new page of the application\'s own, then deleted', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-customize-'));
  const before = process.env.PAGES_DIR;
  process.env.PAGES_DIR = dir;
  try {
    const admin = await web.login('admin');
    const list = JSON.parse((await admin.get('/ui/page/data/pages')).text);
    assert.deepEqual(list.pages.map(p => p.name), ['analytics', 'case-viewer', 'cases', 'catalog', 'editor', 'tasks']);
    assert.ok(list.pages.filter(p => p.layout !== 'its own').every(p => p.layout === 'product' && p.blocks > 0), 'the pages of blocks');
    // the workspace's pages with a place of their own (not blocks yet): listed, and their address takes one there
    // Analytics: a page of blocks with a page of its own (analytics.html); the Task List: its own layout, not blocks
    assert.deepEqual(list.pages.filter(p => p.url).map(p => [p.name, p.url, p.layout]), [['analytics', '/ui/page/analytics.html', 'product'], ['tasks', '/ui/tasks/index.html', 'its own']]);
    assert.ok(list.pages.find(p => p.name === 'analytics').blocks === 4);
    const there = await admin.get('/ui/page/tasks');
    assert.equal(there.status, 302); assert.match(there.location, /\/ui\/tasks\/index\.html$/);
    // a new page: its kind said, else refused
    const noKind = await admin.request('PUT', '/ui/page/hr-cases.json', { json: { blocks: [{ panel: 'caseList', x: 0, y: 0, w: 12 }] } });
    assert.equal(noKind.status, 400, why(noKind));
    const made = await admin.request('PUT', '/ui/page/hr-cases.json', { json: { skin: 'cases', title: 'HR cases', blocks: [{ panel: 'caseList', x: 0, y: 0, w: 12 }] } });
    assert.equal(made.status, 200, why(made));
    const own = JSON.parse((await admin.get('/ui/page/data/pages')).text).pages.find(p => p.name === 'hr-cases');
    assert.deepEqual({ title: own.title, skin: own.skin, layout: own.layout, blocks: own.blocks }, { title: 'HR cases', skin: 'cases', layout: 'own page', blocks: 1 });
    assert.equal(JSON.parse((await admin.get('/ui/page/hr-cases.json')).text).blocks[0].panel, 'caseList', 'served as a page');
    const gone = await admin.request('DELETE', '/ui/page/hr-cases.json');
    assert.equal(gone.status, 200, why(gone));
    assert.ok(!fs.existsSync(path.join(dir, 'hr-cases.page.json')), 'its file gone');
    // not for a designer
    const designer = await web.login('designer');
    assert.ok([302, 401, 403].includes((await designer.get('/ui/page/data/pages')).status));
  } finally {
    if (before === undefined) delete process.env.PAGES_DIR; else process.env.PAGES_DIR = before;
  }
});

test('/ui/page/ for an administrator: every page listed, each a link; not for others', async () => {
  const admin = await web.login('admin');
  const list = await admin.get('/ui/page/');
  assert.equal(list.status, 200);
  // each page at the address its provider gives (pageAddress: B55)
  for (const [name, href] of [['catalog', '/ui/page/index.html?skin=catalog&amp;page=catalog'], ['editor', '/ui/page/index.html?skin=editor&amp;page=editor'],
      ['cases', '/ui/page/index.html?skin=cases&amp;page=cases'], ['case-viewer', '/ui/page/index.html?skin=instance&amp;page=case-viewer'],
      ['analytics', '/ui/page/analytics.html?page=analytics'], ['tasks', '/ui/tasks/index.html']]) assert.ok(list.text.includes(`href="${href}"`), name);
  assert.match(list.text, /page-customizer\.html/);
  // Design: the designer in a tab of its own (B35), which is served
  assert.match(list.text, /href="design\.html\?page=cases" target="_blank"/);
  assert.equal((await admin.get('/ui/page/design.html')).status, 200);
  const designer = await web.login('designer');
  assert.doesNotMatch((await designer.get('/ui/page/')).text, /<h1>Pages<\/h1>/);
});

test('a block\'s bar and controls: those turned off are kept, nothing else (B37)', async () => {
  const admin = await web.login('admin');
  const page = JSON.parse((await admin.get('/ui/page/analytics.json')).text);
  page.blocks[0] = { ...page.blocks[0], controls: { bar: false, max: false, close: true, fly: false } };
  const saved = await admin.request('PUT', '/ui/page/analytics.json', { json: page });
  assert.equal(saved.status, 200, saved.text);
  assert.deepEqual(JSON.parse(saved.text).blocks[0].controls, { bar: false, max: false }, 'only bar, autoHide, max, min, close; only when off');
  assert.equal((await admin.request('DELETE', '/ui/page/analytics.json')).status, 200);
});

test('a tab of panels: a group kept (side by side, or one above the other); its panels checked as any (B41)', async () => {
  const admin = await web.login('admin');
  const page = JSON.parse((await admin.get('/ui/page/analytics.json')).text);
  const put = blocks => admin.request('PUT', '/ui/page/analytics.json', { json: { ...page, blocks } });
  const rest = page.blocks.slice(2);
  let res = await put([page.blocks[0], { panels: [{ panels: ['analyticsCases', 'myTasks'], dir: 'column' }, 'processStart'], x: 0, y: 1, w: 12 }, ...rest]);
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(JSON.parse(res.text).blocks[1].panels, [{ panels: ['analyticsCases', 'myTasks'], dir: 'column' }, 'processStart']);
  res = await put([page.blocks[0], { panels: [{ panels: ['analyticsCases', 'nothing'] }, 'processStart'], x: 0, y: 1, w: 12 }, ...rest]);
  assert.equal(res.status, 400, 'a panel not known, in a group too');
  res = await put([page.blocks[0], { panels: [{ panels: ['analyticsCases', 'analyticsFilters'] }], x: 0, y: 1, w: 12 }, ...rest]);
  assert.equal(res.status, 400, 'a panel on the page twice, in a group too');
  assert.equal((await admin.request('DELETE', '/ui/page/analytics.json')).status, 200);
});

test('an empty place is a container, kept: a block, a tab, or a panel of a tab\'s group with no panel yet (B42)', async () => {
  const admin = await web.login('admin');
  const page = JSON.parse((await admin.get('/ui/page/analytics.json')).text);
  const blocks = [...page.blocks.slice(0, 2), { panel: '', x: 0, y: 2, w: 6 }, { panels: [{ panels: ['analyticsSteps', ''] }, ''], x: 6, y: 2, w: 6 }];
  const res = await admin.request('PUT', '/ui/page/analytics.json', { json: { ...page, blocks } });
  assert.equal(res.status, 200, res.text);
  const kept = JSON.parse(res.text).blocks;
  assert.equal(kept[2].panel, '', 'an empty block');
  assert.deepEqual(kept[3].panels, [{ panels: ['analyticsSteps', ''] }, ''], 'an empty tab, an empty panel of a group');
  assert.equal((await admin.request('DELETE', '/ui/page/analytics.json')).status, 200);
});

test('a split tab holds blocks, each filled by a panel, each with its own controls as a page\'s block (B43)', async () => {
  const admin = await web.login('admin');
  const page = JSON.parse((await admin.get('/ui/page/analytics.json')).text);
  const blocks = [page.blocks[0], { panels: [{ panels: ['analyticsCases', { panel: 'myTasks', controls: { close: false, fly: false } }] }, 'processStart'], x: 0, y: 1, w: 12 }, ...page.blocks.slice(2)];
  const res = await admin.request('PUT', '/ui/page/analytics.json', { json: { ...page, blocks } });
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(JSON.parse(res.text).blocks[1].panels[0].panels, ['analyticsCases', { panel: 'myTasks', controls: { close: false } }]);
  assert.equal((await admin.request('DELETE', '/ui/page/analytics.json')).status, 200);
});

test('a block split into 2 holds blocks, at any depth: kept, its panels checked as any (B46)', async () => {
  const admin = await web.login('admin');
  const page = JSON.parse((await admin.get('/ui/page/analytics.json')).text);
  const nested = { panels: ['analyticsCases', { panels: ['myTasks', { panel: 'processStart', controls: { max: false } }], dir: 'column' }] };
  const put = tab => admin.request('PUT', '/ui/page/analytics.json', { json: { ...page, blocks: [page.blocks[0], { panels: [tab, 'analyticsSteps'], x: 0, y: 1, w: 12 }, page.blocks[3]] } });
  const res = await put(nested);
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(JSON.parse(res.text).blocks[1].panels[0], nested);
  assert.equal((await put({ panels: ['analyticsCases', { panels: ['myTasks', 'analyticsCases'] }] })).status, 400, 'a panel twice, at any depth');
  assert.equal((await put({ panels: ['analyticsCases', { panels: [] }] })).status, 400, 'a split block with no blocks');
  assert.equal((await admin.request('DELETE', '/ui/page/analytics.json')).status, 200);
});

test('a split block\'s sizes: a weight each, kept when they differ (B49)', async () => {
  const admin = await web.login('admin');
  const page = JSON.parse((await admin.get('/ui/page/analytics.json')).text);
  const put = tab => admin.request('PUT', '/ui/page/analytics.json', { json: { ...page, blocks: [page.blocks[0], { panels: [tab, 'analyticsSteps'], x: 0, y: 1, w: 12 }, page.blocks[3]] } });
  let res = await put({ panels: ['analyticsCases', 'myTasks'], sizes: [1.5, 0.5] });
  assert.deepEqual(JSON.parse(res.text).blocks[1].panels[0].sizes, [1.5, 0.5]);
  res = await put({ panels: ['analyticsCases', 'myTasks'], sizes: [1, 1] });
  assert.equal(JSON.parse(res.text).blocks[1].panels[0].sizes, undefined, 'the same: not kept');
  res = await put({ panels: ['analyticsCases', 'myTasks'], sizes: [2] });
  assert.equal(JSON.parse(res.text).blocks[1].panels[0].sizes, undefined, 'not one each: not kept');
  assert.equal((await admin.request('DELETE', '/ui/page/analytics.json')).status, 200);
});

test('a block\'s size: as tall as its contents, resizing by people turned off across or up and down (B53)', async () => {
  const admin = await web.login('admin');
  const page = JSON.parse((await admin.get('/ui/page/analytics.json')).text);
  const blocks = [{ ...page.blocks[0], fit: true, resize: { w: false, h: false, x: false } }, { ...page.blocks[1], fit: 'yes', resize: { h: true } }, ...page.blocks.slice(2)];
  const res = await admin.request('PUT', '/ui/page/analytics.json', { json: { ...page, blocks } });
  assert.equal(res.status, 200, res.text);
  const kept = JSON.parse(res.text).blocks;
  assert.equal(kept[0].fit, true); assert.deepEqual(kept[0].resize, { w: false, h: false });
  assert.equal(kept[1].fit, undefined); assert.equal(kept[1].resize, undefined);
  assert.equal((await admin.request('DELETE', '/ui/page/analytics.json')).status, 200);
});

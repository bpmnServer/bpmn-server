// @features: decision-log, health-operations, instance-page
// Every UI page renders, for an administrator and for a regular user.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWebApp, why, exitIfAlone } from '../support/webApp.mjs';

let web, admin, staff, instanceId;
const MODEL = 'leave-request';

test.before(async () => {
  web = await startWebApp({ isolated: true });
  admin = await web.login('admin');
  staff = await web.login('staff');
  const started = await admin.get('/execute/' + MODEL);
  assert.equal(started.status, 302, `starting ${MODEL}: ${why(started)}`);
  instanceId = new URL(started.location, web.base).searchParams.get('id');
  assert.ok(instanceId, `an instance to show: ${started.location}`);
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

/** [url, text the page shows] for pages every signed-in user can open. */
const userPages = () => [
  ['/', /Models/],
  ['/home', /<html/i],
  ['/tasks', /<html/i],
  [`/instanceDetails?id=${instanceId}`, /Instance Details/],
  [`/executeInput/${MODEL}`, /<form/i],
  ['/docs', /<html/i],
  ['/readme_md', /bpmn/i],
  ['/account', /<form/i],
];

/** Pages of the designer and administration. */
const adminPages = () => [
  ['/model/list', new RegExp(MODEL)],
  ['/model/new', /<html/i],
  ['/model/import', /Import Processes/],
  ['/model/export', /<html/i],
  [`/model/edit/${MODEL}`, /bpmn/i],
  [`/model/editNoProp/${MODEL}`, /bpmn/i],
  [`/model/rename/${MODEL}`, /<form/i],
  [`/model/delete/${MODEL}`, /<form/i],
  ['/admin', /<html/i],
];

for (const who of ['admin', 'staff']) {
  test(`pages render for ${who}`, async () => {
    const client = who === 'admin' ? admin : staff;
    const failures = [];
    for (const [url, expected] of userPages()) {
      const res = await client.get(url);
      if (res.status !== 200 || !expected.test(res.text)) failures.push(`${url}: ${why(res)}`);
    }
    assert.deepEqual(failures, []);
  });
}

test('designer and administration pages render for admin', async () => {
  const failures = [];
  for (const [url, expected] of adminPages()) {
    const res = await admin.get(url);
    if (res.status !== 200 || !expected.test(res.text)) failures.push(`${url}: ${why(res)}`);
  }
  assert.deepEqual(failures, []);
});

test('the home page lists the definitions and the started instance', async () => {
  const home = await admin.get('/');
  assert.match(home.text, new RegExp(`<option value="${MODEL}"`));
  assert.ok(home.text.includes(instanceId), 'instance listed');
});

test('the model preview is an SVG', async () => {
  const res = await admin.get('/model/getSvg/' + MODEL);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /image\/svg\+xml/);
  assert.match(res.text, /<svg[\s>]/);
});

test('the instance page shows the diagram with its elements and the replay data', async () => {
  const res = await admin.get(`/instanceDetails?id=${instanceId}`);
  assert.match(res.text, /data-element-id="Submit"/, 'diagram elements addressable for decorations');
  assert.match(res.text, /id="animationItems"/);
  assert.match(res.text, /id="startSimulation"[^>]*>[^]*?Simulate/, "Simulate, as the editor's");
  assert.match(res.text, /src="\/modeler\/instance.js\?v=\d+"/, 'its URL carries its build: a browser never keeps an old one');
  assert.match(res.text, /\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/, 'dates are formatted');
});

test('the instance page: the Rationale, the whole run step by step, open; and each item opens to its own part', async () => {
  const { instance } = await web.bpmnServer.engine.start(MODEL, {});
  await web.bpmnServer.engine.invoke({ id: instance.id, 'items.elementId': 'Submit' }, { days: 10 }, 'admin');
  const page = await admin.get(`/instanceDetails?id=${instance.id}`);
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /id="rationale-heading">Rationale</, 'the Rationale has its section again');
  const steps = [...page.text.matchAll(/<tbody class="rationale-group rationale-open">/g)].length;
  assert.ok(steps >= 2, `each step of the run open (${steps})`);
  assert.match(page.text, /<strong>Step 1 · Start Process<\/strong>/);
  assert.match(page.text, /<strong>Step 2 · Invoke Item<\/strong> Submit request by admin/);
  assert.match(page.text, /takes &#39;yes&#39; \(ToApprove\)|takes 'yes' \(ToApprove\)/, 'a gateway\x27s choice and why, in the Rationale');
  assert.match(page.text, /id="rationaleSteps"/, 'its steps still on the page, for Simulate');
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
  // each item's what and why: the row under it, by its seq, closed
  const whyOf = seq => {
    const row = new RegExp(`<tr class="item-why" id="why-${seq}"[^>]*hidden[^>]*>([^]*?)</tr>`).exec(page.text);
    assert.ok(row, `item ${seq} has its what and why, closed`);
    return [...row[1].matchAll(/<li[^>]*>([^]*?)<\/li>/g)].map(li => text(li[1]).replace(/^\d+\.\ds /, ''));
  };
  // the start: the process started there, then its start and end
  assert.deepEqual(whyOf(1), ['Start Process', 'started', 'ended']);
  // a user task: completed by whom, with the data given
  assert.deepEqual(whyOf(3), ['Invoke Item by admin {"days":10}', 'started · waits', 'completed by admin']);
  // a gateway: its choice, and why, with the values its condition read
  const gateway = whyOf(5);
  assert.deepEqual(gateway.slice(0, 2), ['started', 'ended']);
  assert.match(gateway.join(' | '), /takes 'yes' \(ToApprove\)/);
  // the flow taken: its condition, and the value it read
  assert.match(whyOf(6).join(' | '), /condition \$\(Number\(item\.data\.days\) > 5\) result: true \(days=10\)/);
  // a button opens each, in its row
  assert.match(page.text, /<tr class="item-row" data-element="LongLeave" data-seq="5"><td class="item-why-cell"><button class="item-why-toggle" type="button" aria-expanded="false" aria-controls="why-5"/);
});

test('every page loads its own scripts and stylesheets by a URL that carries their build (public/ is cached for a year)', async () => {
  const unversioned = [];
  for (const [url] of [...userPages(), ...adminPages(), ['/dashboard/design'], [`/model/decision/x`]]) {
    const res = await admin.get(url);
    for (const [, ref] of res.text.matchAll(/(?:src|href)="(\/(?:modeler|javascripts|stylesheets)\/[^"]+)"/g))
      if (!/\?v=\d+$/.test(ref)) unversioned.push(`${url}: ${ref}`);
  }
  assert.deepEqual(unversioned, []);
});

test('static assets are served', async () => {
  for (const url of ['/stylesheets/app.css', '/javascripts/SVGHelper.js', '/javascripts/modeller-withPropertyPanel.js'])
    assert.equal((await admin.get(url)).status, 200, url);
});

test('the health probe answers without a session', async () => {
  const res = await web.client().get('/healthz');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});

test('errors show details without secrets', async () => {
  const res = await admin.get('/instanceDetails?id=does-not-exist');
  assert.ok([403, 404, 500].includes(res.status), String(res.status));
  assert.ok(!res.text.includes('test-session-secret'));
  assert.ok(!/at .*\.js:\d+/.test(res.text), 'no stack trace');
});

test('the instance page carries its model for the Report (drawn by /modeler/report.js as in the editor)', async () => {
  const page = await admin.get(`/instanceDetails?id=${instanceId}`);
  assert.equal(page.status, 200, why(page));
  assert.match(page.text, /<script type="application\/json" data-report-source="model-report">/);
  assert.match(page.text, /src="\/modeler\/report.js\?v=\d+"/, 'its URL carries its build: a browser never keeps an old report');
  const json = page.text.match(/data-report-source="model-report">([^]*?)<\/script>/)[1];
  assert.ok(!json.includes('<'), 'no < in the script element: a model can not end it early');
  assert.match(JSON.parse(json), /id="ToApprove"/, 'the model, its flows included');
  assert.equal((await admin.get('/modeler/report.js')).status, 200);
});

test('the diagram is of the model, not of a run: marks a picture was saved with (the Test tab\'s) are not shown', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const first = await admin.get(`/instanceDetails?id=${instanceId}`);
  const drawn = /<svg[^]*?<\/svg>/.exec(first.text)[0];
  // saved while the Test tab showed a run on it: Submit waiting, with a mark of where the picture came from
  const marked = drawn.replace('<svg', '<svg data-saved="yes"')
    .replace(/(<g class="[^"]*)("[^>]*data-element-id="Submit")/, '$1 test-waiting$2');
  assert.match(marked, /test-waiting[^>]*data-element-id="Submit"/);
  const file = path.join(web.definitionsPath, `${MODEL}.svg`);
  fs.writeFileSync(file, marked);
  try {
    const { instance } = await web.bpmnServer.engine.start(MODEL, {});
    const page = await admin.get(`/instanceDetails?id=${instance.id}`);
    assert.match(page.text, /data-saved="yes"/, 'the saved picture');
    assert.doesNotMatch(page.text, /class="[^"]*\btest-waiting/, 'without the run\'s marks');
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('the instance page: its actors under its data; without security policies, no Access section', async () => {
  const page = (await admin.get(`/instanceDetails?id=${instanceId}`)).text;
  assert.match(page, /<h3 class="instance-subheading" id="instance-actors-heading">Actors<\/h3>/);
  assert.match(page, /<div data-actor="initiator"><dt>initiator<\/dt><dd>[^<]+<\/dd><\/div>/, 'who started it');
  assert.doesNotMatch(page, /id="access-heading"/, 'security policies are off here: who may do what is today\'s rules');
});

test('element templates are a preview, off by default (ELEMENT_TEMPLATES): none offered, the editor without its chooser', async () => {
  const catalog = await admin.get('/model/templates');
  assert.equal(catalog.status, 200);
  assert.deepEqual(JSON.parse(catalog.text), { templates: [], rejected: [], warnings: [], off: true });
  const editor = (await admin.get(`/model/edit/${encodeURIComponent(MODEL)}`)).text;
  assert.equal(JSON.parse(/<script id="modeler-options" type="application\/json">([^<]*)<\/script>/.exec(editor)[1]).elementTemplates, false);
  assert.doesNotMatch((await admin.get('/dashboard/design')).text, /task templates/i);
});

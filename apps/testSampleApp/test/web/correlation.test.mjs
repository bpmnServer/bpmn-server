// @features: correlation-id
// A request's correlation id (docs/docs/api-v3.md, "Tracing a request"): the caller's traceparent or X-Correlation-Id, else one made
// here; answered as a header, shown in an API v3 error, written in the API_TRACE line, and sent on by connectors (and, with the
// engine launched separately, by the call to it) as traceparent and X-Correlation-Id. It decides nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { startWebApp, WebClient, API_KEY, why } from '../support/webApp.mjs';
import { correlationFrom, correlationHeaders, runWithCorrelation, currentCorrelation } from 'bpmn-server';

const TRACE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-corr-')), 'api-trace.jsonl');
const TRACEPARENT = '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01';

test('what a request names: its traceparent, else its X-Correlation-Id, else one made; a bad one is replaced', () => {
  const tp = correlationFrom({ traceparent: TRACEPARENT });
  assert.equal(tp.id, '0af7651916cd43dd8448eb211c80319c');
  assert.equal(tp.traceId, tp.id);
  assert.equal(tp.parentSpanId, 'b7ad6b7169203331');
  assert.equal(tp.from, 'traceparent');
  assert.notEqual(tp.spanId, tp.parentSpanId, 'this hop has its own span');

  const named = correlationFrom({ 'x-correlation-id': 'order-42' });
  assert.equal(named.id, 'order-42');
  assert.equal(named.from, 'header');
  assert.match(named.traceId, /^[0-9a-f]{32}$/);
  assert.equal(correlationFrom({ 'x-correlation-id': 'order-42' }).traceId, named.traceId, 'the same name is the same trace');

  // both: the trace of the one, the name of the other
  const both = correlationFrom({ traceparent: TRACEPARENT, 'x-correlation-id': 'order-42' });
  assert.deepEqual([both.id, both.traceId], ['order-42', '0af7651916cd43dd8448eb211c80319c']);

  // a malformed or unsafe one is replaced, never taken or refused
  for (const headers of [{ traceparent: 'nonsense' }, { traceparent: '00-' + '0'.repeat(32) + '-b7ad6b7169203331-01' }, { 'x-correlation-id': 'a b' },
    { 'x-correlation-id': 'x'.repeat(65) }, { 'x-correlation-id': 'a\nb: c' }, {}]) {
    const made = correlationFrom(headers);
    assert.equal(made.from, 'generated', JSON.stringify(headers));
    assert.match(made.id, /^[0-9a-f]{32}$/);
  }
});

test('what is sent on: traceparent with the same trace and a new span, and the id; nothing outside a request', () => {
  assert.deepEqual(correlationHeaders(), {}, 'outside a request there is none');
  assert.equal(currentCorrelation(), undefined);
  const found = correlationFrom({ 'x-correlation-id': 'order-42' });
  runWithCorrelation(found, () => {
    assert.equal(currentCorrelation().id, 'order-42');
    const first = correlationHeaders(), second = correlationHeaders();
    assert.equal(first['X-Correlation-Id'], 'order-42');
    assert.match(first.traceparent, new RegExp(`^00-${found.traceId}-[0-9a-f]{16}-01$`));
    assert.notEqual(first.traceparent, second.traceparent, 'a call is a span of its own');
  });
  assert.equal(currentCorrelation(), undefined, 'and it does not outlive the request');
});

let web, admin, hr, seen = [];
test.before(async () => {
  process.env.SECRETS_KEY ??= 'a test encryption key';
  hr = http.createServer((req, res) => { seen.push(req.headers); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{}'); });
  await new Promise(resolve => hr.listen(0, '127.0.0.1', resolve));
  web = await startWebApp({ env: { API_TRACE: TRACE } });
  admin = await web.login('admin');
  await admin.get('/dashboard/settings/contract');            // the CSRF token a form posts back
});
test.after(async () => { hr?.close(); await web?.stop(); setImmediate(() => process.exit(0)); });

const get = (headers, url = '/api/v3/me') => new WebClient(web.base).request('GET', url, { headers: { 'x-api-key': API_KEY, ...headers } });

test('every answer carries the id: the caller\'s, or one made; an API v3 error says it too; the API_TRACE line has it', async () => {
  const made = await get({});
  assert.equal(made.status, 200, why(made));
  assert.match(made.headers.get('x-correlation-id'), /^[0-9a-f]{32}$/);
  assert.notEqual((await get({})).headers.get('x-correlation-id'), made.headers.get('x-correlation-id'), 'each request its own');

  assert.equal((await get({ traceparent: TRACEPARENT })).headers.get('x-correlation-id'), '0af7651916cd43dd8448eb211c80319c');
  assert.equal((await get({ 'x-correlation-id': 'order-42' })).headers.get('x-correlation-id'), 'order-42');
  assert.match((await get({ 'x-correlation-id': 'bad id with spaces' })).headers.get('x-correlation-id'), /^[0-9a-f]{32}$/, 'an unsafe one is replaced');
  // a page too: the id is for every request
  assert.equal((await new WebClient(web.base).request('GET', '/login', { headers: { 'x-correlation-id': 'page-1' } })).headers.get('x-correlation-id'), 'page-1');

  const error = await get({ 'x-correlation-id': 'order-43' }, '/api/v3/instances/no-such-instance');
  assert.ok(error.status >= 400, why(error));
  assert.equal(error.body.error.correlationId, 'order-43', 'the error names the request, for a person to quote');
  assert.equal(error.headers.get('x-correlation-id'), 'order-43');

  await new Promise(resolve => setTimeout(resolve, 300));          // appended when the answer is sent
  const lines = fs.readFileSync(TRACE, 'utf8').trim().split('\n').map(line => JSON.parse(line));
  assert.equal(lines.find(l => l.path === '/api/v3/instances/no-such-instance').correlationId, 'order-43');
  assert.ok(lines.filter(l => l.path === '/api/v3/me').every(l => /^[0-9a-f]{32}$|^order-42$|^0af7/.test(l.correlationId)), 'a line for each call has one');
});

test('a connector call carries the request\'s id to the application: traceparent and X-Correlation-Id; with none, none', async () => {
  const doc = JSON.stringify({ openapi: '3.0.3', info: { title: 'HR', version: '1' }, paths: { '/ping': { get: { operationId: 'ping', responses: { 200: { description: 'OK' } } } } } });
  await web.bpmnServer.connectors.add({ id: 'hr', document: doc, baseUrl: `http://127.0.0.1:${hr.address().port}` });
  seen = [];
  // the Test button's call, made for a request that names its id (with the engine launched separately, the engine makes it)
  const ran = await admin.request('POST', '/dashboard/admin/connectors/hr/test', { form: { returnTo: '/dashboard/settings/contract' }, headers: { 'x-correlation-id': 'order-44' } });
  assert.equal(ran.status, 302, why(ran));
  assert.match(decodeURIComponent(ran.location), /Test of hr\/ping: OK/);
  assert.equal(seen.length, 1);
  assert.equal(seen[0]['x-correlation-id'], 'order-44');
  assert.match(seen[0].traceparent, /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
  // the same request id is the same trace: the application's tracing joins it
  seen = [];
  await admin.request('POST', '/dashboard/admin/connectors/hr/test', { form: { returnTo: '/dashboard/settings/contract' }, headers: { 'x-correlation-id': 'order-44' } });
  const again = seen[0].traceparent.split('-')[1];
  assert.equal(again, correlationFrom({ 'x-correlation-id': 'order-44' }).traceId);
  // a request with none still has one made, and sent
  seen = [];
  await admin.request('POST', '/dashboard/admin/connectors/hr/test', { form: { returnTo: '/dashboard/settings/contract' } });
  assert.match(seen[0]['x-correlation-id'], /^[0-9a-f]{32}$/);
});

test('the contract card\'s evidence says which request made its calls, so they are found in the application\'s logs', async () => {
  fs.writeFileSync(path.join(web.definitionsPath, 'app-contract.json'), JSON.stringify({ name: 'hr', apis: [{ id: 'hr', openapi: '/openapi.json' }] }));
  process.env.HR_URL = `http://127.0.0.1:${hr.address().port}`;
  try {
    seen = [];
    const ran = await admin.request('POST', '/dashboard/settings/contract/step', { form: { api: 'hr', step: 'where' }, headers: { 'x-correlation-id': 'order-45' } });
    assert.equal(ran.status, 302, why(ran));
    assert.equal(seen[0]['x-correlation-id'], 'order-45', 'the probe carried it');
    const card = (await admin.get('/dashboard/settings/contract')).text;
    assert.match(card, /correlation id order-45/);
  } finally { delete process.env.HR_URL; }
});

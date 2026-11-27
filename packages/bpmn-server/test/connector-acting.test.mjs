// @features: acting-user
// Who each request is for travels with every connector call: the person the request is for, or SYSTEM when no person started it;
// in a header the connector can rename or switch off. Only who, never a business value.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { makeServer } from './helpers.mjs';
process.env.SECRETS_KEY = 'a test encryption key';

const seen = [];
const api = http.createServer((req, res) => { seen.push(req.headers); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}'); });
let base;
test.before(async () => { await new Promise(r => api.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${api.address().port}`; });
test.after(() => api.close());

const DOCUMENT = { openapi: '3.0.0', info: { title: 'hr', version: '1' }, paths: { '/ping': { get: { operationId: 'ping', responses: { 200: { description: 'ok' } } } } } };

async function hr(extra = {}) {
    const made = await makeServer({});
    await made.server.connectors.install();
    await made.server.connectors.add({ id: 'hr', document: DOCUMENT, baseUrl: base, ...extra });
    return made.server;
}

test('a call carries the person it is for, or SYSTEM', async () => {
    const server = await hr();
    seen.length = 0;
    await server.connectors.call('hr/ping', {}, { actingAs: 'sarah.chen' });
    await server.connectors.call('hr/ping', {});
    await server.connectors.call('hr/ping', {}, { actingAs: null });
    assert.deepEqual(seen.map(h => h['x-owf-on-behalf-of']), ['sarah.chen', 'SYSTEM', 'SYSTEM']);
});

test('the header can be renamed by the connector, or switched off', async () => {
    const server = await hr();
    await server.connectors.update('hr', { actingHeader: 'X-Acting-User' });
    seen.length = 0;
    await server.connectors.call('hr/ping', {}, { actingAs: 'sarah.chen' });
    assert.equal(seen[0]['x-acting-user'], 'sarah.chen');
    assert.equal(seen[0]['x-owf-on-behalf-of'], undefined);
    await server.connectors.update('hr', { actingHeader: false });
    seen.length = 0;
    await server.connectors.call('hr/ping', {}, { actingAs: 'sarah.chen' });
    assert.equal(seen[0]['x-acting-user'], undefined);
    assert.equal(seen[0]['x-owf-on-behalf-of'], undefined);
});

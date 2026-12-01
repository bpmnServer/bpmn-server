// @features: interaction-endpoints
// Interaction endpoints (docs/docs/add-ons/endpoints.md): the endpoint records (made, found by their token only, revoked, expired,
// listed with no token), the operations an endpoint may do, and, the add-on being off by default, that its address and its API
// answer as if there were none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryDocumentStore } from 'bpmn-server';
import { Endpoints, EndpointError, operationOf, DEFAULT_LINK_DAYS } from '../../../../packages/bpmn-web/dist/routes/api/endpoints.js';
import { startWebApp, WebClient, API_KEY, why } from '../support/webApp.mjs';

const fakeServer = () => ({ documentStore: new MemoryDocumentStore(), configuration: { database: { MongoDB: { db: 'endpoints_test' } } } });
const tokenOf = url => url.split('/e/')[1];
const NOW = Date.parse('2026-05-04T09:00:00Z');

test('an endpoint is made with its token in its url, once; the token is not kept, only its hash', async () => {
    const server = fakeServer();
    const endpoints = new Endpoints(server);
    const made = await endpoints.issue({ operation: { type: 'complete', task: 'item-1' }, actsAs: { userName: 'ann', groups: ['Staff'] } }, 'api-service', 'https://owf.example.test/', NOW);
    assert.match(made.url, /^https:\/\/owf\.example\.test\/e\/bpe_[\w-]{40,}$/);
    const token = tokenOf(made.url);
    const [kept] = await server.documentStore.find('endpoints_test', 'wf_endpoints', {});
    assert.equal(JSON.stringify(kept).includes(token), false, 'the token is not kept');
    assert.match(kept.hash, /^[0-9a-f]{64}$/);
    const found = await endpoints.resolve(token, NOW);
    assert.equal(found.id, made.id);
    assert.deepEqual(found.actsAs, { userName: 'ann', groups: ['Staff'] });
    assert.equal(found.presentation, 'form', 'a person\'s operation draws its form');
    assert.equal(await endpoints.resolve('bpe_not-a-token', NOW), undefined);
    assert.equal(await endpoints.resolve('no-prefix', NOW), undefined);
});

test('a link to a person ends (14 days by default); one for a system lasts until revoked; revoked or expired is not found', async () => {
    const endpoints = new Endpoints(fakeServer());
    const person = await endpoints.issue({ operation: { type: 'start', process: 'Leave' }, actsAs: { userName: 'ann' } }, 'svc', 'https://x.test', NOW);
    assert.equal(person.expiresAt, new Date(NOW + DEFAULT_LINK_DAYS * 86_400_000).toISOString());
    assert.ok(await endpoints.resolve(tokenOf(person.url), NOW + 13 * 86_400_000));
    assert.equal(await endpoints.resolve(tokenOf(person.url), NOW + 15 * 86_400_000), undefined, 'expired');

    const system = await endpoints.issue({ operation: { type: 'message', messageId: 'paymentReceived' } }, 'svc', 'https://x.test', NOW);
    assert.equal(system.expiresAt, undefined);
    const record = await endpoints.resolve(tokenOf(system.url), NOW + 400 * 86_400_000);
    assert.ok(record, 'no end');
    assert.equal(record.presentation, 'none');
    assert.equal(record.actsAs, undefined, 'a message is the system\'s');
    assert.equal(await endpoints.revoke(system.id, NOW), true);
    assert.equal(await endpoints.revoke(system.id, NOW), false, 'once');
    assert.equal(await endpoints.resolve(tokenOf(system.url), NOW), undefined, 'revoked');

    const short = await endpoints.issue({ operation: { type: 'signal', signalId: 'stop' }, expiresIn: 30 }, 'svc', 'https://x.test', NOW);
    assert.equal(short.expiresAt, new Date(NOW + 30 * 60_000).toISOString());
});

test('what an endpoint may do, and as whom: never as an administrator, the system or a designer', async () => {
    const endpoints = new Endpoints(fakeServer());
    for (const bad of [{ type: 'delete' }, { type: 'start' }, { type: 'complete', task: '../x' }, { type: 'event', instance: 'i' }, null])
        assert.throws(() => operationOf(bad), e => e instanceof EndpointError && e.status === 400, JSON.stringify(bad));
    assert.deepEqual(operationOf({ type: 'start', process: ' Leave ', startNodeId: 'S1' }), { type: 'start', process: 'Leave', startNodeId: 'S1' });
    await assert.rejects(() => endpoints.issue({ operation: { type: 'complete', task: 't' } }, 'svc', 'https://x.test'), e => e.code === 'BAD_USER');
    for (const group of ['ADMIN', 'system', 'Designer'])
        await assert.rejects(() => endpoints.issue({ operation: { type: 'complete', task: 't' }, actsAs: { userName: 'x', groups: [group] } }, 'svc', 'https://x.test'),
            e => e.status === 403 && e.code === 'GROUP_REFUSED', group);
    await assert.rejects(() => endpoints.issue({ operation: { type: 'message', messageId: 'm' }, expiresIn: -5 }, 'svc', 'https://x.test'), e => e.code === 'BAD_EXPIRY');
});

test('the list says what exists, by task, instance, process or message, with no token and no hash', async () => {
    const endpoints = new Endpoints(fakeServer());
    await endpoints.issue({ operation: { type: 'complete', task: 'item-1' }, actsAs: { userName: 'ann' } }, 'svc', 'https://x.test', NOW);
    await endpoints.issue({ operation: { type: 'complete', task: 'item-2' }, actsAs: { userName: 'bob' } }, 'svc', 'https://x.test', NOW + 1);
    await endpoints.issue({ operation: { type: 'message', messageId: 'paid' } }, 'svc', 'https://x.test', NOW + 2);
    const all = await endpoints.list();
    assert.equal(all.length, 3);
    assert.ok(all.every(e => !('hash' in e) && !('token' in e)));
    assert.deepEqual((await endpoints.list({ task: 'item-2' })).map(e => e.actsAs.userName), ['bob']);
    assert.equal((await endpoints.list({ messageId: 'paid' })).length, 1);
    await endpoints.used(all[0].id, NOW + 10);
    assert.equal((await endpoints.list({ messageId: 'paid' }))[0].uses, 1);
});

// ---- the web app, where the add-on is off (app-config.json does not name it)

let web;
test.before(async () => { web = await startWebApp(); });
test.after(async () => { await web?.stop(); setImmediate(() => process.exit(0)); });

test('the add-on off: an endpoint\'s address is not found, whatever its token, and the API says the add-on is off', async () => {
    const client = new WebClient(web.base);
    const page = await client.request('GET', '/e/bpe_' + 'a'.repeat(43));
    assert.equal(page.status, 404, why(page));
    assert.equal(page.headers.get('cache-control'), 'no-store');
    assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
    const post = await client.request('POST', '/e/bpe_' + 'a'.repeat(43), { json: {} });
    assert.equal(post.status, 404);
    const api = await client.request('POST', '/api/v3/endpoints', { headers: { 'x-api-key': API_KEY }, json: { operation: { type: 'message', messageId: 'm' } } });
    assert.equal(api.status, 404, why(api));
    assert.equal((await api.json()).error.code, 'ADDON_OFF');
});

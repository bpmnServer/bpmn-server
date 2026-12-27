// @features: interaction-endpoints
// Interaction endpoints with the add-on on (docs/docs/add-ons/endpoints.md): a link made through API v3 to start a process as a
// person; its page (the start form), the case it starts as that person, and the link revoked: not found after.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startWebApp, WebClient, API_KEY, why, exitIfAlone } from '../support/webApp.mjs';

let web, dir;
test.before(async () => {
    // the add-on is off until app-config.json names it: this app's own, beside its .env
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'endpoints-on-'));
    fs.writeFileSync(path.join(dir, 'app-config.json'), JSON.stringify({ addOns: ['endpoints'] }));
    web = await startWebApp({ envFile: path.join(dir, '.env') });
});
test.after(async () => { await web?.stop(); fs.rmSync(dir, { recursive: true, force: true }); exitIfAlone(); });

const api = (method, url, json) => new WebClient(web.base).request(method, url, { headers: { 'x-api-key': API_KEY }, ...(json ? { json } : {}) });

test('a start link for a person: its page is the start form; it starts the case as that person; revoked, it is not found', async () => {
    const made = await api('POST', '/api/v3/endpoints', { operation: { type: 'start', process: 'leave-request' }, actsAs: { userName: 'staff', groups: ['staff'] } });
    assert.equal(made.status, 201, why(made));
    const address = new URL(made.body.url).pathname;
    assert.match(address, /^\/e\/bpe_/);

    // its page: the start form, changing nothing
    const before = (await web.bpmnServer.dataStore.findInstances({ name: 'leave-request' })).length;
    const page = await new WebClient(web.base).request('GET', address);
    assert.equal(page.status, 200, why(page));
    assert.equal(page.headers.get('cache-control'), 'no-store');
    assert.match(page.text, /<form[^>]*action="\/e\/bpe_/, 'the form posts back to the link');
    assert.equal((await web.bpmnServer.dataStore.findInstances({ name: 'leave-request' })).length, before, 'a GET changes nothing');

    // submitted: the case, started as the person the link is for
    const done = await new WebClient(web.base).request('POST', address, { json: { data: { days: 2, reason: 'rest' } } });
    assert.ok(done.status < 300, why(done));
    const started = (await web.bpmnServer.dataStore.findInstances({ name: 'leave-request' }, 'full')).filter(i => i.data?.reason === 'rest');
    assert.equal(started.length, 1, 'one case');
    assert.equal(started[0].userName ?? started[0].startedBy ?? started[0].actors?.initiator, 'staff', 'as the person the link is for');

    // listed with no token; revoked, the address is not found
    const list = await api('GET', '/api/v3/endpoints');
    assert.equal(list.status, 200, why(list));
    assert.ok(!JSON.stringify(list.body).includes(address.split('/e/')[1]), 'no token in the list');
    const revoked = await api('DELETE', `/api/v3/endpoints/${made.body.id}`);
    assert.ok(revoked.status < 300, why(revoked));
    assert.equal((await new WebClient(web.base).request('GET', address)).status, 404);
});

test('a link asked for wrongly is refused with why, as a 400, not a failure of the server', async () => {
    const bad = await api('POST', '/api/v3/endpoints', { operation: { type: 'start', process: 'leave-request' }, actsAs: { userName: 'staff', groups: ['staff'] }, expiresIn: -5 });
    assert.equal(bad.status, 400, why(bad));
    assert.equal(bad.body.error.code, 'BAD_EXPIRY');
    const noOperation = await api('POST', '/api/v3/endpoints', {});
    assert.equal(noOperation.status, 400, why(noOperation));
    assert.equal(noOperation.body.error.code, 'BAD_OPERATION');
});

// @features: messaging
// The Messages page (Dashboard ▸ Messages): the engine's outbox, which every server has (what cases send, kept with them,
// delivered after their saves), for administrators; the inbox is the Messaging add-on's. An entry nothing handles is shown
// waiting; Discard gives it up, kept as dead with who did.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWebApp, why, exitIfAlone } from '../support/webApp.mjs';

let web, admin, staff;
test.before(async () => {
    web = await startWebApp();
    [admin, staff] = await Promise.all([web.login('admin'), web.login('staff')]);
});
test.after(async () => { await web?.stop(); exitIfAlone(); });

test('the outbox on the Messages page: an entry nothing handles waits; Discard gives it up; administrators only', async () => {
    const { id } = await web.bpmnServer.engine.start('leave-request', {}, null, 'staff');
    const key = `test-kind:${id}`;
    await web.bpmnServer.engine.appendOutbox(id, [{ kind: 'test-kind', key, data: { note: 'nothing handles me' } }]);

    assert.equal((await staff.get('/dashboard/messages')).status, 403, 'administrators only');
    let page = await admin.get('/dashboard/messages?status=pending');
    assert.equal(page.status, 200, why(page));
    assert.ok(page.text.includes(key), 'listed');
    assert.match(page.text, new RegExp(`${key}[\\s\\S]*?waiting`), 'waiting: nothing handles its kind');
    assert.match(page.text, /The inbox is the Messaging add-on's: off|Inbox/);

    const res = await admin.post(`/dashboard/messages/outbox/${encodeURIComponent(key)}/discard`, {});
    assert.equal(res.status, 302, why(res));
    assert.match(decodeURIComponent(res.location), /Discarded/);
    page = await admin.get('/dashboard/messages?status=dead');
    assert.ok(page.text.includes(key), 'kept, as dead');
    assert.ok(!(await web.bpmnServer.dataStore.findInstances({ id }, 'full'))[0].outbox?.some(e => e.key === key), 'out of the case');
});

// A server in a process of its own, for the crash tests (test/crash.test.mjs): its store a SQLite file, so what it saved
// survives a kill. The parent sends commands (IPC) and kills it (SIGKILL: no shutdown, nothing flushed) at the points it
// asks for. Its service `book` sends by the outbox (context.outbox.add); the handler for that kind posts to the mock
// external service the parent runs, with the entry's key.
import fs from 'node:fs';
import { SqliteDocumentStore, OUTBOX_STATUS } from '../../dist/index.js';
import { makeServer } from '../helpers.mjs';

const [dbPath, dir, mockUrl] = process.argv.slice(2);
let crashAt = null;          // 'in-service' | 'before-dispatch' | 'after-dispatch'
const die = () => process.kill(process.pid, 'SIGKILL');

const services = {
    async book(input, context) {
        if (crashAt === 'in-service') die();
        context.outbox.add('courier.book', { parcel: context.data.parcel }, `book:${context.instance.id}`);
        return { booking: 'requested' };
    },
};
const store = new SqliteDocumentStore(dbPath);
// a lock goes stale when its holder stops renewing it (a killed server): short here, so a test can wait it out
const { server } = await makeServer({ store, dir, services, locks: { staleAfter: Number(process.env.CRASH_STALE_MS ?? 1500) }, extra: { addOns: () => [] } });
server.registrations.addOutboxHandler('courier.book', async entry => {
    if (crashAt === 'before-dispatch') die();
    const res = await fetch(mockUrl, { method: 'POST', headers: { 'content-type': 'application/json', 'x-owf-key': entry.key }, body: JSON.stringify(entry.data) });
    if (!res.ok) throw new Error('the courier answered ' + res.status);
    if (crashAt === 'after-dispatch') die();
});

const summary = instance => instance && ({ id: instance.id, status: instance.status, outbox: instance.outbox ?? [],
    items: instance.items.filter(i => !/SequenceFlow$/.test(i.type)).map(i => `${i.elementId}:${i.status}`) });
const commands = {
    crashAt: ({ point }) => { crashAt = point; return {}; },
    start: async ({ name, data }) => ({ id: (await server.engine.start(name, data)).id }),
    invoke: async ({ id, elementId }) => { await server.engine.invoke({ id, 'items.elementId': elementId, 'items.status': 'wait' }, {}); return {}; },
    get: async ({ id }) => summary(await server.dataStore.findInstance({ id }, 'full')),
    status: async ({ id }) => ({ rows: await server.outbox.statusOf(id) }),
    // a lease run out (the server that held it is gone): due now
    expireLeases: async () => { await server.dataStore.db.update('bpmn_test', OUTBOX_STATUS, { status: 'sending' }, { $set: { nextAt: new Date(0).toISOString() } }, { multi: true }); return {}; },
    pass: async () => ({ delivered: await server.outbox.pass() }),
    // what Administration's "Invoked again" does with a step left running (a hung step): its work again, then on
    recover: async ({ id, elementId }) => {
        const instance = await server.dataStore.findInstance({ id }, 'full');
        const item = instance.items.find(i => i.elementId === elementId);
        await server.engine.invoke({ 'items.id': item.id }, {}, null, { recover: true });
        return {};
    },
    exit: async () => { await server.shutdown(); setImmediate(() => process.exit(0)); return {}; },
};
process.on('message', async ({ n, cmd, args }) => {
    try { process.send({ n, ok: true, result: await commands[cmd](args ?? {}) }); }
    catch (error) { process.send({ n, ok: false, error: String(error?.message ?? error) }); }
});
process.send({ ready: true });
fs.writeFileSync(dbPath + '.pid', String(process.pid));

// @features: mongodb
// A MongoDB store, once closed (its server shut down), stays closed: a call that comes after (work that finished after
// the shutdown) fails, and opens no new connection. It opened one before, that nothing closed, and that kept the process
// alive. No MongoDB is needed: the store never tries to connect.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MongoDB } from '../dist/index.js';

test('a closed MongoDB store opens no new connection: a call after close() fails, and says why', async () => {
    const store = new MongoDB({ db_url: 'mongodb://127.0.0.1:1/never' }, null);
    let connected = 0;
    store.connect = async () => { connected++; throw new Error('it tried to connect'); };
    await store.close();
    await assert.rejects(() => store.getClient(), /store is closed/);
    await assert.rejects(() => store.find('bpmn', 'wf_instances', {}), /store is closed/);
    assert.equal(connected, 0, 'no connection was attempted');
});

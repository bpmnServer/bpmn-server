// @features: case-id-service
// The data store's counter (DataStore.nextSequence), which an application's newCaseId uses: a number for a name and a key,
// never given twice, also when callers ask at once; each key counts on its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeServer } from './helpers.mjs';

test('numbers count from 1 for each name and key, and never repeat when callers ask at once', async () => {
  const { server } = await makeServer({});
  const store = server.dataStore;
  assert.equal(await store.nextSequence('caseId', 'LV-2026'), 1);
  assert.equal(await store.nextSequence('caseId', 'LV-2026'), 2);
  assert.equal(await store.nextSequence('caseId', 'LV-2027'), 1, 'a key of its own: a new year starts again');
  assert.equal(await store.nextSequence('invoice', 'LV-2026'), 1, 'a name of its own');
  const numbers = await Promise.all(Array.from({ length: 12 }, () => store.nextSequence('caseId', 'busy')));
  assert.equal(new Set(numbers).size, 12, numbers.join(','));
  assert.deepEqual([...numbers].sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i + 1));
});

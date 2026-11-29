// @features: service-call
// The sample application's own services called on their own, as the integration guide says to try an integration point
// before any model (engine.callService): by name, with an input, as a person or as SYSTEM; one that is not there is said.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startWebApp } from '../support/webApp.mjs';

let web;
test.before(async () => { web = await startWebApp(); });
test.after(async () => { await web?.stop(); setImmediate(() => process.exit(0)); });

test('the sample\'s add service answers with its output and the time, as a person and as SYSTEM', async () => {
  const asSam = await web.bpmnServer.engine.callService('add', { v1: 2, v2: 3 }, 'sam');
  assert.equal(asSam.ok, true, JSON.stringify(asSam));
  assert.equal(typeof asSam.ms, 'number');
  const asSystem = await web.bpmnServer.engine.callService('add', { v1: 2, v2: 3 });
  assert.equal(asSystem.ok, true, JSON.stringify(asSystem));
  assert.deepEqual(asSystem.output, asSam.output);
});

test('a service the sample does not have is NO_SERVICE', async () => {
  const answer = await web.bpmnServer.engine.callService('nope', {});
  assert.equal(answer.ok, false);
  assert.equal(answer.error.code, 'NO_SERVICE');
});

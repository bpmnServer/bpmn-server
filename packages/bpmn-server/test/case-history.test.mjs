// @features: policies
// A case's history (its log) written from outside a run: engine.appendDecisions, as an add-on's timer or a denied
// request does; each line a decision as a run writes one, kept by the runs after it. And the history's verbs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeServer, coverage } from './helpers.mjs';
import { actionVerb, RATIONALE_VERBS, actionOf } from './with-addons.mjs';

test('engine.appendDecisions: a decision added to a saved case, as a run writes one; the runs after it keep it', async () => {
    const { server } = await makeServer({ services: coverage(true) });
    const started = await server.engine.start('property-claim', { claimId: 'C-H1' }, null, 'clerk');
    const id = started.instance.id;
    const ok = await server.engine.appendDecisions(id, [{ seq: 1, element: "user task 'Review' (Review)", action: 'reminded: bob', why: ['policy Approval, rule "Remind"'] }]);
    assert.equal(ok, true);
    const logs = async () => (await server.dataStore.findInstances({ id }, 'full'))[0].logs;
    const entry = (await logs()).find(l => l.action === 'reminded: bob');
    assert.ok(entry, 'in the case\'s history');
    assert.equal(entry.type, 'decision');
    assert.equal(entry.seq, 1);
    assert.match(entry.message, /^seq: 1   user task 'Review' \(Review\)\naction: reminded: bob\nwhy:\n    policy Approval, rule "Remind"$/);
    // a run after it saves the case again: the line stays
    const item = started.instance.items.find(i => i.status === 'wait');
    if (item) await server.engine.invoke({ 'items.id': item.id }, {}, 'clerk');
    assert.ok((await logs()).some(l => l.action === 'reminded: bob'), 'kept by the next run');
    assert.equal(await server.engine.appendDecisions(id, []), false, 'nothing to add');
});

test("the history's verbs: the part of an action before its first colon, from the list; a line of before has none", () => {
    assert.equal(actionVerb('reminded: bob'), 'reminded');
    assert.equal(actionVerb('timer set: Sat 10 Jan 2026 09:00'), 'timer set');
    assert.equal(actionVerb('denied: complete, sam'), 'denied');
    assert.equal(actionVerb('is claimed by dora'), null, 'the wording of before');
    assert.equal(actionVerb("takes 'yes' (f1)"), null, "the engine's own");
    const rule = { name: 'R', file: 'P' };
    const who = (users, groups = []) => ({ users, groups });
    assert.equal(actionOf({ rule, verb: 'assign', who: who(['bob']) }), 'assigned: bob');
    assert.equal(actionOf({ rule, verb: 'assign', who: who([], ['HR']) }), 'offered: HR');
    assert.equal(actionOf({ rule, verb: 'escalate', who: who(['carol']) }), 'escalated: carol');
    assert.equal(actionOf({ rule, verb: 'tell', who: who([], ['HR']) }), 'notified: HR');
    assert.equal(actionOf({ rule, verb: 'record', failed: 'the directory (resources) failed', error: 'not decided: the directory (resources) failed' }), 'not decided: the directory (resources) failed');
    for (const o of [{ verb: 'assign', who: who(['a']) }, { verb: 'priority', value: 'high' }, { verb: 'remind', who: who(['a']) }, { verb: 'allow' }, { verb: 'deny' }, { verb: 'markLate' }])
        assert.ok(RATIONALE_VERBS.includes(actionVerb(actionOf({ rule, ...o }))), JSON.stringify(o));
});

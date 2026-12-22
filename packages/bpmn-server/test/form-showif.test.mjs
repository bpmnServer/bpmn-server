// @features: form-field-showif
// A form field's owf:showIf (engine/ShowIf.ts): when the field is there at all. A path alone is there when it has a
// value; comparisons, &&, || and ! read the case's data; a field that is not there is left out and has no rules to keep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { showIfHolds, showIfProblem, showIfOf, visibleFields, formProblems } from '../dist/index.js';

const holds = (text, data = {}, assignee) => showIfHolds(text, { data, assignee });

test('a path alone: there when it has a value (0 and false are values)', () => {
    assert.equal(holds('data.reason', { reason: 'sick' }), true);
    for (const empty of [undefined, null, '', []]) assert.equal(holds('data.reason', { reason: empty }), false, JSON.stringify(empty));
    assert.equal(holds('data.reason', {}), false);
    assert.equal(holds('data.days', { days: 0 }), true);
    assert.equal(holds('data.ok', { ok: false }), true);
});

test('comparisons, and, or, not, parentheses', () => {
    assert.equal(holds("data.kind == 'sick'", { kind: 'sick' }), true);
    assert.equal(holds("data.kind != 'sick'", { kind: 'sick' }), false);
    assert.equal(holds('data.days > 5', { days: '7' }), true, 'text from a drawn form is a number');
    assert.equal(holds('data.days <= 5', { days: 5 }), true);
    assert.equal(holds('data.days > 5', {}), false, 'no value, no order');
    assert.equal(holds("data.a && data.b", { a: 1 }), false);
    assert.equal(holds("data.a || data.b", { b: 1 }), true);
    assert.equal(holds("!data.a", {}), true);
    assert.equal(holds("(data.a || data.b) && data.days > 1", { b: 1, days: 2 }), true);
    assert.equal(holds("assignee == 'ann'", {}, 'ann'), true);
    assert.equal(holds('data.x == null', {}), true);
});

test('no condition, or one that does not parse, leaves the field there; verifyModel reports the latter', () => {
    assert.equal(holds(undefined), true);
    assert.equal(holds('  '), true);
    assert.equal(holds('data.a >', {}), true);
    assert.equal(showIfProblem('data.a >'), 'the condition ends too soon');
    assert.match(showIfProblem('foo.bar'), /does not start with data or assignee/);
    assert.match(showIfProblem('data.__proto__.x'), /can not be read/);
    assert.match(showIfProblem("data.a == 'x"), /not closed/);
    assert.match(showIfProblem('process.exit()'), /does not start with|not understood|not expected/);
    assert.equal(showIfProblem("data.a == 'x'"), null);
    assert.equal(showIfProblem(undefined), null);
});

const field = (id, showIf, constraints = []) => ({
    id, label: id, type: 'string', $attrs: showIf ? { 'owf:showIf': showIf } : {},
    $children: constraints.length ? [{ $type: 'camunda:validation', $children: constraints.map(name => ({ name })) }] : [],
});

test('a field is read from the model and filtered by the data', () => {
    const fields = [field('a'), field('reason', 'data.reason'), field('b', "data.kind == 'x'")];
    assert.equal(showIfOf(fields[1]), 'data.reason');
    assert.equal(showIfOf(fields[0]), undefined);
    assert.deepEqual(visibleFields(fields, { data: { reason: 'r' } }).map(f => f.id), ['a', 'reason']);
    assert.deepEqual(visibleFields(fields, { data: { kind: 'x' } }).map(f => f.id), ['a', 'b']);
});

test('a field that is not there is not required', async () => {
    const fields = [field('note', "data.kind == 'other'", ['required'])];
    assert.deepEqual(await formProblems({}, fields, {}, { kind: 'sick' }), []);
    const problems = await formProblems({}, fields, {}, { kind: 'other' });
    assert.equal(problems[0]?.rule, 'required');
    assert.deepEqual(await formProblems({}, fields, { kind: 'other', note: 'why' }, {}), [], 'the form sends the value that makes it there');
});

test('a field there by who the task is given to keeps its rules when the task is completed, as when shown', async () => {
    const fields = [field('approval', "assignee == 'ann'", ['required'])];
    assert.equal((await formProblems({}, fields, {}, {}, { item: { assignee: 'ann' } }))[0]?.rule, 'required', "ann's: there, so required");
    assert.deepEqual(await formProblems({}, fields, {}, {}, { item: { assignee: 'bob' } }), [], "bob's: not there");
    assert.deepEqual(await formProblems({}, fields, {}, {}), [], 'given to no one: not there');
});

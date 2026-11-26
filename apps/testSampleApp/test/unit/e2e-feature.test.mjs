// @features: e2e-runner
// The browser test's reading of the models' .feature files (packages/bpmn-web/src/e2e/feature.ts): which steps it maps to what a
// person does in the application, how a check reads an instance as API v3 answers it, and that a step with no mapping is not guessed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeature, interpret, evaluate } from 'bpmn-web';

const FEATURE = `Feature: Leave Application
  Background:
    Given user:admin @login

  Scenario: An approved request is recorded, and the employee told
    Given @stub service:recordLeave with
      """javascript
      return { recordId: 'LV-1' };
      """
    When user:user1 @login with role of "Employee"
      And @start process:"Leave Application" as :leave
      And @invoke element:Request in :leave
        | LeaveType | Vacation   |
        | StartDate | 2026-12-01 |
      And @invoke element:Request in :leave is refused
        | StartDate | 2026-12-05 |
    Then @check :leave status is "end"
      And @check :leave data.days is 5
      And @check :leave passed element:Tell 1 times

  Scenario: Another
    When @wait 3 seconds
`;

test('the scenarios of a .feature file are read: a background first, each step with its two-column table', () => {
  const found = parseFeature(FEATURE, 'Leave Application');
  assert.deepEqual(found.map(s => s.name), ['An approved request is recorded, and the employee told', 'Another']);
  const steps = found[0].steps;
  assert.equal(steps[0].text, 'user:admin @login', 'the background first');
  const invoke = steps.find(s => s.text.startsWith('@invoke element:Request in :leave') && s.table.length === 2);
  assert.deepEqual(invoke.table, [['LeaveType', 'Vacation'], ['StartDate', '2026-12-01']]);
});

test('a step is mapped to what a person does; one with no mapping is null, not guessed', () => {
  assert.deepEqual(interpret('user:user1 @login with role of "Employee"'), { kind: 'login', user: 'user1', role: 'Employee' });
  assert.deepEqual(interpret('user:admin @login'), { kind: 'login', user: 'admin' });
  assert.deepEqual(interpret('@start process:"Leave Application" as :leave'), { kind: 'start', process: 'Leave Application', alias: 'leave' });
  assert.deepEqual(interpret('@invoke element:Request in :leave'), { kind: 'invoke', element: 'Request', alias: 'leave', refused: false });
  assert.deepEqual(interpret('@invoke element:Request in :leave is refused'), { kind: 'invoke', element: 'Request', alias: 'leave', refused: true });
  assert.equal(interpret('@stub service:recordLeave with').kind, 'ignored');
  assert.deepEqual(interpret('@check :leave status is "end"'), { kind: 'check', alias: 'leave', check: { type: 'status', expected: 'end' } });
  assert.deepEqual(interpret('@check :leave data.days is 5').check, { type: 'data', path: 'days', expected: 5 });
  assert.deepEqual(interpret('@check :leave passed element:Tell 1 times').check, { type: 'passed', element: 'Tell', times: 1 });
  assert.deepEqual(interpret('@check :leave has 1 items of element:Request').check, { type: 'count', element: 'Request', times: 1 });
  assert.deepEqual(interpret('@check :leave last element:Approve status is "wait"').check, { type: 'last', element: 'Approve', field: 'status', expected: 'wait' });
  assert.equal(interpret('@wait 3 seconds'), null);
  assert.equal(interpret('@check :leave data.days is greater than 3'.replace('is greater than', 'matches')), null, 'a check it cannot read');
});

test('a check reads an instance as API v3 answers it', () => {
  const instance = { status: 'end', data: { days: 5, who: { name: 'Ann' } }, items: [
    { elementId: 'Request', status: 'end' }, { elementId: 'Request', status: 'wait' }, { elementId: 'Tell', status: 'end' }] };
  const ok = check => evaluate(check, instance);
  assert.equal(ok({ type: 'status', expected: 'end' }).ok, true);
  assert.equal(ok({ type: 'status', expected: 'wait' }).ok, false);
  assert.equal(ok({ type: 'data', path: 'days', expected: 5 }).ok, true);
  assert.equal(ok({ type: 'data', path: 'days', expected: '5' }).ok, true, 'a number is the text it was typed as');
  assert.equal(ok({ type: 'data', path: 'who.name', expected: 'Ann' }).ok, true);
  assert.equal(ok({ type: 'data', path: 'who.age', expected: 3 }).found, undefined);
  assert.equal(ok({ type: 'passed', element: 'Tell', times: 1 }).ok, true);
  assert.equal(ok({ type: 'count', element: 'Request', times: 2 }).ok, true);
  assert.equal(ok({ type: 'last', element: 'Request', field: 'status', expected: 'wait' }).ok, true);
  assert.equal(ok({ type: 'last', element: 'Gone', field: 'status', expected: 'wait' }).ok, false);
});

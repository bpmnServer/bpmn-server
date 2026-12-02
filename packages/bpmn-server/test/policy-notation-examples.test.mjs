// @features: policies
// Ten executable examples for the notation in docs/design/policy-language.md.
// These are intentionally small contract tests: each example exercises one design claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compileRules, testRules, answerRequest } from './with-addons.mjs';

const PEOPLE = `
  Background:
    Given the resources:
      | name | groups      | manager | knows                 | licensed in | speaks          | open tasks |
      | Ann  | Staff       | Bob     |                       |             |                 | 0          |
      | Bob  | Managers    | Carol   |                       |             |                 | 1          |
      | Carol| Managers    |         |                       |             |                 | 0          |
      | Hana | HR          | Carol   |                       |             |                 | 0          |
      | Tom  | Technicians |         | gas boiler, heat pump| TX, OK      | English         | 2          |
      | Rosa | Technicians |         | gas boiler            | TX          | English, Spanish| 4          |
      | Lee  | Technicians |         | heat pump             | TX          | English         | 0          |
      | Sam  | Dispatch    |         |                       |             | English         | 0          |
`;

async function assertExample(rules, feature, label) {
    const result = await testRules({ rules, file: `${label}.rules`, feature: `Feature: ${label}\n${feature}` });
    assert.deepEqual(result.problems.filter(p => p.severity === 'error'), [], `${label}: policy problems`);
    const failed = result.scenarios.filter(s => !s.passed)
        .map(s => `${s.name}: ${s.failures.join('; ')}`);
    assert.deepEqual(failed, [], `${label}: ${failed.join('\n')}`);
    return result;
}

test('01: a task is assigned to a resource and receives a due date', async () => {
    await assertExample(`Policy: Approval
Definitions:
  - 'approver' : the @manager-of \${actors.requestor}
Rule: Who approves
  on <task created>
    then <assign> to the 'approver'
    and <set due date> to 2 working days
`, `${PEOPLE}
  Scenario: A short leave goes to the manager
    Given a task with "actors.requestor" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task is created
    Then it is assigned to "Bob"
    And it is due Wednesday 9:00
    And rule "Who approves" decided it
`, '01-assignment-and-due-date');
});

test('02: an if branch overrides the default and sets another decision', async () => {
    await assertExample(`Policy: Approval
Definitions:
  - 'long leave' : when \${data.days} > 10
  - 'approver' : the @manager-of \${actors.requestor}
Rule: Who approves
  on <task created>
    if 'long leave'
      then <assign> to role "HR"
      and <set priority> to "high"
    else
      then <assign> to the 'approver'
`, `${PEOPLE}
  Scenario: A long leave goes to HR
    Given a task with "actors.requestor" = "Ann" and "days" = 12
    When the task is created
    Then it is assigned to "HR"
    And it is high
    And rule "Who approves: if 'long leave'" decided it
    And the Rationale says "'long leave'"
`, '02-branch-specificity');
});

test('03: an empty lookup uses an explicit fallback, not an accidental assignee', async () => {
    await assertExample(`Policy: Approval
Definitions:
  - 'approver' : the @manager-of \${actors.requestor}
Rule: Who approves
  on <task created>
    then <assign> to the 'approver' or to role "HR" if there is none
`, `${PEOPLE}
  Scenario: A top-level manager falls back to HR
    Given a task with "actors.requestor" = "Carol" and "days" = 3
    When the task is created
    Then it is assigned to "HR"
    And the Rationale says "fallback"
`, '03-explicit-fallback');
});

test('04: a qualifier filters hard requirements and a preference chooses one match', async () => {
    await assertExample(`Policy: Field service
Definitions:
  - 'qualified technician' : a resource whose @groups includes "Technicians"
      and @skills includes \${data.skill}
      and @licensedStates includes \${data.state}
Rule: Assign the visit
  on <task created>
    if a 'qualified technician' exists
      then <assign> to a 'qualified technician' <fewest open tasks>
    else
      then <assign> to role "Dispatch"
`, `${PEOPLE}
  Scenario: A licensed technician with the skill is selected
    Given a task with "skill" = "gas boiler" and "state" = "TX"
    When the task is created
    Then it is assigned to "Tom"

  Scenario: No one qualifies and Dispatch is offered the work
    Given a task with "skill" = "heat pump" and "state" = "NM"
    When the task is created
    Then it is assigned to "Dispatch"
`, '04-qualifier-and-preference');
});

test('05: an inline table uses first-match semantics and records the winning row', async () => {
    await assertExample(`Policy: Department approval
Definitions:
  - 'approver' : the @manager-of \${actors.requestor}
Rule: Who approves
  on <task created>
  then by the first row that matches:
    | \${data.days} | \${data.department} | <assign>              | <set priority> |
    | > 10         | -                  | role "HR"              | "high"         |
    | -            | "Sales"            | role "Sales Managers"  | "normal"       |
    | -            | -                  | the 'approver'          | "normal"       |
`, `${PEOPLE}
  Scenario: Long leave takes the first row
    Given a task with "actors.requestor" = "Ann" and "days" = 12 and "department" = "Sales"
    When the task is created
    Then it is assigned to "HR"
    And it is high
    And the Rationale says "row 1"
`, '05-inline-first-match');
});

test('06: a timer reminds before work is taken and is cancelled by claim', async () => {
    await assertExample(`Policy: Reminders
Rule: Remind until someone takes it
  on 1 day after <task created>
    until <task claimed>
  then <remind> user "Bob"
`, `${PEOPLE}
  Scenario: An untouched task is reminded
    Given a task with "actors.requestor" = "Ann"
    And it is Monday 9:00
    When the task is created
    And 1 day passes
    Then "Bob" is reminded

  Scenario: A claimed task is not reminded later
    Given a task with "actors.requestor" = "Ann"
    And it is Monday 9:00
    When the task is created
    And the task is assigned to "Bob"
    And the task is claimed by "Bob"
    And 2 days pass
    Then nothing happened
`, '06-timer-cancellation');
});

test('07: an escalation changes the assignee and interpolates the previous one', async () => {
    await assertExample(`Policy: Escalation
Definitions:
  - 'approver' : the @manager-of \${actors.requestor}
  - 'senior approver' : the @manager-of the 'approver'
Rule: Initial approval
  on <task created>
    then <assign> to the 'approver'
Rule: Late approval
  on 2 days after <task created>
    then <escalate> to the 'senior approver'
    and <notify> the 'approver' with "Approval for \${actors.requestor} was passed to \${actors.assignee}"
`, `${PEOPLE}
  Scenario: Late work moves to the senior manager
    Given a task with "actors.requestor" = "Ann"
    And it is Monday 9:00
    When the task is created
    And 2 days pass
    Then it is assigned to "Carol"
    And it was escalated 1 times
    And "Bob" is told "Approval for Ann was passed to Carol"
`, '07-escalation-and-interpolation');
});

test('08: completion conditions select the matching notification and not the other outcome', async () => {
    const result = await assertExample(`Policy: Outcomes
Rule: Approved
  on <task completed>
    if \${data.decision} is "approved"
      then <notify> \${actors.requestor} with "Your leave is approved"
    else if \${data.decision} is "rejected"
      then <notify> \${actors.requestor} with "Your leave is not approved"
`, `${PEOPLE}
  Scenario: Rejection tells only the requester
    Given a task with "actors.requestor" = "Ann" and "decision" = "rejected"
    When the task is created
    And the task is completed
    Then "Ann" is told "Your leave is not approved"
`, '08-completion-outcomes');
    assert.ok(!result.scenarios[0].happened.some(h => /Your leave is approved/.test(h)),
        'the approval notification must not be emitted for a rejection');
});

test('09: service failure is an explicit deferred boundary, not silently accepted', () => {
    const set = compileRules(`Policy: Recording
Rule: Record failure
  on <service failed>
    then <try again> in 1 hour
`, 'Recording.rules');
    assert.ok(set.problems.some(p => p.severity === 'error' && /service failed|unknown|event/i.test(p.message)),
        JSON.stringify(set.problems));
});

test('10: a deny wins over an allow for the same access request', async () => {
    const set = compileRules(`Policy: Access
Rule: HR may complete
  on <completion requested>
    if \${user} in [\${actors.assignee}, \${actors.candidate}]
      then <allow>
Rule: Requester cannot complete
  on <completion requested>
    if \${user} is \${actors.requestor}
      then <deny>
`, 'Access.rules');
    assert.deepEqual(set.problems.filter(p => p.severity === 'error'), []);
    const scope = (name, groups) => ({ sets: [set], case: {
        id: 'case-1', process: 'Leave', data: {}, requester: 'Ann', actors: { requestor: 'Ann', assignee: 'Bob', candidate: ['HR'] }, startedAt: new Date(), status: 'running',
        tasks: [{ id: 'task-1', name: 'Approve', elementId: 'Approve', status: 'wait', assignee: 'Bob', candidateGroups: ['HR'] }]
    }, task: { id: 'task-1', name: 'Approve', elementId: 'Approve', status: 'wait', assignee: 'Bob', candidateGroups: ['HR'] },
    now: new Date(), directory: { resources: () => [{ name: 'Ann', groups: ['Staff'] }, { name: 'Bob', groups: ['Managers'] }, { name: 'Hana', groups: ['HR'] }] },
    asker: { name, groups } });
    assert.equal((await answerRequest(scope('Bob', ['Managers']), 'complete')).answer, 'allow');
    assert.equal((await answerRequest(scope('Ann', ['Staff']), 'complete')).answer, 'deny');
});

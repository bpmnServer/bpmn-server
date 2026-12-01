// @features: work-rules
// Work rules (docs/design/work-rules.md): a process's rules in plain English, compiled and checked, tested on their own
// with made-up people and a clock that moves, and answering a running case's events and the times they wait for.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compileRules, testRules, addDuration, parseDuration, parseMoment, pollTimers, RULES_TIMERS } from '../dist/index.js';
import { makeServer, definitionsFolder } from './helpers.mjs';

const LEAVE_RULES = `
Rules: Leave Application

  Definitions:
    A request is long when "days" is more than 10

  Rule: Approval goes to the manager
    When the task "Approve" is created
    Then assign it to the requester's manager
    And it is due in 2 working days

  Rule: Long leave skips the manager
    When the task "Approve" is created
    And the request is long
    Then offer it to "HR"
    And it is urgent
    And it is due in 1 working day

  Rule: Remind before it is due
    When the task "Approve" is due in 1 day
    Then remind the assignee

  Rule: Late approval goes up
    When the task "Approve" is still not done 2 days after it was created
    Then escalate it to the senior manager
    And tell the manager "Your approval of \${requester}'s leave was passed to \${assignee}"

  Rule: Still late, HR takes it
    When the task "Approve" is still not done 1 day after it was escalated
    And it has been escalated 1 times
    Then escalate it to "HR"
    And tell the requester "Your request is delayed; HR is looking at it"

  Rule: Approved
    When the task "Approve" is completed with "decision" = "approved"
    Then tell the requester "Your leave of \${days} days is approved"

  Rule: The HR system refuses the record
    When the service "hr/recordLeave" fails
    Then try again in 1 hour
    But after 3 failures tell "HR Administration" "Leave for \${requester} could not be recorded"
`;

const PEOPLE = `
  Background:
    Given the people:
      | name  | groups          | manager |
      | Ann   | Staff           | Bob     |
      | Bob   | Managers        | Carol   |
      | Carol | Senior Managers |         |
      | Dan   | Staff           | Bob     |
`;

test('a rules file compiles: rules, definitions, and no problems', () => {
    const set = compileRules(LEAVE_RULES, 'Leave Application.rules');
    assert.deepEqual(set.problems.filter(p => p.severity === 'error'), []);
    assert.equal(set.name, 'Leave Application');
    assert.equal(set.rules.length, 7);
    assert.equal(set.definitions.get('request is long')?.kind, 'condition');
    const late = set.rules.find(r => r.name === 'Late approval goes up');
    assert.equal(late.when.on, 'time');
    assert.equal(late.when.kind, 'notDone');
    assert.deepEqual(late.when.duration, { amount: 2, unit: 'day', working: false });
    assert.deepEqual(late.actions.map(a => a.verb), ['escalate', 'tell']);
    const refuses = set.rules.find(r => r.name === 'The HR system refuses the record');
    assert.deepEqual(refuses.actions.map(a => [a.verb, a.only?.n ?? null]), [['other', null], ['tell', 3]]);
});

test('a sentence the rules do not know is a problem on its line, never ignored', () => {
    const set = compileRules(`Rules: X
  Rule: Something
    When the task "A" is created
    Then paint it blue
  Rule: Out of hours
    When the task "A" is created
    And it is outside working hours
    Then remind the assignee
  Rule: Every Monday
    When it is every Monday at 9:00
    Then tell "HR" "Weekly"
  Rule: Two events
    When the task "A" is created
    When the task "A" is completed
    Then remind the assignee
  Rule: Uses an undefined term
    When the task "A" is created
    Then assign it to a qualified technician
`, 'X.rules');
    const errors = set.problems.filter(p => p.severity === 'error');
    assert.ok(errors.some(p => p.line === 4 && /paint it blue/.test(p.message)), JSON.stringify(set.problems));
    assert.ok(errors.some(p => p.line === 7 && /business calendar/.test(p.message)), 'working hours: the calendar is future');
    assert.ok(set.problems.some(p => p.severity === 'warning' && /schedule/.test(p.message)), 'a schedule is understood, not carried out yet');
    assert.ok(errors.some(p => /one When per rule/.test(p.message)));
    assert.ok(errors.some(p => /qualified technician/.test(p.message)), 'a term no definition names');
    assert.deepEqual(set.rules.map(r => r.name), ['Every Monday']);
});

test('definitions: one that refers to itself is an error; one no rule uses is a warning; common.rules is overridden with a warning', () => {
    const common = compileRules(`Definitions:
    A customer is premium when "contract" is "gold"
  Rule: Anything
    When a case starts
    Then record "started"`, 'common.rules');
    const set = compileRules(`Rules: Y
  Definitions:
    The total is the total, at least 5
    A customer is premium when "contract" is "premium"
    The unused value is 4
  Rule: Premium
    When the task "A" is created
    And the customer is premium
    Then it is urgent
    And set "total" to the total`, 'Y.rules', common);
    assert.ok(set.problems.some(p => p.severity === 'error' && /refers to itself/.test(p.message)), JSON.stringify(set.problems));
    assert.ok(set.problems.some(p => p.severity === 'warning' && /unused value/.test(p.message)));
    assert.ok(set.problems.some(p => p.severity === 'warning' && /common\.rules too/.test(p.message)));
});

test('working days skip the weekend; the business calendar is future', () => {
    const friday = parseMoment('Friday 10:00');
    assert.equal(addDuration(friday, parseDuration('2 working days')).getDay(), 2, 'Friday + 2 working days is Tuesday');
    assert.equal(addDuration(friday, parseDuration('2 days')).getDay(), 0, 'calendar days: Sunday');
    assert.deepEqual(parseDuration('an hour'), { amount: 1, unit: 'hour', working: false });
    assert.equal(parseDuration('soon'), null);
});

test('on their own: who a task goes to, by when, and the more specific rule winning', async () => {
    const result = await testRules({ rules: LEAVE_RULES, file: 'Leave Application.rules', feature: `
Feature: Leave rules
${PEOPLE}
  Scenario: A short leave goes to the manager
    Given a case with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task "Approve" is created
    Then it is assigned to "Bob"
    And it is due in 2 working days
    And rule "Approval goes to the manager" decided it

  Scenario: A long leave goes to HR, urgent; the manager rule is beaten
    Given a case with "requester" = "Ann" and "days" = 12
    And it is Monday 9:00
    When the task "Approve" is created
    Then it is offered to "HR"
    And it is urgent
    And it is due Tuesday 9:00
` });
    for (const s of result.scenarios) assert.ok(s.passed, `${s.name}: ${s.failures.join('; ')}\n${s.happened.join('\n')}`);
});

test('on their own: time moves on: a reminder, the escalation ladder, and nothing after it is done', async () => {
    const result = await testRules({ rules: LEAVE_RULES, file: 'Leave Application.rules', feature: `
Feature: Leave rules over time
${PEOPLE}
  Scenario: Late approval goes up, then to HR
    Given a case with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task "Approve" is created
    Then it is assigned to "Bob"
    When 1 day passes
    Then "Bob" is reminded
    When 1 more day passes
    Then it is assigned to "Carol"
    And it was escalated 1 times
    And "Bob" is told "Your approval of Ann's leave was passed to Carol"
    When 1 more day passes
    Then it is offered to "HR"
    And "Ann" is told "Your request is delayed; HR is looking at it"

  Scenario: Approved in time, nothing more happens
    Given a case with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task "Approve" is created
    And the task "Approve" is completed with "decision" = "approved"
    Then "Ann" is told "Your leave of 3 days is approved"
    When 5 days pass
    Then nothing else happened
` });
    for (const s of result.scenarios) assert.ok(s.passed, `${s.name}: ${s.failures.join('; ')}\n${s.happened.join('\n')}`);
});

test('on their own: a failing service is tried again, and after three failures HR is told instead', async () => {
    const result = await testRules({ rules: LEAVE_RULES, file: 'Leave Application.rules', feature: `
Feature: Leave rules, failures
${PEOPLE}
  Scenario: The HR system refuses three times
    Given a case with "requester" = "Ann"
    When the service "hr/recordLeave" fails
    Then it is tried again in 1 hour
    When the service "hr/recordLeave" fails 2 more times
    Then "HR Administration" is told "Leave for Ann could not be recorded"
` });
    for (const s of result.scenarios) assert.ok(s.passed, `${s.name}: ${s.failures.join('; ')}\n${s.happened.join('\n')}`);
});

const FIELD_RULES = `
Rules: Field Service

  Definitions:
    A qualified technician is someone in "Technicians"
      covering "\${postalCode}"
      certified for "\${equipmentModel}"
      with a valid safety license on the visit date, if the equipment is gas
    The equipment is gas when "equipmentType" is "gas" or "high-voltage"
    A customer is premium when "contract" is "premium"
    The visit date is the date in "requestedDate", or the next working day if none was given
    The promised time is 4 hours after the request, if the customer is premium, otherwise the next working day at 17:00
    The travel charge is "distanceKm" × 0.80, at least 25

  Rule: A repair goes to the nearest qualified technician
    When the task "Visit" is created
    Then assign it to a qualified technician who can come before the promised time, nearest to the site
    And it is due by the promised time
    And set "charge" to the travel charge

  Rule: Nobody qualified
    When the task "Visit" is created
    And no qualified technician can come before the promised time
    Then offer it to "Dispatch"
    And tell "Dispatch" "No technician for \${postalCode}"
`;

const TECHNICIANS = `
  Background:
    Given the people:
      | name | groups      | covers      | certified for | safety license until | location     |
      | Tom  | Technicians | 75001-75099 | X200, X300    | 2027-06-30           | 32.78,-96.80 |
      | Ana  | Technicians | 75001-75099 | X200          |                      | 32.90,-96.70 |
      | Raj  | Technicians | 76001-76099 | X200, X300    | 2026-12-31           | 32.75,-97.33 |
    And the working hours are Monday to Friday, 8:00 to 17:00
`;

test('definitions and the people finder: qualified, nearest, a license only for gas, calculations', async () => {
    const result = await testRules({ rules: FIELD_RULES, file: 'Field Service.rules', feature: `
Feature: Field Service rules
${TECHNICIANS}
  Scenario: A premium gas repair goes to the technician with a safety license
    Given a case:
      | postalCode | equipmentModel | equipmentType | contract | site         | distanceKm |
      | 75010      | X200           | gas           | premium  | 32.89,-96.71 | 10         |
    And it is Monday 10:00
    When the task "Visit" is created
    Then it is assigned to "Tom"
    And it is due Monday 14:00
    And the promised time is Monday 14:00
    And a qualified technician is "Tom"
    And "charge" is 25

  Scenario: Without gas, the nearer technician needs no license
    Given a case:
      | postalCode | equipmentModel | equipmentType | contract | site         | distanceKm |
      | 75010      | X200           | electric      | standard | 32.89,-96.71 | 50         |
    And it is Friday 15:00
    When the task "Visit" is created
    Then it is assigned to "Ana"
    And it is due Monday 17:00
    And "charge" is 40

  Scenario: Away today, the other one; none, Dispatch
    Given a case:
      | postalCode | equipmentModel | equipmentType | contract |
      | 75010      | X300           | gas           | premium  |
    And "Tom" is away today
    And it is Monday 10:00
    When the task "Visit" is created
    Then it is offered to "Dispatch"
    And "Dispatch" is told "No technician for 75010"
` });
    for (const s of result.scenarios) assert.ok(s.passed, `${s.name}: ${s.failures.join('; ')}\n${s.happened.join('\n')}`);
    assert.ok(result.notes.some(n => /business calendar is future/.test(n)));
});

test('a table inside a rule, test data from Scenario Outline, and coverage of what no scenario reached', async () => {
    const rules = `
Rules: Approvals
  Rule: Who approves, and by when
    When the task "Approve" is created
    Then assign it by the first row that matches:
      | days | department | assign to               | due in         | priority |
      | > 10 | -          | "HR"                    | 1 working day  | high     |
      | -    | "Sales"    | "Sales Managers"        | 2 working days | normal   |
      | -    | -          | the requester's manager | 2 working days | normal   |

  Rule: Who is told when it is done
    When the task "Approve" is completed
    Then tell, for every row that matches:
      | decision   | days | tell            | message                    |
      | "approved" | -    | the requester   | Approved                   |
      | "approved" | > 5  | "Team Calendar" | \${requester} is away       |
      | "rejected" | -    | the requester   | Not approved               |

  Rule: Never reached
    When the task "Archive" is created
    Then it is low priority
`;
    const result = await testRules({ rules, file: 'Approvals.rules', feature: `
Feature: Approvals
${PEOPLE}
  Scenario Outline: Who approves a leave
    Given a case:
      | requester   | days   | department   |
      | <requester> | <days> | <department> |
    When the task "Approve" is created
    Then it is offered to <who>
    And it is <priority>

    Examples:
      | requester | days | department | who              | priority |
      | Ann       | 12   | Support    | "HR"             | high     |
      | Dan       | 5    | Sales      | "Sales Managers" | normal   |

  Scenario: The manager, and two told on approval
    Given a case with "requester" = "Ann" and "days" = 7 and "department" = "Support"
    When the task "Approve" is created
    Then it is assigned to "Bob"
    When the task "Approve" is completed with "decision" = "approved"
    Then "Ann" is told "Approved"
    And "Team Calendar" is told "Ann is away"
` });
    assert.equal(result.scenarios.length, 3, 'the outline is two scenarios');
    for (const s of result.scenarios) assert.ok(s.passed, `${s.name}: ${s.failures.join('; ')}\n${s.happened.join('\n')}`);
    assert.ok(result.notReached.includes('rule:Never reached'));
    assert.ok(result.notReached.includes('rule:Who is told when it is done:row 3'), JSON.stringify(result.notReached));
    assert.ok(!result.notReached.includes('rule:Who approves, and by when:row 1'));
});

test('a check that fails says what happened instead', async () => {
    const result = await testRules({ rules: LEAVE_RULES, file: 'Leave Application.rules', feature: `
Feature: Wrong
${PEOPLE}
  Scenario: Expects the wrong person
    Given a case with "requester" = "Ann" and "days" = 3
    When the task "Approve" is created
    Then it is assigned to "Dan"
    And this is not a step anyone knows
` });
    const [s] = result.scenarios;
    assert.equal(s.passed, false);
    assert.match(s.failures[0], /assigned to Bob/);
    assert.match(s.failures[1], /not one the rules tests know/);
});

test('a rule asks a DMN decision for who and when', async () => {
    const dir = definitionsFolder();
    fs.writeFileSync(path.join(dir, 'ApprovalTable.dmn.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="d" name="D">
  <decision id="ApprovalTable" name="ApprovalTable">
    <decisionTable hitPolicy="FIRST">
      <input id="i1" label="days"><inputExpression typeRef="number"><text>days</text></inputExpression></input>
      <output id="o1" name="candidateGroups" typeRef="string" />
      <output id="o2" name="priority" typeRef="string" />
      <rule id="r1"><inputEntry id="e1"><text>&gt; 10</text></inputEntry><outputEntry id="x1"><text>"HR"</text></outputEntry><outputEntry id="y1"><text>"high"</text></outputEntry></rule>
      <rule id="r2"><inputEntry id="e2"><text>-</text></inputEntry><outputEntry id="x2"><text>"Managers"</text></outputEntry><outputEntry id="y2"><text>"normal"</text></outputEntry></rule>
    </decisionTable>
  </decision>
</definitions>`);
    const result = await testRules({ decisionsFolder: dir, file: 'D.rules', rules: `
Rules: D
  Rule: By the table
    When the task "Approve" is created
    Then assign it as the decision "ApprovalTable" says
`, feature: `
Feature: D
${PEOPLE}
  Scenario: Long
    Given a case with "requester" = "Ann" and "days" = 12
    When the task "Approve" is created
    Then it is offered to "HR"
    And it is high
  Scenario: Short
    Given a case with "requester" = "Ann" and "days" = 2
    When the task "Approve" is created
    Then it is offered to "Managers"
` });
    for (const s of result.scenarios) assert.ok(s.passed, `${s.name}: ${s.failures.join('; ')}\n${s.happened.join('\n')}`);
});

// ---- with the engine

const MODEL = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" id="Defs" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Request" isExecutable="true">
    <bpmn:startEvent id="Start"><bpmn:outgoing>f1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:userTask id="Approve" name="Approve"><bpmn:incoming>f1</bpmn:incoming><bpmn:outgoing>f2</bpmn:outgoing></bpmn:userTask>
    <bpmn:endEvent id="End"><bpmn:incoming>f2</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="Start" targetRef="Approve" /><bpmn:sequenceFlow id="f2" sourceRef="Approve" targetRef="End" />
  </bpmn:process>
</bpmn:definitions>`;

const ENGINE_RULES = `
Rules: Request
  Rule: Approval goes to the manager
    When the task "Approve" is created
    Then assign it to the requester's manager
    And it is due in 2 days
    And it is high

  Rule: Late approval goes up
    When the task "Approve" is still not done 2 days after it was created
    Then escalate it to the senior manager
    And tell the manager "Passed on"

  Rule: Approved
    When the task "Approve" is completed
    Then tell the requester "Done"
`;

const DIRECTORY = [
    { name: 'ann', groups: ['Staff'], manager: 'bob' },
    { name: 'bob', groups: ['Managers'], manager: 'carol' },
    { name: 'carol', groups: ['Senior Managers'] },
];

async function engineWithRules(rules = ENGINE_RULES) {
    const dir = definitionsFolder();
    fs.writeFileSync(path.join(dir, 'Request.bpmn'), MODEL);
    fs.writeFileSync(path.join(dir, 'Request.rules'), rules);
    const notified = [];
    const made = await makeServer({ dir, services: { people: () => DIRECTORY } });
    made.server.appDelegate.notify = async n => { notified.push(n); };
    return { ...made, dir, notified };
}

test('with the engine: the task as it starts is assigned, due and prioritised by the rules; the Rationale names the rule', async () => {
    const { server: srv } = await engineWithRules();
    const { id } = await srv.engine.start('Request', { requester: 'ann' }, null, 'ann');
    const [instance] = await srv.dataStore.findInstances({ id }, 'full');
    const task = instance.items.find(i => i.elementId === 'Approve');
    assert.equal(task.assignee, 'bob');
    assert.equal(task.priority, 'high');
    const started = new Date(task.startedAt).getTime();
    assert.ok(Math.abs(new Date(task.dueDate).getTime() - (started + 2 * 86_400_000)) < 60_000, 'due 2 days after it started');
    const why = instance.logs.filter(l => l.type === 'decision').map(l => JSON.stringify(l)).join('\n');
    assert.match(why, /Approval goes to the manager/);
    await srv.shutdown();
});

test('with the engine: a time a rule waits for is kept, and when it comes the task is escalated and the manager told', async () => {
    const { server: srv, notified } = await engineWithRules();
    const { id } = await srv.engine.start('Request', { requester: 'ann' }, null, 'ann');
    const store = srv.documentStore ?? srv.dataStore.db;
    const database = (srv.configuration?.database?.MongoDB ?? { db: 'bpmn' }).db ?? 'bpmn';
    const timers = await store.find(database, RULES_TIMERS, { instanceId: id });
    assert.ok(timers.some(t => t.rule === 'Late approval goes up' && t.status === 'pending'), JSON.stringify(timers));
    // not yet
    assert.equal(await pollTimers(srv, new Date()), 0);
    // three days on
    const fired = await pollTimers(srv, new Date(Date.now() + 3 * 86_400_000));
    assert.ok(fired >= 1);
    const [instance] = await srv.dataStore.findInstances({ id }, 'full');
    const task = instance.items.find(i => i.elementId === 'Approve');
    assert.equal(task.assignee, 'carol');
    assert.equal(task.escalations, 1);
    assert.ok(notified.some(n => n.to.includes('bob') && n.message === 'Passed on' && n.rule === 'Late approval goes up'), JSON.stringify(notified));
    // fired once
    assert.equal(await pollTimers(srv, new Date(Date.now() + 3 * 86_400_000)), 0);
    await srv.shutdown();
});

test('with the engine: a task completed before its time comes is not escalated; completing it tells the requester', async () => {
    const { server: srv, notified } = await engineWithRules();
    const { id } = await srv.engine.start('Request', { requester: 'ann' }, null, 'ann');
    await srv.engine.invoke({ id, 'items.elementId': 'Approve' }, {}, 'bob');
    assert.ok(notified.some(n => n.to.includes('ann') && n.message === 'Done'), JSON.stringify(notified));
    await pollTimers(srv, new Date(Date.now() + 3 * 86_400_000));
    const [instance] = await srv.dataStore.findInstances({ id }, 'full');
    const task = instance.items.find(i => i.elementId === 'Approve');
    assert.equal(task.assignee, 'bob', 'not escalated');
    assert.ok(!notified.some(n => n.message === 'Passed on'));
    await srv.shutdown();
});

test('with the engine: the model check reports the rules\' problems and the tasks the model does not have', async () => {
    const { verifyModel } = await import('../dist/index.js');
    const { server: srv, dir } = await engineWithRules(`Rules: Request
  Rule: Broken
    When the task "Approve" is created
    Then paint it blue
  Rule: Wrong task
    When the task "Nope" is created
    Then it is high
`);
    const result = await verifyModel(fs.readFileSync(path.join(dir, 'Request.bpmn'), 'utf8'), srv, 'Request');
    const issues = JSON.stringify(result.issues);
    assert.match(issues, /rules-problem/);
    assert.match(issues, /paint it blue/);
    assert.match(issues, /rules-task-unknown/);
    await srv.shutdown();
});

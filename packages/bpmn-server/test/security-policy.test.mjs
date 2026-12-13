// @features: security-policies
// Security policies (docs/design/security-policies.md): a DMN table in security/ decides who sees a case, which
// of its data, and what they may do with it and its tasks; every matching rule counts and a denial wins.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SecurityPolicy, verifyModel } from './with-addons.mjs';
import { makeServer } from './helpers.mjs';

const policies = dir => new SecurityPolicy(dir);
const decideAccess = (dir, ...args) => policies(dir).decide(...args);
const anyFolder = new SecurityPolicy('');

const cell = text => `<text>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</text>`;
/**
 * A COLLECT table: inputs actors.initiator, actors.noter (the model's owf:actor), user.userGroups, task; outputs see,
 * data, complete. Rules: [initiator, noter, groups, task, see, data, complete]; `user.userName` in an actor's column:
 * "this user is that actor".
 */
const policy = (rules, hit = 'COLLECT') => `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" id="d" name="P" namespace="t">
  <decision id="P" name="P"><decisionTable id="t" hitPolicy="${hit}">
    <input id="i0" label="initiator"><inputExpression id="e0" typeRef="string"><text>actors.initiator</text></inputExpression></input>
    <input id="i1" label="noter"><inputExpression id="e1" typeRef="string"><text>actors.noter</text></inputExpression></input>
    <input id="i2" label="groups"><inputExpression id="e2" typeRef="string"><text>user.userGroups</text></inputExpression></input>
    <input id="i3" label="task"><inputExpression id="e3" typeRef="string"><text>task</text></inputExpression></input>
    <output id="o1" name="see" typeRef="string" /><output id="o2" name="data" typeRef="string" /><output id="o3" name="complete" typeRef="string" />
    ${rules.map((r, n) => `<rule id="r${n}">${r.slice(0, 4).map((c, i) => `<inputEntry id="r${n}i${i}">${cell(c)}</inputEntry>`).join('')}${r.slice(4).map((c, i) => `<outputEntry id="r${n}o${i}">${cell(c)}</outputEntry>`).join('')}</rule>`).join('\n')}
  </decisionTable></decision>
</definitions>`;

const MODEL = (policyAttr = 'owf:securityPolicy="Cases"', taskAttr = '') => `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:camunda="http://camunda.org/schema/1.0/bpmn" xmlns:owf="http://omniworkflow.com/schema/owf/1.0" id="d" targetNamespace="t">
  <bpmn:process id="P" isExecutable="true" ${policyAttr}>
    <bpmn:startEvent id="S"><bpmn:extensionElements><camunda:formData><camunda:formField id="reason" /></camunda:formData></bpmn:extensionElements></bpmn:startEvent>
    <bpmn:userTask id="Approve" ${taskAttr}><bpmn:extensionElements><camunda:formData><camunda:formField id="approved" /></camunda:formData></bpmn:extensionElements></bpmn:userTask>
    <bpmn:userTask id="Notes" owf:actor="noter" />
  </bpmn:process>
</bpmn:definitions>`;

function folder({ model = MODEL(), policies = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-security-'));
  fs.writeFileSync(path.join(dir, 'Request.bpmn'), model);
  fs.mkdirSync(path.join(dir, 'security'), { recursive: true });
  for (const [name, xml] of Object.entries(policies)) fs.writeFileSync(path.join(dir, 'security', `${name}.dmn.xml`), xml);
  return dir;
}

/** A case Ann started; its Approve waits for the managers; Bob completed an earlier task. */
const CASE = {
  name: 'Request', data: { reason: 'rest', approved: null, salary: 100, customer: { name: 'Acme', address: 'x' } },
  items: [
    { seq: 1, type: 'bpmn:StartEvent', elementId: 'S', status: 'end', userName: 'ann' },
    { seq: 2, type: 'bpmn:UserTask', elementId: 'Notes', status: 'end', userName: 'bob' },
    { seq: 3, type: 'bpmn:UserTask', elementId: 'Approve', status: 'wait', candidateGroups: ['Manager'] },
  ],
};
const ann = { userName: 'ann', userGroups: ['Employee', 'Manager'] };
const mia = { userName: 'mia', userGroups: ['Employee', 'Manager'] };
const bob = { userName: 'bob', userGroups: ['Employee'] };
const eve = { userName: 'eve', userGroups: ['Employee'] };

test('an instance\'s actors: who started it, who did what the model names (owf:actor), whose task waits', () => {
  const dir = policies(folder());
  assert.deepEqual(dir.actorsOf(CASE), { initiator: 'ann', noter: 'bob', assignee: null, candidate: 'Manager' });
  const assigned = { ...CASE, items: CASE.items.map(i => i.elementId === 'Approve' ? { ...i, assignee: 'mia' } : i) };
  assert.deepEqual(dir.actorsOf(assigned), { initiator: 'ann', noter: 'bob', assignee: 'mia', candidate: null }, 'assigned: no longer offered');
  assert.deepEqual(anyFolder.actorsOf(CASE), { initiator: 'ann', assignee: null, candidate: 'Manager' }, 'no model: the built-in actors');
});

test('every matching rule counts, and a denial wins wherever it is in the table', () => {
  const rows = (...outputs) => outputs.map((o, i) => ({ policy: 'P', rule: i + 1, outputs: o }));
  assert.equal(anyFolder.combine(rows({ see: 'summary' }, { see: 'full' })).see, 'full', 'the widest allowed');
  assert.equal(anyFolder.combine(rows({ see: 'full' }, { see: 'deny' })).see, 'none');
  assert.equal(anyFolder.combine(rows({ see: 'deny' }, { see: 'full' })).see, 'none', 'order does not matter');
  assert.equal(anyFolder.combine(rows({ complete: 'allow' }, { complete: 'deny' })).complete, false);
  assert.equal(anyFolder.combine(rows({})).complete, null, 'nothing said: as the assignment says');
  assert.equal(anyFolder.combine(rows({})).assign, null, 'giving it to someone else: as today, when nothing is said');
  assert.equal(anyFolder.combine(rows({ assign: 'allow' }, { assign: 'deny' })).assign, false);
  assert.equal(anyFolder.combine(rows({ assign: 'allow' })).assign, true);
  assert.equal(anyFolder.combine(rows({ restart: '' })).restart, false, 'a protected action without an allowing rule: refused');
  assert.deepEqual(anyFolder.combine(rows({ data: 'forms' }, { data: ['salary'] })).data, { all: false, forms: true, paths: ['salary'] });
  assert.equal(anyFolder.combine(rows({ data: 'all' }, { data: 'deny' })).data.all, false);
});

test('a policy decides: a list input matches one of its values; the requester may not approve their own', async () => {
  const dir = folder({ policies: { Cases: policy([
    ['', '', '"Manager"', '', '"full"', '["reason","approved"]', ''],
    ['user.userName', '', '', '', '"full"', '"forms"', ''],
    ['', 'user.userName', '', '', '"summary"', '', ''],
    ['user.userName', '', '', '"Approve"', '', '', '"deny"'],
  ]) } });
  const mias = await decideAccess(dir, mia, CASE, { elementId: 'Approve' });
  assert.equal(mias.see, 'full');
  assert.equal(mias.complete, null, 'hers to complete, as the assignment offers it');
  const anns = await decideAccess(dir, ann, CASE, { elementId: 'Approve' });
  assert.equal(anns.complete, false, 'a manager, but she asked for it');
  assert.deepEqual(anns.rules.map(r => r.rule).sort(), [1, 2, 4], 'a manager, she started it, and asked for it; not the noter');
  assert.equal((await decideAccess(dir, ann, CASE)).complete, null, 'the case itself: no task, the last rule does not match');
  assert.equal((await decideAccess(dir, bob, CASE)).see, 'summary');
  assert.equal((await decideAccess(dir, eve, CASE)).see, 'none', 'no rule: not seen');
  assert.equal((await decideAccess(dir, { ...eve, unrestricted: true }, CASE)).see, 'full', 'an administrator is not asked');
});

test('without the process naming one: the application\'s default, else bpmn-web\'s built-in one; a missing policy decides nothing', async () => {
  const noName = folder({ model: MODEL('') });
  const builtIn = await decideAccess(noName, ann, CASE);
  assert.equal(builtIn.see, 'summary', 'built in: the candidate sees a line');
  assert.equal(builtIn.data.forms, true);
  assert.equal((await decideAccess(noName, { userName: 'dee', userGroups: ['DESIGNER'] }, CASE)).see, 'full', 'built in: designers see every case');
  assert.equal(builtIn.rules[0].policy, 'built-in default');

  const ownDefault = folder({ model: MODEL(''), policies: { default: policy([['', '', '"Employee"', '', '"summary"', '', '']]) } });
  assert.equal((await decideAccess(ownDefault, eve, CASE)).see, 'summary', 'the application\'s default');

  const errors = [];
  const missing = await decideAccess(folder({ model: MODEL('owf:securityPolicy="Gone"') }), ann, CASE, undefined, errors);
  assert.equal(missing.see, 'none', 'what it would have allowed stays refused');
  assert.match(errors.join(), /there is no security\/Gone\.dmn\.xml/);
});

test('a task names its own policy too: asked with the process\'s, a denial in either wins', async () => {
  const dir = folder({ model: MODEL('owf:securityPolicy="Cases"', 'owf:securityPolicy="Approvals"'), policies: {
    Cases: policy([['', '', '"Manager"', '', '"full"', '', '']]),
    Approvals: policy([['', '', '', '"Approve"', '', '', '"deny"']]),
  } });
  const access = await decideAccess(dir, mia, CASE, { elementId: 'Approve' });
  assert.equal(access.see, 'full');
  assert.equal(access.complete, false);
  assert.deepEqual(access.rules.map(r => r.policy), ['Cases', 'Approvals']);
});

test('the data a person reads: all, what forms entered, these paths (a whole branch), and a task\'s own fields', () => {
  const dir = folder();
  const model = policies(dir).model('Request');
  assert.deepEqual([...model.formFields].sort(), ['approved', 'reason']);
  assert.equal(model.policy, 'Cases');
  const access = data => anyFolder.combine([{ policy: 'P', rule: 1, outputs: { data } }]);
  assert.deepEqual(anyFolder.visibleData(CASE.data, access('forms'), model.formFields), { reason: 'rest', approved: null });
  assert.deepEqual(anyFolder.visibleData(CASE.data, access(['customer'])), { customer: { name: 'Acme', address: 'x' } });
  assert.deepEqual(anyFolder.visibleData(CASE.data, access(['customer.name'])), { customer: { name: 'Acme' } });
  assert.deepEqual(anyFolder.visibleData(CASE.data, access(''), model.formFields, model.taskFields.get('Approve')), { approved: null }, 'nothing allowed: the task\'s own fields still');
  assert.equal(anyFolder.visibleData(CASE.data, access('all')), CASE.data);
});

test('off until an application has security, or SECURITY_POLICY=default', () => {
  const none = fs.mkdtempSync(path.join(os.tmpdir(), 'bpmn-security-'));
  assert.equal(policies(none).on, false);
  assert.equal(policies(folder()).on, true);
  process.env.SECURITY_POLICY = 'default';
  try { assert.equal(policies(none).on, true); }
  finally { delete process.env.SECURITY_POLICY; }
});

test('a policy is a file of the folder\'s policies alone: a name that leaves it is not one', () => {
  const dir = folder({ policies: { Cases: policy([]), Other: policy([]) } });
  const p = policies(dir);
  assert.ok(p.file('Cases'));
  for (const name of ['../Cases', 'x/../Cases', 'a\b', '..', ''])
    assert.equal(p.file(name), null, `${JSON.stringify(name)}: not a policy`);
  assert.equal(anyFolder.file('Cases'), null, 'no folder: none');
  assert.deepEqual(p.names(), ['Cases', 'Other']);
  assert.deepEqual(anyFolder.names(), []);
});

test('SECURITY_POLICY=off turns them off, policies or not; a policy that cannot be read is said, and decides nothing', async () => {
  const dir = folder({ policies: { Cases: '<not a decision' } });
  process.env.SECURITY_POLICY = 'off';
  try { assert.equal(policies(dir).on, false); }
  finally { delete process.env.SECURITY_POLICY; }
  const errors = [];
  const access = await decideAccess(dir, ann, CASE, undefined, errors);
  assert.equal(access.see, 'none');
  assert.match(errors.join(), /^policy Cases: /);
});

test('combined: data paths as text, actions as true and false, restart and events only when allowed', () => {
  const rows = (...outputs) => outputs.map((o, i) => ({ policy: 'P', rule: i + 1, outputs: o }));
  assert.deepEqual(anyFolder.combine(rows({ data: 'salary, customer.name' })).data.paths, ['salary', 'customer.name']);
  assert.deepEqual(anyFolder.combine(rows({ data: 'none' }, { data: 'all' })).data, { all: false, forms: false, paths: [] }, 'none wins as deny does');
  assert.equal(anyFolder.combine(rows({ complete: true })).complete, true);
  assert.equal(anyFolder.combine(rows({ complete: true }, { complete: false })).complete, false);
  assert.equal(anyFolder.combine(rows({ restart: 'allow', events: 'ALLOW' })).restart, true);
  assert.equal(anyFolder.combine(rows({ restart: 'allow', events: 'ALLOW' })).events, true, 'any case');
  assert.equal(anyFolder.combine(rows({ see: 'Summary' })).see, 'summary');
});

test('visible data: not an object, nothing; a path that is not there, left out', () => {
  const access = data => anyFolder.combine([{ policy: 'P', rule: 1, outputs: { data } }]);
  assert.deepEqual(anyFolder.visibleData(null, access(['a'])), {});
  assert.deepEqual(anyFolder.visibleData('text', access(['a'])), {});
  assert.deepEqual(anyFolder.visibleData({ a: { b: 1 } }, access(['a.c', 'x', 'a.b.c'])), {});
  assert.deepEqual(anyFolder.visibleData({ a: { b: 1 }, n: 0 }, access(['a.b', 'n'])), { a: { b: 1 }, n: 0 });
});

test('verifyModel: a policy not there, one not COLLECT or with $(...), an output not an action or a value it does not take, an input, a task', async () => {
  const issuesOf = async (dir) => {
    const { server } = await makeServer({ dir: dir + path.sep });
    try { return (await verifyModel(fs.readFileSync(path.join(dir, 'Request.bpmn'), 'utf8'), server, 'Request')).issues.map(i => `${i.code} ${i.severity} ${i.elementId ?? ''}: ${i.message}`); }
    finally { await server.shutdown(); }
  };
  // named, not there: an error, on the process and on the task that names one
  let said = await issuesOf(folder({ model: MODEL('owf:securityPolicy="Cases"', 'owf:securityPolicy="Approvals"') }));
  assert.ok(said.some(s => /^security-policy-not-found error P: Security policy 'Cases'/.test(s)), said.join('\n'));
  assert.ok(said.some(s => /^security-policy-not-found error Approve: Security policy 'Approvals'/.test(s)), said.join('\n'));
  // no name, no default file: nothing to say
  said = await issuesOf(folder({ model: MODEL('') }));
  assert.ok(!said.some(s => s.startsWith('security-policy')), said.join('\n'));

  // the default, there: checked; FIRST, a $(...) cell
  said = await issuesOf(folder({ model: MODEL(''), policies: { default: policy([['-', '-', '-', '-', '$(x)', '', '']], 'FIRST') } }));
  assert.ok(said.some(s => /^security-policy-invalid error .*hit policy is FIRST/.test(s)), said.join('\n'));
  assert.ok(said.some(s => /^security-policy-invalid error .*rule 1: '\$\(x\)'/.test(s)), said.join('\n'));

  // outputs, inputs, tasks
  const odd = policy([['-', '-', '-', '"Approve"', '"everything"', '"all"', '"yes"'], ['-', '-', '-', '"Sign"', '"full"', '', '"allow"']])
    .replace('<text>actors.noter</text>', '<text>salaryBand</text>').replace('name="data"', 'name="reveal"');
  said = await issuesOf(folder({ policies: { Cases: odd } }));
  const has = re => assert.ok(said.some(s => re.test(s)), `${re}\n${said.join('\n')}`);
  has(/^security-policy-output warning P: .*rule 1: see 'everything' is not one of full, summary, none, deny/);
  has(/^security-policy-output warning P: .*rule 1: complete 'yes' is not one of allow/);
  has(/^security-policy-output warning P: .*output 'reveal' is not an action/);
  has(/^security-policy-input warning P: .*input 'salaryBand' reads 'salaryBand'/);
  has(/^security-policy-task warning P: .*rule 2: task 'Sign' is not a user task of the process \(Approve, Notes\)/);
  assert.ok(!said.some(s => /task 'Approve'/.test(s)), 'Approve is one');
  assert.ok(!said.some(s => /security-policy-input.*'(actors|user|task)'/.test(s)), 'what every policy reads');

  // a field the model names is the data's, by name: not warned
  said = await issuesOf(folder({ policies: { Cases: policy([['-', '-', '-', '-', '"full"', '', '']]).replace('<text>actors.noter</text>', '<text>reason</text>') } }));
  assert.ok(!said.some(s => s.startsWith('security-policy')), said.join('\n'));
});

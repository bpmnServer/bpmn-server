// @features: policies
// The policy language (docs/design/policy-language.md): every word a keyword, a connective or a marked element; anything
// else an error on its line, with the nearest construct; each statement compiled to what the runtime runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compileRules, tokenize, vocabularyOf, testRules } from './with-addons.mjs';

const policy = (body, scope = 'task') => `Policy: P\nScope: ${scope}\n\n${body}`;
const errors = set => set.problems.filter(p => p.severity === 'error').map(p => `${p.line}: ${p.message}`);

test('the tokens: each element by its mark', () => {
    const kinds = tokenize(`<assign> to role "HR" with \${data.days} > 10 and @manager-of 'approver' 2 working days`).map(t => `${t.t}:${t.v}`);
    assert.deepEqual(kinds, ['construct:<assign>', 'word:to', 'word:role', 'lit:"HR"', 'word:with', 'var:${data.days}', 'op:>', 'num:10', 'word:and',
        'prop:@manager-of', "concept:'approver'", 'dur:2 working days']);
});

test('a policy in the notation compiles to rules: an event, a branch each, typed people, a fallback, a time with until', () => {
    const set = compileRules(policy(`Definitions:
  - 'long leave' : when \${data.days} > 10
  - 'approver' : the @manager-of \${actors.requestor}

Rule: Who approves
  When <task created>
    if 'long leave'
      Then <assign> to role "HR"
    else
      Then <assign> to the 'approver'
        or to role "HR" if there is none
      And <set due date> to 2 working days

Rule: Late
  When 2 days after <task created>
    until <task claimed>
  Then <remind> \${actors.candidate}`), 'P');
    assert.deepEqual(errors(set), []);
    assert.equal(set.scope, 'task');
    assert.deepEqual(set.rules.map(r => r.name), ['Who approves: if \'long leave\'', 'Who approves: else', 'Late']);
    const [ifLong, otherwise, late] = set.rules;
    assert.deepEqual(ifLong.conditions, [{ is: 'defined', key: 'long leave' }]);
    assert.deepEqual(otherwise.conditions, [{ is: 'not', part: { is: 'defined', key: 'long leave' } }], 'else: not the branches before it');
    assert.deepEqual(ifLong.actions[0].who, [{ kind: 'group', name: 'HR' }]);
    assert.deepEqual(otherwise.actions[0].orElse, [{ kind: 'group', name: 'HR' }]);
    assert.deepEqual(set.definitions.get('approver').who, [{ kind: 'of', rel: 'manager', of: { kind: 'actor', name: 'requestor' } }]);
    assert.deepEqual(set.definitions.get('long leave').condition, { is: 'field', field: 'days', op: 'more', values: ['10'] });
    assert.deepEqual([late.when.kind, late.when.after, late.when.until], ['after', { on: 'task', what: 'created' }, ['task.claimed']]);
});

test('a word that is not a keyword, a connective or a marked element is an error on its line, with the nearest construct', () => {
    const set = compileRules(policy(`Rule: R
  When <task created>
  Then asign to role "HR"`), 'P');
    assert.ok(errors(set).some(e => /^6: .*"asign" is not a keyword, a connective or a marked element; did you mean <assign>\?/.test(e)), errors(set).join('\n'));
});

test('what is not in the vocabulary is an error, never guessed', () => {
    const cases = [
        [`Rule: R\n  When <task creatd>\n  Then <assign> to role "HR"`, /<task creatd> is not in the vocabulary; did you mean <task created>\?/],
        [`Rule: R\n  When <task created>\n  Then <assign> to @managr-of \${actors.requestor}`, /@managr is not a resource term of the vocabulary; did you mean @manager\?/],
        [`Rule: R\n  When <task created>\n  Then <assign> to a 'qualified tech'`, /no resource concept 'qualified tech'/],
        [`Rule: R\n  When <task created>\n  Then <assign> to "Dispatch"`, /a resource expected/],
        [`Rule: R\n  When <due date>\n  Then <remind> \${actors.assignee}`, /<due date> is a date, not an event/],
        [`Rule: R\n  When <task created>\n  And \${user} is \${actors.requestor}\n  Then <assign> to role "HR"`, /\$\{user\} exists only in a request/],
        [`Rule: R\n  When <task created>\n  Then <deny>`, /<allow> and <deny> answer a request/],
        [`Rule: R\n  When <completion requested>\n  Then <assign> to role "HR"`, /a request is answered with <allow> or <deny>/],
        [`Rule: R\n  When <task created>\n  Then <set priority> to "soon"`, /<set priority> to "urgent", "high", "normal" or "low"/],
    ];
    for (const [body, message] of cases) {
        const set = compileRules(policy(body), 'P');
        assert.ok(errors(set).some(e => message.test(e)), `${body}\n→ ${errors(set).join('\n') || 'no error'}`);
        assert.ok(!set.rules.some(r => r.name === 'R'), 'a rule with an error is not run');
    }
    assert.ok(errors(compileRules('Policy: P\nScope: process\n', 'P')).some(e => /Scope: task or case/.test(e)));
});

test('a resource term (@): the directory\'s field, or the application\'s service; the application and a designer add their own', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-vocab-'));
    fs.writeFileSync(path.join(dir, 'app-contract.json'), JSON.stringify({ vocabulary: {
        properties: { region: 'Region', licensedIn: { service: 'isLicensedIn', takes: 'State' } } } }));
    fs.mkdirSync(path.join(dir, 'policies'));
    fs.writeFileSync(path.join(dir, 'policies', 'vocabulary.json'), JSON.stringify({ properties: { insuredFor: { takes: 'Amount' } }, data: { amount: { type: 'number' } } }));
    const vocabulary = vocabularyOf(dir);
    assert.deepEqual([vocabulary.properties.get('region').source, vocabulary.properties.get('licensedIn').source, vocabulary.properties.get('insuredFor').source], ['directory', 'service', 'requested']);
    assert.equal(vocabulary.properties.get('insuredFor').service, 'insuredFor', 'a requested term: the service of its name, for the application to implement');
    assert.equal(vocabulary.caseFields.get('amount').owner, 'requested by the designer');
    const set = compileRules(policy(`Definitions:
  - 'insured driver' : a resource whose @groups includes "Drivers" and @insuredFor includes \${data.amount} and @licensedIn includes \${data.state}

Rule: R
  When <task created>
  Then <assign> to a 'insured driver'`), 'P', null, dir);
    assert.deepEqual(errors(set), []);
    assert.deepEqual(set.definitions.get('insured driver').criteria, [
        { c: 'in', v: 'Drivers' },
        { c: 'prop', prop: 'insuredFor', field: 'insuredFor', service: 'insuredFor', op: 'contains', v: '"${amount}"' },
        { c: 'prop', prop: 'licensedIn', field: 'licensedIn', service: 'isLicensedIn', op: 'contains', v: '"${state}"' }]);
    assert.ok(errors(compileRules(policy(`Rule: R\n  When <task created>\n  Then <assign> to @region-of \${actors.requestor}`), 'P')).length, 'without the contract: not in the vocabulary');
});

test('a resource term answered by the directory or, in a test, by the made-up resources: who qualifies and why not', async () => {
    const rules = policy(`Definitions:
  - 'qualified' : a resource whose @groups includes "Techs" and @licensedStates includes \${data.state} and @skills includes \${data.skill}

Rule: R
  When <task created>
  Then <assign> to a 'qualified'`);
    const result = await testRules({ rules, file: 'P', feature: `Feature: F
  Scenario: by the attributes the test gives them
    Given the people:
      | name | groups | licensed in | knows |
      | Tom  | Techs  | TX          | roofs |
      | Ann  | Techs  | NM          | roofs |
      | Lee  | Techs  | TX          | walls |
    And a task with "state" = "TX" and "skill" = "roofs"
    When the task is created
    Then it is assigned to "Tom"
    And the Rationale says "Ann: licensedStates does not include TX"` });
    assert.ok(!result.problems.some(p => p.severity === 'error'), JSON.stringify(result.problems));
    assert.ok(result.scenarios.every(s => s.passed), JSON.stringify(result.scenarios.map(s => s.failures)));
});

test('a policy in the first plain sentences still compiles, with a warning to write it in the language', () => {
    const set = compileRules(`Rules: Old\n  Rule: R\n    When the task is created\n    Then assign it to "HR"`, 'Old');
    assert.deepEqual(errors(set), []);
    assert.ok(set.problems.some(p => p.severity === 'warning' && /write it in the policy language/.test(p.message)));
});

test('${…} holds any JavaScript expression, run in the sandbox: a condition, a comparison, a message; a wrong one is an error on its line', async () => {
    const rules = policy(`Rule: Big and in Europe
  When <task created>
    if \${data.amount > 1000 && data.region === 'EU'}
      Then <assign> to role "Controllers"
      And <notify> role "Controllers" with "\${data.amount * 2} to check, from \${actors.requestor}"
    else if \${data.items.length} > 3
      Then <assign> to role "Clerks"
    else
      Then <assign> to role "Anyone"`);
    const set = compileRules(rules, 'P');
    assert.deepEqual(errors(set), []);
    const result = await testRules({ rules, file: 'P', feature: `Feature: F
  Scenario: big, in Europe
    Given a task with "amount" = 2000 and "region" = "EU" and "actors.requestor" = "Ann"
    When the task is created
    Then it is offered to "Controllers"
    And "Controllers" is told "4000 to check, from Ann"
  Scenario: small
    Given a task with "amount" = 10 and "region" = "EU"
    When the task is created
    Then it is offered to "Anyone"` });
    assert.ok(result.scenarios.every(s => s.passed), JSON.stringify(result.scenarios.map(s => [s.name, s.failures])));
    const wrong = compileRules(policy(`Rule: R\n  When <task created>\n  And \${data.amount >}\n  Then <assign> to role "HR"`), 'P');
    assert.ok(errors(wrong).some(e => /^6: .*\$\{data\.amount >\}/.test(e)), errors(wrong).join('\n'));
});

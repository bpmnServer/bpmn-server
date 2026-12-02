// @features: policies
// The policy language (docs/design/policy-language.md): every word a keyword, a connective or a marked element; anything
// else an error on its line, with the nearest construct; each statement compiled to what the runtime runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compileRules, tokenize, vocabularyOf, testRules } from './with-addons.mjs';

const policy = body => `Policy: P\n\n${body}`;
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
  on <task created>
    if 'long leave'
      then <assign> to role "HR"
    else
      then <assign> to the 'approver'
        or to role "HR" if there is none
      and <set due date> to 2 working days

Rule: Late
  on 2 days after <task created>
    until <task claimed>
  then <remind> \${actors.candidate}`), 'P');
    assert.deepEqual(errors(set), []);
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
  on <task created>
  then asign to role "HR"`), 'P');
    assert.ok(errors(set).some(e => /^5: .*"asign" is not a keyword, a connective or a marked element; did you mean <assign>\?/.test(e)), errors(set).join('\n'));
});

test('what is not in the vocabulary is an error, never guessed', () => {
    const cases = [
        [`Rule: R\n  on <task creatd>\n  then <assign> to role "HR"`, /<task creatd> is not in the vocabulary; did you mean <task created>\?/],
        [`Rule: R\n  on <task created>\n  then <assign> to @managr-of \${actors.requestor}`, /@managr is not a resource term of the vocabulary; did you mean @manager\?/],
        [`Rule: R\n  on <task created>\n  then <assign> to a 'qualified tech'`, /no resource concept 'qualified tech'/],
        [`Rule: R\n  on <task created>\n  then <assign> to "Dispatch"`, /a resource expected/],
        [`Rule: R\n  on <due date>\n  then <remind> \${actors.assignee}`, /<due date> is a date, not an event/],
        [`Rule: R\n  on <task created>\n    if \${user} is \${actors.requestor}\n      then <assign> to role "HR"`, /\$\{user\} exists only in a request/],
        [`Rule: R\n  When <task created>\n  then <assign> to role "HR"`, /write on, not When: on <task created>/],
        [`Rule: R\n  on <task created>\n  and \${data.days} > 1\n  then <assign> to role "HR"`, /a condition goes on an if: if … and …/],
        [`Rule: R\n  on <task created>\n  then <deny>`, /<allow> and <deny> answer a request/],
        [`Rule: R\n  on <completion requested>\n  then <assign> to role "HR"`, /a request is answered with <allow> or <deny>/],
        [`Rule: R\n  on <task created>\n  then <set priority> to "soon"`, /<set priority> to "urgent", "high", "normal" or "low"/],
    ];
    for (const [body, message] of cases) {
        const set = compileRules(policy(body), 'P');
        assert.ok(errors(set).some(e => message.test(e)), `${body}\n→ ${errors(set).join('\n') || 'no error'}`);
        assert.ok(!set.rules.some(r => r.name === 'R'), 'a rule with an error is not run');
    }
    assert.ok(errors(compileRules('Policy: P\nScope: task\n', 'P')).some(e => /Scope: is not written: where the policy is attached says it/.test(e)), 'Scope: of before: an error');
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
  on <task created>
  then <assign> to a 'insured driver'`), 'P', null, dir);
    assert.deepEqual(errors(set), []);
    assert.deepEqual(set.definitions.get('insured driver').criteria, [
        { c: 'in', v: 'Drivers' },
        { c: 'prop', prop: 'insuredFor', field: 'insuredFor', service: 'insuredFor', op: 'contains', v: '"${amount}"' },
        { c: 'prop', prop: 'licensedIn', field: 'licensedIn', service: 'isLicensedIn', op: 'contains', v: '"${state}"' }]);
    assert.ok(errors(compileRules(policy(`Rule: R\n  on <task created>\n  then <assign> to @region-of \${actors.requestor}`), 'P')).length, 'without the contract: not in the vocabulary');
});

test('a resource term answered by the directory or, in a test, by the made-up resources: who qualifies and why not', async () => {
    const rules = policy(`Definitions:
  - 'qualified' : a resource whose @groups includes "Techs" and @licensedStates includes \${data.state} and @skills includes \${data.skill}

Rule: R
  on <task created>
  then <assign> to a 'qualified'`);
    const result = await testRules({ rules, file: 'P', feature: `Feature: F
  Scenario: by the attributes the test gives them
    Given the resources:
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
  on <task created>
    if \${data.amount > 1000 && data.region === 'EU'}
      then <assign> to role "Controllers"
      and <notify> role "Controllers" with "\${data.amount * 2} to check, from \${actors.requestor}"
    else if \${data.items.length} > 3
      then <assign> to role "Clerks"
    else
      then <assign> to role "Anyone"`);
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
    const wrong = compileRules(policy(`Rule: R\n  on <task created>\n    if \${data.amount >}\n      then <assign> to role "HR"`), 'P');
    assert.ok(errors(wrong).some(e => /^5: .*\$\{data\.amount >\}/.test(e)), errors(wrong).join('\n'));
});

test('KISS: on <event>[, <event>], if … and …, then … and …; a rule for each event', () => {
    const set = compileRules(policy(`Rule: Tell HR
  on <task created>, <task reassigned>
    if \${data.days} > 10
    and \${data.department} in ["Sales", "HR"]
      then <notify> role "HR" with "A long one"
      and <set priority> to "high"`), 'P');
    assert.deepEqual(set.problems, []);
    assert.deepEqual(set.rules.map(r => [r.name, r.when.on, r.when.what ?? r.when.kind]), [['Tell HR', 'task', 'created'], ['Tell HR (on <task reassigned>)', 'task', 'reassigned']]);
    assert.equal(set.rules[0].conditions[0].is, 'all', 'the if goes on with and');
    assert.deepEqual(set.rules[0].actions.map(a => a.verb), ['tell', 'priority']);
    // Then, If in any case: the same keywords
    assert.deepEqual(compileRules(policy(`Rule: R\n  On <task created>\n    If \${data.days} > 1\n      Then <assign> to role "HR"\n      And <set priority> to "high"`), 'P').problems, []);
});

test('a lookup that fails is not "no one": the rule does not act, its fallback neither; a request it would answer is denied', async () => {
    const rules = `Policy: P

Definitions:
  - 'approver' : the @manager-of \${actors.requestor}
  - 'tech' : a resource whose @groups includes "Techs" and @licensedStates includes \${data.state}

Rule: Who approves
  on <task created>
    then <assign> to the 'approver'
      or to role "HR" if there is none

Rule: Only a tech completes it
  on <completion requested>
    if \${user} is not a 'tech'
      then <deny>
`;
    const people = `    Given the resources:
      | name | groups | manager | licensed in |
      | Ann  | Staff  | Bob     |             |
      | Bob  | Techs  |         | TX          |
`;
    const feature = `Feature: P
  Scenario: The directory answers
${people}    And a task with "actors.requestor" = "Ann" and "state" = "TX"
    When the task is created
    Then it is assigned to "Bob"
    And "Bob" asks to complete the task
    Then ?

  Scenario: The directory is down
${people}    And the directory is down
    And a task with "actors.requestor" = "Ann" and "state" = "TX"
    When the task is created
    Then ?
    And "Bob" asks to complete the task
    Then it is denied
`;
    const [up, down] = (await testRules({ rules, feature, file: 'P' })).scenarios;
    assert.ok(up.passed, JSON.stringify(up.failures));
    assert.ok(!up.proposals[0].steps.includes('it is denied'), 'Bob is a tech: not denied when the directory answers');
    assert.ok(down.passed, JSON.stringify(down.failures));
    const said = down.steps.map(st => st.did).join(' | ');
    assert.match(said, /(^| \| )not done: the directory \(resources\) failed: the directory does not answer( \||$)/, said);
    assert.doesNotMatch(said, /assigned to HR|offered to HR/, 'the fallback is for no one found, not for a failure');
    assert.ok(!down.proposals[0].steps.some(st => /assigned|offered/.test(st)), 'no one has the task');
    assert.match(down.steps.map(st => st.why.join(' ')).join(' | '), /could not decide: the directory \(resources\) failed/);
});

test('a term answered by a service that fails: not a "no", the rule is not decided', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'owf-down-'));
    fs.writeFileSync(path.join(dir, 'app-contract.json'), JSON.stringify({ vocabulary: { properties: { insuredFor: { service: 'insuredFor', takes: 'Amount' } } } }));
    const rules = `Policy: P

Definitions:
  - 'driver' : a resource whose @insuredFor includes \${data.amount}

Rule: R
  on <task created>
    if a 'driver' exists
      then <assign> to a 'driver'
    else
      then <assign> to role "Dispatch"
`;
    const feature = `Feature: P
  Scenario: S
    Given the resources:
      | name | groups  |
      | Ann  | Drivers |
    And the service "insuredFor" is down
    And a task with "amount" = 100
    When the task is created
    Then ?
`;
    const [s] = (await testRules({ rules, feature, file: 'P', decisionsFolder: dir })).scenarios;
    const said = s.steps.map(st => st.did).join(' | ');
    assert.match(said, /not decided: the service insuredFor failed: insuredFor does not answer/, said);
    assert.ok(!s.proposals[0].steps.some(st => /Dispatch/.test(st)), 'not sent to the else branch: it was not decided');
});

test("findResources: the application finds who may qualify by the terms it can query; OWF checks the rest on each, then chooses", async () => {
    const rules = `Policy: P

Definitions:
  - 'technician' : a resource whose @groups includes "Techs"
      and @licensedStates includes \${data.state}
      and @skills includes \${data.skill}

Rule: R
  on <task created>
    then <assign> to a 'technician'
      <fewest open tasks>
`;
    const feature = (finds) => `Feature: P
  Scenario: S
    Given the resources:
      | name | groups | licensed in | knows      | open tasks |
      | Tom  | Techs  | TX          | gas boiler | 4          |
      | Rosa | Techs  | TX          | gas boiler | 1          |
      | Lee  | Techs  | TX          | heat pump  | 0          |
      | Ana  | Techs  | NM          | gas boiler | 0          |
      | Sam  | Staff  | TX          | gas boiler | 0          |
${finds}    And a task with "state" = "TX" and "skill" = "gas boiler"
    When the task is created
    Then it is assigned to "Rosa"
`;
    // without findResources: everyone, each term checked by OWF
    const [plain] = (await testRules({ rules, feature: feature(''), file: 'P' })).scenarios;
    assert.ok(plain.passed, JSON.stringify(plain.failures));
    assert.ok(!plain.steps.some(st => st.why.some(w => /found by the application/.test(w))));
    // with it: the application applies groups and licensedStates; OWF checks skills on the 3 it gives, and chooses
    const [found] = (await testRules({ rules, feature: feature('    And the application finds resources by "groups", "licensedStates"\n'), file: 'P' })).scenarios;
    assert.ok(found.passed, JSON.stringify(found.failures));
    const why = found.steps.find(st => /assigned to Rosa/.test(st.did)).why;
    assert.ok(why.includes('found by the application: 3 candidates, by groups, licensedStates'), why.join(' | '));
    assert.ok(why.some(w => /^Lee: skills does not include gas boiler$/.test(w)), 'the term it did not apply: checked by OWF, said');
    assert.ok(!why.some(w => /^(Ana|Sam):/.test(w)), 'left out by its query: not checked again');
});

test('a term the application answers, compared (>=): in a test, the resource\'s own attribute of that name is compared, not matched', async () => {
    const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'policy-vocabulary-'));
    fs.writeFileSync(path.join(dir, 'app-contract.json'), JSON.stringify({ vocabulary: { properties: { creditLimit: { service: 'creditLimit', takes: 'Money' } } } }));
    const rules = policy(`Definitions:
  - 'approver' : a resource whose @groups includes "Finance"
      and @creditLimit >= \${data.amount}

Rule: Large
  on <task created>
    then <assign> to an 'approver'
`);
    const feature = `Feature: P
  Scenario: Enough authority
    Given the resources:
      | name  | groups  | credit limit |
      | Fiona | Finance | 50000        |
      | Sam   | Finance | 5000         |
    And a task with "amount" = 12000
    When the task is created
    Then it is assigned to "Fiona"
`;
    try {
        const [run] = (await testRules({ rules, feature, file: 'P', decisionsFolder: dir })).scenarios;
        assert.ok(run.passed, JSON.stringify(run.failures));
    }
    finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

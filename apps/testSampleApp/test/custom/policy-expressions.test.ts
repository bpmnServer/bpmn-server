// @features: policies
// A policy's ${…} expressions are CEL (packages/bpmn-web/src/addons/policies/rules/cel.ts), as MDEX's business rules
// are: checked when the policy is read (JavaScript is refused, saying what to write), evaluated with the case's values
// (data, actors, task, user, caseId); one that fails leaves its rule not decided, never taken as false.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testRules, compileRules } from 'bpmn-web';

const RULES = `Policy: Expressions

Rule: Long leave outside Sales goes to HR
  on <task created>
  if \${data.days > 10 && data.department != "Sales"}
  then <assign> to role "HR"

Rule: Many items are urgent
  on <task created>
  if \${size(data.items) >= 2 && "laptop" in data.items}
  then <set priority> to "high"

Rule: The team is told, with a sum
  on <task created>
  if \${has(data.notify)}
  then <notify> role "Team" with "\${data.days * 2} half days"
`;

const FEATURE = `Feature: CEL in policies
  Background:
    Given the resources:
      | name | groups |
      | Hana | HR     |

  Scenario: The expression holds
    Given a task with "days" = 12 and "department" = "Support" and "items" = "x"
    When the task is created
    Then it is offered to "HR"
    And rule "Long leave outside Sales goes to HR" decided it

  Scenario: The expression does not hold
    Given a task with "days" = 12 and "department" = "Sales" and "items" = "x"
    When the task is created
    Then nothing happened

  Scenario: A value an expression computes, in a message
    Given a task with "days" = 3 and "department" = "Sales" and "items" = "x" and "notify" = true
    When the task is created
    Then "Team" is told "6 half days"
`;

test('a policy expression is CEL: what it says holds, or does not; a value it computes fills a message @spec:policy-expression-cel', async () => {
    const result = await testRules({ rules: RULES, feature: FEATURE, file: 'Expressions.rules' });
    assert.deepEqual(result.problems, []);
    for (const s of result.scenarios) assert.ok(s.passed, `${s.name}: ${s.failures.join('; ')}\n${s.happened.join('\n')}`);
});

test('an expression that fails (a field the case does not have) leaves its rule not decided, and says why @never:policy-expression-cel', async () => {
    const rules = `Policy: Missing

Rule: Big claims to the director
  on <task created>
  if \${data.amount > 1000}
  then <assign> to role "Director"
`;
    const feature = `Feature: Missing field
  Scenario: No amount
    Given a task with "days" = 1
    When the task is created
    Then the Rationale says "not decided"
    And the Rationale says "data.amount > 1000"
`;
    const result = await testRules({ rules, feature, file: 'Missing.rules' });
    assert.deepEqual(result.problems, []);
    const [s] = result.scenarios;
    assert.ok(s.passed, `${s.failures.join('; ')}\n${s.happened.join('\n')}`);
    assert.ok(!s.happened.some(h => /assign/i.test(h) && /Director/.test(h)), 'not taken as false and not acted on');
});

// (x.length is CEL's syntax too, a field named length: not refused when read; it fails when run, and is not decided)
test('JavaScript in ${…} is refused when the policy is read, saying what CEL wants @never:policy-expression-cel', () => {
    const cases: [string, RegExp][] = [
        ['data.days === 10', /write == and !=/],
        ['data.items.includes("x")', /v in list/],
        ['(() => true)()', /JavaScript/],
    ];
    for (const [code, hint] of cases) {
        const set = compileRules(`Policy: JS\n\nRule: One\n  on <task created>\n  if \${${code}}\n  then <assign> to role "HR"\n`, 'JS.rules', null, null);
        const errors = set.problems.filter(p => p.severity === 'error').map(p => p.message).join('\n');
        assert.match(errors, /not a CEL expression/, `${code}: ${errors}`);
        assert.match(errors, hint, `${code}: ${errors}`);
    }
});

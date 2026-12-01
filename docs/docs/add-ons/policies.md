# Policies (add-on)

A **policy** says how work is performed: who does a task, by when, who is told, what happens when it is late, and who
may see and do what. It is written in the **policy language**, where every element is marked by what it is, so a policy
has one meaning and a machine checks every word:

```
Policy: Approval
Scope: task

Definitions:
  - 'long leave' : ${data.days} > 10
  - 'approver' : @manager of ${actors.requestor}

Rule: Who approves
  When <task created>
    if 'long leave'
      Then <assign> to role "HR"
      And <set priority> to "high"
    else
      Then <assign> to the 'approver'
        or to role "HR" if there is none
      And <set due date> to 2 working days

Rule: Late approval goes up
  When 2 days after <task created>
  Then <escalate> to @manager of the 'approver'
  And <notify> the 'approver' with "Your approval of ${actors.requestor}'s leave was passed on"

Rule: Who may complete it
  When <completion requested>
    if ${user} is not ${actors.assignee} and not ${user} <member of role> "HR"
      Then <deny>
```

*New in 3.8.* The full grammar: [docs/design/policy-language.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/policy-language.md).
A policy is read by a parser, not by AI: a word that is not a keyword, a connective or a marked element is an error on
its line, never guessed.

## The elements

| Element | Written | Example | Owned by |
|---|---|---|---|
| Keyword | as is | `Policy:` `Scope:` `Definitions:` `Rule:` `When` `if` `else` `Then` `And` | the language |
| Connective | as is | `to` `the` `is` `is not` `and` `or` `not` `with` `of` `until` `after` `before` | the language (a closed list) |
| Construct | `<…>` | `<task created>` `<assign>` `<fewest open tasks>` `<licensed in>` | OWF, the Policies add-on, or the application |
| Context variable | `${…}` | `${data.days}` `${actors.requestor}` `${task.priority}` `${user}` | the case, as the model's expressions name it |
| Expression | `${…}` | `${data.amount > 1000 && data.region === 'EU'}` | any JavaScript, run in the sandbox |
| Property | `@…` | `@manager` `@licensedStates` | the directory |
| Concept | `'…'` | `'qualified technician'` | the policy, in `Definitions:` |
| Value | `"…"`, a number, a duration | `"HR"` `10` `2 working days` | the policy |

Readers see a policy without the marks: on the Design page and on its own page each element is styled by its category,
and its hover says what it is and who owns it.

## Where policies are

* `policies/<Name>.rules` in the models folder: one policy; `Scope: task` (about a task) or `Scope: case` (about the case).
* A user task attaches policies with `owf:policy="Approval, Field service"`; a process with `owf:policy` on the process,
  for every task of it and its case's events. A policy never names a task.
* `common.rules` in the models folder: definitions and rules for every task.

The editor's **Policies** entry attaches them; the **Design** page lists them (what each decides, its rules, problems,
tests and their last run, the models that attach it, View to read it, New policy). A policy's own page
(`/model/rules-policy/<Name>`) edits it beside its tests: a **palette** of the vocabulary to insert from, the policy
**checked as it is typed** (problems by line), how a reader sees it, Save and Test.

## Rules

* **When**: an event (`<task created>` … `<task completed>`, `<case started>`, `<case cancelled>`, `<case hung>`), a
  request (`<completion requested>`, `<view requested>` …), a time after an event (`2 working days after <task
  created>`), before a date (`1 day before <due date>`), or a calendar time (`<last working day of the month> at 17:00`),
  with `until <task claimed>` to cancel it.
* **Conditions**: `And <condition>`, or the branches `if` / `else if` / `else` (one decision, each branch its own
  `Then`). Comparisons `is`, `is not`, `>`, `<`, `>=`, `<=`, `includes`, `is provided`; a concept by name; `a 'x'
  exists`, `no 'x' exists`; `and`, `or`, `not`, parentheses; any `${…}` expression.
* **Actions**: `<assign>` to a resource (to a user: the assignee; to a role or group: offered to its members), `or to …
  if there is none`, then `<prefer previous handler>`, `<fewest open tasks>`; `<escalate>`; `<set due date>`,
  `<set priority>`; `<notify> … with "…"`, `<remind>`; `<set> ${data.x} to …`; `<allow>`, `<deny>` (requests only);
  `by the first row that matches:` / `for every row that matches:` with a table whose columns are `${data.x}` and actions.
* **Resources** are typed: `user "ann"`, `role "HR"`, `group "Dispatch"`, `${actors.requestor}`, `${actors.assignee}`,
  `@manager of …`, a `'concept'`, a `${…}` expression giving names.

**Which rule wins** when two decide the same thing: a policy attached to the task over the process's over
`common.rules`; between two attached to the same, the one listed first; then more conditions; then the one written first.

## The vocabulary

OWF registers the events, requests, dates and calendar times; the Policies add-on the actions, the ways of choosing one,
and predicates answered from the directory's resources (`<has skill>`, `<licensed in>`, `<speaks>`, `<certified for>`,
`<covering>`, `<member of role>`). An application adds its own in `app-contract.json`:

```json
"vocabulary": {
  "properties": { "licensedStates": "list of State" },
  "predicates": { "insured for": { "service": "isInsuredFor", "takes": "Amount" } },
  "case": { "amount": "number" }
}
```

A predicate with a `service` is answered by the application (`appServices.isInsuredFor(resource, value)`); else by the
resource's attribute in `people()`.

## Times, the Rationale, requests

* **Times** are kept in `wf_rule_timers`, always for an item, with the events that cancel them (`cancelEvent`) and the
  actions they will do; checked every `RULES_POLL_SECONDS` (60). An event deletes the timers it cancels; a rule changed
  since drops its timer.
* **The Rationale**: every decision, timer set, fired or cancelled, and denial is written to the case's Rationale with the
  policy, the rule, the values read, who qualified and who did not and why, and how one was chosen.
* **Requests**: a deny is a 403 (`POLICY_DENIED`, naming the rule); a deny wins; with no rule that answers, the security
  tables and the built-in rules decide. A process's `<view requested>` rules narrow the case list in the database.
* **Hung**: a step in status `start` longer than `HUNG_AFTER_MINUTES` (10) is `<case hung>`, told once.

## Testing a policy on its own

`policies/<Name>.rules.feature` beside it: made-up resources and a task, a clock that moves, and what the policy decided.

```gherkin
Feature: Approval policy
  Background:
    Given the people:
      | name | groups   | manager |
      | Ann  | Staff    | Bob     |
      | Bob  | Managers | Carol   |
  Scenario: Late approval goes up
    Given a task with "actors.requestor" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task is created
    Then it is assigned to "Bob"
    When 2 days pass
    Then it is assigned to "Carol"
    And the Rationale says "escalated"
```

Steps: `the people:`, `a task with "f" = v and "actors.x" = v …`, `it is Monday 9:00`, `the task is created` /
`completed` / `claimed by "x"` / `reassigned to "x"`, `the case ends` / `is cancelled` / `is hung`, `2 days pass`, `"Lee"
asks to complete the task`; `it is assigned to "x"`, `it is due …`, `it is high`, `"x" is told "…"`, `"x" is reminded`,
`it is denied`, `"Ann" can see the case`, `the Rationale says "…"`, `3 timers are waiting`, `rule "…" decided it`,
`nothing else happened`. `testRules` and `testRulesFolder` (bpmn-web) run them.

A policy in the first plain sentences (3.8's first form) still compiles, with a warning to write it in the language.

*Not yet:* `findResources` (the application finding resources for a policy's requirements), the business calendar
(working hours, holidays: working days are Monday to Friday), and action-first rules.

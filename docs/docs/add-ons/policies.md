# Policies (add-on)

A **policy** says how work is performed: who does a task, by when, who is told, what happens when it is late, and who
may see and do what. It is written in the **policy language**, where every element is marked by what it is, so a policy
has one meaning and a machine checks every word:

```
Policy: Approval

Definitions:
  - 'long leave' : when ${data.days} > 10
  - 'approver' : the @manager-of ${actors.requestor}

Rule: Who approves
  on <task created>
    if 'long leave'
      then <assign> to role "HR"
      and <set priority> to "high"
    else
      then <assign> to the 'approver'
        or to role "HR" if there is none
      and <set due date> to 2 working days

Rule: Late approval goes up
  on 2 days after <task created>
  then <escalate> to @manager-of the 'approver'
  and <notify> the 'approver' with "Your approval of ${actors.requestor}'s leave was passed on"

Rule: Who may complete it
  on <completion requested>
    if ${user} is not ${actors.assignee} and not ${user} <member of role> "HR"
      then <deny>
```

## On and off, and its parts

Policies is one add-on, on by default, turned on or off on **Dashboard ▸ Settings ▸ Policies** ([the Settings
page](../integration-settings.md#add-ons-on-and-off); `policies` in `app-config.json`). Since 3.8 it holds what were three
add-ons, each now a part of it with no switch of its own, and each still reading its decision tables:
[Assignment](assignment.md) (assignee, candidates, lanes, `owf:assignmentPolicy`), [Notifications](notification.md)
(`owf:notificationPolicy`) and [Access Control](security.md) (`owf:securityPolicy`). In `app-config.json`, `assignment`,
`notification`, `security` and `rules` each mean `policies`. With it off, the engine ignores all of them, and
the policies' API answers `404 POLICIES_OFF`.

*New in 3.8.* The full grammar: [docs/design/policy-language.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/policy-language.md).
A policy is read by a parser, not by AI: a word that is not a keyword, a connective or a marked element is an error on
its line, never guessed.

## The elements

| Element | Written | Example | Owned by |
|---|---|---|---|
| Keyword | as is, any case | `Policy:` `Definitions:` `Rule:` `on` `if` `else if` `else` `then` `and` | the language |
| Connective | as is | `to` `the` `is` `is not` `and` `or` `not` `with` `of` `until` `after` `before` | the language (a closed list) |
| Construct | `<…>` | `<task created>` `<assign>` `<fewest open tasks>` `<licensed in>` | OWF, the Policies add-on, or the application |
| Context variable | `${…}` | `${data.days}` `${actors.requestor}` `${task.priority}` `${user}` | the case, as the model's expressions name it |
| Expression | `${…}` | `${data.amount > 1000 && data.region == "EU"}` | CEL, checked when the policy is read ([below](#expressions-are-cel)) |
| Property | `@…` | `@manager` `@licensedStates` | the directory |
| Concept | `'…'` | `'qualified technician'` | the policy, in `Definitions:` |
| Value | `"…"`, a number, a duration | `"HR"` `10` `2 working days` | the policy |

Readers see a policy without the marks: on the Design page and on its own page each element is styled by its category,
and its hover says what it is and who owns it.

### Expressions are CEL

*Changed in 3.9.* Anything in `${…}` other than a context variable is an expression in
[CEL](https://cel.dev), the Common Expression Language that MDEX's business rules use too:
`${data.amount > 1000 && data.region == "EU"}`, `${size(data.items) >= 2}`, `${"laptop" in data.items}`,
`${has(data.vip) && data.vip}`, `${data.days * 2}`. It reads `data`, `actors`, `task`, `user` and `caseId`, as plain
copies of the case's values, and changes nothing. It always finishes.

* It is checked when the policy is read. JavaScript is refused, and the problem says what to write instead:
  `==`, not `===`; `v in list`, not `list.includes(v)`; `has(data.x)`, not `hasOwnProperty`.
* One that fails when it runs leaves its rule **not decided**, as a failed lookup does: the rule does nothing, and the
  Rationale says why (`the expression ${data.amount > 1000} failed: No such key: amount`). It is never taken as false.
  A field the case may not have: test it with `has(data.amount)` first.
* Whole numbers and decimals compare (`data.rate > 1`), but do not add: write `data.rate + 1.0`, or
  `double(data.days) * 1.5`.
* A message's text may hold one: `with "${data.days * 2} half days"`.

Policies of 3.8 that used JavaScript in `${…}` show the problem on their line on the Design page; rewrite the expression
in CEL. Model scripts and conditions are not changed: they stay JavaScript (or FEEL).

## Where policies are

* `policies/<Name>.rules` in the models folder: one policy. Where it is attached says what it is about: a task (on a user
  task) or the case (on a process).
* A user task attaches policies with `owf:policy="Approval, Field service"`; a process with `owf:policy` on the process,
  for every task of it and its case's events. A policy never names a task.
* `common.rules` in the models folder: definitions and rules for every task.

**Through the API** (API v3, [Policies and their tests](../api-v3.md#policies-and-their-tests); `client.policies` in
bpmn-client): `GET /policies` lists them all, the `.rules` ones and the decision tables (`?kind=` one kind), each with
the models using it; `GET /policies/<Name>` reads one with its tests and problems; `PUT` saves it and its tests (with
`base`, only over what was read: `409 POLICY_CHANGED`); `POST .../check` and `POST .../test`; `DELETE` removes it and its
tests, refused while a model uses it (`409 POLICY_IN_USE`, naming them) unless `force=true`. `?kind=assignment`,
`security` or `notification` is a decision table (`<kind>/<Name>.dmn.xml`, its tests a list). Saving, testing and
deleting are design; with the add-on off, `404 POLICIES_OFF`.

The editor's **Policies** entry attaches them; the **Design** page lists them (what each decides, its rules, problems,
tests and their last run, the models that attach it, View to read it, New policy). A policy's own page
(`/model/rules-policy/<Name>`) edits it beside its tests:

- **The reader's view**: the marks hidden, each element one piece; **Source** shows the marks.
- **What may come next** is offered from the grammar: as you type, with Ctrl+Space, **+ at the cursor**, or the **+** of
  a line for the next step. The vocabulary is a tree to insert from, with **New term…**.
- **Checked as it is typed**: problems on their line; then Save.
- **Its tests** are a table, a row each (the feature, its Background, each scenario, editable in place, or **As one
  file**). **Run** one or **Run all**: each scenario shows its checks (each `Then` step and the `And` after it), held or
  not and what was found, and what happened, step by step, each with its time, the rule that did it (by its number in
  the policy and its name) and why. A timer says what its time was counted from (`5 days after the case started (Mon 5
  Jan 09:00)`). What no scenario reached is said after Run all.
- **Not sure what to check?** Write `Then ?` and run the scenario: the checks that hold there are proposed (who has the
  task, its due date and priority, who was told or reminded, the rules that decided, the timers waiting); **Keep these**
  puts them in place of the `?` and runs it again. A new scenario starts with `Then ?`.

## Rules

* **A rule**: `on <event>`, `if … and …` (or none), `then <action>`, `and <action>`; `else if`, `else`. Two kinds: work
  (an event or a time; `<assign>`, `<notify>` …) and access (a request; `<allow>`, `<deny>`).
* **on**: one or more events, comma separated: an event (`<task created>` … `<task completed>`, `<case started>`, `<case cancelled>`, `<case hung>`), a
  request (`<completion requested>`, `<view requested>` …), a time after an event (`2 working days after <task
  created>`), before a date (`1 day before <due date>`), or a calendar time (`<last working day of the month> at 17:00`),
  with `until <task claimed>` to cancel it.
* **Conditions**: on `if` (`and` on the next line goes on with it), with `else if` / `else` branches (one decision, each
  branch its own `then`). Comparisons `is`, `is not`, `>`, `<`, `>=`, `<=`, `includes`, `is provided`; a concept by name; `a 'x'
  exists`, `no 'x' exists`; `and`, `or`, `not`, parentheses; any `${…}` expression.
* **Actions**: `<assign>` to a resource (to a user: the assignee; to a role or group: offered to its members), `or to …
  if there is none`, then `<prefer previous handler>`, `<fewest open tasks>`; `<escalate>`; `<set due date>`,
  `<set priority>`; `<notify> … with "…"`, `<remind>`; `<set> ${data.x} to …`; `<allow>`, `<deny>` (requests only);
  `by the first row that matches:` / `for every row that matches:` with a table whose columns are `${data.x}` and actions.
* **Resources** are typed: `user "ann"`, `role "HR"`, `group "Dispatch"`, an actor (`${actors.requestor}`,
  `${actors.assignee}`), `@manager-of …`, a `'concept'`, a `${…}` expression giving names.
* **Definitions** say what each concept is by their first word: `- 'long leave' : when ${data.days} > 10` (a condition),
  `- 'approver' : the @manager-of ${actors.requestor}` (a resource: who), `- 'qualified technician' : a resource whose
  @skills includes ${data.skill}` (a qualifier: who qualifies). A resource is used with **the**, a qualifier with **a**;
  a definition without its word, or a concept used as what it is not, is an error saying what to write.
* **One of a list**: `${data.department} in ["Sales", "HR"]`, `${user} in [${actors.assignee}, ${actors.candidate}]`.
* **Resource terms** say who qualifies, in a concept: `@groups includes "Technicians" and @skills includes ${data.skill}`;
  of someone in particular as a lookup, one element written with its hyphen and shown "groups of":
  `@groups-of ${user} includes "HR"`, `@manager-of ${actors.requestor}`.

**Which rule wins** when two decide the same thing: a policy attached to the task over the process's over
`common.rules`; between two attached to the same, the one listed first; then more conditions; then the one written first.

## The vocabulary

OWF registers the events, requests, dates, calendar times and the actors `initiator`, `assignee`, `candidate`; the
Policies add-on the actions and the ways of choosing one. The resource terms every directory has: `@manager`,
`@deputy`, `@groups`, `@skills`, `@licensedStates`, `@languages`, `@certifications`, `@areas`, `@admissions` (fields of
`resources()`). An application adds its own in `app-contract.json`:

```json
"vocabulary": {
  "properties": { "region": "Region", "insuredFor": { "service": "isInsuredFor", "takes": "Amount" } },
  "case": { "amount": "number" }
}
```

A term with a `service` is answered by the application (`appServices.isInsuredFor(resource, value)`); else by the
resource's field in `resources()`. An application's `predicates` of before are read as such terms.

A designer adds terms with **New term…** in the editor (`policies/vocabulary.json`): a resource term is then a service
the application is to implement, shown *requested* in the tree until it does, and listed on the model's Contract card.
The models that attach a policy give it their case fields and their actors (`owf:actor`), under **Case data** in the
tree; a `${data.x}` none of them knows is a warning.

## The application's resources

OWF asks the application's `resources()` for everyone, and checks each. A large application adds
`appServices.findResources(request)`: it returns who may qualify and the terms its own query applied; OWF checks the rest
and chooses (docs/design/policy-architecture.md). A lookup that fails (the directory, a manager, a term's service) is not
"no one": the rule is not decided, its fallback is not used, a request is denied, and the Rationale says what failed.
In a test: `Given the directory is down`, `Given the service "insuredFor" is down`, `Given the application finds
resources by "groups", "licensedStates"`.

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
    Given the resources:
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

Steps: `the resources:`, `a task with "f" = v and "actors.x" = v …`, `it is Monday 9:00`, `the task is created` /
`completed` / `claimed by "x"` / `reassigned to "x"`, `the case ends` / `is cancelled` / `is hung`, `2 days pass`, `"Lee"
asks to complete the task`; `it is assigned to "x"`, `it is due …`, `it is high`, `"x" is told "…"`, `"x" is reminded`,
`it is denied`, `"Ann" can see the case`, `the Rationale says "…"`, `3 timers are waiting`, `rule "…" decided it`,
`nothing else happened`. `testRules` and `testRulesFolder` (bpmn-web) run them.

A policy in the first plain sentences (3.8's first form) still compiles, with a warning to write it in the language.

*Not yet:* the business calendar (working hours, holidays: working days are Monday to Friday), and action-first rules.

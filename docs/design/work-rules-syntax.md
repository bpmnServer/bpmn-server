# Work Rules: syntax and testing

*2026-12-01. Companion to [work-rules.md](work-rules.md) (the design); the user page is
[docs/docs/add-ons/policies.md](../docs/add-ons/policies.md).*

## Status

**Built on the `policies` branch (3.8)**, as the Policies add-on of the host (`packages/bpmn-web/src/addons/policies`):
the user page [docs/docs/add-ons/policies.md](../docs/add-ons/policies.md) is the current specification (policies in
`policies/<Name>.rules` attached with `owf:policy`, never naming a task; timers with `itemId`, `timeDue`, `policyId`,
`ruleId`, `cancelEvent`, `action`; the Rationale; allow and deny). This page is the design as it was first written; where
they differ, the user page holds. Tested: `packages/bpmn-server/test/work-rules.test.mjs`,
`apps/testSampleApp/test/custom/policies.test.ts` and `apps/testSampleApp/processes/policies/*.rules.feature`.

## The policy file

Rules are plain text with Gherkin-style keywords, written beside the model.

| File | Holds |
| --- | --- |
| `<Model name>.rules` beside the model | That process's rules (`Leave Application.rules` for `Leave Application.bpmn`) |
| `common.rules` in the models folder | Rules and definitions for every process |
| No rules file | The add-on does nothing |

A complete example:

```gherkin
Rules: Leave Application

  Definitions:
    A qualified approver is someone in "Managers", not the requester
    The leave is long when "days" is more than 10

  Rule: Approval goes to the manager
    When the task "Approve" is created
    Then assign it to the requester's manager
    And it is due in 2 working days

  Rule: Long leave goes to HR
    When the task "Approve" is created
    And the leave is long
    Then assign it to "HR"
    And it is high

  Rule: Late approval goes up
    When the task "Approve" is still not done 2 days after it was created
    Then escalate it to the senior manager
    And tell the manager "Your approval of ${requester}'s leave was passed to ${assignee}"
    But after 3 failures tell "HR" "Leave approval is stuck"
```

The shape of a rule:

```gherkin
Rule: <a name>
  When <an event>
    or When <a delay> after <an event>
    or When <a time> before due
    or When <a specific date and time>   (e.g. month end)
  And <a condition>            (as many as needed; all must hold; If reads the same)
  Then <an action>
  And <another action>
```

The core has four actions: **Assign**, **Notify**, **Set due date**, **Set priority**. And two sets of events:

- **Case:** started, ended, cancelled, hung, error.
- **Task:** created, assigned, claimed, released, reassigned, completed, cancelled.

Wording under consideration for the actions: `set dueDate to 2 working days`, `set priority to "high"`.

What of this shape is built on the branch:

| Part | Sentence today | Built |
| --- | --- | --- |
| Task events (all 7) | `When the task "Approve" is claimed` | Yes |
| Case started, ended | `When a case starts`, `When the case completes` | Yes |
| Case cancelled | — | No; the engine emits `process.terminated`, not yet wired |
| Case error | — | No; the engine emits `process.error` / `process.exception`, not yet wired |
| Case hung | — | No; there is no engine event, so "hung" needs a definition (no progress for a set time?) |
| A delay after an event | `the task "Approve" is still not done 2 days after it was created` | Partly: only after created or escalated (tasks) and after it started (case) |
| A time before due | `the task "Approve" is due in 1 day` | Yes; also `is due`, `is 2 days overdue` |
| A specific date and time | `it is 2 days before the date in "startDate"` | Partly: dates in the case only; fixed times such as month end are not built |
| Assign | `assign it to …` (also offer, give, escalate) | Yes |
| Notify | `tell … "message"`, `remind …` | Yes |
| Set due date | `it is due in 2 working days` | Yes; `set dueDate to …` is not parsed yet |
| Set priority | `it is high` | Yes; `set priority to "high"` is not parsed yet |

The branch also has actions beyond these four (set a field, record, mark late, follow up, `But after N failures`, send back,
try again, cancel, hold). Whether they stay in the language or go is still open.

The model check reports problems in a rules file: `rules-problem` for a sentence the language does not know (with its line),
and `rules-task-unknown` for a rule on a task the model does not have.

## Sentences

Every rule is built from these sentences. Quoted names and fields are your own; `${field}` puts a case value into text.

### Events and times (When)

| Sentence | Notes |
| --- | --- |
| `the task "Approve" is created` / `assigned` / `claimed` / `released` / `reassigned` / `completed` / `cancelled` | A task event |
| `the task "Approve" is completed with "decision" = "approved"` | Completed with a value |
| `a case starts`, `the case completes` | A case event |
| `the task "Approve" is still not done 2 days after it was created` (or `after it was escalated`) | Fires only if the task still waits then |
| `the task "Approve" is still not claimed 8 hours after it was created` | |
| `the task "Approve" is due in 1 day`, `is due`, `is 2 days overdue` | Counted from its due date |
| `the case is still open 5 working days after it started` | |
| `it is 2 days before the date in "startDate"` | A date in the case |
| `the service "hr/recordLeave" fails`, `answers "CODE"`, `a message "x" arrives` | Heard in rules tests; not yet at run time |

### Conditions (And, If)

| Sentence | Notes |
| --- | --- |
| `"days" is more than 10` | Also `is`, `is not`, `is at least`, `is at most`, `is less than`, `contains` |
| `"type" is "gas" or "high-voltage"` | One of several values |
| `the requester is in "Managers"`, `the requester is a manager` | Groups |
| `the task has no assignee`, `it has been escalated 1 times` | Task state |
| `the assignee is away`, `no one qualifies` | Resources |
| Any condition a definition names | e.g. `the leave is long` |

### Actions (Then)

| Sentence | Notes |
| --- | --- |
| `assign it to …`, `offer it to …`, `give it to …`, `escalate it to …`, `take it back` | Who; escalate also counts an escalation |
| `it is due in 2 working days`, `it is due by the promised time` | Due date |
| `it is urgent` / `high` / `normal` / `low` | Priority |
| `follow up in 1 day` | |
| `tell … "message"`, `tell … "message" by "email"`, `remind …` | Through the application's `notify`; kept in `wf_notifications` |
| `set "field" to <value>`, `record "text"`, `mark it late` | Changes to the case |
| `send it back to …`, `try again in 1 hour`, `cancel the task`, `undo what was done`, `hold it until …`, `stop the clock`, `start "…"`, `call "…"` | Understood and tested; at run time the Rationale says *not carried out yet* |

### Resources

| Sentence | Who |
| --- | --- |
| `the requester` | The case's `requester`, else who started it |
| `the assignee`, `the candidates` | The task's |
| `the manager`, `the senior manager` | The requester's manager, and that manager's manager |
| `<someone>'s manager`, `<someone>'s deputy` | |
| `whoever completed "Task"`, `whoever handled it last` | |
| `"HR"` | A resource of that name, else a group |
| `user "ann"` | One user |
| `someone <criteria>` | Found in the directory (below) |
| `a <defined term>` | A resource definition |

### Criteria (after someone)

- **Filters:** `in "Group"`, `licensed in "${state}"`, `admitted to …`, `certified for …`, `who knows …`, `who speaks …`,
  `covering "${postalCode}"` (ranges like `75001-75099`), `with no conflict with …`, `with a valid safety license on <date>`,
  `senior`, `who can start today`, `available on <date>`, `not the requester`.
- **Only sometimes:** `, if <condition>` makes the criterion before it apply only then.
- **Choosing one:** `preferring <criterion>`, `preferring whoever handled it last`, `with the fewest open tasks`,
  `nearest to the site`.

The directory is the application's services: `resources()` returns a list of `{ name, groups, manager, deputy, licensedIn,
certifiedFor, knows, speaks, covers, conflicts, senior, location, away, … }`, with `managerOf(name)` and `deputyOf(name)`
when the list does not say. OWF counts open tasks itself.

### Durations

`30 minutes`, `4 hours`, `2 days`, `2 working days`, `1 week`. Working days are Monday to Friday; working hours and holidays
(the business calendar) are future.

## Definitions and tables

Terms are defined once at the top of the file and then used by name in any rule.

```gherkin
Definitions:
  A qualified technician is someone in "Technicians"
    covering "${postalCode}"
    certified for "${equipmentModel}"
    with a valid safety license on the visit date, if the equipment is gas
  The equipment is gas when "equipmentType" is "gas" or "high-voltage"
  The visit date is the date in "requestedDate", or the next working day if none was given
  The promised time is 4 hours after the request, if the customer is premium, otherwise the next working day at 17:00
  The travel charge is "distanceKm" × 0.80, at least 25
```

| Kind | Form |
| --- | --- |
| Resources | `A <term> is someone …` |
| Condition | `A <thing> is <word> when …` |
| Value or calculation | `The <term> is …` |
| Value by table | `The <term> is, by the first row that matches:` followed by a table |

A definition that refers to itself is an error; one no rule uses is a warning.

### Tables inside a rule

Columns that name case fields are conditions; columns that name actions say what is done. `-` matches anything.

```gherkin
Then assign it by the first row that matches:
  | days | department | assign to               | due in         | priority |
  | > 10 | -          | "HR"                    | 1 working day  | high     |
  | -    | -          | the requester's manager | 2 working days | normal   |
```

- `by the first row that matches` gives one answer.
- `for every row that matches` applies each matching row.

### A DMN instead

A policy can still be a DMN file: `assign it as the decision "LeaveApproval" says`. The file is looked up in the models
folder, or in `assignment/` or `notification/`.

## When two rules decide the same thing

Every rule that matches applies. When two decide the same thing (who, the due date, the priority, the follow-up), the more
specific one wins, checked in this order:

1. A process's own rule beats one in `common.rules`.
2. A rule that names its task beats one that does not.
3. The rule with more conditions wins.
4. If they are still equal, the one written first wins.

The task's Rationale names both rules and which one won. In the example above, a 12-day leave matches both approval rules;
"Long leave goes to HR" wins because it has one more condition.

## Testing rules on their own

Rules are tested without running any case: a `<Model name>.rules.feature` file beside the rules sets up made-up resources and a
case, moves a clock, and checks what the rules decided. Nothing is sent and no model runs.

```gherkin
Feature: Leave rules
  Background:
    Given the resources:
      | name  | groups   | manager |
      | Ann   | Staff    | Bob     |
      | Bob   | Managers | Carol   |
      | Hana  | HR       | Carol   |

  Scenario: Late approval goes up
    Given a case with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task "Approve" is created
    Then it is assigned to "Bob"
    And it is due Wednesday 9:00
    When 2 days pass
    Then it is assigned to "Carol"
    And "Bob" is told "Your approval of Ann's leave was passed to Carol"
    And it was escalated 1 times

  Scenario Outline: Who approves
    Given a case with "requester" = "Ann" and "days" = <days>
    When the task "Approve" is created
    Then it is assigned to "<who>"
    And rule "<rule>" decided it
    Examples:
      | days | who | rule                         |
      | 3    | Bob | Approval goes to the manager |
      | 12   | HR  | Long leave goes to HR        |
```

A Scenario Outline runs once per Examples row.

### Steps

| Step | Sentences |
| --- | --- |
| Given | `the resources:` (a table), `a case:` (a table), `a case with "f" = v and …`, `it is Monday 9:00`, `"Tom" is away today` |
| When | `the task "X" is created` / `completed [with "f" = v]` / `claimed by "x"` / `reassigned to "x"` / `cancelled`, `2 days pass`, `the service "x" fails [2 more times]`, `answers "CODE"` |
| Then | `it is assigned to "x"` / `offered to "HR"`, `it is due Monday 14:00` / `due in 2 days`, `it is high`, `"x" is told "…"`, `"x" is reminded`, `it is tried again in 1 hour`, `it was escalated 1 times`, `rule "…" decided it`, `the promised time is …`, `a qualified technician is "Tom"`, `"field" is v`, `nothing else happened` |

### Running them

```js
import { testRules, testRulesFolder } from 'bpmn-server';   // bpmn-web after the add-on move

// one rules file against one feature (common.rules optional)
const r = await testRules({ rules: rulesText, feature: featureText, common: commonText });

// every <name>.rules.feature in a models folder, against its <name>.rules and common.rules
const all = await testRulesFolder('workflow/processes');
```

| Result field | Holds |
| --- | --- |
| `scenarios` | One entry per scenario: `{ name, passed, failures, happened }` |
| `notReached` | Rules, table rows and definitions that no scenario reached |
| `problems` | Sentences the rules language did not understand |

## At run time, and what is not built yet

A rule that waits for a time is saved in `wf_rule_timers` and checked every minute (`RULES_POLL_SECONDS`). When the time
comes, the rule applies only if what it waited for still holds: the task still waits, is still unclaimed, or its due date has
not moved. Task changes then go through the engine's assignment as `system`. A failing rule never stops a case; the failure
goes to the log.

Not built yet:

- Service, message and resource events at run time (they work in rules tests).
- The actions marked *not carried out yet*: send back, try again, cancel, undo, hold, stop the clock, start, call.
- Schedules such as `every Monday`, and repeating `tell … every <duration>`.
- The business calendar (working hours and holidays).
- Two servers sharing the timers safely, beyond marking each timer done.

## Open question

Is specificity the right tie-break when two rules decide the same thing, or should rule order alone decide?

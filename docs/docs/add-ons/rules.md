# Work Rules (add-on)

**Work Rules** say what happens to work, in plain English: who does a task, by when, who is told, and what happens when it is
late. One sentence can do all of these at once:

```gherkin
Rules: Leave Application

  Rule: Approval goes to the manager
    When the task "Approve" is created
    Then assign it to the requester's manager
    And it is due in 2 working days

  Rule: Late approval goes up
    When the task "Approve" is still not done 2 days after it was created
    Then escalate it to the senior manager
    And tell the manager "Your approval of ${requester}'s leave was passed to ${assignee}"
```

*New, not released, and its tests are written but not run yet.* The design is
[docs/design/work-rules.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/work-rules.md).

## Where the rules are

* `<Model name>.rules` beside the model: that process's rules (`Leave Application.rules` for `Leave Application.bpmn`).
* `common.rules` in the models folder: rules and definitions for every process. A process's own rule is more specific.
* With no rules file, the add-on does nothing.

The model's check reports a rules file's problems (`rules-problem`: a sentence the rules do not know, on its line) and a rule
on a task the model does not have (`rules-task-unknown`).

## A rule

```gherkin
Rule: <a name>
  When <an event or a time>
  And <a condition>            (as many as needed; all must hold; If reads the same)
  Then <an action>
  And <another action>
  But after 3 failures <an action instead>
```

**Events and times** (*When*):

| Sentence | |
|---|---|
| `the task "Approve" is created` / `assigned` / `claimed` / `released` / `reassigned` / `completed` / `cancelled` | a task |
| `the task "Approve" is completed with "decision" = "approved"` | |
| `a case starts`, `the case completes` | the case |
| `the task "Approve" is still not done 2 days after it was created` (or `after it was escalated`) | only if it still waits then |
| `the task "Approve" is still not claimed 8 hours after it was created` | |
| `the task "Approve" is due in 1 day`, `is due`, `is 2 days overdue` | from its due date |
| `the case is still open 5 working days after it started` | |
| `it is 2 days before the date in "startDate"` | a date in the case |
| `the service "hr/recordLeave" fails`, `answers "CODE"`, `a message "x" arrives` | heard in rules tests; at run time, not yet |

**Conditions** (*And*, *If*): `"days" is more than 10` (`is`, `is not`, `is at least`, `is at most`, `is less than`,
`contains`; `"type" is "gas" or "high-voltage"`), `the requester is in "Managers"`, `the requester is a manager`, `the task has
no assignee`, `it has been escalated 1 times`, `the assignee is away`, `no one qualifies`, and any condition a definition names.

**Actions** (*Then*):

| Sentence | |
|---|---|
| `assign it to ...`, `offer it to ...`, `give it to ...`, `escalate it to ...`, `take it back` | who (escalate also counts an escalation) |
| `it is due in 2 working days`, `it is due by the promised time` | the due date |
| `it is urgent` / `high` / `normal` / `low` | the priority |
| `follow up in 1 day` | |
| `tell ... "message"`, `tell ... "message" by "email"`, `remind ...` | through the application's `notify`, kept in `wf_notifications` |
| `set "field" to <value>`, `record "text"`, `mark it late` | |
| `send it back to ...`, `try again in 1 hour`, `cancel the task`, `undo what was done`, `hold it until ...`, `stop the clock`, `start "..."`, `call "..."` | understood and tested; at run time the Rationale says *not carried out yet* |

**People**: `the requester` (the case's `requester`, else who started it), `the assignee`, `the candidates`, `the manager` (the
requester's), `the senior manager`, `<someone>'s manager`, `<someone>'s deputy`, `whoever completed "Task"`, `whoever handled
it last`, `"HR"` (a person of that name, else a group), `user "ann"`, `someone <criteria>`, `a <defined term>`.

**Criteria**: `in "Group"`, `licensed in "${state}"`, `admitted to ...`, `certified for ...`, `who knows ...`, `who speaks ...`,
`covering "${postalCode}"` (ranges like `75001-75099`), `with no conflict with ...`, `with a valid safety license on <date>`,
`senior`, `who can start today`, `available on <date>`, `not the requester`; `, if <condition>` makes the one before it apply
only then; and to choose: `preferring <criterion>`, `preferring whoever handled it last`, `with the fewest open tasks`,
`nearest to the site`.

**Durations**: `30 minutes`, `4 hours`, `2 days`, `2 working days`, `1 week`. Working days are Monday to Friday. *Working
hours and holidays (the business calendar) are future.*

## Definitions

Terms defined once at the top, used by name:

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

People (`A <term> is someone ...`), conditions (`A <thing> is <word> when ...`), values and calculations (`The <term> is ...`),
and values by table (`The <term> is, by the first row that matches:` and a table). A definition that refers to itself is an
error; one no rule uses, a warning.

## Tables

A decision table in the rule (columns that name the case's fields are conditions, columns that name actions are what is done):

```gherkin
Then assign it by the first row that matches:
  | days | department | assign to               | due in         | priority |
  | > 10 | -          | "HR"                    | 1 working day  | high     |
  | -    | -          | the requester's manager | 2 working days | normal   |
```

`by the first row that matches` (one answer) or `for every row that matches` (each applies). Or a DMN file the rule names:
`assign it as the decision "LeaveApproval" says` (in the models folder, or `assignment/`, `notification/`).

## When two rules decide the same thing

All rules that match apply; where two decide the same thing (who, the due date, the priority, the follow-up), the more specific
wins: a process's rule over common.rules, one that names its task, then the one with more conditions; equal, the one first.
The Rationale names both, and which won.

## People: the directory

The rules find people through the application's services: `people()` (a list of `{ name, groups, manager, deputy, licensedIn,
certifiedFor, knows, speaks, covers, conflicts, senior, location, away, ... }`), and `managerOf(name)` / `deputyOf(name)` when
the list does not say. OWF counts open tasks itself.

## Testing rules on their own

`<Model name>.rules.feature` beside the rules: made-up people and a case, a clock that moves, and checks of what the rules
decided. Nothing is sent, and no model runs. `testRules({ rules, feature })` and `testRulesFolder(folder)` (bpmn-server).

```gherkin
Feature: Leave rules
  Background:
    Given the people:
      | name  | groups   | manager |
      | Ann   | Staff    | Bob     |
      | Bob   | Managers | Carol   |
  Scenario: Late approval goes up
    Given a case with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task "Approve" is created
    Then it is assigned to "Bob"
    When 2 days pass
    Then it is assigned to "Carol"
    And "Bob" is told "Your approval of Ann's leave was passed to Carol"
```

Steps: `the people:` (a table), `a case:` (a table) or `a case with "f" = v and ...`, `it is Monday 9:00`, `"Tom" is away
today`; `the task "X" is created` / `completed [with "f" = v]` / `claimed by "x"` / `reassigned to "x"` / `cancelled`, `2 days
pass`, `the service "x" fails [2 more times]`, `answers "CODE"`; `it is assigned to "x"` / `offered to "HR"`, `it is due
Monday 14:00` / `due in 2 days`, `it is high`, `"x" is told "..."`, `"x" is reminded`, `it is tried again in 1 hour`, `it was
escalated 1 times`, `rule "..." decided it`, `the promised time is ...`, `a qualified technician is "Tom"`, `"field" is v`,
`nothing else happened`. Scenario Outline with Examples runs a scenario for each row. The result lists what no scenario reached:
rules, table rows, definitions.

## At run time

A time a rule waits for is kept in `wf_rule_timers` and checked every minute (`RULES_POLL_SECONDS`); when it comes, the rule
applies only if what it waited for still holds (the task still waits, not claimed, its due date not moved). A task's changes
then go through the engine's assignment, as `system`. A rule never stops a case: one that fails is said in the log.

*Not yet:* the events of services, messages and people at run time, schedules (`every Monday`), the actions marked *not carried
out yet* above, `tell ... every <duration>` repeating, and two servers sharing the timers safely beyond marking each one done.

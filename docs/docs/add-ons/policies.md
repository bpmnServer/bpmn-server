# Policies (add-on)

A **policy** says how work is performed, in plain English: who does a task, by when, who is told, what happens when it
is late, and who may see and do what. There are no kinds of policy: assignment, scheduling, reminders, escalation,
notification and access are all rules of the same language.

```gherkin
Policy: Approval

  Definitions:
    The leave is long when "days" is more than 10

  Rule: Approval goes to the manager
    When the task is created
    Then assign it to the requester's manager
    And set dueDate to 2 working days

  Rule: Long leave goes to HR
    When the task is created
    And the leave is long
    Then assign it to "HR"
    And set priority to "high"

  Rule: Late approval goes up
    When the task is still not done 2 days after it was created
    Then escalate it to the senior manager
    And tell the manager "Your approval of ${requester}'s leave was passed to ${assignee}"

  Rule: Only the assignee or HR completes it
    When someone asks to complete the task
    And they are not the assignee
    And they are not in "HR"
    Then deny
```

*New in 3.8.* The design is [docs/design/work-rules-syntax.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/work-rules-syntax.md).
Before 3.8 these were three add-ons with their own decision tables (Assignment, Notifications, Access Control); those
tables still work, as parts of this one. `assignment`, `notification`, `security` and `rules` in `app-config.json` mean
Policies.

## Where policies are, and what uses them

| Where | What |
| --- | --- |
| `policies/<Name>.rules` in the models folder | One policy (`policies/Approval.rules`) |
| A user task: `owf:policy="Approval"` | Attaches it to that task; several, comma-separated, in order |
| A process: `owf:policy="Case watch"` | Attaches it to every task of the process, its case's events, and who may see its cases |
| `common.rules` in the models folder | Definitions and rules for every task |

A policy never names a task: it says `the task`, and the model says which tasks it applies to, so one policy serves many
tasks in many processes. In the editor, a user task's *User assignment* group and a process's *Policies* group have a
**Policies** entry: attach, detach, reorder, open, or make a new one. A policy opens on its own page
(`/model/rules-policy/<Name>`) with its tests beside it: **Save** says its problems by line, **Test** runs its scenarios.

The **Design** page lists the policies (Dashboard → Design → Policies): for each, what it decides (who, when, told,
escalation, times, case, access), its rules and definitions, its errors and warnings, its tests and their last run
(**Run**), and the models that attach it and where; **View** shows the policy laid out to read, with its problems by
line. **New policy** opens the editor with a starting point. The decision tables of before 3.8 are listed under their
own heading.

The model check reports a policy the models folder does not have (`policy-unknown`) and a policy's problems
(`rules-problem`, with its line).

## A rule

```gherkin
Rule: <a name>
  When <an event>
    or When <a delay> after <an event>
    or When <a time> before due
    or When <a time of the calendar>
  And <a condition>            (as many as needed; all must hold; If reads the same)
  Then <an action>
  And <another action>
```

**Events** (*When*):

| Sentence | |
| --- | --- |
| `the task is created` / `assigned` / `claimed` / `released` / `reassigned` / `completed` / `cancelled` | the task the policy is attached to |
| `the task is completed with "decision" = "approved"` | |
| `the case starts`, `the case ends`, `the case is cancelled`, `the case has an error`, `the case is hung` | a process's policy; hung: a step started and not finished (status `start`) for `HUNG_AFTER_MINUTES` (10) |
| `the task is still not done 2 days after it was created` (or `after it was escalated`), `is still not claimed 8 hours after it was created` | |
| `2 days after the task is assigned` (any task event), `1 hour after the case starts` | |
| `1 day before the task is due`, `the task is due`, `the task is 2 days overdue` | from its due date |
| `the case is still open 5 days after it started`, `it is 2 days before the date in "startDate"` | |
| `it is the last working day of the month at 17:00`, `the first working day of the month`, `every Monday at 9:00`, `every working day at 8:00` | each time, while the task waits |
| `..., until it is reassigned` (or `until the case ends`) | one more event that cancels the time |
| `someone asks to see` / `see the data of` / `claim` / `complete` / `assign` / `restart` `the task` (or `the case`) | a request: answered with allow or deny |

**Conditions** (*And*, *If*): `"days" is more than 10` (`is`, `is not`, `is at least`, `is at most`, `is less than`,
`contains`, `is given`; `"type" is "gas" or "high-voltage"`), `the requester is in "Managers"`, `the task has no
assignee`, `it has been escalated 1 times`, `the assignee is away`, `no one qualifies`, and, for a request, `they are in
"HR"`, `they are the requester`, `they are not a qualified technician`; and any condition a definition names.

**Actions** (*Then*): `assign it to ...`, `offer it to ...`, `escalate it to ...`, `take it back`; `set dueDate to 2
working days` (or `it is due in ...`); `set priority to "high"` (or `it is high`); `follow up in 1 day`; `tell ...
"message"`, `remind ...`; `set "field" to ...`, `record "..."`, `mark it late`; and for a request `allow`, `deny`.
`But after 3 failures <an action>` replaces the others when the count is reached.

**People**: `the requester`, `the assignee`, `the candidates`, `the manager`, `the senior manager`, `<someone>'s
manager`, `"HR"` (a person of that name, else a group), `user "ann"`, `someone <criteria>`, `a <defined term>`.
**Criteria**: `in "Group"`, `who knows ...`, `licensed in "${state}"`, `certified for ...`, `who speaks ...`,
`covering ...`, `available on ...`, `not the requester`; `, if <condition>`; to choose one: `preferring ...`,
`preferring whoever handled it last`, `with the fewest open tasks`, `nearest to the site`.

**Definitions**, at the top: people (`A qualified technician is someone in "Technicians" who knows "${skill}" licensed
in "${state}"`), conditions (`The leave is long when "days" is more than 10`), values and calculations, tables.
**Tables** in a rule (`by the first row that matches`, `for every row that matches`), or a DMN file a rule names (`assign
it as the decision "LeaveApproval" says`).

**Which rule wins** when two decide the same thing (who, the due date, the priority): a policy attached to the task over
the process's over `common.rules`; between two attached to the same, the one listed first; then more conditions; then
the one written first.

## Times: kept, fired, cancelled

A time a rule waits for is kept in `wf_rule_timers`, always for an item (a case's rule: its start item):

| Field | |
| --- | --- |
| `itemId` | the item the rule applied to |
| `timeDue` | when it fires |
| `policyId`, `ruleId` | the policy and the rule |
| `cancelEvent` | the events that cancel it, set when it is made: `task.completed`, `task.cancelled`; `task.claimed` (not claimed); `task.dueChanged` (due); `task.escalated` (after it was escalated); `until ...`; and every timer `case.ended`, `case.cancelled`, `case.deleted` |
| `action` | what it will do, as the rule says it |

The timers are checked every `RULES_POLL_SECONDS` (60). One that fires is deleted and its actions carried out (a change
of the task through the engine, as `system`); one whose rule changed since is dropped. An event deletes the timers whose
`cancelEvent` holds it. The escalations of a task, when, and who had it before are kept with the item (`vars.policy`).

## The Rationale: which rule, and why

Every decision is written to the case's Rationale: the policy and the rule, the conditions with their values, who
qualified and who did not and why (`ana is not licensed in TX`), how one was chosen (`fewest open tasks: tom (0), rosa
(1)`), and what was done. So are timers set, fired, dropped and cancelled (and by what), and a request denied (who asked,
which rule). A decision made with no execution running (a timer, a denial, a hung step) is added to the case's log under
its lock.

## Requests: allow and deny

A rule that answers a request is asked before the action: the API refuses a denial with a 403 (`POLICY_DENIED`, naming
the policy and rule). Deny wins over allow; with no rule that answers, the security tables (`security/`) and the built-in
rules decide. A process's `see` rules also narrow the case list in the database (only what a case stores: its fields, the
requester, the assignee, the candidates, the groups of who asks); where a policy allows some to see its cases, the others
do not.

## Testing a policy on its own

`policies/<Name>.rules.feature` beside the policy: made-up people and a task, a clock that moves, and what the policy
decided. Nothing is sent and no model runs.

```gherkin
Feature: Approval policy
  Background:
    Given the people:
      | name  | groups   | manager |
      | Ann   | Staff    | Bob     |
      | Bob   | Managers | Carol   |
  Scenario: Late approval goes up
    Given a task with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task is created
    Then it is assigned to "Bob"
    When 2 days pass
    Then it is assigned to "Carol"
    And "Bob" is told "Your approval of Ann's leave was passed to Carol"
    And the Rationale says "escalated"
  Scenario Outline: Who may complete it
    Given a task with "requester" = "Ann"
    When the task is created
    And "<who>" asks to complete the task
    Then it is <answer>
    Examples:
      | who  | answer |
      | Dave | denied |
```

Steps: `the people:`, `a task with "f" = v and ...` (or `a case`), `it is Monday 9:00` / `it is Friday 30 January 17:00`
(the clock moves there: what was due fires), `"Tom" is away today`; `the task is created` / `completed [by "x"]` /
`claimed by "x"` / `reassigned to "x"` / `cancelled`, `the case ends` / `is cancelled` / `is hung`, `2 days pass`,
`"Lee" asks to complete the task`; `it is assigned to "x"`, `it is due ...`, `it is high`, `"x" is told "..."`, `"x" is
reminded`, `it was escalated 1 times`, `it is denied` / `allowed`, `"Ann" can see the case` (also checked against the
case list's query), `the Rationale says "..."`, `3 timers are waiting`, `rule "..." decided it`, `nothing else
happened`. `testRules({ rules, feature })` and `testRulesFolder(folder)` (bpmn-web) run them; the result lists what no
scenario reached.

The application's directory is its services: `people()` (a list of `{ name, groups, manager, deputy, knows,
licensedIn, certifiedFor, speaks, covers, ... }`), and `managerOf(name)`, `deputyOf(name)`. OWF counts open tasks itself.

*Not yet:* the business calendar (working hours, holidays: working days are Monday to Friday), the events of services,
messages and people at run time, `tell ... every <duration>`, and the actions marked *not carried out yet* (send back,
try again, hold, start, call).

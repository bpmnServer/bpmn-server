# Work rules: one policy for what happens

**Status:** first build (2026-12-01, branch `scheduling-performance`), **tests written, not run**: the language, definitions,
tables, named decisions, the people finder, the runner on task and case events and times, the standalone tests
(`packages/bpmn-server/src/addons/rules/`, user doc [add-ons/policies.md](../docs/add-ons/policies.md)). Not yet at run time: services',
messages' and people's events, schedules, and the actions the user doc marks *not carried out yet*. The business calendar is future. It replaces the separate scheduling and monitoring
policies of [scheduling-performance.md](scheduling-performance.md) §2 and §3, and the classification of work by
[functional-groups.md](functional-groups.md) (its concept map, work-concepts.md, removed 2026-12-08). Access Control stays its own ([security-policies.md](security-policies.md)).

## 1. The idea

A business person says what should happen to work in sentences: *when the task Approve is created, assign it to the requester's
manager; if it is still not done 2 days later, escalate it to the senior manager and tell the manager.* One sentence assigns,
schedules, watches the time, escalates and notifies. Splitting it into an assignment table, a monitoring table and a notification
table makes them learn our categories, and describes one situation in three files.

So: **one set of rules per process, with no policy types**, written in plain English in a fixed shape. Each rule says **when** (an
event or a time), **if** (conditions), and **what to do** (one or more actions).

**The rules are one; the machinery is not.** What a rule asks for is done by separate pieces (§5), each replaceable: something that
hears events and watches the clock, something that finds people, something that delivers messages, the engine's own operations.
The rules are the sentences; the pieces are the verbs.

**Access Control is not a rule here.** It is asked on every view and action (*may Erin see the medical reason?*), refuses by default,
and must be readable in one place: it stays the security policy. A constraint on choosing people (*never someone with a conflict of
interest*) is a rule here; who may see or do something is Access Control.

## 2. The language

A rules file reads like a Gherkin feature. Its keywords are Gherkin's; its sentences are a fixed vocabulary (§3), so that a rule is
read the same way by a person and by the server.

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

  Rule: Long leave skips the manager
    When the task "Approve" is created
    And "days" is more than 10
    Then offer it to "HR"
    And it is urgent
    And it is due in 1 working day
```

* **`Rule:`** a name a person understands (it is what the Rationale and the tests quote).
* **`When`** one event or time (§3.1). Exactly one per rule.
* **`And`** after `When`, before `Then`: conditions (§3.2), all of which must hold. `If` may be written for `And` when it reads better.
* **`Then`** and the `And`s after it: actions (§3.3), done in order.
* **`But`**: an action with its own condition (*But after 3 failures tell HR*).
* **Text in quotes** is a name (a task, a group, a field) or a message; `${...}` in a message is filled from the case (as templates
  are today).
* **Comments** with `#`, as in Gherkin.

### Definitions: terms defined once, used by name

A rules file may start with **definitions**: the business's own terms, each defined once and used by name in the rules after it. A
long set of criteria is then written once, and a change of meaning is made in one place.

```gherkin
Rules: Field Service

  Definitions:
    A qualified technician is someone in "Technicians"
      covering "${postalCode}"
      certified for "${equipmentModel}"
      with a valid safety license on the visit date, if the equipment is gas or high-voltage

    The equipment is gas or high-voltage when "equipmentType" is "gas" or "high-voltage"

    A customer is premium when "contract" is "premium"

    The visit date is the date in "requestedDate", or the next working day if none was given

    The promised time is
      4 hours after the request, if the customer is premium,
      otherwise the next working day at 17:00

    The travel charge is "distanceKm" × 0.80, at least 25

  Rule: A repair goes to the nearest qualified technician
    When the task "Visit" is created
    Then assign it to a qualified technician who can come before the promised time, nearest to the site
    And it is due by the promised time

  Rule: Premium with no one in time
    When the task "Visit" is created
    And the customer is premium
    And no qualified technician can come before the promised time
    Then assign it to a qualified technician from the next region
    And tell "Dispatch" "No technician in time for ${customer}; sent one from the next region"
```

| Kind | Written as | Used as |
|---|---|---|
| **People** | *A qualified technician is someone ...* (the criteria of §3.4) | *assign it to a qualified technician* |
| **A condition** | *A customer is premium when ...* | *And the customer is premium* |
| **A value, a calculation** | *The promised time is ...*; *the travel charge is ...* | *due by the promised time*; *set "charge" to the travel charge* |
| **A determination by table** | *The risk level is, by the first row that matches:* and a table | *And the risk level is "high"* |

* **Definitions build on definitions** (*a qualified technician* uses *the visit date*); a definition that refers to itself, directly
  or in a loop, is an error.
* **Worked out when used**, from the case as it is then. The Rationale says what each came to (*the promised time = 14:00: the
  customer is premium*).
* **Shared terms** (*a senior manager*, *working hours*) are defined in `common.rules` and used by every process; a process's own
  definition of the same term wins, with a warning, never silently.
* **Checked:** a term used and not defined is an error; a definition no rule uses is a warning.
* `Definitions:` is an addition to Gherkin (Gherkin's `Background` is steps run before each scenario, which is something else).

### Two ways to write a policy: rules or a decision table

A policy is the rules for what happens; **it may be written as these sentences or as a DMN decision table**, whichever reads better:

* **A table** for a decision with many combinations (who approves, by amount × department × region; which due date, by priority ×
  customer type): twenty rows read better than twenty sentences.
* **Sentences** for what happens over time: events, *still not done 2 days later*, several actions in a row, exceptions.

They combine both ways:

1. **A rule asks a table for its decision:**

   ```gherkin
   Rule: Approval
     When the task "Approve" is created
     Then assign it as the decision "LeaveApproval" says
     And it is due as the decision "ApprovalTimes" says
   ```

   The table says who (or when); the rule says when to ask and what else to do. One table can serve several rules.
2. **A whole policy can be a table**, as the assignment and notification policies are (released in 3.7.5): its input columns are the
   *When* and the conditions, its outputs the *Then* (`assignee`, `candidateGroups`, `dueDate`, `notify`, `template`). The rule runner
   reads such a table as rules, so combining (§4), the Rationale and the tests are the same for both.

The decision tables are not a legacy format; they are one of the two.

### A table inside a rule

A table can also be written **in the rule itself**, as a Gherkin data table under the step, with no separate file:

```gherkin
Rule: Who approves, and by when
  When the task "Approve" is created
  Then assign it by the first row that matches:
    | days  | department | assign to               | due in          | priority |
    | > 10  | -          | "HR"                    | 1 working day   | high     |
    | -     | "Sales"    | "Sales Managers"        | 2 working days  | normal   |
    | -     | -          | the requester's manager | 2 working days  | normal   |

Rule: Who is told when it is approved
  When the task "Approve" is completed
  Then tell, for every row that matches:
    | decision   | days | tell            | message                                |
    | "approved" | -    | the requester   | Your leave from ${from} is approved    |
    | "approved" | > 5  | "Team Calendar" | ${requester} is away from ${from}      |
    | "rejected" | -    | the requester   | Your leave was not approved: ${reason} |
```

* **A column that names something of the case** (`days`, `department`, `decision`) is a condition; its cells are tests as in a DMN
  table (`> 10`, `"Sales"`, `between 5 and 10`, `-` for any).
* **A column that names an action** (`assign to`, `offer to`, `due in`, `priority`, `tell`, `message`) is what is done; its cells
  are written as the action's words are (§3.3, §3.4).
* **`by the first row that matches`**: one answer (DMN's FIRST). **`for every row that matches`**: each matching row applies (DMN's
  COLLECT).
* It is read exactly as a DMN table is: the same checks, the same tests, and the Rationale names the row (*row 2 of the table in rule
  "Who approves, and by when"*).

So a decision is written in one of three ways: sentences, a table in the rule, or a DMN file the rule names. A table that grows, or
that several rules or processes share, moves to its own DMN file.

### Where the rules are

* `<Model name>.rules` beside the model (as `<Model name>.feature` is): the rules of that process.
* `common.rules` in the models folder: rules for every process (*if a system call fails...*). A process's own rules come first (§4).

The model editor shows a process's rules beside its tests, and checks them as it does the model (§7).

## 3. The vocabulary

The sentences below are the language. Each is matched like a Gherkin step: a pattern with places for names, numbers, durations and
people. A sentence that matches no pattern is an error, named in the model's problems, never silently ignored. Add-ons may register
more sentences (§5), as the application's own verbs.

### 3.1 When: events and times

**A case**

```
When a case starts
When the case completes
When the case is cancelled
When the case fails
When the case is stuck                                   (waits on no person, timer or message)
When "<field>" changes
```

**A task** (`the task "<name>"`, or `a task`, or `a user task` for any)

```
When the task "<name>" is created
When the task "<name>" is assigned | claimed | released | reassigned | escalated
When the task "<name>" is completed
When the task "<name>" is completed with "<field>" = <value>
When the task "<name>" is sent back
When the task "<name>" is cancelled
When the task "<name>" fails
```

**Time**, which is where *still not done* lives: a time rule fires only if what it waits for has not happened by then.

```
When the task "<name>" is still not done <duration> after it was created
When the task "<name>" is still not claimed <duration> after it was created
When the task "<name>" is due in <duration>
When the task "<name>" is due
When the task "<name>" is <duration> overdue
When the case is still open <duration> after it started
When it is <duration> before | after the date in "<field>"
When it is <schedule>                                    (every Monday at 9:00; the 1st of each month)
```

**People and the outside**

```
When the assignee asks to escalate
When the assignee is away
When <person> leaves the organisation
When a message "<name>" arrives
When the service "<name>" fails
When the service "<name>" answers "<code>"
When a message to <person> cannot be delivered
```

### 3.2 And / If: conditions

```
And "<field>" is | is not | is more than | is less than | contains <value>
And the requester is in "<group>"
And the requester is a manager
And the task has no assignee
And it has been escalated <n> times
And it has failed <n> times
And it is outside working hours
And no one qualifies
```

### 3.3 Then: actions

**Who does it**

```
Then assign it to <person>
Then offer it to <people>
Then give it to <person>                                  (reassign)
Then escalate it to <person>                               (reassign, and count an escalation)
Then take it back                                         (unassign: back to its candidates)
Then also needs <people> after <task or person>           (one more approval)
```

**When**

```
Then it is due in <duration>
Then it is urgent | it is high | normal | low priority
Then follow up in <duration>
Then hold it until <time>                                 (defer: not in anyone's work list before then)
Then stop the clock                                       (until it comes back; time rules wait)
Then move the due dates with "<field>"
```

**Telling**

```
Then tell <people> "<message or template>"
Then tell <people> "<message or template>" by "<channel>"
Then remind <people>
Then tell <people> every <duration> until it is done
```

**The work**

```
Then send it back to <person> "<reason>"
Then try again in <duration>
Then cancel the task | cancel the case
Then undo what was done                                   (the case's compensations, in reverse order)
Then mark it late
Then start "<process>" with "<field>" = <value>
Then send the message "<name>"
Then call "<service>"
Then set "<field>" to <value>
Then record "<text>"                                      (in the case's history)
```

### 3.4 People

Anywhere an action or a condition names people:

```
the requester · the assignee · the candidates · the manager · whoever completed "<task>" · whoever handled it last
the requester's manager · the assignee's manager · the senior manager · <person>'s deputy
"<group>" · user "<name>"
someone <criteria>                                        (§6: found from the directory)
the process owner · the administrator
```

**`someone <criteria>`** is how the complicated choices are said:

```
Then assign it to someone in "Adjusters"
     licensed in "${lossState}"
     who knows "${lossType}"
     with the fewest open tasks
```

Criteria: `in "<group>"`, `licensed in <place>`, `admitted to <court>`, `certified for "<what>"`, `who knows "<skill>"`,
`who speaks "<language>"`, `covering "<area>"`, `available on <date>`, `senior`, `not <person>`, `with no conflict with
"<party>"`; and to choose one among them: `with the fewest open tasks`, `nearest to "<place>"`, `who can start today`,
`preferring <criteria>`, `preferring whoever handled it last`.

### 3.5 Durations and times

`4 hours`, `2 days`, `2 working days`, `30 minutes`; `the next working day at 9:00`; `the date in "<field>"`. **Working days** are Monday to Friday: a
weekend day is skipped, nothing else. The **business calendar** (working hours, holidays, per region or person) is **future** (2026-12-01):
not in the first build.

## 4. How rules combine

* **Every rule whose `When` happens and whose conditions hold, applies.** Notifications add up: two rules that tell, both tell.
* **One decision, one winner.** Where two rules decide the same thing (who the task goes to; its due date; its priority), the **more
  specific** rule wins: one that names the task over one that does not; more conditions over fewer; a process's rules over
  `common.rules`. Equal: the one written first. The Rationale names both, and which won.
* **Actions in order.** A rule's actions are done in the order written; one that fails is recorded, the rest still run, the case
  goes on (as a notification failing never stops a case today).
* **Time rules are checked when their time comes**: *still not done 2 days after* looks at the task then. A task that ended, a clock
  that is stopped, a case that was cancelled: the rule does not fire. A stopped clock adds the time it was stopped.
* **An escalation counts.** `escalate` raises the task's count, so a rule can say *if it has been escalated twice*, and a ladder is
  written as rules: *still not done 2 days after → the senior manager; still not done 1 day after it was escalated → HR*.
* **No loops.** A rule's actions raise events (an escalation, an assignment); rules answer them, but a rule never fires twice for the
  same event of the same task, and a chain stops after 10 steps with a problem recorded.

## 5. The pieces underneath

| Piece | Does | Today |
|---|---|---|
| **Rule runner** | reads the rules; hears the engine's events; keeps the times rules wait for (`wf_rule_timers`), fires them, checks *still*; resolves conflicts; records the Rationale | new (what the monitoring design's pass was) |
| **People finder** | turns `someone <criteria>` and `the requester's manager` into people, from the directory (§6) | the assignment add-on's actors and `appServices.managerOf`, extended |
| **Messenger** | `tell`, `remind`: the message filled in, kept, delivered by the application (`appDelegate.notify`) | the notification add-on's delivery and `wf_notifications` |
| **Engine operations** | assign, offer, reassign, due date, priority, cancel, start, message, set data | the engine's API |
| **Business calendar** | working hours, holidays | **future**; working days are Monday to Friday until then |

Each is an add-on or the engine, separately replaceable. The rule runner calls the others through their public interfaces, and
**registers the vocabulary**: each piece contributes the sentences it carries out (the messenger, `tell` and `remind`; the people
finder, the criteria). An application can register its own sentences with its own code behind them (*Then open a ticket in
ServiceNow*), which is how `appDelegate` stays the escape hatch.

The engine knows none of this: it raises its events and answers its operations, as now.

## 6. The directory: what the rules need to know about people

The people finder reads facts the organisation holds, not the process:

| Fact | Example | Usually from |
|---|---|---|
| groups and roles | *Adjusters*, *People Manager* | the application (today) |
| manager, deputy | Bob's manager is Carol; Bob's deputy is Dana | the application (`managerOf` today) |
| licenses, by place, with expiry | licensed in Texas until 2027-03-31 | the application or an HR system |
| admissions, certifications | admitted to the New York bar; injury certificate | the same |
| skills, languages | knows *property*; speaks Spanish | the same |
| coverage areas | postal codes 75001 to 75099 | the same |
| absences, working hours | away 1 to 12 May | a calendar |
| conflicts | has acted for *Acme Corp* | a conflicts register |
| workload | open tasks | OWF (counted) |

OWF does not own these. The application answers a question (*who in Adjusters is licensed in Texas, knows property, and is free?*)
through a directory interface, the same way it answers `managerOf` today; OWF counts open tasks itself. An application that has none
of this still has groups and managers, and the simple rules work.

## 7. Checks, tests and the Rationale

* **Checks** (as the model is saved): a sentence that matches nothing; a task or field name the model does not have; a group or
  service no one knows; two rules that conflict with no way to choose; a time rule on a task that can never wait.
* **Tests:** rules are tested **on their own**, with no model and no case (§7.1), then with the model through the existing Gherkin
  scenarios.
* **The Rationale** says, for every decision, the rule and why: *assigned to Carol: rule "Late approval goes up", still not done 2
  days after it was created; it beat rule "...".*

### 7.1 Testing rules on their own

A rules test makes up a case and people, sets the clock, raises events, and checks what the rules **decided**. No model runs and
nothing is done: assigning, telling, retrying, calling a service are recorded for the test to check, not performed. `<Model
name>.rules.feature` beside the rules.

```gherkin
Feature: Field Service rules

  Background:
    Given the resources:
      | name | groups      | covers      | certified for | safety license until | location     |
      | Tom  | Technicians | 75001-75099 | X200, X300    | 2027-06-30           | 32.78,-96.80 |
      | Ana  | Technicians | 75001-75099 | X200          |                      | 32.90,-96.70 |
      | Raj  | Technicians | 76001-76099 | X200, X300    | 2026-12-31           | 32.75,-97.33 |
    And the working hours are Monday to Friday, 8:00 to 17:00

  Scenario: A premium gas repair goes to the nearest technician with a safety license
    Given a case:
      | postalCode | equipmentModel | equipmentType | contract | site         |
      | 75010      | X200           | gas           | premium  | 32.80,-96.79 |
    And it is Monday 10:00
    When the task "Visit" is created
    Then it is assigned to "Tom"
    And it is due Monday 14:00
    And the promised time is Monday 14:00
    And a qualified technician is "Tom"
    And rule "A repair goes to the nearest qualified technician" decided it

  Scenario: Premium with no one in the region goes to the next one
    Given a case:
      | postalCode | equipmentModel | equipmentType | contract |
      | 75010      | X300           | gas           | premium  |
    And "Tom" is away today
    And it is Monday 10:00
    When the task "Visit" is created
    Then it is assigned to "Raj"
    And "Dispatch" is told "No technician in time for ${customer}; sent one from the next region"
```

**Many cases from a table of test data** (Gherkin's Scenario Outline):

```gherkin
  Scenario Outline: Who approves a leave
    Given a case:
      | requester   | days   | department   |
      | <requester> | <days> | <department> |
    When the task "Approve" is created
    Then it is offered to <who>
    And it is due in <due>

    Examples:
      | requester | days | department | who              | due            |
      | Ann       | 3    | Support    | "Bob"            | 2 working days |
      | Ann       | 12   | Support    | "HR"             | 1 working day  |
      | Carl      | 5    | Sales      | "Sales Managers" | 2 working days |
      | Bob       | 2    | Support    | "Carol"          | 2 working days |
```

**Time moves on**, so *still not done* rules are tested in minutes:

```gherkin
  Scenario: Late approval goes up, then to HR
    Given a case with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task "Approve" is created
    Then it is assigned to "Bob"
    When 1 day passes
    Then "Bob" is reminded
    When 1 more day passes
    Then it is assigned to "Carol"
    And "Bob" is told "Your approval of Ann's leave was passed on"
    When 1 more day passes
    Then it is offered to "HR"

  Scenario: Approved in time, nothing more happens
    Given a case with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task "Approve" is created
    And 1 day passes
    And the task "Approve" is completed with "decision" = "approved"
    And 5 days pass
    Then nothing else happened

  Scenario: The HR system refuses three times
    Given a case with "requester" = "Ann"
    When the service "hr/recordLeave" fails
    Then it is tried again in 1 hour
    When the service "hr/recordLeave" fails 2 more times
    Then "HR Administration" is told "Leave for Ann could not be recorded"
```

* **Test data:** people (with their groups, manager, licenses, skills, areas, absences), the calendar, and case data, as tables in
  the feature or in shared files (`test/people.csv`) that several features use. The test's people stand in for the directory (§6).
* **What can be checked:** who it is assigned or offered to; the due date, priority, follow-up; who was told what; what was
  retried, sent back, cancelled, set; what a definition came to; which rule, and which row of a table, decided; that nothing else
  happened.
* **Coverage:** after a run, the rules, table rows and definitions no scenario reached: the tests still to write.
* **Where:** the command line and CI; the model editor, beside the rules (as the Test tab is).
* **Then with the model:** the same scenarios, run with the model by the existing Gherkin runner, prove the rules and the process fit.

## 8. What carries on

* **Existing policies keep working.** Assignment and notification decision tables (the HR demo's `LeaveApproval`, `LeaveNotices`),
  the model's own attributes (`assignee`, `candidateGroups`, `dueDate`), and timers drawn in the model: unchanged. A model may have
  rules and policies both; for the same decision, rules are more specific than a policy, and a policy than the model's attribute.
* **Access Control** (the security policy) is unchanged and separate. Every action a rule takes is still an operation Access Control
  allows or refuses, as the system acting.
* **Performance** reads what happened (§ of scheduling-performance.md), including the escalations and late marks rules make.

## 9. Order of work

| Step | What | Proved by |
|---|---|---|
| 1 | The language: parser, definitions, inline tables, the vocabulary registry, the checks; **the standalone test runner** (§7.1) with recorded actions | the leave rules tested on their own: created → the manager; completed → the requester is told |
| 1b | Rules on the engine's task and case events, carried out by the engine operations and `tell` | the same scenarios with the model |
| 2 | Time: `wf_rule_timers`, *still not done*, due dates, stop the clock, escalation counts | with time moved on: the escalation ladder; a completed task gets nothing |
| 3 | Conflicts, specificity, the Rationale, loop guard | two matching rules, the right one wins, and the Rationale says why |
| 4 | The people finder with `someone <criteria>` and the directory interface | the insurance examples with a test directory: licensed in the state, the skill, the fewest open |
| 5 | Exceptions: service failures, try again, send back, undo, stuck cases | the HR system refuses: retried, then HR told |
| 6 | The business calendar: **future**, not in this build | working hours and holidays counted |
| 7 | The editor: the rules beside the model, problems, a test that moves time | |

## 10. Examples

The catalogue the language was drawn from: leave, expenses, purchase orders, onboarding, complaints, invoices, insurance claims,
legal matters, tax returns, field service, referrals, translation, and their exceptions. Written in the language:

```gherkin
Rules: Leave Application

  Rule: Approval goes to the manager
    When the task "Approve" is created
    Then assign it to the requester's manager
    And it is due in 2 working days

  Rule: A manager's own leave goes to their manager
    When the task "Approve" is created
    And the requester is a manager
    Then assign it to the requester's manager
    # more specific than the rule above only by its condition: it wins

  Rule: Long leave skips the manager
    When the task "Approve" is created
    And "days" is more than 10
    Then offer it to "HR"
    And it is urgent
    And it is due in 1 working day

  Rule: The manager is away
    When the task "Approve" is assigned
    And the assignee is away
    Then give it to the assignee's deputy

  Rule: Remind before it is due
    When the task "Approve" is due in 1 day
    Then remind the assignee

  Rule: Late approval goes up
    When the task "Approve" is still not done 2 days after it was created
    Then escalate it to the senior manager
    And tell the manager "Your approval of ${requester}'s leave was passed on"

  Rule: Still late, HR takes it
    When the task "Approve" is still not done 1 day after it was escalated
    And it has been escalated 1 times
    Then escalate it to "HR"
    And tell the requester "Your request is delayed; HR is looking at it"

  Rule: Approved
    When the task "Approve" is completed with "decision" = "approved"
    Then tell the requester "Your leave from ${from} is approved"

  Rule: The HR system refuses the record
    When the service "hr/recordLeave" fails
    Then try again in 1 hour
    But after 3 failures tell "HR Administration" "Leave for ${requester} could not be recorded"

  Rule: No leave left
    When the service "hr/recordLeave" answers "INSUFFICIENT_BALANCE"
    Then send it back to the manager "The balance is too low: approve as unpaid or reject"

  Rule: Undecided after a week
    When the case is still open 5 working days after it started
    Then tell "HR" "Leave request for ${requester} undecided after 5 days"
```

```gherkin
Rules: Insurance Claim

  Rule: A claim goes to a licensed adjuster who knows the loss
    When the task "Adjust" is created
    Then assign it to someone in "Adjusters"
         licensed in "${lossState}"
         preferring who knows "${lossType}"
         with no conflict with "${policyholder}"
         with the fewest open tasks

  Rule: Large claims need a senior adjuster
    When the task "Adjust" is created
    And "amount" is more than 250000
    Then assign it to someone in "Adjusters" licensed in "${lossState}" senior with the fewest open tasks

  Rule: Nobody licensed there
    When the task "Adjust" is created
    And no one qualifies
    Then assign it to "Independent Adjusters ${lossState}"
    And tell "Claims Manager" "No adjuster licensed in ${lossState} for claim ${claimNumber}"

  Rule: The license expires while the claim is open
    When it is 0 days before the date in "adjusterLicenseExpiry"
    Then give it to someone in "Adjusters" licensed in "${lossState}" with the fewest open tasks
    And tell the assignee "Claim ${claimNumber} was reassigned: your ${lossState} license expires"
```

```gherkin
Rules: common

  Rule: A system that is down is tried again
    When a service fails
    Then try again in 5 minutes
    But after 3 failures tell the process owner "${service} failed for ${caseName}: ${error}"

  Rule: A stuck case is reported
    When the case is stuck
    Then tell the administrator "${caseName} waits on nothing at ${elementName}"

  Rule: Someone who left
    When the assignee leaves the organisation
    Then give it to the assignee's manager

  Rule: A message that cannot be delivered
    When a message to the assignee cannot be delivered
    Then tell the assignee's manager "${assignee} could not be reached about ${taskName}"
```

## 11. Open

1. The directory interface: the questions OWF asks the application, and their shape.
2. The business calendar is **future**: one per application first; per region or per person (time zones, local holidays) later.
3. Whether the vocabulary is English only, or the sentences can be given in other languages (Gherkin has them).

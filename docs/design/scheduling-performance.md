# Scheduling, performance and monitoring

**Status:** design, not built (2026-11-30, branch `scheduling-performance`). Three add-ons beside Assignment and Notification:
**Scheduling** says when a task is due and what happens when it is not done in time; **Performance** says how long the work takes;
**Monitoring** is the live view of what is late or stuck now. Each is off until `app-config.json` names it, and each depends on
the engine only ([add-ons.md](add-ons.md)).

| Add-on | Question it answers | Its data |
|---|---|---|
| Assignment (built) | who works on a task | the item's `assignee`, `candidateUsers`, `candidateGroups` |
| Notification (built) | who is told what | `wf_notifications` |
| **Scheduling** | when it is due; what happens if it is late | the item's `dueDate`, `followUpDate`, `priority`; `wf_schedule` |
| **Performance** | how long cases and tasks take, where the time goes | read from the instances; nothing of its own |
| **Monitoring** | what is late or stuck now | read from the instances, `wf_schedule`, the outbox |

## 1. What there is today

* A user task has `dueDate`, `followUpDate` and `priority`, kept with the item (the storage and API contract). The model can set them
  with an attribute (`owf:dueDate="${...}"`, `elements/Tasks.ts`, `UserTask.start`). Nothing else sets them, and nothing acts on them.
* An item keeps `startedAt` and `endedAt`; an instance the same. The engine raises `assign` (details `before`, `assignment`,
  `changed`, `by`, `why`) when a task's people are set and when a person changes them (a claim, a reassignment), **but the time is
  not kept**: so how long a task waited for someone cannot be told from how long it was worked on.
* A reminder can be drawn in the model (a timer boundary event, non-interrupting), as the HR demo's *The managers are reminded while
  Approve waits*. That stays: scheduling is for what a business wants to change without changing the model.
* The notification policy plans `overdue` (and `started`) events, not built ([notification-policies.md](notification-policies.md)).

## 2. Scheduling

### The policy

A process's or a user task's scheduling policy, as assignment and notification have theirs:

```xml
<bpmn:process id="Leave" owf:schedulingPolicy="LeaveTimes">
  <bpmn:userTask id="Approve" owf:schedulingPolicy="ApprovalTimes" />
```

`scheduling/<name>.dmn.xml`, hit policy **FIRST** (one answer per task), reading the names every policy reads (`task`, `item`,
`data`, `actors`; [expressions.md](expressions.md)). It is asked **as a user task starts**, after its assignment.

| task | data.days | due | followUp | priority | remind | escalate | escalateTo |
|---|---|---|---|---|---|---|---|
| `"Approve"` | `> 10` | `"P1D"` | | `"high"` | `"PT4H"` | `"P1D"` | `"HR"` |
| `"Approve"` | - | `"P2D"` | `"P1D"` | `"normal"` | `"P1D"` | `"P2D"` | `actors.manager` |
| `"Record*"` | - | `"PT8H"` | | | | | |

* **`due`, `followUp`:** an ISO 8601 duration from the task's start (`"P2D"`, `"PT4H"`), or a date (FEEL `date and time(...)`, or a
  model expression `$(...)`). Sets `dueDate`, `followUpDate`.
* **`priority`:** as given (a word or a number; what it means is the application's).
* **`remind`:** a duration **before** the due date: the people on the task are reminded then (a notification `reminder` event).
* **`escalate`:** a duration **after** the due date: the task is escalated then. **`escalateTo`:** the users or groups it is offered
  to then (the assignment is changed through `engine.assign`, by `system`, with `why: "escalated"`); empty, it is only notified.
* At the due date itself a notification **`overdue`** event is raised (the event notification-policies.md planned).
* **The model's own attribute wins:** a task whose model sets `owf:dueDate` keeps it; the policy fills what the model left empty.
* A reassignment does not move the dates (a claim is not a new start).

### Days: calendar first

Durations are **calendar time** in the first slice. A business calendar (working hours, weekends, holidays: a `calendar` setting
and a file of holidays) is the second slice: `"P2D"` then counts two working days. *Proposed; to confirm.*

### Acting on time

The add-on keeps what is due to happen in its own collection, **`wf_schedule`**: `{ itemId, instanceId, action: reminder | overdue
| escalate, at, status: pending | done | skipped, doneAt }`, written when the task starts (and removed, `skipped`, when it ends). A
pass every minute (setting `SCHEDULE_POLL_SECONDS`, the same claim as the messaging dispatcher's so two servers do not both act):

1. finds the entries whose `at` has passed and whose task still waits;
2. loads the case (`engine.get`) and dispatches the event on the server's bus (`reminder`, `overdue`) with that task: the
   Notification add-on, when it is on, answers it with its policy (it subscribes; scheduling does not call it);
3. for `escalate`, changes the assignment (`engine.assign`, by `system`), which raises `assign` as any reassignment does;
4. marks the entry `done`.

Without the Notification add-on, a reminder or an overdue is recorded in `wf_schedule` and nothing is sent. A server that was down
acts on what it missed when it starts, once.

### Checks

`verifyModel`: `scheduling-policy-not-found` (error), `scheduling-policy-invalid` (error), `scheduling-policy-output` (warning: an
output that is not one of the above), `scheduling-duration-invalid` (error: a cell that is neither a duration nor a date).

## 3. Performance

### The one engine change: when a task was assigned and claimed

Two fields on the item, set by the engine as it raises `assign` (plain facts about the task, as `startedAt` is; kept whether or not
an add-on is on, so a task done before Performance was turned on still counts):

* **`assignedAt`**: when it last got an assignee (by a policy, a claim or a reassignment);
* **`firstAssignedAt`**: when it first did.

From these: **waiting** = `startedAt` → `firstAssignedAt` (in the queue, nobody on it), **working** = `firstAssignedAt` →
`endedAt`, **total** = `startedAt` → `endedAt`. A task assigned as it starts has no waiting. Optional fields: older items have
none, and count in the totals only. *Backwards compatible: new optional fields, no change to existing ones.*

### What it shows: Dashboard ▸ Performance

Filters: a time range (default the last 30 days, by when the task or case **ended**), a model; test runs left out.

* **Per model:** cases started, finished, running; how long a case takes: the **median** and the **90th percentile** (not the
  average, which hides the slow ones); a weekly trend.
* **Per task step** (model + element): how many done; total, waiting and working time (median, 90th percentile); open now and the
  age of the oldest; **on time / late** where a due date was set. This is where the bottleneck shows.
* **Per person and per group:** done, open, median time. **Off by default** (setting `PERFORMANCE_BY_PERSON`): measuring people is
  a decision for the organisation, not a default of ours.

Who sees it: administrators, and the groups of a setting `PERFORMANCE_GROUPS`.

### How it is computed

On request, from MongoDB, with an aggregation over the instances' items (`$unwind` items, `$match` by end time and model, `$group` by
model and element). Percentiles with `$percentile` (MongoDB 7.0 and later); on an older server, in the server over at most a capped
number of rows. Nothing is stored of its own: no second copy to keep right. An index on `items.endedAt` (and `endedAt`) is created by
the add-on. If a large deployment makes this slow, a nightly summary collection is the next step; not before it is needed.

### API v3

`GET /api/v3/performance/processes?from=&to=` and `GET /api/v3/performance/tasks?process=&from=&to=` (and `/people` when it is on),
the same figures as the page, for the application's own screens. Same access as the page.

## 4. Monitoring

What needs someone's attention **now**, on a page **Dashboard ▸ Monitor**, newest problem first, each a link to the case:

* tasks **overdue** (past their due date), and those **escalated**;
* tasks **waiting with nobody on them** longer than a setting (`MONITOR_UNASSIGNED_HOURS`, default 24);
* cases **stuck**: an item failed (the Retry list), or running with nothing waiting on a person, a timer or a message;
* with messaging on: messages **dead** or failing (from the outbox).

Counts at the top, the same as `GET /api/v3/monitor` (for an application's own alerting). Monitoring stores nothing; it reads.

*To confirm:* whether Monitoring is its own add-on or the "Now" tab of Performance. Proposed: its own add-on, since an operations team
wants it without the analytics, and the analytics without it is a valid choice too.

## 5. Boundaries

* **The engine** gains `assignedAt` and `firstAssignedAt` on the item (§3) and nothing else. It calls no add-on.
* **Scheduling** knows the engine only: it sets the item's dates as the task starts, keeps `wf_schedule`, dispatches `reminder` and
  `overdue` on the bus, and reassigns through `engine.assign`. It does not call Notification or Assignment.
* **Notification** gains two events, `reminder` and `overdue`, which it answers with its policy like the others; it does not know
  Scheduling exists.
* **Performance** and **Monitoring** only read.
* **The application** can do all of this itself instead (the item's fields are in the API; `appDelegate` stays the escape hatch).

## 6. Order of work

| Step | What | Proved by |
|---|---|---|
| 1 | `assignedAt`, `firstAssignedAt` on the item (engine) | a policy assignment, a claim and a reassignment each set them; older items still load |
| 2 | Scheduling: the policy, dates and priority as the task starts, the model's attribute winning, the checks | a task starts with the policy's due date; a model's own date is kept |
| 3 | Scheduling: `wf_schedule` and its pass; `reminder`, `overdue`, `escalate`; Notification's two events | with time moved on, a reminder and an overdue are notified once, an escalation reassigns, a finished task gets nothing |
| 4 | Performance: the aggregation, the page, API v3, the settings | figures over a known set of finished cases match what was counted by hand |
| 5 | Monitoring: the page and `GET /monitor` | an overdue, an unassigned and a failed task each appear, and leave when dealt with |
| 6 | Business calendar | `"P2D"` started on a Friday is due on Tuesday |

Each step: tests, docs, `features.yaml`, changelogs, as AGENTS.md says.

## 7. To confirm

1. Reminders and escalation in Scheduling (as here), rather than in Monitoring.
2. Calendar time first, a business calendar second.
3. Monitoring its own add-on, not a tab of Performance.
4. Per-person figures off by default.

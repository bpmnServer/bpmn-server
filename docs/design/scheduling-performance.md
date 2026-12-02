# Scheduling, monitoring and performance

**Status:** design, not built (2026-11-30, branch `scheduling-performance`; revised 2026-12-01). **§2 and §3 (scheduling in the
assignment policy; monitoring policies) are replaced by [work-rules.md](work-rules.md)**: one set of rules for what happens, no policy
types. §4 (Performance) stands.

* **Scheduling is part of Assignment:** the assignment policy says who works on a task **and by when** (due date, follow-up,
  priority).
* **Monitoring** is an add-on with its own policies: **when** to remind, when a task is overdue, when to escalate. An escalation
  **changes the assignment** by asking the assignment policy again, at the next escalation level.
* **Notification** stays the messages: Monitoring's events are told by the notification policy, as the others are.
* **Performance** is an add-on and a dashboard: how long cases and tasks take, waiting and working.

Each add-on is off until `app-config.json` names it, and depends on the engine only ([add-ons.md](add-ons.md)).

| Policy | Says | Asked |
|---|---|---|
| Assignment | who works on a task, **and by when** | as a task starts; again at each escalation |
| Notification | who is told, with what message | on each event: assigned, completed, ended, **reminder, overdue, escalated** |
| **Monitoring** | when to remind, when it is overdue, when to escalate | as a waiting task's times pass |
| Security | who may see and do what | on each access |

## 1. What there is today

* A user task has `dueDate`, `followUpDate` and `priority`, kept with the item (the storage and API contract). The model can set
  them with an attribute (`elements/Tasks.ts`, `UserTask.start`). Nothing else sets them, and nothing acts on them.
* The assignment policy (DMN, hit policy FIRST, [assignment.md](assignment.md)) is asked as a user task starts; its outputs are
  `assignee`, `candidateUsers`, `candidateGroups`; a field a rule leaves empty keeps what the model said.
* An item keeps `startedAt` and `endedAt`. The engine raises `assign` when a task's people are set or changed, **but the time is not
  kept**: how long a task waited for someone cannot be told from how long it was worked on.
* A reminder can be drawn in the model (a non-interrupting timer boundary event), as the HR demo's *The managers are reminded while
  Approve waits*. That stays: Monitoring is for what a business wants to change without changing the model.
* The notification policy plans an `overdue` event, not built ([notification-policies.md](notification-policies.md)).

## 2. Scheduling, in the assignment policy

Three more outputs an assignment policy may have, beside `assignee`, `candidateUsers`, `candidateGroups`:

| task | data.days | escalation | candidateGroups | dueDate | followUpDate | priority |
|---|---|---|---|---|---|---|
| `"Approve"` | `> 10` | `0` | `"HR"` | `"P1D"` | | `"high"` |
| `"Approve"` | - | `0` | `actors.manager` | `"P2D"` | `"P1D"` | `"normal"` |
| `"Approve"` | - | `1` | `"People Manager"` | | | `"high"` |
| `"Approve"` | - | `>= 2` | `"HR"` | | | `"urgent"` |

* **`dueDate`, `followUpDate`:** an ISO 8601 duration from the task's start (`"P2D"`, `"PT4H"`), or a date (FEEL
  `date and time(...)`, or a model expression `$(...)`).
* **`priority`:** as given (a word or a number; what it means is the application's).
* As for the people: a rule's value replaces the model's, an empty cell keeps the model's. Policies without these columns are
  unchanged.
* **`escalation`** is a new name a policy can read: `0` as the task starts, `1`, `2`, ... at each escalation (§3). A policy that does
  not read it answers the same at every level.
* An escalation does not move the dates unless its rule gives new ones.

Durations are **calendar time** in the first slice. The business calendar (working hours, holidays) is **future** (2026-12-01).

`verifyModel` (the assignment policy's checks, extended): `assignment-policy-output` accepts the three; `assignment-duration-invalid`
(error) for a date cell that is neither a duration nor a date.

## 3. Monitoring

### The policy

```xml
<bpmn:process id="Leave" owf:monitoringPolicy="LeaveWatch">
  <bpmn:userTask id="Approve" owf:monitoringPolicy="ApprovalWatch" />
```

`monitoring/<name>.dmn.xml`, hit policy FIRST, reading the names every policy reads and `escalation`. It is asked as a user task
starts and after each escalation, and says when the next things happen:

| task | data.days | escalation | remind | overdue | escalate |
|---|---|---|---|---|---|
| `"Approve"` | `> 10` | `0` | `"-PT4H"` | `true` | `"P1D"` |
| `"Approve"` | - | `0` | `"-P1D"` | `true` | `"P2D"` |
| `"Approve"` | - | `1` | `"-PT4H"` | | `"P1D"` |
| `"Approve"` | - | `>= 2` | | | |

* **`remind`:** when the people on the task are reminded: a duration from the due date (`"-P1D"`: a day before it), or from the
  start when the task has none.
* **`overdue`:** `true` to mark the task overdue at its due date (a task with no due date is never overdue).
* **`escalate`:** when it escalates: a duration after the due date (or after the start when it has none). Empty: never.
* The last rule matching (`>= 2`, all empty) stops the escalations.

### What an escalation does

1. `escalation` goes up by one (kept on the item: `escalation`, `escalatedAt`).
2. **The assignment policy is asked again** at that level, and its answer **changes the assignment** (through the engine's
   assignment, by `system`, with `why: "escalated"`), and its dates if it gives new ones. Without an assignment policy, or with no
   rule for that level, the people stay and the escalation is still recorded and told.
3. The monitoring policy is asked again at that level, for the next reminder and escalation.
4. `escalated` is raised; the Notification add-on, when it is on, tells whom its policy says (the new people, the old, a manager).

A person can still reassign or complete the task at any time; an escalation pending for a task that has ended is dropped.

### Acting on time

The add-on keeps what is due to happen in its own collection, **`wf_monitor`**: `{ itemId, instanceId, action: reminder | overdue |
escalate, at, escalation, status: pending | done | dropped, doneAt }`. A pass every minute (setting `MONITOR_POLL_SECONDS`; the claim
of the lock port, so two servers do not both act):

1. finds the entries whose `at` has passed;
2. drops them if their task no longer waits;
3. loads the case and does the action: raises `reminder` or `overdue` on the server's bus with that task, or escalates (above);
4. marks the entry `done`.

Without the Notification add-on, a reminder or an overdue is recorded and nothing is sent. A server that was down acts on what it
missed when it starts, once.

### The Monitor page

**Dashboard ▸ Monitor**, what needs attention now, each a link to the case:

* tasks **overdue**, and **escalated** (with their level);
* tasks **waiting with nobody on them** longer than a setting (`MONITOR_UNASSIGNED_HOURS`, default 24);
* cases **stuck**: an item failed (the Retry list), or running with nothing waiting on a person, a timer or a message;
* with the messaging add-on on: messages dead or failing.

Counts at the top, the same as `GET /api/v3/monitor`, for an application's own alerting.

`verifyModel`: `monitoring-policy-not-found`, `monitoring-policy-invalid` (errors), `monitoring-policy-output` (warning),
`monitoring-duration-invalid` (error).

## 4. Performance

### The engine change: when a task was assigned

Two fields on the item, set by the engine as it raises `assign` (plain facts about the task, as `startedAt` is, kept whether or not
an add-on is on):

* **`assignedAt`**: when it last got an assignee (a policy, a claim, a reassignment, an escalation);
* **`firstAssignedAt`**: when it first did.

**Waiting** = `startedAt` → `firstAssignedAt`, **working** = `firstAssignedAt` → `endedAt`, **total** = `startedAt` → `endedAt`.
Older items have neither, and count in the totals only. *Backwards compatible: new optional fields.*

### Dashboard ▸ Performance

**Built on the `policies` branch (2026-12-01)**, as below, with these differences: a step type filter (user tasks, service tasks …) narrows the steps; it is for administrators,
those who design the processes, and the groups `PERFORMANCE_GROUPS` names (the page, its menu entry, the API); per person
(`PERFORMANCE_BY_PERSON`) is each person's tasks done at the end, working time and open now, and each group's tasks
offered, how long they waited and offered now; the figures are also `/dashboard/performance/data` (JSON) and API v3's
`GET /performance/processes`, `/performance/steps` (`type`) and `/performance/people` (404 while per person is off), each
with `days` (1 to 3650), `model` and `tests`; it is computed as
[How it is computed](#how-it-is-computed) says now. Waiting and working come from the case's history (its `offered`,
`assigned`, `claimed`, `escalated` lines, as the [case timeline](case-timeline.md) reads them), not from `assignedAt`
fields; a task with no such line counts in the total only.

![Performance: cases by model with their duration and weekly trend; steps with waiting, working, total, open, on time, escalated](images/performance.png)

Filters: a time range (default the last 30 days, by when the task or case ended), a model; test runs left out.

* **Per model:** cases started, finished, running; how long a case takes: the **median** and the **90th percentile**; a weekly trend.
* **Per task step:** how many done; total, waiting and working time (median, 90th percentile); open now and the oldest; **on time /
  late** where a due date was set; how many escalated.
* **Per person and per group:** done, open, median time. **Off by default** (setting `PERFORMANCE_BY_PERSON`).

Who sees it: administrators, and the groups of a setting `PERFORMANCE_GROUPS`.

### How it is computed

On request, in the server (`routes/performance.ts`): the cases that ended in the range and those running now, newest first, at
most 5,000 (the page says when there were more), test runs left out unless asked for; for each, its steps and its history read
as its timeline reads them; medians and 90th percentiles by nearest rank. The stores (MongoDB, SQLite) are asked only for the
cases, so it runs on either. Nothing of its own is stored. *Designed first:* a MongoDB aggregation; it does not run on SQLite,
and the server's reading is fast enough at this scale. An index on `endedAt`, or a nightly summary, if a large deployment
needs it.

`GET /api/v3/performance/processes`, `/performance/tasks`, `/performance/people` (when on), the same figures, the same access.

## 5. Boundaries

* **The engine** gains `assignedAt`, `firstAssignedAt` (§4) and, for escalation, a way to ask an item's assignment again at a level
  (the assignment hook it already has, given `escalation`). It calls no add-on.
* **Assignment** gains three outputs and the `escalation` input.
* **Monitoring** knows the engine only: it keeps `wf_monitor`, raises `reminder`, `overdue`, `escalated` on the bus, and escalates
  through the engine's assignment (which runs the assignment add-on's hook if that is on). It does not call Notification or Assignment.
* **Notification** answers three more events with its policy; it does not know Monitoring exists.
* **Performance** only reads.
* **The application** can do all of this itself (the item's fields are in the API; `appDelegate` stays the escape hatch).

## 6. Order of work

| Step | What | Proved by |
|---|---|---|
| 1 | `assignedAt`, `firstAssignedAt` on the item (engine) | a policy assignment, a claim and a reassignment each set them; older items still load |
| 2 | Assignment: `dueDate`, `followUpDate`, `priority` outputs; `escalation` input; checks | a task starts with the policy's due date; an empty cell keeps the model's |
| 3 | Monitoring: the policy, `wf_monitor`, the pass; `reminder`, `overdue`; Notification's events | with time moved on, a reminder and an overdue are told once; a task that ended gets nothing |
| 4 | Monitoring: escalation through the assignment policy, levels | level 1 goes to the managers, level 2 to HR, then it stops; `escalated` is told |
| 5 | Monitoring: the page and `GET /monitor` | an overdue, an unassigned and a failed task each appear, and leave when dealt with |
| 6 | Performance: the aggregation, the page, API v3, the settings | figures over a known set of finished cases match a count by hand |
| 7 | Business calendar (**future**) | `"P2D"` started on a Friday is due on Tuesday |

Each step: tests, docs, `features.yaml`, changelogs, as AGENTS.md says.

## 7. To confirm

1. Calendar time first, a business calendar later.
2. Per-person figures off by default.
3. A default for every task (for example, escalate one day after due to the manager) that a task's own rules override: a process's
   monitoring policy already is that default for its tasks; is more needed?

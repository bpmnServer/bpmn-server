# OWF – BPMN Ad-Hoc Subprocess Design

Status: **reviewed, deferred.** Not needed for 3.9; for a later release. The decisions of the review (2026-12-04)
come first and replace the sections below where they disagree, notably the replacement Items of §3, §5 and §6.

## Decisions (review of 2026-12-04)

**What is offered.** Only an activity with no incoming flow is offered, as the engine does today (`getAdHocNodes`).
An activity with an incoming flow runs when the flow reaches it, on the same token, and is required once its chain has
started: `optional` is only ever on the first activity of a chain. Boundary events are not offered; a nested
sub-process is one activity.

**No automatic replacement.** An activity is offered once; done, it is not offered again. A **loop marker** on an
activity with no incoming flow makes it a **manual loop**: when its chain ends, the activity is offered again, one
optional Item at a time, `loopMaximum` (if set) the most times. This is stricter than BPMN, which lets the performers
repeat anything; it is CMMN's repetition rule, and Flowable shows the cost of the other way (its sub-process never
ends by itself). With an incoming flow, a loop marker keeps its BPMN meaning (an automatic loop on `loopCondition`).
A multi-instance marker runs its instances as usual and is not offered again.

**Data of a loop.** Each run keeps its input and output on its own Item. A one-time activity writes to the
sub-process scope as today; a looped one collects into a list on the sub-process, an entry a run (as multi-instance's
`outputCollection`), so a later run does not overwrite an earlier one.

**The flag for listeners.** The Item waits with `optional: true` and the flag is passed in the context: notifications,
reminders and the app's handlers skip optional Items themselves. Nothing else in the engine needs to know.

**Automatic tasks.** A service, script, business rule or send task, or a call activity, with no incoming flow runs as
soon as the sub-process starts. The model check warns ("runs at the start of the ad hoc sub-process"); a modeler who
wants it to wait puts a user task before it (Run credit check → the service). Starting on invocation (Flowable's
`executeActivityInAdhocSubProcess`) is not needed.

**Ending it.**
- When nothing but optional Items is left: the active count ignores optional Items not invoked. With no loop this is
  today's "all done", and the existing scenario keeps passing.
- An end event reached ends it, as today. **A manual end is a model, not a feature:** an optional user task "Close"
  followed by an end event; a script can cancel or terminate too.
- The `completionCondition`, for what a click cannot say. It is checked **after each activity inside completes** (as
  Camunda), not only when a chain's token ends as today, and after a data update on a task inside (below).
- A sub-process with a looped activity is never "all done": it needs a condition, an end event or a Close task. The
  model check can say so.

**Changes outside the sub-process are a known gap.** The condition may read the process's data but is not checked
when another branch changes it; the next activity to complete inside picks it up. There is no watching of the
condition. A model that must react to the outside uses an **interrupting boundary event** (a signal or message thrown
by the other branch) on the ad hoc sub-process, which the engine already starts.

**A data update call (a dependency, useful beyond this).** Saving data without moving the flow is only `assign` today,
built around an assignment. Wanted: `api.data.update(query, data)`: a waiting task, or a case and one of its scopes;
saves and records the change in the history; no assignment, no flow; authorized as `assign`; inside an ad hoc
sub-process, the completion check after it. Also for saving a form part-way and for correcting a case's data from
outside.

**The engine work, then:**
1. `optional: true` on the Item when it waits, passed in the context.
2. The completion count ignores optional Items not invoked; the condition checked after each activity inside.
3. A looped activity with no incoming flow offered again when its chain ends; a looped activity's data collected.
4. The model check's warnings: an automatic task with no incoming flow; a loop with no way to end.
5. The data update call, and the completion check after it.

**Still open:** what invoking does to the Item (clear `optional`, or set `invokedAt`) so an invoked Item and an
untouched one differ; and whether an API or an agent may invoke (Camunda's `activeElementsCollection`, which the BPMN
Kit AI templates need). The questions of "Design decisions to resolve" below not answered here stay open.

How others do it (read 2026-12-04): Camunda 8 (ad-hoc sub-processes; elements activated by an expression or a job
worker, "all activated done" by default), Flowable (enabled activities, executed by API, completed by condition or by
`completeAdhocSubProcess`), jBPM (`autoComplete`), CMMN (manual activation, repetition and required rules).

## 1. Objective

Support BPMN Ad-Hoc Subprocess execution using the existing OWF Item architecture, without introducing additional runtime entities or separate mechanisms for tracking available Nodes.

The design keeps the existing Item status `wait` and adds an Item field:
`optional: true`.

## 2. Optional Items

An optional Item is a normal waiting Item with `status: 'wait'` and
`optional: true`. It represents a ready execution opportunity for a BPMN Node
within a particular subprocess execution.

Unlike a regular waiting Item, an optional Item does not represent committed
work. It represents work that the user may choose to initiate.

When an ad-hoc subprocess starts, the engine creates an optional Item for each
eligible activity that has no incoming sequence flow.

Activities controlled by incoming sequence flows are executed according to normal BPMN execution rules.

## 3. Item Lifecycle

An optional Item is created using the current ad-hoc subprocess behavior: one
child token and waiting Item are created for each eligible activity. The
additional `optional: true` field distinguishes that Item from committed work.

When an optional Item is invoked:

- The existing Item follows the normal execution lifecycle.
- The Item does not return to the optional state after invocation.
- When that execution ends, the engine creates another Item for the same
  activity with status `wait` and `optional: true`.
- The engine then checks the configured completion condition.

The completed Item remains in the history, while the replacement Item provides
another execution opportunity for the same Node. If the completion condition
is satisfied, the replacement is cancelled with the other remaining optional
Items.

## 4. Example

An ad-hoc subprocess contains three independent Nodes: A, B and C.

Upon initialization:

| Item | Node | Status | Optional |
|---|---|---|---|
| 101 | A | wait | true |
| 102 | B | wait | true |
| 103 | C | wait | true |

After invoking A and B, assuming both executions complete and the subprocess
still accepts work:

| Item | Node | Status | Optional |
|---|---|---|---|
| 101 | A | end | true |
| 102 | B | end | true |
| 103 | C | wait | true |
| 104 | A | wait | true |
| 105 | B | wait | true |

## 5. Execution Ordering

The engine respects the BPMN `ordering` property.

### Parallel

Multiple optional activities may be invoked concurrently. Each optional Item
is invoked at most once, and a replacement waiting Item with `optional: true`
is created after completion. If the completion condition closes the
subprocess, that replacement is cancelled; otherwise it allows the same Node
to be run repeatedly over time.

### Sequential

Only one activity may execute at a time.

Optional Items remain in the `wait` state with `optional: true` but cannot be
invoked while another activity is executing within the same subprocess.

The engine validates these constraints before accepting an invocation.

## 6. Subprocess Completion

When an activity ends, the engine creates a replacement Item for that activity
with status `wait` and `optional: true`, then evaluates the BPMN
`completionCondition` if one is specified.

When the completion condition is satisfied:

1. All optional Items, including the replacement just created, are immediately
   cancelled.
2. Further activity invocations are prohibited.
3. Active execution Items are handled according to
   `cancelRemainingInstances`.
4. Completed Items remain unchanged.

If no completion condition is specified, the replacement remains a waiting
Item with `optional: true` and the parent follows its normal end-event or
cancellation rules.

If `cancelRemainingInstances` is true, active executions are cancelled.

If `cancelRemainingInstances` is false, active executions are allowed to finish before the subprocess ends.

Optional Items are always cancelled, regardless of the value of
`cancelRemainingInstances`.

Optional Items must also be cancelled if the parent subprocess is terminated or
cancelled through other means.

Cancelled optional Items are retained for audit purposes.

## 7. User Experience

The user interface distinguishes between actual work and optional work.

### To-do

Regular Items requiring user action.

### Available Actions

Waiting Items with `optional: true` that the user may invoke.

### In Progress

Activities whose execution has already started.

### Completed

Activities whose execution has finished.

Optional Items are primarily displayed within the context of their parent
subprocess and are not included in the global To-do list by default.

## 8. Work Management Integration

Optional Items are not considered committed work.

They are excluded from:

- Outstanding workload calculations.
- Overdue task reports.
- Deadline and escalation processing.
- Task assignment notifications.
- Resource scheduling commitments.
- Execution performance statistics.
- Subprocess active-execution counts.

Existing assignment and access-control mechanisms may determine who is
authorized to invoke an optional Item.

Normal work-management policies apply to the Item once it is invoked and enters
its normal execution lifecycle.

## 9. Engine and API Behavior

The existing Item query mechanism continues to support the `wait` status and
adds filtering on `optional: true`.

Invoking an optional Item requires the engine to:

1. Verify that the Item has status `wait` and `optional: true`.
2. Verify that its parent subprocess is accepting new executions.
3. Verify user authorization.
4. Validate execution ordering constraints.
5. Continue the existing Item through the normal execution lifecycle for the corresponding Node.

Validation and execution creation must be protected against concurrent requests to prevent violations of sequential ordering or subprocess completion rules.

The invoked optional Item is the execution Item and is not duplicated for that
invocation. After it completes, a replacement waiting Item with
`optional: true` is created for the same Node, then the completion condition
may cancel it with the other optional Items.

Setting `optional: true` or cancelling an optional Item must not complete the
activity or progress sequence flows. Invocation continues to use the normal
activity execution behavior.

## 10. Architectural Impact

The design requires:

- One additional Item field: `optional`.
- Extended Item invocation behavior.
- Ad-hoc subprocess initialization and cleanup logic.
- Execution ordering and completion-condition enforcement.
- Task List filtering.
- An Available Actions UI section.

No additional persistent entity, collection or runtime Node registry is required.

## 11. Coding Impact

This preserves the current startup and invocation behavior, but the impact is
broader than adding one field because completed activities are replenished and
task-list queries must distinguish optional work. The current
`AdHocSubProcess` implementation starts one real child token and waiting Item
for every eligible activity when the subprocess starts. This design keeps that
behavior, marks those Items `optional: true`, and creates a replacement
waiting Item with `optional: true` after completion.

### Engine and runtime

- Add an optional `optional?: boolean` field to the Item data, runtime Item and
  serialization contracts. Keep the existing status enum unchanged.
- Keep ad-hoc subprocess initialization and child-token creation unchanged,
  but mark the ready Item `optional: true` while retaining status `wait`.
- Extend the existing invocation path to recognize an optional Item. It must
  resolve the Item and its parent subprocess, check that both are still valid,
  and continue the existing token and node lifecycle.
- Reuse the current parent-token and source-node linkage. Do not create a
  second execution Item for the invocation itself. After the execution ends,
  create a new waiting Item with `optional: true` for the same Node, then apply
  the completion condition and parent lifecycle rules.
- Update completion handling so completion conditions are evaluated after a
  normal execution completes, after the replacement Item is created. Optional
  Items are cancelled when the subprocess stops accepting new executions.
- Define the parent subprocess status when `cancelRemainingInstances` is false:
  whether the parent waits for active executions, completes while they drain,
  or uses another explicit intermediate state. The engine, persistence model
  and API must implement the same choice.
- Apply the existing instance lock and transaction boundary to optional
  invocation, sequential-order checks, completion-condition evaluation and
  cancellation. The operation must be safe when two requests race with each
  other or with subprocess completion.
- Update recovery, restart, upgrade and cancellation paths so optional Items
  are restored as selectable work and are not lost when an instance is
  restored.

### Invocation, API and authorization

- Keep the engine invocation contract on its existing wait-item path, with an
  optional-item branch for parent, ordering and completion checks.
- Reuse the existing public invoke operation; specify the response, error
  codes, and behavior when the requested optional Item is no longer available.
- Extend item queries and API response types to expose `optional`, while
  keeping normal pending-user-task queries restricted to `optional != true`.
- Enforce authorization on the server for the invocation action. The UI must
  not be the security boundary. Define how existing assignment, access-control
  and policy hooks apply when an optional Item has no assignee or committed
  work yet.
- Ensure an optional Item is excluded from committed-work events that trigger
  assignment, notification, deadline or escalation logic. Once invoked, the
  existing normal work events apply according to the Node type.

### Persistence and work-management integration

- Update datastore query support, indexes, projections, snapshots, audit data
  and optional-field queries. Optional Items need to remain queryable in the
  parent subprocess without appearing in normal workload queries. Add or
  extend an index for `items.status`, `items.optional` and the task type if
  the available-actions query needs it.
- Exclude optional Items from timer scheduling, overdue and escalation scans,
  resource scheduling, performance metrics and active committed-work counts.
- Preserve cancelled optional Items for audit, including the reason and the
  subprocess lifecycle event that cancelled them.
- Define compatibility for persisted ad-hoc subprocess instances created by
  the current implementation. Existing instances contain real waiting child
  Items; the rollout must recognize those ad-hoc Items as optional, migrate
  them, grandfather them, or explicitly declare them incompatible.

### Web task list and clients

- Keep `optional: true` Items out of the normal To-do/pending-task query by
  default. Add an Available Actions view using `status: 'wait'` and
  `optional: true`, scoped to the parent subprocess, with the source activity,
  current eligibility, ordering state and active executions.
- Add an invocation action that refreshes the parent and its available actions
  after success. Disable or hide actions when the parent has completed, been
  cancelled, or is blocked by sequential ordering, and show the reason.
- Do not present optional Items with claim, complete, due-date or assignment
  controls until invocation has moved the Item into its normal work lifecycle.
- Update API clients, embedded task pages and any generated TypeScript types
  that currently assume the only actionable status is `wait`.

### Model validation and regression coverage

- Confirm that model loading preserves `ordering`, `completionCondition` and
  `cancelRemainingInstances`; add model validation for unsupported or
  contradictory combinations.
- Add engine coverage for initialization, one invocation per optional Item,
  replacement after completion, repeated execution of the same Node, parallel
  invocation, sequential rejection, completion-condition timing, cancellation,
  active executions with both `cancelRemainingInstances` values, restore and
  concurrent requests.
- Add API/security coverage for optional-item queries, authorization, missing
  or closed parents, stable error responses and backward-compatible normal
  wait-item invocation.
- Add task-list coverage for filtering, parent context, disabled ordering
  states and refresh after invocation. These tests should cover both newly
  created instances and persisted instances from before the change.

### Discussion point: status versus field

The lower-impact option is to keep `status: 'wait'` and add
`optional: true`. This preserves the existing engine invocation path, pending
task contracts, and most client assumptions. It requires the normal To-do
query to exclude `optional: true` and the Available Actions query to include
it:

- Normal To-do: `status: 'wait'` and `optional != true`.
- Available Actions: `status: 'wait'` and `optional: true`.

Introducing a separate `available` status would make the distinction visible
in the status itself, but would require broader changes to status filters,
indexes, API clients, task-list queries, and status-handling code. The current
design therefore uses the field approach unless the status-level distinction
is required for external consumers.

### Design decisions to resolve before coding

- Define the exact eligible-node rule. `No incoming sequence flow` should say
  how nested subprocesses, events, boundary events and other non-activity
  nodes are handled.
- Clarify the optional Item lifecycle language: it is a waiting Item with
  `optional: true`, changes into the normal execution lifecycle when invoked,
  and causes a new same-Node waiting Item with `optional: true` after
  completion unless its parent stops accepting new executions first.
- Choose and document the parent lifecycle for
  `cancelRemainingInstances=false`, including when downstream sequence flows
  may continue and what clients see while active executions drain.
- Specify whether a sequentially blocked optional Item is returned by the API
  as optional with a reason, or omitted until it can be invoked. The UI and
  server query contract should make the same choice.
- Name the authorization action and define the policy input for invoking an
  optional Item independently of completing a normal user task.

## 12. Design Principles

- Available work and committed work are represented using the same Item architecture.
- Optional Items represent available execution opportunities.
- Regular Items represent actual executions.
- Optional Items are consumed by their first invocation and replenished after
  completion; the completion condition may immediately cancel the replacement.
- Optional Items are always cancelled when the subprocess stops accepting new executions.
- BPMN execution semantics remain the responsibility of the engine.
- Work Management and the user interface consume the resulting Items.

## 13. Future Applicability

The optional Item mechanism may also be reused for OWF 3.9 Activities, including predefined optional activities, reusable activity templates and dynamically composed work.

This provides a common foundation for structured workflow, ad-hoc workflow and dynamic work management.

The OWF Item remains the fundamental runtime representation of both available and actual work.

# Conditional events

A conditional event waits until a condition on the case's data **becomes true**. *Stock available*, *over budget*,
*the order was cancelled*: the model says what to wait for, not who will tell it.

```xml
<bpmn:intermediateCatchEvent id="Available" name="Stock available">
  <bpmn:conditionalEventDefinition>
    <bpmn:condition xsi:type="bpmn:tFormalExpression">${data.stock >= data.quantity}</bpmn:condition>
  </bpmn:conditionalEventDefinition>
</bpmn:intermediateCatchEvent>
```

## When it fires

Nothing polls. At the end of each operation that changed the case (a start, a task completed, a message or signal
received, a restart, a retry, `engine.updateData`), before the case is saved, OWF checks the conditional events waiting
in that case, and fires each whose condition went from false to true, in that same operation.

| Where | What it does |
|---|---|
| Intermediate catch event | Already true when reached: passes at once. False: waits, and fires when a change makes it true. |
| Boundary event, interrupting | Already true when its task starts: fires at once. Otherwise fires when its condition becomes true. Either way its task is cancelled and the event's path is taken. |
| Boundary event, non-interrupting | Fires on each change to true, not while it stays true: *over budget* tells the sponsor once; after it has been false again, again. The task goes on. |
| Event sub-process start | Starts the event sub-process when its condition becomes true, in any step of the case. |
| After an event-based gateway | The first to fire cancels the gateway's other branches, as a message or a timer does. |
| A process's own start event | Started from outside: `evaluateConditions` (below) starts the model when its condition holds for the data given. |

**A condition already true** when its event starts waiting does not wait for a change: an intermediate event passes at
once, and an interrupting boundary fires at once, cancelling its task as it starts. *Wait until paid*, reached after the
payment came in, goes straight on. A strict reading of BPMN (10.4.4: triggered when the condition *becomes* true) would
wait for the condition to turn false and true again, which may never happen; OWF does as Camunda 7 does. A
non-interrupting boundary is the exception: true as its task starts is not a change, so it fires only once the condition
has been false and becomes true.

What one event's path sets can make another hold: the checks repeat until nothing more fires, at most 10 rounds (an
11th is logged as a loop, and the operation ends there).

## The condition

Written as a flow's condition is, and evaluated the same way: JavaScript (`${data.amount > 1000}`) or FEEL, in the
sandbox when `SCRIPT_SANDBOX` is on. It reads the case's data. A condition that throws (a field that is not there) does
not fire: the case's Rationale says why, and the case goes on.

A condition is checked when the data changes, not as time passes: one that reads the time (`new Date()`) is warned
about by the model check. To wait for a time, use a timer.

## Watching one field

`camunda:variableName` names the field the condition waits on: the condition is checked again only when that field
changed since its last check (the first check always runs). A change to anything else leaves it waiting, unchecked.
The field is read as the condition reads it: inside a loop's run, the run's own field, else the process's (the
[scope chain](data.md)), so an event in each run that watches the process's `stock` is checked when it changes.

```xml
<bpmn:conditionalEventDefinition camunda:variableName="stock">
  <bpmn:condition xsi:type="bpmn:tFormalExpression">${data.stock >= data.quantity}</bpmn:condition>
</bpmn:conditionalEventDefinition>
```

`camunda:variableEvents` is read and not used.

## Changing the data without completing a step

An application that learns something about a case (the stock arrived, the customer cancelled) changes its data with
`updateData`; no step is invoked, the conditional events are checked:

```ts
await server.engine.updateData({ id: caseId }, { stock: 12 });
```

Through API v3, with the application's service key or as an administrator:

```http
POST /api/v3/instances/{id}/data
{ "data": { "stock": 12 } }
```

A test says it with `@update :i` and a table of the fields that change.

## Starting a case on a condition

A process whose own start event is conditional starts when the application asks: it hands over data that is not yet a
case (a reading, an order that came in late), and each model whose start condition holds for it starts once, with that
data. A condition that cannot be evaluated starts nothing.

```ts
const started = await server.engine.evaluateConditions({ temperature: 35 });            // every model
await server.engine.evaluateConditions({ temperature: 35 }, { models: ['Cooling'] });    // only these
```

Through `BPMNAPI` the user comes second: `api.engine.evaluateConditions(data, user, { models })`, and
`api.engine.updateData(query, data, user)`; both take the system user or an administrator.

```http
POST /api/v3/conditions/evaluate
{ "data": { "temperature": 35 }, "models": ["Cooling"] }
```

It answers the cases started (none when no condition holds). A model that fails as it starts does not keep the others
from starting: each is started, then the call fails with one error (`BroadcastError`) naming those that failed, its
`reached` the cases started. It is the application's service key's, and
administrators'. The new case's Rationale says it was started by its condition.

## A sample

`Order on Hold` in the sample application: the order waits until its stock covers it (watching `stock`), the customer
is told when picking runs more than three days late (a non-interrupting boundary), and a cancellation at any step stops
the order and refunds (an event sub-process). Its feature drives each with `@update`.

## The model check

`condition-not-defined` (error): a conditional event without a condition. `condition-reads-time` (warning): a condition
that reads the time.

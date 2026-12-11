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
| Boundary event, interrupting | Fires when its condition becomes true: its task is cancelled, the event's path is taken. |
| Boundary event, non-interrupting | Fires on each change to true, not while it stays true: *over budget* tells the sponsor once; after it has been false again, again. The task goes on. |
| Event sub-process start | Starts the event sub-process when its condition becomes true, in any step of the case. |
| After an event-based gateway | The first to fire cancels the gateway's other branches, as a message or a timer does. |

What one event's path sets can make another hold: the checks repeat until nothing more fires, at most 10 rounds (an
11th is logged as a loop, and the operation ends there).

## The condition

Written as a flow's condition is, and evaluated the same way: JavaScript (`${data.amount > 1000}`) or FEEL, in the
sandbox when `SCRIPT_SANDBOX` is on. It reads the case's data. A condition that throws (a field that is not there) does
not fire: the case's Rationale says why, and the case goes on.

A condition is checked when the data changes, not as time passes: one that reads the time (`new Date()`) is warned
about by the model check. To wait for a time, use a timer.

## Changing the data without completing a step

An application that learns something about a case (the stock arrived, the customer cancelled) changes its data with
`updateData`; no step is invoked, the conditional events are checked:

```ts
await server.engine.updateData({ id: caseId }, { stock: 12 });
```

## The model check

`condition-not-defined` (error): a conditional event without a condition. `condition-reads-time` (warning): a condition
that reads the time.

## Not yet

- A process's own conditional start event: starting a case when data holds needs an outside trigger
  (`evaluateConditions`, phase 2 of [the design](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/conditional-events.md)).
- `camunda:variableName` is read and kept, not yet used to narrow which changes re-check the condition.

# How a workflow runs

The engine follows the diagram. Starting a case creates its first step; each step runs, and the case moves along the
flows to the next ones. When a step needs a person or an outside answer, the case **waits**: its state is saved, and
nothing more happens until someone completes the task or the answer arrives. That is why a case can take months.

Along the way the model's own scripts and listeners run, and the application's services and delegate are called:
see [Scripting](scripting.md) and [Custom delegates](delegates.md).

An application drives all of this through `api.engine`
([the engine's API](api-summary.md), [reference](api/interfaces/IAPIEngine.md)).
## Starting a case
Starting a case runs it until every branch waits or ends. It then waits for something from outside:

- a person completing a task;
- a message or signal;
- a timer.

![](images/processStart.png)

How an application starts a case and completes its tasks: [Invoking workflows](invokation.md).

## Completing a task

![](images/InvokeTask.png)

## What happens, step by step

Below is the sequence of events after each command:

### engine.start

```
---Event: -->process.start { option1: 1234 }
=========== Process Start ===============

---Event: -->transformInput item: StartEvent_1 { option1: 1234 }
---Event: -->enter item: StartEvent_1 { option1: 1234 }
---Event: -->start item: StartEvent_1 { option1: 1234 }
---Event: -->process.saving { option1: 1234 }
---Event: -->end item: StartEvent_1 { option1: 1234 }
---Event: -->enter item: Request { option1: 1234 }
---Event: -->start item: Request { option1: 1234 }
---Event: -->wait item: Request { option1: 1234 }
---Event: -->process.wait { option1: 1234 }
---Event: -->process.saving { option1: 1234 }

```
### engine.assign
```
---calling assign-----

---Event: -->process.restored { option1: 1234, restored: true }
---Event: -->assign item: Request { option1: 1234, restored: true }
---Event: -->validate item: Request { option1: 1234, restored: true }
---Event: -->process.saving { option1: 1234, restored: true }
```

### engine.invoke
```

---calling invoke-----

---Event: -->process.restored { option1: 1234, restored: true }
---Event: -->process.invoke { option1: 1234, restored: true }
---Event: -->transformInput item: Request { option1: 1234, restored: true }
---Event: -->validate item: Request { option1: 1234, restored: true }
---Event: -->end item: Request { option1: 1234, restored: true }
---Event: -->enter item: Approve { option1: 1234, restored: true }
---Event: -->start item: Approve { option1: 1234, restored: true }
---Event: -->enter item: Event_1lkpj3z { option1: 1234, restored: true }
---Event: -->start item: Event_1lkpj3z { option1: 1234, restored: true }
---Event: -->wait item: Event_1lkpj3z { option1: 1234, restored: true }
---Event: -->wait item: Approve { option1: 1234, restored: true }
---Event: -->process.invoked { option1: 1234, restored: true }
---Event: -->process.saving { option1: 1234, restored: true }

```
### engine.invoke, when validation fails

A `validate` script that returns `{ error }` refuses the completion before anything is saved. The call fails with a
`FormInvalidError`: its `code` is `FORM_INVALID`, its `status` 400, and `details` lists each problem (the form's own
rules too):

```
FormInvalidError: The form of 'Approve' is not valid: Not a valid value
details: [ { rule: 'validate', message: 'Not a valid value' } ]
```

The task still waits, as it was.

## What a script can see
[See Scope and Variables in Scripts](scripting.md#scripts-scope-and-variables)

## How scripts and services affect a case
A script or a service can:

- change the case's data;
- take its task's input and give its output (see [Workflow data](data.md#input-and-output));
- raise a BPMN error or escalation, or throw an exception (below);
- make its service task wait. A service sets `item.context.action = NODE_ACTION.wait` (its `context` argument's
  `item`); the task then waits until it is invoked, and the invoke's data is its answer. The service is not called
  again.

```ts
import { NODE_ACTION } from 'bpmn-server';

async later(input, context) {
    context.item.context.action = NODE_ACTION.wait;   // answered later: engine.invoke on this task
}
```

## Errors, escalations and exceptions
### Validation scripts
Validation Scripts can return an error as such:
```
    return {error:'Invalid input'};
```

Completing the task then fails with `FORM_INVALID`, as [above](#engineinvoke-when-validation-fails), and nothing is
saved. (On `assign`, the error fails the call.)

### BPMN errors

All Scripts and Services can Raise `BPMN Errors`, to be handled by the appropriate Error node
```
    return {bpmnError:'error code'};

```
When an error event catches it, the item that raised it ends (`end`, its `statusDetails.bpmnError` the code) and the
flow goes on at that error event. When nothing catches it, the item fails as an exception does (below), `error` with
the code in `statusDetails.bpmnError`; in a called case, the error goes up to the call activity of the calling case.

All Scripts and Services can Raise `BPMN Escalation`, to be handled by the appropriate Catch Escalation Event
```
    return {escalation:'escalation code'};

```

### Throwing exceptions
```
    throw new Error('error message');
```

An exception is not a BPMN error: by default an error event does not catch it. The call that ran the task
(`engine.start`, `invoke`, ...) fails with the exception, and the task is saved with the status `error` and the
exception's message (`statusDetails.error`, with its `code` when it has one). The instance waits there: its page
shows **failed at** the task and why, and an administrator's **Retry** runs the task's work again, then the
instance goes on (`engine.retry({ 'items.id': id })`, `api.engine.retry(...)`).
[Try it: retry a failed task](walkthroughs/retry-task.md).

What the task's work changed in the case's data before it threw is not kept: the data is as it was before the task,
so a retry runs as the first try did. To keep something about the failure, raise a BPMN error and catch it (below), or
return it. The same holds for a BPMN error nothing catches, and for an exclusive gateway with no way out: each fails
its step, to be retried after a fix. A step whose end fails while it is cancelled (an end listener that throws, when
another branch ends the case) is `error` too, and the call fails: the case stops there. (Before 3.9 the data kept the
change, and these cases ended as if done.)

A step that fails as it starts, before its work (an input parameter that cannot be evaluated, an enter or start
listener that throws), fails the same way: the item is `error` with why (`statusDetails.failedAt` is `'start'`), the
case is saved there, and a retry runs the whole step again, its inputs and listeners too. A step inside a sub-process
that fails is the one marked, not the sub-process. (Before 3.9 the call failed and the case could be left saved
part-way, with nothing waiting and nothing to retry.)

#### Exceptions as BPMN errors
A service, send or script task can choose otherwise: **Exceptions raise a BPMN error** in its properties
(`owf:exceptionsAsErrors="true"`). An exception of its work, a service that throws or a connector that can not
be called, is then raised as a BPMN error, caught as one returned with `{bpmnError}`. (BPMN 13.2.3 treats every
service fault as an interrupting error. OWF fails the step by default, on purpose, so the cause can be fixed and the step
retried; it raises the fault as an error only when the task says so.)

- its error code is the exception's `code` when it has one (`ECONNREFUSED`, `ETIMEDOUT`), else its name
  (`TypeError`);
- an error event with no error catches any exception; one whose error has that `errorCode` catches only it;
- with no error event to catch it, it is an exception as above.

```xml
<bpmn:error id="Refused" errorCode="ECONNREFUSED" />
...
<bpmn:serviceTask id="Notify" implementation="notify" owf:exceptionsAsErrors="true" />
<bpmn:boundaryEvent id="Unreachable" attachedToRef="Notify">
  <bpmn:errorEventDefinition errorRef="Refused" />
</bpmn:boundaryEvent>
```

## Other calls on a case

Besides starting a case and completing its tasks:

| Call | What it does |
|---|---|
| `api.engine.startEvent(instanceId, elementId, data, user)` | Fires a start event of the case's model (an event sub-process, a second start) in this case. |
| `api.engine.updateData(query, data, user)` | Merges `data` into a running case's data and checks its conditional events ([Conditional events](conditional-events.md)). The system and administrators only. |
| `api.engine.retry(itemQuery, user)`, `api.engine.restart(itemQuery, data, user)` | Run a failed item again; restart a case that ended, at one of its items ([Restarting](advanced.md#restarting-completed-workflow)). |
| `server.engine.raiseError(itemQuery, errorCode, userName)` | Raises a BPMN error at a waiting item: its boundary error event of that code catches it; with none, the item is `error` with the code and the call fails. At an item that is not waiting, the call is refused. |
| `server.engine.cancel(instanceQuery, userName)` | Cancels a running case: its waiting items end, its timers are cancelled, and it is saved as `terminated` (never deleted). |

`raiseError` and `cancel` are the engine's (`server.engine`); `BPMNAPI` has no call for them.

## Why the engine took a path

The instance's log keeps a **decision** entry (`type: 'decision'`) each time the engine chooses: a flow's
condition, a gateway's flows, a join that waits, the event that won after an event-based gateway, a timer, an
exception raised as a BPMN error. Each is a block: the item's `seq` and the element, the `action`, and `why`:

```text
seq: 3   flow 'repair' (flow_gw1_repair)
action: taken
why:
    from 'Needs repairs?' (gateway_1) to 'Repair' (task_repair)
    condition
        (item.data.needsRepairs=="Yes") || item.data.needsRepairs
    result: true (needsRepairs="Yes")

seq: 2   gateway 'Needs repairs?' (gateway_1)
action: takes 'repair' (flow_gw1_repair)
why:
    of 'repair' (flow_gw1_repair), 'clean' (flow_gw1_clean), flow_gw1_gw2
    its default flow flow_gw1_gw2 only when no other holds

seq: 6   gateway gateway_2
action: waits
why:
    joins its branches
    waits for 1 still on the way (at 'Clean' (task_clean))

seq: 9   gateway gateway_2
action: continues
why:
    joins its branches: all have arrived
```

The entry also keeps `seq`, `element` and `action`, to filter on. The instance page shows them under **Instance
logs**; a test reads them with `run.log()`.

Each operation on the instance is logged too, as a JSON entry: `{"type":"execution","label":...}` when it begins
(`Start Process`, `Invoke Item`, `Timer Fired` for a timer the server fires, `Invoke Event`, `Retry Item`,
`Restart Item`, with who and the data), and `{"type":"outcome",...}` when it saves: the instance's `status`, the
items whose status `changed` (each with its new status) and the items `waiting`. The **Rationale** is the log cut at
each operation. On the instance page it is the items': each item of **Instance items** opens (▸) to what happened to it
and why, in order: the operation that acted on it (who completed a task, with what data; the process started), its
start, its waits and its end, the decisions made there (the flow a gateway took and why, a flow's condition with the
values it read, a join waiting for its branches), and a task's output; the page's filters (a type, an element) narrow
them. In the Test tab each step of the timeline has **What happened**, its checks offered from the outcome as logged.

The instance page's **Timeline** is drawn across (a lane per step or per person, against time, with Fit and zoom) or
down (**Vertical**: each step and each of the policies' marks in time order, under its day, who had it and how long it
waited and was worked on); the browser keeps the choice.

**Simulate**, on the instance page as in the Test tab, plays the run on its diagram one change at a time (**Back**,
**Step**, **Play**, **Stop**); with **Show details**, each change says what the Rationale says of it: who completed
the task and with what data, the condition a flow was taken on and the values it read, what a gateway chose. In the
catalog, Show details also shows the whole run's Rationale, step by step; the case page has it as its own section, open.
**Show close-up** (on by default) puts a small card beside the element a change is about, zooming in from it: who began the process (a start event) and who a task is given to, or offered to, and who did it, each as an avatar; a user task's form, empty as it starts and filled in as it is done; a gateway's conditions as they are evaluated, then which held (and, at a join, the flows arriving); a flow's condition; a service's input and output; a message sent or received; a timer's clock; an error or escalation raised or caught; and each notification, after the fact: whom it told, what it said, and how it went (sent, recorded or failed). It shows only what the model and the run already hold: with no data it shows the shape, not values.

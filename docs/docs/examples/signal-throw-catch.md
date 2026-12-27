# Signals: one throw, every waiting case

## Signals and messages

A message goes to one receiver. A signal is **broadcast**: it reaches every element waiting for it, in every case.

Both can carry a **matching key**, a query on the cases' data (`{ "data.caseId": 1001 }`), which narrows the cases
they reach: see [Messages](msg-throw-catch.md#3-throw-a-message-to-one-instance-the-matching-key).

Signals are for events that concern several processes, or several steps at once.

## Catching a signal

The model `Signal.bpmn` has three user tasks in parallel (**Task 1**, **Task 2**, **Task 3**). Each has an
interrupting **signal boundary event** for the signal **Cancel_All**: it starts with its task and waits with it.

To define a signal or a message in the model editor, create it first with **+**.

![Using Modeler](../images/signal-model1.png)

![Using Modeler](../images/signal-model2.png)

```xml
<bpmn:boundaryEvent id="Event_0ttr7jq" attachedToRef="Activity_0qilwzd">
  <bpmn:signalEventDefinition signalRef="Signal_1kitjh5" />
</bpmn:boundaryEvent>
<bpmn:signal id="Signal_1kitjh5" name="Cancel_All" />
```

## Throwing the signal

**In the model:** a fourth user task, **Cancel ?**, is followed by a signal throw event for **Cancel_All**. Completing
it throws the signal: a boundary event catches it, its task is cancelled, and its path reaches a terminate end event,
which ends the case and cancels what still waits. The model's tests:

```gherkin
Feature: Signal
  Three tasks in parallel, each cancelled by the signal Cancel_All; a fourth task, Cancel ?, throws it.

  Scenario: The three tasks done, the parallel branch ends; Cancel ? still waits
    When @start process:Signal as :i
      And @invoke element:Activity_0qilwzd in :i
      And @invoke element:Activity_1j0jypn in :i
      And @invoke element:Activity_0h61osn in :i
    Then @check :i passed element:Event_10xb9uo
      And @check :i last element:Activity_1qc2lbd status is "wait"
      And @check :i status is "running"

  Scenario: Cancel throws the signal; the tasks' boundary events end the instance
    When @start process:Signal as :i
      And @invoke element:Activity_1qc2lbd in :i
    Then @check :i status is "end"
      And @check :i passed element:Event_1pl691z
      And @check :i has 0 items of element:Activity_0qilwzd with status "wait"
```

**From your code:** signals are system work, thrown as the system user. With a matching key, only the case whose
`caseId` is 1001 is reached; without one, every case waiting for **Cancel_All**:

```ts
import { BPMNAPI, SecureUser } from 'bpmn-server';

const api = new BPMNAPI(server);
const reached = await api.engine.throwSignal('Cancel_All', {}, { 'data.caseId': 1001 }, SecureUser.SystemUser());
// what it reached: [{ instanceId, itemId }, ...]
```

**From another application:** API v3, with the service key: `POST /api/v3/signals/Cancel_All` with
`{ "data": {}, "matchingKey": { "data.caseId": 1001 } }` ([Tutorial 11](../tutorial/tutorial-connectors.md#hearing-back-from-outside)).

A signal reaches every receiver: one that fails (a case whose next step throws, a process that fails as it starts)
does not keep it from the rest. The call then fails with one error, `BroadcastError`, whose message names each that
failed and why; its `failures` lists them (`receiver`, `error`) and its `reached` what the signal did reach.

## Models to look at

`apps/testSampleApp/processes/Signal.bpmn` and its `.feature`; `t-throw-signals.bpmn`, `t-catch-signals1.bpmn` and
`t-catch-signals2.bpmn` for a signal from one process to others.

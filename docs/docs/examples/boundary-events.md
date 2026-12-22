# Boundary events

A boundary event sits on the edge of an activity and waits while the activity does:

- It **starts with its activity**, in a wait state, and waits as long as the activity does.
- When the activity is done first, its boundary events are **cancelled** (status `cancelled`).
- An **interrupting** boundary event (the default) cancels its activity when it fires, and the case goes on from the
  event.
- A **non-interrupting** one (`cancelActivity="false"`) fires beside it: the activity keeps waiting, and the event's
  path runs as well.

![The boundary-event model](boundary-event.svg)

The model `boundary-event.bpmn` has a user task with three boundary events: a reminder timer after 15 seconds that does
not interrupt, an expiry timer after 35 seconds that does, and a message, **Cancel-Request**, that does:

```xml
<bpmn:userTask id="user_task" name="User Task" />
<bpmn:boundaryEvent id="Reminder-Timer" cancelActivity="false" attachedToRef="user_task">
  <bpmn:timerEventDefinition>
    <bpmn:timeDuration xsi:type="bpmn:tFormalExpression">PT15S</bpmn:timeDuration>
  </bpmn:timerEventDefinition>
</bpmn:boundaryEvent>
<bpmn:boundaryEvent id="Expired-Timer" attachedToRef="user_task">
  <bpmn:timerEventDefinition>
    <bpmn:timeDuration xsi:type="bpmn:tFormalExpression">PT35S</bpmn:timeDuration>
  </bpmn:timerEventDefinition>
</bpmn:boundaryEvent>
<bpmn:boundaryEvent id="Cancel-Message" attachedToRef="user_task">
  <bpmn:messageEventDefinition messageRef="Message_1pyeyw2" />
</bpmn:boundaryEvent>
<bpmn:message id="Message_1pyeyw2" name="Cancel-Request" />
```

## What the engine does

**Started:** the case waits at **User Task**, and the three boundary events wait with it.

| Element | Status |
|---|---|
| `user_task` | `wait` |
| `Reminder-Timer`, `Expired-Timer`, `Cancel-Message` | `wait` |

**The task done right away:** the three boundary events are cancelled, and the case goes on to **Process Request** and
ends.

| Element | Status |
|---|---|
| `user_task` | `end` |
| `Reminder-Timer`, `Expired-Timer`, `Cancel-Message` | `cancelled` |

**The reminder fires** (after 15 seconds): **Issue Reminder** runs and its path ends, while **User Task** still waits,
with the expiry timer and the message.

**The expiry fires** (after 35 seconds): **User Task** is cancelled, with the boundary events that had not fired, and
the case goes on by **Expired**.

**The message arrives:** the same, by the message's path. A message from your code:

```ts
import { BPMNAPI, SecureUser } from 'bpmn-server';

const api = new BPMNAPI(server);
const sam = new SecureUser({ userName: 'sam', userGroups: ['Staff'] });

const { instance } = await api.engine.start('boundary-event', { caseId: 77 }, sam);

// messages and signals are system work: the system user throws them
await api.engine.throwMessage('Cancel-Request', {}, { 'data.caseId': 77 }, SecureUser.SystemUser());
```

The matching key (`{ 'data.caseId': 77 }`) chooses the case the message reaches: see
[Messages](msg-throw-catch.md). From another application, API v3 delivers it: `POST /api/v3/messages/Cancel-Request`.

The timers fire on the server's clock ([Timers](../timers.md)). A test does not wait for them: `@invoke
element:Expired-Timer` fires a waiting timer at once, as the model's `.feature` does.

Before 3.8, the boundary events that never fired were left with the status `end`; they are `cancelled` since
([Upgrade from 3.7 to 3.8](../upgrade-3.8.md)).

## Models to look at

`apps/testSampleApp/processes/boundary-event.bpmn` and its `.feature`; `test-boundary-timer.bpmn` for a timer on a
task. Errors and escalations caught on a boundary: [Errors and escalations](error_events.md).

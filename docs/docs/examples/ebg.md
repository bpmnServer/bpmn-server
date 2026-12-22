# Event-based gateway

An event-based gateway waits for whichever of its events happens first. Every flow out of it leads to something that
waits: a receive task, or a catching event (a message, a signal, a timer). The case waits at all of them at once; the
first to happen takes its path, and the others are **cancelled**.

![The Event Based Gateway model](ebg1.png)

The model `Event Based Gateway.bpmn` waits for a response (a receive task), a signal (**False Alarm**), a message, or
two seconds:

```xml
<bpmn:eventBasedGateway id="event_based_gatway" />
<bpmn:receiveTask id="Task_receive" name="Receive Response" />
<bpmn:intermediateCatchEvent id="event_signal" name="False Alarm">
  <bpmn:signalEventDefinition />
</bpmn:intermediateCatchEvent>
<bpmn:intermediateCatchEvent id="messageEvent">
  <bpmn:messageEventDefinition />
</bpmn:intermediateCatchEvent>
<bpmn:intermediateCatchEvent id="timerEvent">
  <bpmn:timerEventDefinition>
    <bpmn:timeDuration>PT2S</bpmn:timeDuration>
  </bpmn:timerEventDefinition>
</bpmn:intermediateCatchEvent>
<bpmn:userTask id="reminder" name="Reminder" />
```

## What the engine does

**Started:** the gateway is passed, and its four events wait.

| Element | Status |
|---|---|
| `Task_receive`, `event_signal`, `messageEvent`, `timerEvent` | `wait` |

**The timer fires first:** the timer's path is taken, to **Reminder**, a user task; the other three are cancelled.

| Element | Status |
|---|---|
| `timerEvent` | `end` |
| `Task_receive`, `event_signal`, `messageEvent` | `cancelled` |
| `reminder` | `wait` |

Completing **Reminder** ends the case.

**The response comes first:** completing **Receive Response** takes its path to the end, and the timer, the signal
and the message are cancelled.

The model's tests do both, firing the timer at once rather than waiting for it:

```gherkin
Feature: Event Based Gateway

  Scenario: Path to Reminder
    When @start process:"Event Based Gateway" as :instance
    And @invoke element:timerEvent in :instance
    And @invoke element:reminder in :instance

  Scenario: Path to Flow: Receive Response → endEvent
    When @start process:"Event Based Gateway" as :instance
    And @invoke element:Task_receive in :instance
```

Before 3.8, the events not taken were left with the status `end`; they are `cancelled` since
([Upgrade from 3.7 to 3.8](../upgrade-3.8.md)). The gateway's place among the others: [Gateways](gateways.md).

## Models to look at

`apps/testSampleApp/processes/Event Based Gateway.bpmn` and its `.feature`.

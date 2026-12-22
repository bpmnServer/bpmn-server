# Timers


![Using Modeler](images/bb-timer.PNG){align=left}

```xml
    <bpmn:intermediateCatchEvent id="Event_timer">
      <bpmn:incoming>Flow_1sg7v2d</bpmn:incoming>
      <bpmn:outgoing>Flow_1nku8og</bpmn:outgoing>
      <bpmn:timerEventDefinition id="TimerEventDefinition_07xu06a">
        <bpmn:timeDuration xsi:type="bpmn:tExpression">PT2S</bpmn:timeDuration>
      </bpmn:timerEventDefinition>
    </bpmn:intermediateCatchEvent>
```
<div style="clear:both"></div>

Every timer is saved with its case, so when the server restarts the timers go on where they were.

!!! note "Timers keep their time unless a configuration asks"
    A timer is due when its model says. `timers.forceTimersDelay` makes every timer of a case (intermediate, boundary,
    an event sub-process's start) due that many milliseconds after it starts, for tests and demonstrations: only when a
    configuration gives it (see [below](#developmenttest-environment-timer-modification)). Before 3.9.3 a
    `new Configuration({...})` with no `timers` setting had `forceTimersDelay: 1000`, so every timer fired after a second.

## Timer Types

### DateTime

A fixed date and time, on an intermediate or boundary event. The value may be an expression, worked out as the
event starts (`${data.dueDate}`).
```xml
  <timerEventDefinition>
        <timeDate>2011-03-11T12:13:14Z</timeDate>
    </timerEventDefinition>
```
### Duration

Example (interval lasting 10 days):

```xml
    <timerEventDefinition>
        <timeDuration>P10D</timeDuration>
    </timerEventDefinition>
```

### Time Cycle

Example (3 repeating intervals, each lasting 10 hours):

```xml
    <timerEventDefinition>
        <timeCycle>R3/PT10H</timeCycle>
    </timerEventDefinition>
```

Time Cycle accepts both ISO 8601 format and Cron format.

A duration or a cycle may also be an expression (`${data.wait}`), or a text with `${...}` parts (`PT${data.days}D`),
worked out as the event starts, for each case. A process's start timer is scheduled from the model, before any case
exists, so its value is written out (`R/PT1H`, a cron), not an expression.

Example for cron format:

```xml
    <timerEventDefinition>
        <bpmn:timeCycle xsi:type="bpmn:tFormalExpression">5 * * * *</bpmn:timeCycle>
    </timerEventDefinition>
```

## ISO 8601 format:
This format displays a duration in the following format: PnYnMnDTnHnMnS (or PnW) where n is the number for the corresponding interval:

Y = years

M = months

W = weeks

D = days

T = delineator between dates and times, necessary to disambiguate between months and minutes

H = hours

M = minutes

S = seconds

You can leave certain intervals off  if they don't apply, but you must include the T before any time intervals (P<date>T<time>). Valid examples include:

P3Y6M4DT12H30M5S (3 years, 6 months, 4 days, 12 hours, 30 minutes, and 5 seconds)

P3DT12H (3 days and 12 hours)

P1M (1 month)

PT1M (1 minute)

PT0S (0)

P0.5Y (1/2 a year)

PT1M3.025S (1 minute and 3025 milliseconds)


## Development/Test Environment Timer modification

`timers.forceTimersDelay` (milliseconds) makes every timer of a case due that long after it starts, without changing
the model. It is off unless a configuration gives it:

```ts

let definitionsPath = __dirname + '/processes/';
var configuration = new Configuration(
	{
		definitionsPath: definitionsPath,
		timers: {
			forceTimersDelay: 1000,
			precision: 3000,
		},
```

Without `forceTimersDelay` (no `timers`, or `timers: { precision: 3000 }`) timers run as modelled. A process's start timers are
not forced.

Two other ways change what a timer does:

- `runTimers: false` in the configuration (bpmn-web: `TIMERS=false`, see [What runs](security.md#what-runs)): a timer
  event waits until it is invoked, and no process starts on a timer.
- In a test scenario, `@stub timer:<id> with 5 seconds` gives one timer another time, for that scenario's cases only
  ([Testing](testing.md)).

## Event Types

| Event Type | TimeDate  |  Duration  | TimeCycle  | TimeCycle Repeat |
| -------------|-----------|  -------------|-----------|-------- |
| Start          | NA       | Yes            | Yes        |Default |
|Intermediate    | Yes     |Yes            |Yes        |NA |
|Boundary Event   |Yes        |Yes            |Yes        |Yes |


- A start event's timer is its process's schedule: a cycle, or a duration (a case started each time it passes). A
  date is not used on a start event.
 
- Intermediate Events are implemented as a normal event, will start the timer at start of the node and once the timer is completed the node will end.

- Start Event Timers start a new case each time they are due; the server schedules them from the models.

## Several servers, and restarts

At start, a server schedules every timer in the store: the models' start timers and the waiting timer events. It reads
the store again every `timers.pollInterval` milliseconds (default 60,000), so it also takes up timers another server
left. Before a timer fires, the server claims it through the lock store, so one server fires each timer, whichever
servers run timers. A timer whose firing failed is tried again once its claim is old (the locks' stale age).



       

# Conditional events

Status: **built** (phase 1 2026-12-07; the rest and phase 2 2026-12-12): `elements/behaviours/Conditional.ts`,
`Execution.checkConditions`, `engine.updateData` (API v3 `POST /instances/{id}/data`, the `@update` test step),
`camunda:variableName` narrowing the check, `engine.evaluateConditions` (API v3 `POST /conditions/evaluate`), the
model check, the Order on Hold sample; user docs: [docs/docs/conditional-events.md](../docs/conditional-events.md).
One change from this design: conditions are also checked when a step's data is applied (`Token.signal`), not only at
the operation's end, so a case that ends in the same operation does not cancel an event its own data fired.
Agreed 2026-12-06; open questions settled as proposed.

## What a conditional event is

A BPMN event that happens **when a condition on the case's data becomes true**, rather than when a message, a signal or
a time arrives. Nothing outside the case "throws" it: the case watches its own data, and the event fires the moment
the data makes the condition hold.

```xml
<bpmn:intermediateCatchEvent id="StockIn" name="Stock available">
  <bpmn:conditionalEventDefinition camunda:variableName="stock">
    <bpmn:condition xsi:type="bpmn:tFormalExpression" language="JavaScript">data.stock &gt;= data.quantity</bpmn:condition>
  </bpmn:conditionalEventDefinition>
</bpmn:intermediateCatchEvent>
```

The four places it can be, as BPMN defines them:

| Where | It means | Example |
|---|---|---|
| **Intermediate catch** (in the flow) | Wait here until the condition holds | An order waits until `data.stock >= data.quantity` |
| **Boundary, interrupting** (on a task or sub-process) | Stop the task when the condition holds and go another way | Approving a claim stops when `data.policyStatus == 'lapsed'` |
| **Boundary, non-interrupting** | Start a side path when it holds; the task goes on | While a project runs, `data.spent > data.budget` starts *Tell the sponsor* |
| **Event sub-process start** | Anywhere in the case, when it holds | `data.cancelled == true` cancels the case's work, whatever step it is at |
| **Process start** | Start a new case when data says so | A case starts when a monitored value crosses a line |

It is the data-driven counterpart of a timer (time) and a message (someone tells us). The same thing can be done today
only with a gateway that someone must reach, a timer that polls, or an application that throws a message when it sees
the data change.

## Why it matters

- **Models say what they mean.** "Stop approving if the policy lapses" is one boundary event, not a loop of timers and
  gateways or code in the application.
- **Catalog completeness.** It is the one BPMN event type the catalog has no sample of, because the engine cannot run it.
- **Imported models.** Camunda 7 models use conditional events; today they import and silently never fire.

## Semantics (what OWF will do)

1. **When conditions are checked.** After every operation that changes a case, inside that operation, before the case is
   saved: a start, an invoke (a task completed with data), a message or signal received, a restart, a retry, a data
   update, and the steps that run on from them (service outputs, scripts). Only the conditional events **waiting in that
   case** are checked, so the cost is a few expressions per operation; nothing polls.
2. **Becomes true, not is true.** An event fires on the change from false to true. Each waiting event remembers whether
   its condition held at the last check (`item.conditionHeld`).
   - An **intermediate** event, or an **interrupting boundary**, is checked once when it starts waiting: already true, it
     fires at once (as Camunda 7 does). Otherwise it waits for the change.
   - A **non-interrupting boundary** fires each time the condition goes from false to true, and again only after it
     has been false in between. *Over budget* tells the sponsor once, not on every step that stays over budget.
3. **Cascades settle.** A step that fires an event can change data that makes another hold. The checks repeat until
   nothing more fires, at most 10 rounds; the 11th is logged as a loop, and the operation ends there.
4. **Filter by variable** (Camunda's own `camunda:variableName`, `camunda:variableEvents`): when given, the condition is
   checked only when that field was written (`create`, `update`). It avoids needless checks and lets a model say
   "re-check when `stock` changes".
5. **Expressions** are evaluated the way a flow's condition is, through `scriptHandler.evaluateCondition`: JavaScript or
   FEEL, in the sandbox when `SCRIPT_SANDBOX` is on. A condition reads the case's data only: no services, no time.
   *Wait until a date* is a timer's job; a condition that reads `new Date()` is not re-checked as time passes, and the
   model check warns about it.
6. **Cancellation.** An interrupting boundary cancels its task, as any interrupting boundary does (its timers too). An
   intermediate conditional after an **event-based gateway** cancels the gateway's other branches when it fires, using
   the gateway's existing mechanism.
7. **Process start.** Nothing inside a case can start a new case on data, so this one needs an outside trigger.
   `engine.evaluateConditions(data, { models? })` starts each model whose conditional start event holds for that data.
   It is exposed as API v3 `POST /conditions/evaluate`. This is Camunda's `createConditionEvaluation()`. It is phase 2.
8. **Multi-server.** Checks run inside the operation, under the case's lock, so two servers never check the same case
   at once. Nothing is scheduled, so there is no shared poller to coordinate.

## What changes, where

| Part | Change |
|---|---|
| `bpmn-server` `elements/behaviours/Conditional.ts` (new) | The behaviour of `bpmn:ConditionalEventDefinition`: on start, evaluate, then `wait` or `continue`. It holds the condition, the variable filter and `conditionHeld` |
| `engine/Execution.ts` | `checkConditions()`: after each operation's work and before `save()`, beside the existing `checkEnd()`. It finds the waiting conditional items and fires those that changed to true (`signalItem`), up to 10 rounds |
| `engine/DataHandler.ts` | Records which fields an operation wrote, for the variable filter |
| `elements/NodeLoader.ts`, `Events.ts` | The event types take the behaviour: catch, boundary (both kinds), event sub-process start, process start |
| `server/Engine.ts` | `updateData(itemQuery or instanceQuery, data)`: a data-only change that checks conditions. It is needed so an application can change data without completing a task. Phase 2: `evaluateConditions(data)` |
| `verifyModel` | Errors: a conditional event without a condition. Warnings: a condition that reads time (`new Date`, `Date.now`), or a variable filter naming a field no form or output writes |
| Model editor | Drop the *unsupported* warning. The properties panel edits the condition and the variable filter. The Report and the popups show the condition |
| Rationale | *'Stock available' fired: `data.stock >= data.quantity` became true (stock 12, quantity 10)*; *checked, still false (stock 4)* |
| Testing (Gherkin) | Nothing new for most tests: completing a task with data fires what it should. New step: `@update :i` with a data table, the data-only change |
| Simulate | Shows it as any event: waits (orange), then fires |
| Docs | `docs/docs/conditional-events.md`; features.yaml moves it from *not supported* to supported |

## Tests (the rules to probe)

- An intermediate event: already true when reached, it passes at once. False, it waits; an invoke that makes it true
  fires it, in the same operation.
- An interrupting boundary cancels its task and takes its own path, and the task's timers are cancelled.
- A non-interrupting boundary: false → true fires once; staying true fires nothing more; true → false → true fires again.
- An event sub-process with a conditional start: in any step, `cancelled = true` runs it.
- After an event-based gateway: the conditional fires first, so the timer and message branches are cancelled.
- A cascade: event A's path sets data that fires B in the same operation. A loop is stopped at 10 rounds and logged.
- The variable filter: a write to another field does not re-check the condition.
- A condition that throws (a bad expression) does not fire: the Rationale says why, and the case goes on.
- Two servers on one database: an invoke on either one fires the event once (case lock).
- A Camunda 7 model with conditional events imports and runs.

## A catalog sample (once built)

**Order on Hold**: an order waits at *Stock available* (intermediate, `data.stock >= data.quantity`) while a
non-interrupting boundary on *Pick* tells the customer when `data.delayDays > 3`. An event sub-process cancels the order
whenever `data.cancelled == true`. Its scenarios exercise each rule above.

## Phases and effort

1. **Phase 1:** intermediate, boundary (both kinds) and event sub-process start; `checkConditions`; `updateData`; the
   model check; the editor; docs; tests; the catalog sample. About 3 to 4 days.
2. **Phase 2:** the process start with `evaluateConditions` and the API. About 1 day.

## Questions (settled 2026-12-06, as proposed)

- Should `updateData` be open to everyone who can see the case, or only to its task holders and the application's
  service key? The proposal is the application's service key and administrators, the same as `raiseError`.
- Should FEEL be the default language for a condition written without one, as a Camunda 8 import expects, or JavaScript,
  as OWF's own models write it? The proposal is the same rule as a flow's condition.

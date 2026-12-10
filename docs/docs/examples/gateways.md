# Gateways

A gateway splits a process into branches, or brings branches back together. The symbol says which kind it is, and the
same symbol behaves differently depending on whether paths leave it (splitting) or arrive at it (joining).

| Gateway | Splitting: which paths are taken | Joining: what it waits for |
|---|---|---|
| **Exclusive** (XOR) ![exclusive](../bpmn/BPMN_exclusive_gateway-59x59.png) | One. The first path whose condition is true; the one with no condition if none is | Nothing: each branch passes through by itself, as it arrives. Nothing is cancelled |
| **Inclusive** ![inclusive](../bpmn/BPMN_inclusive_gateway-59x59.png) | Every path whose condition is true | The branches still on their way to a flow into it that has no token yet |
| **Parallel** ![parallel](../bpmn/BPMN_parallel_gateway-59x59.png) | All of them, with no conditions | A token on every flow into it |
| **Event-based** ![event-based](../bpmn/BPMN_event_based_gateway-59x59.png) | It waits. Each path begins with an event, and the first event to happen wins; the others are cancelled | The first branch to arrive |

## An exclusive gateway: one path

Each path leaving it carries a condition, and the first true one is taken. Give one path no condition, so that
something always happens:

```xml
<bpmn:exclusiveGateway id="LongLeave" name="More than five days?">
  <bpmn:outgoing>ToApprove</bpmn:outgoing>
  <bpmn:outgoing>ToAutoApprove</bpmn:outgoing>
</bpmn:exclusiveGateway>

<bpmn:sequenceFlow id="ToApprove" sourceRef="LongLeave" targetRef="Approve">
  <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="JavaScript">data.days &gt; 5</bpmn:conditionExpression>
</bpmn:sequenceFlow>
<bpmn:sequenceFlow id="ToAutoApprove" sourceRef="LongLeave" targetRef="AutoApproved" />
```

A condition is JavaScript over the case's data unless it says `language="FEEL"`: see
[Conditional flow](conditionalFlow.md) and [Scripting](../scripting.md). When no condition is true and no path is
unconditional, the case stops there, and the model's checks warn about it before it runs.

## A parallel gateway: every path, then wait for them all

Two parallel gateways are used together: one to split, one to join. The branches run independently, and the join
waits until every one of them has arrived: until each flow into it has a token.

```xml
<bpmn:parallelGateway id="split" />           <!-- two or more outgoing flows -->
<bpmn:parallelGateway id="join" />            <!-- the same number incoming -->
```

A branch that waits at a user task holds the join until that task is done. A branch that can end somewhere else (a
choice that leads elsewhere, a boundary event that interrupts it) leaves the join waiting for ever: use an inclusive
join there. A loop back into a parallel gateway does the same, as the loop's flow has no token on the first pass:
merge the loop with an exclusive gateway first.

## An inclusive gateway: some paths

It splits like an exclusive gateway, except that **every** true condition is taken, so two or three branches may run.
Joining, it waits for the branches that are actually running, not for every path drawn: for each branch that can still
reach one of its flows that has no token yet, and none that has one. A branch that could only come back round a loop
onto a flow that already has a token is not waited for; when it comes, the join goes on again. A path through a
boundary event counts, and a join inside a sub-process sees only the branches of that sub-process.

## When branches meet: BPMN's rules (from 3.8)

From 3.8, converging gateways follow BPMN 2.0 (section 13.3), with no setting to choose:

| Join | Before 3.8 | From 3.8 |
|---|---|---|
| Exclusive merge | The first branch racing to it went on; the others were cancelled | Each branch passes through; nothing waits, nothing is cancelled |
| Inclusive join | Waited for every live branch that could reach it, by any path | Waits for a branch only while it can reach a flow with no token yet and none that has one (table 13.3) |
| Parallel join | Waited for the live branches that could reach it | Waits for a token on every flow into it |

Firing, a join takes one token from each flow that has one: a second token on the same flow waits, and fires the join
again. A join that fires while another branch of the same split is still running goes on with its own branch; the
split's branches come together where the last of them arrives.

A model that relied on the old rules is changed instead. The model check says where:

| Check | What it means | The change |
|---|---|---|
| `parallel-join-may-wait` (warning) | A choice can leave a flow into a parallel join without a token: it would wait for ever | An inclusive join |
| `parallel-join-loop` (warning) | A loop comes back into a parallel join: its flow has no token on the first pass | An exclusive merge before it |
| `exclusive-merge-concurrent` (warning) | Branches can reach an exclusive merge at once: what follows runs once for each | An inclusive or parallel join, to run it once |
| `inclusive-join-loop` (information) | A branch can reach the join by a flow another branch brings a token to: the join no longer waits for it | Nothing, if going on sooner is right |

`docs/specs.yaml` has each rule, with its tests (`exclusive-merge-pass-through`, `inclusive-join-waits`,
`inclusive-join-loop`, `parallel-join-every-flow` and the others in the gateways area).

## An event-based gateway: whichever happens first

Every path out of it starts with a catching event: a message, a timer, a signal. The case waits at the gateway, and
the first event to happen takes its path. The others are cancelled, so a timer makes a deadline:

- a message arrives first: the process continues along the message's path;
- nothing arrives before the timer: the timer's path is taken instead.

[Event-based gateway](ebg.md) shows one, with the model that tests it.

## What the Rationale says

A gateway records its decision in the case's Rationale, so the reason a branch was taken is not a guess:

- splitting: which paths were taken, and which conditions were true or false;
- joining: how many branches it is still waiting for and where they are (a parallel join: how many of its flows have
  a token);
- an exclusive merge: that each branch passes through, and where the others still on their way are.

## Models to look at

In the sample application's `apps/testSampleApp/processes/`, each with its `.feature` tests:

| Model | Shows |
|---|---|
| `leave-request.bpmn` | An exclusive gateway on the number of days |
| `Buy Used Car.bpmn` | An inclusive split and join that skip steps not needed |
| `Multi-Approval.bpmn` | Parallel branches joined again |
| `Event Based Gateway.bpmn` | An event-based gateway with a timer as the deadline |

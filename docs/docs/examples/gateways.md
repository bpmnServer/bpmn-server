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
unconditional, the gateway fails as a step does: its item's status is `error` (`NO_WAY_OUT`), the call that reached it
fails with the reason, and once the data is fixed (`engine.updateData`) a retry looks again. The model's checks note such a
gateway before it runs (`no-default-flow`, as information). (Before 3.9 the case ended there, as if it had finished.)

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

Branches that run at once go on in no set order, as BPMN has it, and the same holds for an activity with two
outgoing flows. Each step saves the case before its work, and while one branch waits for that save another goes on, so
which gets further first depends on how long the saves take. An interrupting event (an error caught by an event
sub-process, a boundary event) cancels what is still running when it comes; a branch that had already ended stays
ended. A model, or a test of it, that needs one branch done before another should say so with a join, not count on
the order.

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
| `exclusive-merge-concurrent` (warning) | Branches can reach an exclusive merge at once: what follows runs once for each | An inclusive or parallel join, to run it once; for "the first one wins", a sub-process ended by a terminate end event (below) |
| `inclusive-join-loop` (information) | A branch can reach the join by a flow another branch brings a token to: the join no longer waits for it | Nothing, if going on sooner is right |

Each firing of a join is one item in the case's history, with the first arrival's start, whichever branch goes on.

**The first one wins.** An exclusive merge no longer cancels the branches behind the first. To let the first approval
(or reply, or result) end the others, put the branches in a sub-process and end each with a terminate end event: the
first to reach it ends that sub-process only, cancelling what still waits in it, and the flow after the sub-process
goes on (`Complex Approval Process.bpmn` does this for three stages). When the branches are one task for a list of
people, a multi-instance task with a completion condition of one does the same.

The model check (see [Checking a model](../verify.md#the-join-checks-are-an-estimate)) is an estimate, not a proof.

`docs/specs.yaml` has each rule, with its tests (`exclusive-merge-pass-through`, `inclusive-join-waits`,
`inclusive-join-loop`, `parallel-join-every-flow` and the others in the gateways area).

## An event-based gateway: whichever happens first

Every path out of it starts with a catching event: a message, a timer, a signal. The case waits at the gateway, and
the first event to happen takes its path. The others are cancelled, so a timer makes a deadline:

- a message arrives first: the process continues along the message's path;
- nothing arrives before the timer: the timer's path is taken instead.

[Event-based gateway](ebg.md) shows one, with the model that tests it.

## A complex gateway: enough of the branches, then the rest (from 3.9.3)

A complex gateway joins when its **activation condition** holds over the branches that have arrived, not when all of
them have: two approvals of three, the first answer of several. It reads the tokens on its incoming flows:

- `item.activationCount`: how many have arrived, in all;
- `item.activationCounts`: how many by incoming flow, by the flow's id (`item.activationCounts['fromLegal']`).

```xml
<bpmn:complexGateway id="TwoOfThree">
  <bpmn:activationCondition xsi:type="bpmn:tFormalExpression">${item.activationCount >= 2}</bpmn:activationCondition>
</bpmn:complexGateway>
```

It works in two phases (BPMN 13.3.5, table 13.5):

1. **Waiting for start.** When the condition holds, the gateway takes the branches that have arrived and goes on by
   every outgoing flow whose condition holds, or the default flow when none does. With none and no default, the step
   fails, as an exclusive gateway's does.
2. **Waiting for reset.** The branches still on their way arrive at it and wait. When the last of them has arrived,
   or none can arrive any more, the gateway takes them and goes on by the outgoing flows whose conditions hold then,
   and by none if none does. Then it waits for start again.

The outgoing flows' conditions can tell the phases apart by `item.waitingForStart`: `true` when the gateway activates,
`false` at the reset. A flow with no condition is taken in both, so a gateway that should go on once gives its flow
the condition `${item.waitingForStart}`.

Without an activation condition, the gateway joins as an inclusive gateway does, once every branch that can arrive
has. A reset with no branch left to take goes on by no flow. Both rules are OWF's own: BPMN leaves the first open,
and in the second it would evaluate the outgoing flows again. The phase the gateway is in is saved with the case, so
another server, or the same one after a restart, goes on from the right phase.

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
| `Complex Approval Process.bpmn` | Stages where the first approval wins: sub-processes ended by a terminate end event |
| `Event Based Gateway.bpmn` | An event-based gateway with a timer as the deadline |

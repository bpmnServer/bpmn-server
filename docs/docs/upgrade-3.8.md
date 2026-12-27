# Upgrading from 3.7 to 3.8

For an application on bpmn-server and bpmn-web 3.7.5 or 3.7.6. Your models, running cases, users and settings carry
over. What needs attention is how some models run: **converging gateways follow BPMN's rules**, with no setting to keep
the old behavior. Run the model check before you start: it names the gateways whose behavior changes. Read
[What changes behavior](#what-changes-behavior) first; the rest is a checklist.

## Before you start

1. **Back up** the database (`mongodump`, or a copy of the SQLite file), the models folder (commit it) and `.env`.
2. **Node.js 20 or later** (22.13 or later for a SQLite database), as before.
3. **Check your models against 3.8's rules** after the upgrade, before you start cases on them: `npm run verify`. The
   warnings `parallel-join-may-wait`, `parallel-join-loop` and `exclusive-merge-concurrent` mark the gateways that run
   differently (below).
4. **Finish the cases waiting at a parallel join** that a branch can bypass ([Cases already running](#cases-already-running)).

## Upgrade

The packages move together:

```sh
npm update bpmn-server bpmn-web bpmn-mcp      # and bpmn-client, if your code uses it
npm run verify                                # your models, against 3.8's checks
npm test                                      # your scenarios
npm start
```

## What changes behavior

| Change | Who it affects | What to do |
|---|---|---|
| **An exclusive merge lets each branch through by itself.** Until 3.8 the first branch to reach it went on and the others were cancelled. Now nothing is cancelled and what follows runs once for each branch that arrives. | Models where parallel branches meet at an exclusive gateway. The check warns: `exclusive-merge-concurrent`. | If the first branch should win, end the branches in a sub-process with a terminate end event ([Gateways](examples/gateways.md)). If what follows should run once, make the merge an inclusive gateway. |
| **A parallel join waits for a token on every incoming flow.** Until 3.8 it waited only for the live branches that could reach it, so a branch that ended elsewhere let it go on. Now that join waits, as BPMN has it. | Models where a branch can bypass a parallel join (an end event, a boundary event, a gateway). The check warns: `parallel-join-may-wait`, `parallel-join-loop`. | Make the join an inclusive gateway, which waits only for the branches that can still reach it. |
| **An inclusive join waits for a branch only while it can reach a flow with no token yet.** A branch that can come back round a loop no longer holds it; it fires the join again when it arrives. | Models with a loop back before an inclusive join. The check says so: `inclusive-join-loop` (information). | Usually nothing; check the scenarios that go round the loop. |
| **A step cut short is `cancelled`, with its `endedAt`.** A boundary event that never fired, the events an event-based gateway did not take, a step ended by a boundary event or a sub-process's end: until 3.8 they were `end` with no `endedAt`. | Code and scenarios that read an item's status; reports that counted such steps as done. | A scenario that checked `status is "end"` for such a step checks `"cancelled"`. |
| **A sub-process's data is its parent's.** What a sub-process run once sets is read after it by name (`data.approved`); until 3.8 it was under the sub-process's id (`data.<id>.approved`). Loops and multi-instance runs keep their own scopes. | Models and code that read `data.<sub-process id>`. | Read the name itself. A reference by the id still reads the value when the data has nothing of that name. Cases already running keep their scopes. |
| **bpmn-server has no add-ons; bpmn-web houses them.** Assignment, Notification, Access Control, Labels, Forms, Modeling and AI moved to bpmn-web. | Code that imports them from `bpmn-server` (`SecurityPolicy`, `notificationsOf`, `applyPolicy`, `enabledAddOns`, `addOnManifests`, ...). An application on bpmn-server alone. | Import them from `bpmn-web`. An application on bpmn-server alone gives its add-ons in its configuration (`addOns: () => [...]`). |
| **Policies are one add-on.** Assignment, Notifications, Access Control and the work rules are parts of `policies`; `assignment`, `notification`, `security` and `rules` in `app-config.json` mean it. | Code that lists the add-ons (`enabledAddOns()`, `addOnManifests()` name `policies`). | Nothing for models: the decision tables of before (`owf:assignmentPolicy`, `owf:notificationPolicy`, `owf:securityPolicy`) still work. |
| **A model's `<Model name>.rules` is no longer read.** | Only the work rules' first form, never released. | A policy is `policies/<Name>.rules`, attached with `owf:policy` ([Policies](add-ons/policies.md)). |

The changelogs have every change: [bpmn-server](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-server/CHANGELOG.md),
[bpmn-web](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-web/CHANGELOG.md),
[bpmn-client](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-client/CHANGELOG.md).

### An application made by `init` before 3.8

`npx bpmn-server init` before 3.8 gave the sample *Buy Used Car* an inclusive split (`gateway_1`) and a **parallel**
join (`gateway_2`). Under 3.8 that join waits for all three of its flows, and only one or two ever come: the case stops
before *Drive*, and the model's own scenarios fail with `task_Drive found 0 items`. `npm run verify` warns
`parallel-join-may-wait gateway_2`. Make `gateway_2` an inclusive gateway (in the modeler, or `bpmn:parallelGateway` to
`bpmn:inclusiveGateway` in the file), as 3.8's `init --sample` does. Do the same for any model of yours that took this one as its start.

Since 3.8, `npx bpmn-server init` makes the one-model Hello application by default; `--sample` makes the sample
application (Buy Used Car, Leave Application and the others) as `init` did before. An application already made is not
touched.

## Cases already running

A case waiting at a step goes on under 3.8's rules from its next step. A token saved before 3.8 has no record of the flow
it arrived by; it is worked out from its path. A case waiting at a join that 3.8 reads differently (above) may go on, or
wait, where 3.7 would not have.

**Finish cases that are waiting at such a join before you upgrade.** A case whose tokens wait at a parallel join that
`parallel-join-may-wait` names does not move on after the upgrade, even once the model is fixed and the server
restarted: the join it waits at is in the case as it was saved. `restart` on the join's item does not release it (the
join has no save point). Completing the join's waiting item does release it, but each waiting token fires: the step
after the join can start more than once. Check the case and end the extra step.

## How this upgrade was tested

An application made by `npx bpmn-server@3.7.6 init` on MongoDB, with three cases left waiting (Buy Used Car at a task
before the join and after one branch; Leave Application at Approve, with its reminder timer), upgraded to the 3.8.0
packages:

- The server started on the 3.7 database; every case read back. Leave Application's Approve completed and the case ended.
- `npm run verify` warned only `parallel-join-may-wait gateway_2` on Buy Used Car; its two scenarios failed as above.
  With `gateway_2` inclusive, verify was clean, all scenarios passed (15, one `@integration` skipped), and a case
  waiting before the join went through it to *Drive*.
- The case already waiting at the old parallel join stayed there; completing the join's item released it, with *Drive* twice.

## After the upgrade

1. Run `npm run verify` and read each warning named above, on the gateway it names.
2. Run your scenarios (`npm test`). A scenario that relied on an exclusive merge cancelling a branch, or on a parallel
   join going on without one, fails: change the model as the table says, or the scenario where the new behavior is right.
3. Open a case that was running and complete its next step.

## If you must go back

Restore the database backup and the models folder, and install 3.7.6 again. A case that went on under 3.8 is in the
state 3.8 left it.

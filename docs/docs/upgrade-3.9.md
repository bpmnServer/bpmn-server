# Upgrading from 3.8 to 3.9

For an application on bpmn-server and bpmn-web 3.8. Your models, running cases, users and settings carry over. What
needs attention is how some models run: **3.9 follows BPMN where 3.8 did not**, with no setting to keep the old
behavior. An event sub-process interrupts its scope unless it says otherwise, and a failure nothing handles (a BPMN
error nothing catches, a gateway with no way out) stops the case at the failed step instead of ending it as if it were
done. Read [What changes behavior](#what-changes-behavior) first; the rest is a checklist.

This page covers 3.9.1, 3.9.2 and what the changelogs list for the next release, 3.9.3 (marked so below).

## Before you start

1. **Back up** the database (`mongodump`, or a copy of the SQLite file), the models folder (commit it) and `.env`.
2. **Node.js 20.11 or later** (22.13 or later for a SQLite database). 3.9.3 says so in `engines`; it said 20.0, but the code already needed 20.11 (`import.meta.dirname`).
3. **Find the models the changes reach** (the table below): event sub-processes, error end events, exclusive gateways
   without a default flow, and scripts or services that throw a BPMN error nothing catches.

## Upgrade

The packages move together:

```sh
npm update bpmn-server bpmn-web bpmn-mcp      # and bpmn-client, if your code uses it
npm run verify                                # your models, against 3.9's checks
npm test                                      # your scenarios (an application made with --sample; else the Test tab's Run all)
npm start
```

## What changes behavior

| Change | Who it affects | What to do |
|---|---|---|
| **An event sub-process interrupts its scope** (3.9.1), as BPMN's `isInterrupting` (default true) says: when it starts, the rest of its scope (the process, or its sub-process) is cancelled, and the scope completes when the handler does. An error start always interrupts. Before, every event sub-process ran beside the main flow. | Models with an event sub-process started by a message, a timer, a signal, an escalation or a condition, whose handler should run beside the main flow. | Put `isInterrupting="false"` on that event sub-process's start event: it then runs beside the main flow, and the case waits for both ([Errors and escalations](examples/error_events.md#interrupting-or-beside-the-main-flow)). |
| **A BPMN error nothing catches fails its step** (3.9.1): a task whose service or script raises it (`bpmnError`) is `error` with the code, and the call fails with it. Before, the case ended `end`, as if it had finished. A call activity whose called case raises one fails so. | Models whose services or scripts return a `bpmnError` with no error boundary event or event sub-process to catch it. | Catch it where the process should go on; otherwise the step waits for an administrator's **Retry** (`engine.retry`) once the cause is fixed. |
| **An error end event nothing catches fails the case** (3.9.2): its item is `error` with the code, retriable after a fix, and the case is no longer ended. `engine.start` and `engine.invoke` reject with the error. | Models that end a path with an error end event and nothing to catch it, as a way of ending. | End the path with a plain end event, or catch the error ([Errors and escalations](examples/error_events.md)). |
| **An exclusive gateway with no way out fails** (3.9.1): with no condition true and no default flow, its item is `error` (`NO_WAY_OUT`), retriable once the data is fixed. Before, the case ended there. | Exclusive gateways with no default flow. The model check notes them (`no-default-flow`, information). | Mark one flow as the default flow ([Gateways](examples/gateways.md)). |
| **A failed step leaves the case's data as it was before it** (3.9.1): what its work changed before it threw is undone, so a retry runs as the first try did. | Scripts and services that change the data, then fail. | Nothing: a retry no longer counts twice. |
| **A step whose end fails stops the case as failed** (3.9.1): when a waiting step is cancelled (a terminate end event, a sub-process cut short) and its end listener throws, the step is `error` and the call fails. Before, it was logged and the case went on. | End listeners that can throw. | Make the listener not throw, or fix what it needs. |
| **A sub-process completes when its last branch ends** (3.9.1), as a process does. Before, the first end event reached ended it and cancelled its other branches. | Sub-processes whose parallel branches end in separate end events. | If the first branch to finish should end the sub-process, end it with a terminate end event. |
| **A boundary event's end listeners run when it fires**, once (3.9.2); a boundary event cancelled because its activity ended first no longer runs them. It was the other way round. | End listeners on boundary events. | Check what such a listener does: it now runs when the event fires. |
| **A sequence flow's `take` listener runs** (3.9.2), as the flow is taken; it was read and never run. | Models that carry `camunda:executionListener event="take"`. | Check the script: it runs now. |
| **A step that fails as it starts is the failed item** (3.9.3): an input parameter that cannot be evaluated, or an enter or start listener that throws, leaves the item `error` with why (`statusDetails.failedAt: 'start'`), and the case is saved there; `engine.retry` runs the whole step again once the data is fixed. Before, the call failed and could leave the case saved part-way, with nothing to invoke or retry. | Code that handled such a failure. | Nothing for models; a retry now works ([Execution](execution.md)). |
| **A signal reaches every receiver when one fails** (3.9.3), and so does `evaluateConditions`: each is reached, then the call fails with one `BroadcastError` (exported) whose `failures` and `reached` say which. Before, the first receiver that failed stopped the rest. | Code that throws signals and handles their errors. | Catch `BroadcastError` where you need to know which receivers failed ([Signals](examples/signal-throw-catch.md)). |
| **Link events and the complex gateway run** (3.9.3). In 3.9.2 the model check refused them (`unsupported-element`); in 3.8 they ran as plain steps. | Models with link events or a complex gateway. | Check them against [Link events](examples/link-events.md) and [Gateways](examples/gateways.md). The check reports a link throw with no catch (`link-unmatched`) and two catches of one name (`link-duplicate`). |
| **An ad hoc sub-process reads `ordering` and `cancelRemainingInstances`** (3.9.3): `Sequential` runs one activity at a time; `cancelRemainingInstances="false"` leaves running activities to finish when the completion condition holds. Both were ignored. | Ad hoc sub-processes that set either attribute. | Check they run as the attributes say ([Ad hoc sub-process](examples/adHoc.md)). |
| **A `#` in a script's text is kept** (3.9.3): every script lost the first `#` anywhere in its text, a string's included (`'#urgent'` saved `urgent`). Only a `#` that starts the script is left out now. | Scripts with a `#` in them. | Nothing, unless a script relied on it being dropped. |
| **A `camunda:script` input or output parameter of several statements works** (3.9.3): its value is the last statement's, or what its own `return` gives. It threw a SyntaxError. | Parameters written as scripts. | Nothing. |
| **`engine.upgrade` leaves the ended cases** (3.9.3): it moves only the cases that have not ended, as `upgradeRunning` does, and answers only their ids. Both are refused while the server stops. | Code that calls `engine.upgrade`, the API's `upgrade`, or `scripts/upgradeInstances`, and read what it answered. | Expect only running cases in its answer. |
| **`engine.upgrade` goes on past a case it cannot move** (3.9.3): a case whose lock it cannot have in time, or that the store refuses, no longer stops the rest. All moved: it answers their ids, as before. Some not: `{ errors, upgraded, failed }`; `errors` is still an Error, now naming each case and why; `upgraded` the ids moved; `failed` each case and why, as data. It answered `{ errors }` at the first failure, with no ids. | Code that reads `errors` from `engine.upgrade` or the API's `upgrade`. | Nothing to change to keep working; read `upgraded` and `failed` to know which. |
| **A form field shown by who the task is given to keeps its rules at completion** (3.9.3): a field whose `owf:showIf` reads `assignee` was checked at completion as if the task were given to no one, so its `required` was skipped. | Forms with `owf:showIf` on `assignee`. | Completing such a task without the field is now refused (`FORM_INVALID`). |
| **A refused request for an action link answers `400`** (3.9.3), or `403 GROUP_REFUSED`, with its own code (`BAD_OPERATION`, `BAD_USER`, `BAD_GROUPS`, `BAD_EXPIRY`). It answered `500 TASK_FAILED`. | Code that makes action links (`POST /api/v3/endpoints`). | Read the code instead of treating a refusal as a server failure. |
| **A task given to someone is completed only by them or an administrator** (3.9.3): `api.engine.invoke` on a waiting task whose `assignee` is another user is refused with `NOT_ASSIGNEE` (403 in the APIs). A task given to no one is completed, as before, by anyone who sees it. Before, a candidate completed a task assigned to someone else. | Applications where candidates complete tasks someone else holds. | Claim the task first (`api.engine.assign`), or complete it as an administrator. See [What a user may see and complete](security.md#what-a-user-may-see-and-complete). |
| **`addOns` in `app-config.json` adds to the defaults** (3.9.3): `["endpoints"]` turns endpoints on and keeps the add-ons on by default; `"-labels"` turns a default off. Before, the list was every add-on that ran. A list that leaves out a default now leaves it on, and the server warns at start. | Applications with an `addOns` list in `app-config.json`. | Turn a default off with `"-name"`. Settings ▸ Add-ons writes the new form. See [Add-ons](integration-settings.md#add-ons-on-and-off). |
| **No CORS unless `ITSM_HOST` is set** (3.9.3): with it unset, no other site's pages may call the server from a browser. Before, unset allowed any origin. | Pages on another site that call the server. | Set `ITSM_HOST` to that site's origin. |
| **Timers keep their time unless a configuration forces them** (3.9.3): `new Configuration({...})` with no `timers` no longer gives `forceTimersDelay: 1000`. bpmn-web was not affected. | Applications and tests that embed the engine with a `Configuration` of their own and rely on timers firing after a second. | Give `timers: { forceTimersDelay: 1000, precision: 3000 }` in the configuration of the tests that want it. |
| **A separate engine listens on this machine only** (3.9.3): the sample application's and the HR demo's `engine.ts` default to `127.0.0.1`, as `ENGINE_LISTEN`'s description always said; they listened on every address. | A separate engine reached from another machine or container. | Set `ENGINE_LISTEN=0.0.0.0` (or the address) where it runs. |
| **A page's `panels` switches apply** (3.9.3): `"panels": { "diagram": false }` takes the panel out of the page, and `caseList.columns` and `items.columns` choose the columns a person sees until they choose their own. Before, both were read and ignored. | Page files (`pages/*.page.json`) that set them. | Check that the panels and columns they set are the ones you want. |

Fixed in 3.9 as well: a repeating boundary event no longer outlives its task (3.9.1); a message, timer or signal start
in an event sub-process waits for its event instead of firing when its scope starts (3.9.1); an event-based gateway
with more than one flow in is a merge, so a loop back into it waits for its events again; a case ends when a signal
thrown on one branch ends its last branch; `camunda:variableName` in a loop's run sees a change of the process's field
(3.9.3); `engine.startEvent` naming an event the case waits at no longer fails when that ends the case (3.9.3).

## New in 3.9

- **Conditional events run** (bpmn-server): an intermediate catch event, a boundary event or an event sub-process start
  that waits until a condition on the case's data holds; `engine.updateData` changes a case's data and checks them. See
  [Conditional events](conditional-events.md).
- **`engine.stuckJoins`** (3.9.2) lists the running cases held at a join nothing can reach any more; API v3's
  `GET /instances/stuck-joins` and `BPMNClient3.instances.stuckJoins` answer the same (3.9.3).
- **A service a decision calls reads its context** (3.9.3): `currentContext()`, kind `dmn`, in a DMN table's cell or a
  policy's.
- **bpmn-web:** sign in with Google (`GOOGLE_CLIENT_ID`); `GUEST_ACCESS=viewer`, a visitor who sees what a designer
  sees and changes nothing; `READ_ONLY_EXCEPT_GROUP`, the group that may still change things on a read-only server
  ([Environments](environments.md)); the Workload API (`GET /api/v3/workload`); the model editor offers a flow's `take`
  script and shows the field a conditional event waits on.

What moved in bpmn-web: **a case's page has no Playground**; it is a designer's, from Design
(`/dashboard/playground?instance=<id>` still takes a case). **Performance is called Analytics** in the menus and the
page; its address (`/dashboard/performance`), API v3's `/performance/*` and `PERFORMANCE_GROUPS` keep their names.

The changelogs have every change: [bpmn-server](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-server/CHANGELOG.md),
[bpmn-web](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-web/CHANGELOG.md),
[bpmn-client](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-client/CHANGELOG.md). Each rule the
engine follows, with the tests that verify it, is in [the specs](specs.md).

## Cases already running

The engine's rules apply to what runs after the upgrade, in the cases already running too: an event sub-process that
starts after it interrupts, a gateway with no way out reached after it fails, an error nothing catches raised after it
stops the case at its step. What already happened stays as it is: a case that 3.8 ended `end` on an uncaught error
stays ended.

A step 3.9 marks `error` waits for a fix and a **Retry**: its case's page shows **failed at** the step and why, and an
administrator's **Retry** runs it again (`engine.retry` from code). See [Execution](execution.md).

## After the upgrade

1. Run `npm run verify` and read what it says of the gateways and the link events.
2. Run your scenarios. A scenario that expected a case to end on an uncaught error, at an exclusive gateway with no way
   out, or with an event sub-process running beside it, fails: change the model as the table says, or the scenario
   where the new behavior is right.
3. Open a case that was running and complete its next step.

## If you must go back

Restore the database backup and the models folder, and install 3.8 again. A case that went on under 3.9 is in the
state 3.9 left it.

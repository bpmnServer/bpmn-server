# Change Log
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

<!---
your comment goes here
and here
-->
## [Unreleased]
### Added
- **Mocks: services answered by JavaScript beside the model** (docs/docs/mocks.md, design docs/design/model-mocks.md).
  `<model>.mocks.js` beside a model, and `common.mocks.js` for every model of the folder, hold plain functions named as
  the services the model calls: a dotted name through objects, any name (a connector's operation too) through an object
  called `mocks`. A service call is answered by the first of: the scenario's `@stub`, the model's mock, the host's
  service (the delegate's, or a connector), the common mock. A mock gets copies of the input and the case's data, and
  keeps what it needs between calls in its own JSON data file, `mock-data/<model>.json` (`mock-data/common.json` for
  the common mocks), given to it as `store` and written back when changed; it runs in the script sandbox; the run's decisions say which mock answered. Mocks answer only where
  `APP_ENV` is development or test, and not with the new configuration field `mocks: false`; elsewhere the files are
  ignored and the server says so once. Nothing changes for a server without mock files. Specs `mocks-answer`,
  `mocks-order`, `mocks-copies`, `mocks-data-file`, `mocks-sandboxed`, `mocks-in-production`.
- **A service a decision calls reads its context** (specs round 15, `context-dmn-kind`): `appServices.x(...)` in a DMN
  table's cell, a business rule task's or an assignment, security or notification policy's, is called with the cell's
  arguments as before, and reads the decision's context, kind `dmn` (the decision, the policy, its input, the item or
  instance it was called from), with `currentContext()`, exported by bpmn-server. The dmn kind the docs listed was not
  made before. `DMNEngine` takes `from` and `policy` options for it.
Specs round 12, the two elements the model check reported unsupported (discussion #313):
- **Link events run.** A link throw event goes on at the link catch event of its name (or its `target`), in its own
  process or sub-process, as by a sequence flow; the catch does not wait. The model check reports a throw with no such
  catch (`link-unmatched`) and two catches of one name (`link-duplicate`). See docs/docs/examples/link-events.md.
- **The complex gateway runs** (BPMN 13.3.5): it joins when its `activationCondition` holds over the branches that
  have arrived (`item.activationCount`, `item.activationCounts[flow id]`), then waits for the rest and resets; its
  outgoing conditions see `item.waitingForStart`. Without an activation condition it joins as an inclusive join. Its
  phase is saved with the case. See docs/docs/examples/gateways.md.
- The model check no longer reports `unsupported-element`: a model that relied on that error to refuse these elements
  now runs them.

### Fixed
- **`engine.upgrade` goes on past a case it cannot move** (round 24 of the specs review, `specs-24-engine-calls`). The
  first case the store refused stopped the rest, and the answer `{ errors }` named neither it nor the cases already
  moved; a case another call held past the lock's wait threw out of the call part-way. Now every other case moves, and
  the answer is the ids as before when all moved, else `{ errors, upgraded, failed }` (`errors` an Error naming each).
- **The outbox (round 23 of the specs review, `specs-23-outbox`):**
  - An entry given up (`dead`) stays in its case for **Retry**. The outbox's next pass took it out, so Retry on the
    Messages page answered "It will be delivered again" and nothing was sent. Retry now answers false when the entry is
    no longer in its case: discarded, or given up before this release.
  - **Discard** takes an entry with a status out of its case too, as it already did one with none: given up for good.
  - The pass reads its 100 cases after the last one it read, by id, then from the start. It read the same first 100 each
    time, so while those waited for their retry (a receiver down for hours), an entry in any other case left by a
    stopped server was never delivered.
  - The pass answers how many entries it sent itself: one already sent, written back into its case by a save, was
    counted again.
- **A form field shown by who the task is given to keeps its rules at completion** (found by the documentation review):
  `owf:showIf` reading `assignee` decided whether the field was shown, but completion checked the field as if the task
  were given to no one, so such a field's `required` was skipped.
- **The Hello application has `npm test`** (`init`'s default): `test/features.ts` runs every model's `.feature` in
  memory, as the sample's does; it had none, and `npm test` answered "Missing script".
- **`engines` says Node.js 20.11**: the code uses `import.meta.dirname`, which 20.0 to 20.10 do not have.
- **`IAppContract` declares `itemSync` and `vocabulary`**, which bpmn-web's add-ons read from `app-contract.json`.
- **The sample application's and the HR demo's separate engine listen on this machine only** (`127.0.0.1`), as the
  settings say; they listened on every address unless `ENGINE_LISTEN` was set. `ENGINE_LISTEN=0.0.0.0` in a container.
- **deploy/install.sh writes `APP_ENV=production`** in production mode, unless `.env` has one; its header named the
  sample models, and the application it makes is the Hello application.
- Comments brought up to date: QueryTranslator's operators (`$exists` and `$in` work), IOBehaviour's parameter kinds,
  SecureUser's rules, the contract's parts (no "variables").
The two decisions of specs rounds 20 and 21 (`docs/specs.yaml`, `step-start-failure`, `broadcast-receiver-fails`):
- **A step that fails as it starts fails as its work would.** An input parameter that cannot be evaluated, or an enter
  or start listener that throws, made the call fail and could leave the case saved part-way: the step before shown
  started, nothing waiting, no item failed, so neither invoke nor retry could move it (a new case whose first task's
  input failed, the same). Now the item is `error` with why (`statusDetails.failedAt: 'start'`), the case saved there,
  and `engine.retry` runs the whole step again once the data is fixed. A step inside a sub-process that fails is the one
  marked, not the sub-process. The call still fails with the error. See docs/docs/execution.md.
- **A signal, or `evaluateConditions`, reaches every receiver when one fails.** The first receiver that failed (a
  process that fails as it starts, a waiting case whose next step throws) stopped the rest. Now each is reached, then
  the call fails with one `BroadcastError` (exported) naming those that failed; its `failures` and `reached` say which.

Specs round 21, a step's input and output parameters (`docs/specs.yaml`, `io-script-parameter`):
- **A `camunda:script` input or output parameter of several statements works.** It was evaluated as one expression, so
  `var y = data.a; y * 3` threw a SyntaxError. Its value is now the script's, as in Camunda: one expression's, else the
  last statement's; a script with a `return` of its own gives what it returns. The same with `SandboxScriptHandler`.
  See docs/docs/data.md.

Specs round 20, a stopping server (`docs/specs.yaml`, `shutdown-refuses-calls`):
- **engine.upgrade and engine.upgradeRunning are refused while the server stops**, as every other call that changes a
  case is ("BPMN server is shutting down"). They moved saved cases onto a new version after `close()` or during
  `shutdown()`. `upgradeRunning`'s dry run, which only reads, still answers.

Specs round 19, the order of branches (`docs/specs.yaml`, `branches-no-order`):
- **The scenarios Error 1 and Error 4 (Error events.engine.feature) no longer count on an order of branches.** They
  checked that the escalation's handler, running beside the error's branch, never ended; it ends or not as the saves
  take their time, and the scenario failed now and then under load. The engine is unchanged: branches that run at once
  go on in no order (BPMN has none); what an interrupt cancels is what is still running. See docs/docs/examples/gateways.md.

Specs round 18, the rest of the engine's operations (`docs/specs.yaml`, area `calls`):
- **engine.stuckJoins lists each join once.** A join two branches had reached was listed twice, once for each
  arrival's item; `joins` is each gateway, as its type says, `since` the first arrival (`stuck-joins`).
- **engine.upgrade leaves the ended cases** (`engine-upgrade-ended`): it rewrote the source of every saved case of
  the model, the ended ones too, so their history and rationale named a model they never ran. It now moves only the
  cases that have not ended, as upgradeRunning does, and answers only their ids. The API's `upgrade`, bpmn-web's
  upgrade and `scripts/upgradeInstances` go through it.

Specs round 17, the engine's operations on a case (`docs/specs.yaml`, area `calls`):
- **engine.startEvent naming an event the case waits at no longer fails when that ends the case**
  (`engine-start-event-waiting`): the call did not know the case's process, so ending it threw a TypeError and the
  case was not saved as ended.

Specs round 14, conditional events (`docs/specs.yaml`, area `conditional`):
- **`camunda:variableName` in a loop's run sees the process's field change.** It watched the run's own scope only:
  an event in each run watching the process's `stock` was never checked again, and waited for ever. The field is now
  read through the scope chain, as the condition reads it.
- Pinned with specs, already so: an interrupting conditional boundary cancels the task's timers; a loop of conditions
  stops after 10 rounds and the operation returns; a timer's or a message's operation fires a condition it makes true;
  an event sub-process in a sub-process only while it runs; read back by another server, and two servers at once.

Specs round 13, scripts and the outbox (`docs/specs.yaml`, areas `scripts` and `outbox`):
- **A `#` in a script's text is kept.** Every script (a script task's, a listener's, the process's) lost the first `#`
  anywhere in its text, a string's included: `data.tag = '#urgent'` saved `urgent`. Now only a `#` that starts the
  script (an old mark) is left out; the same in the sandbox and in the model's syntax check.
- Pinned with specs, already so: a script's escalation (interrupting and not), FEEL's names in a loop's run and a name
  set in a run (the scope chain; docs/docs/data.md now says an object read through it is changed in place), a script
  on the process's start; the outbox's rules, named on its existing tests.

Specs round 11, the ad hoc sub-process (`docs/specs.yaml`, area `adhoc`):
- **`ordering="Sequential"` runs one activity at a time**, in the model's order: the next starts when the one before is
  done, and it completes when none is left (or earlier, by its completion condition). The attribute was never read:
  Sequential ran as Parallel. To choose another order, connect the activities with flows.
- **`cancelRemainingInstances="false"` leaves the running activities to finish** when the completion condition holds;
  it completes when the last of them is done, and no new activity starts after the condition held (a flow inside from
  one left to finish is not taken). The attribute was never read: they were always cancelled. An end event reached
  inside still ends it at once. Both are kept with the case, so another server reads them the same way.

### Changed
Decided 2026-12-22:
- **A conditional event whose condition is already true** (spec `conditional-already-true`, decided 2026-12-22: kept as
  it is): an intermediate event passes at once and an interrupting boundary fires at once, cancelling its task as it
  starts, as Camunda 7 does; a non-interrupting boundary waits for the condition to be false and become true. The
  behaviour is unchanged; the interrupting boundary's case and the difference from a strict reading of BPMN 10.4.4 are
  now in the user docs (conditional-events.md) and tested (specs-14-conditional C9 to C11).
Decided after the documentation review of 2026-12-21:
- **A task given to someone is completed only by them or an administrator** (spec `task-complete-assignee`):
  `api.engine.invoke` calls `SecureUser.canInvoke` for each waiting item it would complete, and refuses one assigned
  to another user with `NotAssigneeError` (code `NOT_ASSIGNEE`, status 403). A task given to no one is completed by
  anyone who sees it, as before. `canInvoke` now answers true for an item with no assignee.
- **Timers keep their time unless a configuration forces them** (spec `timers-explicit`): `new Configuration({...})`
  with no `timers` is `{ precision: 3000 }`; it was `{ forceTimersDelay: 1000, precision: 3000 }`.

## Release 3.9.2 (2026-12-17)
3.9.2 includes 3.8.2 (2026-12-17, released from its own branch), below.
Discussion #313 (BPMN 2.0.2 conformance):
### Changed
- **An error end event nothing catches fails, as a step's uncaught BPMN error does**: its item `error` with the
  code, retriable after a fix; the case is no longer ended. One rule for an uncaught error wherever it is raised (a
  called case still passes it to its caller). `engine.start`/`invoke` reject with the error, as for a task's.
- **The model check reports a complex gateway and link events** (`unsupported-element`, an error): the engine runs
  them as plain steps, so such a model is refused where it would have run wrongly.
### Fixed
- **A boundary event's end listeners run when it fires**, once; a boundary event cancelled because its activity ended
  first no longer runs them (it was the other way round).
- **A sequence flow's `take` listener runs** (`camunda:executionListener event="take"`), as the flow is taken, with
  the step it leaves as `item`; it was read and never run.
- **docs/timers.md**: date timers (`timeDate`) are supported on intermediate and boundary events.
### Added
- **`engine.stuckJoins(query?)`**: the running instances held at a join nothing can reach any more (every item still
  open in them is a join waiting), with each join and since when; the run-time view of verifyModel's
  `parallel-join-may-wait`.

## Release 3.8.2 (2026-12-17)
### Fixed
- **An upgraded instance takes its model's diagram** (#312): `upgradeRunning` (and `upgrade`) moved a running
  instance onto the model's saved source but left its stored `svg`, so it ran the new version while drawing the old
  one. With `saveSource` on, the saved diagram now goes with the source; a model with none removes the instance's, so a
  restore draws the model's. `DataStore.updateInstanceSource(instanceId, source, svg?)`: `svg` is optional, left out
  the stored diagram stays as before.

## Release 3.9.1 (2026-12-16)
3.9.1 includes 3.8.1 (2026-12-16, released from its own branch), below.
### Changed (follows BPMN; a model may need a change: see docs/docs/examples/error_events.md)
- **An event sub-process interrupts its scope**, as BPMN's `isInterrupting` (default true) says: when it starts, the
  rest of its scope (the process, or its sub-process) is cancelled, and the scope completes when the handler does. An
  error start always interrupts. One with `isInterrupting="false"` runs beside the main flow, and the case waits for
  it: before, the case could end under a handler still running. Before 3.9 every event sub-process ran beside the main
  flow. Specs `event-subprocess-interrupting`, `event-subprocess-error-interrupts`, `escalation-race-error` (the
  escalation in *Error events* that ended `end` or `cancelled` by timing ends the same way every time).
- **A BPMN error nothing catches fails its step**: a task whose service or script raises it (`bpmnError`) is `error`
  with the code, the call fails with it, and `engine.retry` runs the step again once the cause is fixed. The case
  ended `end`, as if it had finished. A call activity whose called case raises one fails so; its retry starts the
  called case again. An error end event nothing catches still ends the case. Spec `uncaught-bpmn-error`.
- **An exclusive gateway with no way out fails as a step does** (`NO_WAY_OUT`), retriable once the data is fixed: the
  case ended there. Spec `exclusive-no-way-out`.
- **A failed step leaves the case's data as it was before it**: what its work changed before it threw is undone, so
  a retry runs as the first try did (a counter is not counted twice). Spec `failed-step-data`.
- **A step whose end fails stops the case as failed**: when a waiting step is cancelled (a terminate end event, a
  sub-process cut short) and its end listener throws, the step is `error` and the call fails. It was logged, and the
  case went on as if the step had ended well. Spec `node-end-failure`.
- **A sub-process completes when its last branch ends**, as a process does: the first end event reached ended it and
  cancelled its other branches. Spec `sub-separate-ends`.
### Security
- **Development dependencies without known vulnerabilities** (Dependabot): glob 15.0.3 and minimatch 11.0.13 everywhere (root and docs overrides), mocha 12.0.3 (mocha-cakes-2 uses it too), rimraf 6.1.5; the HR demo on vite 6.4 and react-router 7.18. `npm audit` finds nothing in the root, docs or HR demo lock files. Nothing an installation runs changed.
### Fixed
- **A repeating boundary event outlived its task** when the path it fired waited (a user task): a non-interrupting
  timer cycle (`R3/PT1H`) went on firing after its task had ended, and a non-interrupting conditional boundary kept the
  case from ending. The next round now waits under its task and goes with it; a timer cancelled meanwhile starts no
  next round. Spec `boundary-rearm-under-task`.
- **A model where two elements share an id** (the definitions and a process) fails to load with that said, as the
  model check says it (`duplicate-id`): it failed with a bare TypeError. Spec `duplicate-id-said`.
- **A message, timer or signal start in an event sub-process waits for its event**: it fired as soon as its scope
  started (so a message thrown later started a new case at it).
- **A join left waiting with nothing left to wait for goes on** (issue #299): a converging inclusive or parallel
  gateway waits for the live branches that can reach it, but was looked at again only when one arrived. When the last
  of them ended elsewhere (an end event on another route, an interrupting boundary event, a cancel), the join waited
  for ever and the case stayed running. Each operation now ends by looking at the joins still waiting; one with nothing
  left on the way goes on, as if the last branch had arrived. Spec `join-nothing-left`.

## Release 3.8.1 (2026-12-16)
### Fixed
- **The model check reads every diagram page** (#311): bpmn-js draws a collapsed sub-process's contents on a diagram
  page of its own, and only the first page was read, so every element inside was reported `not-in-diagram`.

## Release 3.8.0 (2026-12-11)
3.8.0 includes 3.7.6 (2026-12-09, released from its own branch), below.
### Fixed
- **A receive task receives its message, a send task sends its message** (`messageRef`): neither had the message
  behaviour (it was loaded from event definitions only), so a receive task moved on only when invoked directly and a
  send task sent nothing. A send task with a service of its own still calls it.
- **A service can make its task wait** (`item.context.action = NODE_ACTION.wait`): the answer was not looked at and the
  task went on at once. It now waits until invoked; the invoke's data is the answer, the service not called again.
- **A waiting task's inputs are kept** when the case is saved and read back (another server, a restart): they were
  never saved. A map input (`camunda:map`) is saved as an object.
- **`bpmn-server init --sample`** makes an application that runs its installed packages: the sample's scripts carry
  `--conditions=bpmn-source` (it runs OWF from the checkout) and init copied them.
### Added
- **Conditional events, the rest** (docs/docs/conditional-events.md): `engine.evaluateConditions(data, { models })`
  starts each model whose own conditional start event holds for the data (Camunda's createConditionEvaluation);
  `camunda:variableName` narrows the check to changes of that field; `updateData` in `BPMNAPI.engine` (the system and
  administrators). Specs `conditional-process-start`, `conditional-variable-name`.
- **Specs: the rules the engine follows, and the tests that verify them** (`docs/specs.yaml`, the page `docs/docs/specs.md`,
  `npm run specs`). Each rule names its features; a test names the rule in its title, `@spec:<id>` (it holds) and
  `@never:<id>` (what it forbids does not happen). 82 rules to start, from the engine-semantics review: its probes are in
  the suite now (`test/specs-*.test.mjs`); the seven rules still to decide run as todo. Probing round 6 (transactions,
  tokens: `specs-6-transactions`, `specs-7-tokens`) and tests already there named as specs: 118 rules.
### Fixed
- **A cancelled transaction compensates the latest done first** (BPMN 10.6.4), as a compensate throw in a scope does
  since 3.9; and a compensate throw naming a completed transaction the same. It compensated in the order the steps were
  done. A transaction's end is awaited (it was not).
- The crash tests close what they opened (a server process, the courier) when one fails, and check a dead server's lock
  only while it cannot be stale yet: under the full suite's load a failure left a server running and the run never ended.
- **A terminate end event in a sub-process ends that sub-process only** (BPMN 10.5.3): its other paths are cancelled,
  it completes and the flow after it goes on; the steps beside it go on. It ended the whole case.
- **The model check: a prefix used and never declared** (`namespace-not-declared`, warning): `camunda:` without
  `xmlns:camunda` (or any prefix): the parser ignored what carried it, silently (a loop's collection, a form, a policy).
- **Compensation outside a transaction**: a compensate throw event that names an activity compensates that activity's
  completed runs; one that names none compensates every completed activity of its scope that has a compensation handler,
  the latest done first. Only a transaction was compensated: a throw naming another activity did nothing, one naming
  none threw a TypeError (caught, printed). A compensation boundary event no longer interrupts (its activity is done):
  the throw was cancelled and the case never reached its end.
- **Conditional events** (3.9, `elements/behaviours/Conditional.ts`, docs/docs/conditional-events.md): an event that waits
  until a condition on the case's data becomes true: an intermediate catch event (already true when reached, it passes
  at once), a boundary event (interrupting: cancels its task; non-interrupting: fires on each change to true, not while
  it stays true) and an event sub-process start; after an event-based gateway, the first to fire cancels the others.
  Checked when a step's data is applied and at the end of each operation, before the case is saved: nothing polls;
  what one fires can make another hold, up to 10 rounds. A condition is evaluated as a flow's; one that throws does not
  fire. `engine.updateData(query, data)`: a case's data changed without invoking a step, its conditions checked. Model
  check: `condition-not-defined` (error), `condition-reads-time` (warning). Not yet: a process's own conditional start
  event (`evaluateConditions`, phase 2).
- **`modelSummary(source)`** (3.9, `engine/ModelNeeds.ts`): what a catalog shows of a model, from its text: its process's name
  and documentation, and `owf:category` and `owf:keywords` on its process.
- **`IAppDelegate.mayViewWorkload`** (3.9, optional): whether a person may see another's or a team's workload (bpmn-web's GET /api/v3/workload).
- **Crash tests** (`test/crash.test.mjs`, `test/crash/child.mjs`): a server in its own process on a SQLite file, killed between steps, before and after an outbox delivery, and in the middle of a service's work, then started again; a mock external service (an HTTP courier) applies each key once. What each crash leaves, and how it is recovered, is in the messaging docs.
- **An outbox entry carries the request it was made in** (3.9, `IOutboxEntry.correlation`: id and trace id): delivered under it, by a later pass too, so what its handler sends on has the same `traceparent` / `X-Correlation-Id`; its status row names it (`correlationId`).
- **A service sends by the case's outbox** (3.9, `context.outbox.add(kind, data, key?)` in a step's context): kept in the case, saved with the step's state, delivered after the save by the host's handler for the kind (`registrations.addOutboxHandler`), at least once; a step that fails (`Node.failed`) sends nothing it added.
- **`Outbox.statusOf(instanceId)`** (3.9): how an instance's entries went (`wf_outbox_status`), newest first; the Playground's record of a case.
- **The Playground's `this`** (3.9): the step chosen as a model's script has it: its fields (`assignee`, `candidateGroups`, `candidateUsers`, `dueDate`, `priority`, `itemKey`, `input`, `output`, `vars`…) and `this.data`, the working copy itself (a change to it is a change to `data`); with no step, the case.
- **The Playground's evaluation** (`engine/Playground.ts`, 3.9): `evaluateInPlayground({ expression, language, kind, data |
  instance, itemId })`: a JavaScript or FEEL expression, or a JavaScript script, on a copy of data given, a case's or one of
  its items' (the scope chain); its value, what a script would change (not applied), the services it called (not called),
  the names it could read; statements asked as an expression run as a script; `data` with a case is a working copy in place of its stored data, `result.data` the data after a change; `result.logs` what `console.log`, `log`, `alert` and `debug` said. JavaScript in the sandbox (QuickJS, a time limit), whatever the server's script handler.
- **Camunda 8's ad hoc sub-processes** (`elements/Tasks.ts`): one with a job of its own (`zeebe:taskDefinition`, an AI
  agent) runs the job first, its answer the item's output; the elements its answer activates (a Camunda job result's
  `activateElements`, each an id or `{ elementId, variables }`) run, then the job again, until it activates none or says
  `isCompletionConditionFulfilled`. Before, every inner element ran and the job never did. `zeebe:adHoc`
  `activeElementsCollection` activates only the elements it lists; `outputCollection` gathers each one's `outputElement`;
  the completion condition may be FEEL. An ad hoc sub-process's boundary events end with it (they waited on). The service
  call is one function for both (`callService`). BPMN Kit's AI Agent with Tools and Orchestrator-Workers pass.
- **Camunda 8: script tasks, business rule tasks, job types with dots** (`elements/Tasks.ts`): a script task's
  `zeebe:script` (a FEEL expression and its `resultVariable`) runs; a business rule task's `zeebe:calledDecision` (`decisionId`,
  `resultVariable`) evaluates the decision, its result shaped as Camunda 8 shapes it (one output, its value; several, an
  object; several rules, a list); a service named with dots is first looked up whole (`io.camunda.agenticai:aiagent:1`), then
  as a path (`hr.recordLeave`), as before. BPMN Kit's Expense Report Approval, Four-Eyes Change Review, Customer KYC
  Onboarding, Incident Escalation and the AI templates went the wrong way before.
- **`IAddOnManifest.details`**: an add-on's Settings page in parts (each a heading and a text, a list, a note or code), where
  one paragraph (`description`) is hard to read. Optional: none, the page shows `description`.
- **Camunda 8's task extensions are read** (`elements/camunda8.ts`): `zeebe:assignmentDefinition` (assignee,
  candidateGroups, candidateUsers), `zeebe:taskSchedule` (dueDate, followUpDate) and `zeebe:priorityDefinition` (priority),
  as their `camunda:` attributes are, a FEEL value (`=owner`, `=["finance", "cfo"]`) evaluated; and `zeebe:ioMapping`
  (`elements/behaviours/IOBehaviour.ts`): each `zeebe:input` and `zeebe:output` is an input or output parameter, its
  source FEEL, an output reading the job's result by name (`=documentId`). A Camunda 8 model's candidate groups count
  among its needs (`ModelNeeds`). Before, a model from Camunda 8 ran with its tasks open to anyone and its mappings ignored.
- **Camunda 8's FEEL in any value, not only a condition** (`Expressions.ts`, `feelValue`): an input parameter, a timer and
  any other value written with a leading `=` (`=amount * 2`, not `==`) is evaluated as FEEL, as a condition already was;
  before, it was kept as the text. The check counts it as evaluated (a FEEL timer is not an invalid duration).
- **A Camunda job type is its service's name** (`ServiceTask.jobType`): a service task with only Camunda 8's
  `zeebe:taskDefinition type` (or Camunda 7's external `camunda:topic`) runs the application's service of that name, and a
  test stubs it by that name (`@stub service:<type>`); the model stays as Camunda wrote it. One the site lacks is reported
  as `service-not-found`, saying the job type is the service's name.
- **Camunda 8's FEEL conditions** (`feelExpression`, engine/Expressions.ts): a condition that starts with `=` and names no
  language is FEEL, as Camunda 8 writes it (`=legalApproved and financeApproved`); the engine runs it, the sandbox too, and
  the check reads it as FEEL, where it was refused as JUEL (`expression-juel`). With language="feel" the `=` is taken off too.
- **A service task bound to nothing says what to bind** (verify, `service-not-named` / `service-not-found`): the worker it
  came with from Camunda (Camunda 8's `zeebe:taskDefinition type`, Camunda 7's external topic), and the site's service of
  that name when there is one; else the site's services by name, or a connector; and, in its tests, a stub
  (`@stub service:<name>`) rather than a script in its place.
- **`init --minimal`'s Hello comes with its tests** (`processes/Hello.feature`, the sample application's): running every
  model's tests on a new install finds Hello's, not a model without any.
- **`withDraftModels(models, run)`** (datastore): models given for one run, `{ name: BPMN XML }`, read by its
  `getSource` and `load` before the saved ones, and drawn without a picture; only inside that run (an
  AsyncLocalStorage), so other requests and real cases keep the saved models. API v3 tests a model before it is saved
  with it.
- `saveContractItemSyncTo(file, to)` (engine/AppContract.ts): writes where item sync sends (`itemSync.to`: a webhook, a
  connector or a queue; `null` removes it), keeping the rest of the contract.
- **An outbox in every instance** (engine/Outbox.ts; docs/design/communication-interaction.md, "In brief"): what a step sends
  (a message or signal to another instance, an add-on's notification or item snapshot) is kept in `instance.outbox`, saved with
  the state in the same write, and delivered after the save, once the engine call has released the instance; a pass (at start-up,
  then every `OUTBOX_POLL_SECONDS`) delivers what a stop left and what failed and is due again. How each went is kept in
  `wf_outbox_status` (sent, failed, dead, superseded; a lease for one left `sending`), and a delivered entry is pulled out of the
  instance. On every store: no transaction. `registrations.addOutboxHandler(kind, handler)`, `addPendingPass(fn)`,
  `addToOutbox(execution, entry)` in a step, `engine.appendOutbox(instanceId, entries)` outside one (forwarded to a separate
  engine), `OutboxGiveUp`; `server.outbox` lists, counts, retries and discards for the Messages page.
- **A message taken once**: an instance keeps the keys of the messages it took (`appliedMessages`, the last 200), so one
  delivered again is not applied again; `throwMessage`, `throwSignal`, `start`, `invoke` and `startEvent` take `options.messageKey`.
- `DocumentQuery` (the memory and SQLite stores): `$pull`, and `$push` with `$each`.

### Changed
- **A message or signal thrown to another instance goes after the thrower's save**, through its outbox: the receiver never acts
  on a state of the thrower that was not saved, and a stop between the two loses nothing. The receiver has it by the time the
  call that threw it returns, as before; the thrower's own items still get its signals in its step. The thrower's Rationale says
  whom it reached, as before. What no model takes goes to the application: `issueMessage(messageId, data, context)` /
  `issueSignal(signalId, data, context)`, `context` the entry's `key` (at least once: a repeat has the same key), `matchingKey` and
  `thrower`; a throw is tried again later.

### Changed (breaking)
- **Converging gateways follow BPMN's rules** (`elements/Gateway.ts`; discussion #298; docs/examples/gateways.md), with no
  setting: an **exclusive merge** lets each token through by itself, nothing waiting and nothing cancelled (until 3.8 the
  first branch racing to it went on and the others were cancelled); an **inclusive join** waits for a branch only while
  it can reach an incoming flow with no token yet and none that has one (BPMN table 13.3: until 3.8 it waited for every
  live branch that could reach it, so one that could come back round a loop held it); a **parallel join** waits for a
  token on every incoming flow (until 3.8, for the live branches that could reach it). Paths through boundary events
  count. Firing, a join takes one token from each flow, and a second token on a flow fires it again; a join that fires
  while another branch of the same split is live goes on with its own branch, the split's parent token going on at the
  join its last branch reaches. The flow a token arrived by is saved with it (`via`); a token saved before has none, and
  it is worked out from its path. Specs `exclusive-merge-pass-through` (replaces `exclusive-merge-racing`),
  `inclusive-join-waits`, `inclusive-join-loop`, `inclusive-join-one-per-flow`, `inclusive-join-sibling-alive`,
  `inclusive-join-boundary-path`, `inclusive-join-scope`, `inclusive-join-readback`, `parallel-join-every-flow`,
  `join-multi-instance`; `join-nothing-left` is now the inclusive join's. **The model check says where a model changes**
  (`verifyModel`, spec `model-join-rules`): `parallel-join-may-wait` and `parallel-join-loop` (it would wait for ever),
  `exclusive-merge-concurrent` (what follows runs once per branch), warnings; `inclusive-join-loop`, information.
  Each firing of a join is one item, whichever way it goes on (spec `join-one-item-per-firing`): until now a join that
  went on with the arriving branch kept an item for each branch that had waited. Models changed for it: the Buy Used
  Car copies, test_gateway3, Issue124-1 and -1A and test-escalation (a parallel join a branch can bypass: now
  inclusive); Multi-Approval, Users Vote and ad hoc (an exclusive merge branches could reach at once: now an inclusive
  join, so what follows runs once); the catalog's Invoicing (a reminder loop back into a parallel gateway: merged by an
  exclusive gateway first); Complex Approval Process, remodelled: each of its first three stages is a sub-process ended
  by a terminate end event, so the first approval wins and cancels the others (spec `terminate-subprocess`); the
  scenarios of test-exclusive-gateway and test_gateway4 (their exclusive merges no longer cancel). Issue 233, Issue193,
  Signal, test-escalation2, test-exclusive-gateway and test_gateway4 keep a join warning on purpose, noted on the gateway.
- **A cancelled step is `cancelled`, with when** (`elements/Node.ts`, `Events.ts`): a boundary event that never fired, an
  event sub-process's start that never did, the events an event-based gateway did not take, a step a sub-process's end or
  a boundary event cut short: status `cancelled` and its `endedAt`; until 3.8 they were `end` with no `endedAt`, so a
  history read them as done. A step that raised a BPMN error (an error end event) has its `endedAt` too. A join and a
  compensation count a cancelled step as finished, not done (a cancelled step is not compensated). Scenarios that
  checked `status is "end"` for such a step say `"cancelled"` (testSampleApp's *.engine.feature).
- **A sub-process's data is its parent's, as Camunda's** (`elements/Tasks.ts`; docs/data.md): a sub-process (an ad hoc one
  too) run once has no scope of its own, so what its steps set is read after it by name (`approved`, `data.approved`);
  until 3.8 it was under its id (`data.<id>`). A loop's and a multi-instance's runs keep their own scopes. **The scope
  chain** (`DataHandler.visible`, `DataHandler.chained`): a name a step reads that its scope does not have is read from the
  scope above, up to the process's, nothing copied; a name written is the step's own. For a script's and an expression's
  `data`, FEEL's names and a decision's inputs (`item.data` is the scope as stored); a reference by a sub-process's id
  (`data.Sub.approved`, FEEL `Sub.approved`) reads the chain when the data has nothing of that name. Changed: two
  sub-processes setting the same name now share it; code reading the stored data (`instance.data.<id>`) finds no such key
  on new cases. Running cases keep their scopes. BPMN Kit's Order to Cash, Payment Saga and Travel Booking Saga read a
  sub-process's value after it. Not in the sandbox (`SandboxScriptHandler`): there `data` is the scope only.
- **The engine has no add-ons; the host houses them** (docs/design/add-ons.md, the decision of 2026-12-01). Assignment, Notification, Access Control, Labels, Forms, Modeling and AI moved to bpmn-web (`bpmn-web/src/addons`): bpmn-server no longer exports them (`SecurityPolicy`, `notificationsOf`, `applyPolicy`, `enabledAddOns`, `addOnManifests`, ...: import them from `bpmn-web`), its default configuration has no add-ons (`addOns()` and `addOnManifests()` are empty), and `bpmn-server verify` checks a model without them. An application on bpmn-server alone gives its add-ons in its configuration (`addOns: () => [...]`). New public exports the add-ons use: `expressionScript`, `templateParts`, `evaluateTemplate`, `moddleOptions`.

### Added
- **`engine.appendDecisions(instanceId, decisions)`**: adds decisions to a saved case's history (its log) when no run of it is going, as `execution.decision` writes them during a run, under the case's lock; the runs after it keep them. For the host's add-ons (a policy's timer, a denied request); no API. `IDataStore.appendLogs` (optional) writes them; a launched engine forwards the call. docs/design/case-timeline.md.
- **Work rules became the Policies add-on of the host** (bpmn-web, 3.8): see bpmn-web's change log. The engine has no add-on code; it gains nothing for them (a task's escalation state is kept in its `vars`).
- Item sync's filter function is `itemSyncRules` (was `rulesOf`, never released), so as not to clash with the work rules' `rulesOf`.
- **Item sync's filter** (`itemSync.items`): rules by `type`, `process`, `element` and `on` (the changes: `enter`, `start`, `wait`, `assign`, `end`, `terminated`), with `*` wildcards; an item is sent when any rule matches; a snapshot says its `changes` in that save. `rulesOf`, `itemSelected`.
- **The MongoDB of `docker-compose.yml` (written by `init`) is a one-node replica set** (`--replSet rs0`, started by its health check), so it has transactions (for a save trigger an add-on registers; the messaging and item sync add-ons need none since the outbox is the engine's); the URL is the same. So is `docker/docker-compose.mongo.yml`.
- **Messaging, Interaction endpoints and Replication add-ons** (each off until `app-config.json` names it; docs/design/communication-interaction.md). The add-ons themselves are bpmn-web's (`src/addons/messaging`, `endpoints`, `itemsync`), like every add-on; bpmn-server has the generic points below. *Tests written, not run yet.* The engine gains only generic points, none naming an add-on: `transaction(fn)` on the document-store port (MongoDB on a replica set only, with `transactionsSupported()`; messaging and item sync refuse SQLite and memory), **save triggers** run inside an instance's save transaction (`registrations.addSaveTrigger`), an outgoing handler for a message nobody received, an incoming receiver, delivery adapters, add-on start-up and shutdown work, and `defaultOn: false` in a manifest. **Messaging**: the outbox (written in the instance's transaction; a dispatcher with claims, retries and dead entries; connector and webhook adapters; routes by `app-contract.json` `messages` or a connector operation of the message's name) and the inbox (duplicates dropped, applied by a processor and marked done in the instance's transaction, an early message tried again for `INBOX_RACE_MINUTES`). **Interaction endpoints** (`wf_endpoints`; routes and API in bpmn-web). **Item sync** (`itemsync`, was "replication"): item snapshots to the outbox, by `itemSync` in the contract.
- **Correlation** (`correlationFrom`, `runWithCorrelation`, `currentCorrelation`, `correlationHeaders`): the id of the request being served, kept for what it awaits (AsyncLocalStorage). A connector's call carries it to the application as `traceparent` (the same trace, a new span for each call) and `X-Correlation-Id`; with the engine launched separately the host's call to it carries it too, and the engine runs the call under it. A call with no request behind it (a timer) carries none. For finding a request across systems; it decides nothing.
- **Services tried one at a time, with scenarios**: an application made by `init` has `test/services/services.feature` (Gherkin: `@call service:greet`, then `@check :answer output is ...`), run by `test/services.features.ts`, and the same in TypeScript, `test/services.test.ts`: each scenario calls one service with no model and no case (`callService`), with its input and who it is for, and checks what comes back. Run with `node --import tsx --test test/services.features.ts` (`--test-name-pattern <words>` for some). `callService` and the console's `sv` also take a connector's operation (`hr/listEmployees`), called as that user. The Hello application's `greet` no longer needs a case.
- `renameRole(definitionsPath, from, to)` (assignment add-on): renames a role in a folder's models (lanes and candidate groups), for the Roles card's rename.
- `saveContractApi(file, { id, openapi })`: writes an API to `app-contract.json` (the one of that id replaced, the others kept); the Settings contract card's *Application to integrate* uses it.

### Added
- `ConnectorInput.documentKey` (`{ name, key }`): `add` reads a document that needs a key with it, in that header; `refresh` reads it with the connector's own key, where this server holds it. A refused document says it needs a key (`HTTP 401: it needs a key`), or that the key was refused.

### Fixed
- **An event-based gateway with more than one flow in is a merge** (3.9): a loop back into it (a reminder, a
  complaint) waits for its events again, and the one that comes first cancels the others. It was joined as a converging
  gateway: an arrival on a branch went on as its parent token, from the item before, and the first event no longer
  cancelled the others (a payment's timer kept waiting, the case stayed running; each reminder added a payment wait).
- **A case ends when a signal another branch threw ends its last branch** (3.9): a signal thrown on one branch, caught by
  a boundary event on another's waiting task, interrupts it and that branch goes to its end; when it was the last, the
  case stayed `running` with every token ended (the invoke checked for its end before that branch settled). Checked again
  before saving, as a start already did. Found writing the catalog's Product Recall.
- **An error a called case does not catch is passed to its caller** (engine-semantics review 2026-12-06, round 3, R7): its
  call activity raises it, and an error boundary on the call takes it, whether the called case fails at once or later.
  It ended, and the caller went on as if it had succeeded (its error handler cancelled). New: `engine.raiseError(itemQuery,
  code)`, a BPMN error raised at a waiting item (`test/call-activity-error.test.mjs`).
- **An exclusive merge cancels only the branches racing to it** (engine-semantics review 2026-12-06, Q29;
  `Gateway.racesTo`): a branch that reaches it only through the steps after it (a rework loop back before the split)
  is not cancelled; it comes on a later pass, and the join after the merge waits for it. Its waiting task was recorded
  done without anyone completing it, and the join went on with one branch. Branches racing to the merge, through their
  own steps and joins before it, are cancelled as before (Complex Approval Process; `test/exclusive-merge-join.test.mjs`).
- **The engine-semantics review, round 2 (2026-12-06; bpmn-internal work/execution-specification/review-2026-12-06.md).**
  A standard loop reads its `loopCondition` (another round while it holds, tested after each round) and its
  `loopMaximum`; its rounds work on the case's data (each had data of its own, `<step>.<n>`, which the condition never
  saw), and an ended loop goes on once (the step after it ran twice). Before, the condition was ignored: a loop of
  automatic steps went round for ever (`test/standard-loop.test.mjs`). A sub-process whose parallel branches all run at
  once, to a join inside it, goes on once: the join's walk failed on the sub-process's own token, left at the flow it
  split on (`test/subprocess-continue.test.mjs`).
- **What converting BPMN Kit's Camunda 8 models to OWF tests found** (2026-12-05, `test/camunda8-kit.test.mjs`): a test's `@stub` names a service by its Camunda 8 job type (`zeebe:taskDefinition type`); a stub's answer is copied into the engine's context, as a real service's is (FEEL's `string()` refused an object made in the stub's: "not implemented: string(literal)"); an interrupting boundary event cancels only the activity it is attached to (on a sub-process it also marked the flow into an error end event, which ran, cancelled, so coverage counted it untested). An AI agent (an ad hoc sub-process with a job of its own) whose tools all finish at once completes within its own start and goes on once: it went on twice, the second time from the flow it had already taken ("this.currentNode.getOutbounds is not a function"); as a sub-process, its activities that end while it starts do not signal it.
- **What a step's end does is done before the flow goes on** (the engine-semantics review, 2026-12-05): `Node.end` awaits its behaviours' end and exit in order (an output parameter was evaluated after the next step had read the data: with the sandbox script handler, a gateway right after the task took the wrong flow); `Token.terminate`, `Execution.terminate`, the terminate end event, the exclusive join's, the converging gateway's and the event-based gateway's cancellations wait for each token they end (they started them and went on). `IToken.terminate` and `IExecution.terminate` return a promise.
- **A call activity's boundary events** (`CallActivity`): started, as a task's (a timer or a message on a call did nothing); an interrupting one cancels the call and the case it called (`terminated`); the calling case cancelled, the called case is cancelled too. `Node.interrupted(item)`: what an interrupting boundary event calls on the activity it cuts short.
- **A sub-process cut short by an error whose steps all ran at once is `cancelled`** (`Node.execute`): an interrupting boundary event that fired within the sub-process's own start cancelled it, then its start's end set it `end` again and ran its end listeners a second time. It stays `cancelled`, ended once (the known gap of 2026-12-04).
- **SQLite on Node 22.5 to 22.12** says what is missing: `node:sqlite` there needs `--experimental-sqlite` (it was:
  "needs Node.js 22.5 or later; this is v22.12.0"); without the flag from 22.13. The docs say 22.13.
- **A task whose element the model no longer has** no longer fails the task list (`Definition.getNodeInfo`: no form key, not an
  error). A model changed under its running cases broke everyone's `GET /api/v3/tasks` with 500.
- **A broken condition in a model that can not be loaded** (verify): a reference that does not resolve kept the
  conditions from being checked, so `data.approved ==` went unreported with the other errors; their syntax is now
  checked from the XML then too (`expression-syntax`, JavaScript or FEEL).
- **A `pre-query` listener no longer widens what a user sees**: with any listener, the built-in narrowing (the tasks offered to the user) was dropped and only the listeners' conditions applied, so one that only watched let everyone see everything. The built-in narrowing now holds and the conditions narrow it further; a listener that says who sees what in its place sets `context.replacesNarrowing` (the Policies' assignment does).
- **A MongoDB store, once closed, stays closed**: a call after `close()` (work that finished after its server shut down) fails with "the store is closed" instead of opening a new connection that nothing closed, which kept the process alive.
- **The request's correlation is one per process**, however many copies of bpmn-server are loaded (a host reaching it by another path, such as `C:` and `c:` on Windows): a copy of its own saw no correlation, so an outbox entry lost its `correlationId`.
- A connector made from an address worked out from where its document is (the contract card's Make connector) no longer doubles a segment the document's own paths begin with: `http://h/hr/api/openapi.json` with paths `/api/employees` is based at `http://h/hr`, not `http://h/hr/api` (`withoutOverlap`). The error for a document with no `operationId` says the application's API must give each operation one.

### Changed
- **`init` makes the Hello application by default** (`--minimal`, still accepted): no sample models, HR stand-in or connectors in a new application. `--sample` creates the sample application as `init` did. An application already made is not touched.
- `init` at a terminal no longer asks what to start from (the sample application or the HR demo): it starts from the sample application; `--minimal` and `--hrdemo` still choose the others.

### Added
- **`init --local <repo>`**: installs bpmn-server, bpmn-web, bpmn-client and bpmn-mcp from a checkout of the OWF repository (packed from `<repo>/packages`, built first, kept in the application's `vendor/`), not from npm: to try code that is not published yet. A folder that is no built checkout is refused before anything is made.
- **Documentation, instructions and confirmation** (docs/docs/documentation.md): the one `bpmn:documentation` of a start event and a user task may hold `## Instructions` (before) and `## Confirmation` (after), Markdown, with `${data.x}`, `${assignee}` and `${completedBy}` placeholders read by the safe data paths. `engine/Documentation.ts`: `parseDocumentation`, `documentationOf`, `fillDocumentation`, `documentationProblems`. `verifyModel` checks the placeholders (`documentation-placeholder`, `documentation-section-twice`, `documentation-section-ignored`). Nothing is stored; documentation without the headings reads as before.
- **A form field is there only when it has something to show** (docs/docs/form-fields.md): `owf:showIf` on a `camunda:formField` (`data.reason`, `data.kind == 'sick'`, `&&`, `||`, `!`), read as written, no script; a field that is not there is left out and its rules (`required`) are not asked. `engine/ShowIf.ts`: `showIfHolds`, `showIfProblem`, `showIfOf`, `visibleFields`. `verifyModel`: `field-showif`.
- **A unique case id from the application's service** (docs/docs/case-id.md): `dataStore.nextSequence(name, key)`, a counter that never gives one number twice (also at once and on several servers), kept in the data store (`wf_counters`, under a unique index). The sample's `appServices.newCaseId('LV')` makes `LV-2026-0001` from it, for a start event's script (`return appServices.newCaseId('LV').then(id => { data.caseId = id; })`: a script can't `await`, a promise it returns is waited for). Nothing is added to the model's XML.
### Fixed
- **A new application no longer logs a warning for each of its sample services at every start**: the start compares
  the contract with the delegate's functions only when the contract declares `expressions`; the sample application's has
  only roles. Test: `test/app-contract.test.mjs`.

### Added
- **Every connector call says who the request is for**: the header `X-OWF-On-Behalf-Of` carries the person the case runs as, or `SYSTEM` when
  no person started it; a connector's `actingHeader` renames it (`false`: none). `connectors.call(ref, input, { actingAs })`; a service
  task passes the user the execution runs as. `engine.callService(name, input, as)` runs a service as a user (none: SYSTEM). Test:
  `test/connector-acting.test.mjs`.
- **`engine.callService(name, input)`: an application service called on its own**, with no model and no case: the delegate's services
  provider and the service by its dotted name, as a service task finds it. Answers `{ ok, output | error, ms }`; a `bpmnError` is `ok: false`
  with the code `BPMN_ERROR`. For testing an integration point before any model (`LaunchedServer.callService` too). Test:
  `test/call-service.test.mjs`.
- **`models` in the application's contract** (`app-contract.json`): `{ name, forms: 'application' | 'owf' }`, checked by
  `contractProblems`, written by `saveContractModels(file, models)`. Ticked on the Settings contract card (bpmn-web). `tests` (`{ model, scenario }`): the flows an agent replays in a browser,
  written by `saveContractTests`; `featureScenarios(source)` reads a `.feature` file's scenario names.
- **`SECRETS_KEY` is made everywhere a server is set up, and Docker keeps its data by default**: `init` writes it into
  `.env` and `setup` makes it when it is missing (once, never offered again, and not where `CONNECTORS_KEY`, its name
  before 3.7.5, is set: a new key would hide what the old one encrypted). The Linux installer, `deploy-client.sh` and
  the Docker scripts (`setup.sh`, `up.cmd`, `owf.ps1`, `.env.example`) make one too, so a connector can be given its key
  on the Settings page without setting anything first. In Docker the database is MongoDB, in a container of its own with
  a volume, unless `memory` was chosen: users, instances and models survive recreating the server's container.
  **Compatibility:** an installation that chose `memory` keeps it on `--reconfigure`; `up.cmd` fetches
  `docker-compose.mongo.yml` itself. Tests: `packages/bpmn-server/test/setup.test.mjs`, `cli.test.mjs`.
- **Fixed: the Linux installer (`deploy/install.sh`) stopped at the end of a fresh install.** After `npm run setup` made `admin`
  from `ADMIN_PASSWORD`, a block meant for releases before 3.5 set the password again with a bare `UserService` call; users
  are on the engine's store now, which only the web application names, so the call waited for ever. The block is gone.
  `deploy/docker/deploy-client.sh` generates and passes an `ADMIN_PASSWORD` for each new client, as the other installers do;
  its README and `docs/docs/docker.md` no longer speak of a default admin, and say how to keep Docker's data in a SQLite file.
- **`init` and `setup` ask less** (docs/docs/setup.md, docs/design/setup-dialog.md): the dialog asks the database
  (MongoDB, in memory or SQLite, checked) and the site. Sign-in and the security rules are switched on, and the API
  keys and session secret made, without a question; the administrator is made, and its password printed, when the
  server first starts, and nothing is written to `.env`; everything else is on the Settings page. A question is
  asked at most three times, then its default is taken, so the dialog cannot loop. `init` also asks what to start
  from (`--hrdemo` for the HR demo, from the repository only, with `HR_DEMO_SIGN_IN_AS=false` in its `.env`), makes
  a development server without asking its profile, creates its folder last, and removes it when you answer no
  (`Cancelled. Nothing was created`). `setup` on an existing application still asks production or development.
  `--explain` shows each setting's own description beside the questions. **Compatibility:** the dialog no longer
  asks for, or writes, `ADMIN_PASSWORD`; one already in `.env` is kept and still chooses the password. Test:
  `test/setup.test.mjs`.

- **Notifications across the instances** (docs/design/notification-policies.md): `findNotifications(server, { to,
  instanceId, instanceName, status, test, limit })`, newest first; `to` matches any of the names (a user and their
  groups), a test run's are left out unless asked. Test: `test/notifications.test.mjs`.
- **Form rules** (docs/design/form-rules.md, `elements/FormRules.ts`): when a user task is completed, its validate
  step (`Node.validate`) checks its form's rules, before anything is saved: each field's
  type (`long`, `boolean`, `date`, `enum`), its constraints (`required`, `readonly`, `minlength`, `maxlength`,
  `min`, `max`) an `<owf:list>`'s choices, and the `validate` event's scripts' `{ error }`. Refused: `FormInvalidError`, code `FORM_INVALID`, status 400,
  `details: [{ field, rule, message }]` (sent by a launched engine too). `validator` and a lookup's value are not
  checked, nor a start event's fields. **Compatibility:** a model whose rules were ignored before is now held to them;
  `formRules: false` in the configuration turns the rules off. A validate script's error, an execution error before,
  is now `FORM_INVALID`. Test: `test/form-rules.test.mjs`.

## Release 3.7.6 (2026-12-09)
### Fixed
- **A join left waiting with nothing left to wait for goes on** (issue #299): a converging inclusive or parallel
  gateway waits for the live branches that can reach it, but was looked at again only when one arrived. When the last
  of them ended elsewhere (an end event on another route, an interrupting boundary event, a cancel), the join waited
  for ever and the case stayed running. Each operation now ends by looking at the joins still waiting; one with nothing
  left on the way goes on, as if the last branch had arrived.

## Release 3.7.5 (2026-11-25)
### Added
- **A role's permissions** (`app-contract.json`): a role may be given `designer` or `administrator`, and the engine
  honours them — `SecureUser.isAdmin()` and the new `isDesigner()` consult what the contract granted as well as the
  groups they have always matched on (`ADMIN`, `SYSTEM`, `DESIGNER`). Granting only, so no user loses what they had,
  and an application that declares none behaves exactly as before. `rolePermissionsOf(contract)` reads them, and the
  server publishes them when it starts.
- **`appContract` in the configuration**: where the application's `app-contract.json` is, as `appConfig` says where
  its `app-config.json` is. It was read from the working folder only, so a test or a deployment could not move it.
- **The roles are the application's** (`app-contract.json`), not the models folder's `roles.json`. `verifyModel`
  reads the contract's `roles` and falls back to `roles.json` only when the contract declares none, so an
  application that has not moved them keeps working. `saveContractRoles(file, roles)` writes them back, keeping the
  rest of the contract. The sample applications now declare their roles, so their lanes are checked; the HR demo's
  `roles.json` is gone, its roles being in its contract.
- **Where a message or signal went, in the Rationale** (docs/docs/examples/msg-throw-catch.md): the throwing
  item's row says whom it reached (`throws message 'X': reaches <model> #<case> at <element>`, `starts ...`, `reaches
  none`; a signal lists each), with its matching key; each receiver's row says from whom (`receives message 'X' from
  ...`, `is started by ...`, `from outside (an API call)`). `engine.throwMessage` takes the throwing item (`from`),
  as `throwSignal` does; the default delegate passes it. Test: `test/throw-events.test.mjs`.
- **A throw's matching key as an output field** (docs/docs/examples/msg-throw-catch.md): a message or signal throw
  event's output field `matchingKey` (`$({ 'data.caseId': data.caseId })`) is the key that picks the waiting instances
  it reaches; it is not thrown with the data. `this.context.messageMatchingKey`, set by a script, still works.
  **Compatibility:** a model that threw a field named `matchingKey` as data now has it taken as the key.
  Test: `test/throw-events.test.mjs`.
- **An add-on's settings** (`IAddOnManifest.settings`, `addon.json`): the `.env` names it reads, each with its label,
  who changes it (`editor`) and whether it is shown first (`main`); the Settings page gives each add-on its own area of
  them. The Policies add-on declares its security and notification settings, Modeling tools `MODEL_HISTORY`.
- **The context** (`engine/Context.ts`, docs/design/context-object.md): one object made for each call, handed to
  services (`(input, context)`), listeners and lifecycle subscribers (`{ context }`), the delegate's
  `executionEvent(context, event)`, and, added at the end of their arguments, `executionStarted`,
  `getServicesProvider`, `serviceCalled`, `messageThrown`, `signalThrown`, `loadDataObject`. Its `source` says where it
  was made (`item`, `element`, `dmn`, `query`, `form`); it holds the user, the instance, the element, the item (fixed for
  the call), the data and the input, the engine's own objects. What it doesn't have it reads from the execution, as
  code was handed the execution before: deprecated, removed in 4.0. Scripts and decisions see `source` beside
  `evaluatingSource` (deprecated). Test: `test/context.test.mjs`.
- **The API's events, `pre-query` and `pre-action`**: before a read, the listeners add conditions to
  `context.conditions` (all holding: they narrow, never widen); before an action (start, complete, claim, assign,
  restart, a start event, a model's change) a listener may refuse, by throwing. With none, the built-in rules: the
  tasks offered to the user, as before. The Policies add-on listens: the assignment's narrowing (was
  `registrations.addQueryFilter`, still read for an add-on that uses it), the security policies' condition of what a user
  may see, and their refusals (`CaseAccess`, moved here from bpmn-web: `addons/policies/security/CaseAccess.ts`). A user
  that is an administrator, or with security off, is not narrowed. `api.data.qualifyQuery(kind, query, user)`.
- **`instance.actors`**: the case's actors, kept on it by the Policies add-on as its work starts and ends, and saved with
  it; a case saved before has them worked out as it is read (`registrations.addInstanceReader`), no migration.
- **The context, also for forms**: a form's rules (`addFieldRule`) and choices (`addFieldChoices`) are handed a `form` context, the field and
  the form's values its `input`, what they had before (`processName`, `taskId`, ...) kept.
- **The Forms and display add-on** (`addons/forms/`): a form field's lists and lookups (`<owf:list>`, `<owf:lookup>`,
  `FormLookup.ts`), their checks, a list's value held to its choices (a field rule: `addFieldRule`), and the choices the
  form asks for as it is filled (`addFieldChoices`, the engine's `choices` call). A manifest names the model elements an
  add-on reads too (`elements`). **The Modeling tools add-on** (`addons/modeling/`): the editor's Test and History tabs;
  off, a save keeps no version. bpmn-server comes with four add-ons: Policies, Labels, Forms and display, Modeling tools.
- **The Policies add-on, whole** (docs/design/add-ons.md): what a user sees is narrowed by the add-ons' query filters
  (`addQueryFilter`): the Policies add-on's, the tasks offered to them and the processes they may start, moved out of
  `SecureUser`, which applies the filters it is given (`qualifyInstances(query, filters)`, and the API passes the
  server's); a server that says nothing of add-ons keeps the narrowing as before, so nothing is opened by not knowing.
  **Actors** are the add-on's (`addons/policies/actors.ts`): `actors` is a name it registers for every expression and
  decision (`addExpressionName`; `namesAt(server, place)`), `decisionContext({ names })` takes them, and the actor and
  lane-role checks are its model check (`verifyModel` hook). Off: `actors` is not a name, and `camunda:assignee` and the
  candidates are not read.
- **The Labels add-on** (`addons/labels/`): labels, their checks (`label-template`, `label-old-form`) and their values
  as the lists' fields; off, a case is shown by its default (`<model> #<caseId>`) and a task by its name, and
  `labelFields` offers caseId. The data paths the lists' columns read are the engine's (`engine/DataPaths.ts`:
  `pathProblem`, `pathValue`, `valueText`); `ListColumns` takes `IListField`.
- **`app-config.json`: which add-ons are on** (docs/design/add-ons.md): `{ "addOns": ["policies"] }` in the
  application's folder (`appConfig` in the configuration names another); no file, or no `addOns`, is every add-on, as
  before. The assignment, notification and security policies are one add-on, **Policies** (`src/addons/policies/`).
  Each add-on has a manifest (`addon.json`: name, title, the model attributes it reads), read whether it is on or off
  (`addOnManifests()`, the configuration's `addOnManifests()`): a model that uses one that's off gets one warning
  (`add-on-off`), naming where. `enabledAddOns(file)`, `readAppConfig(file)`. `policyAddOns()` is the Policies add-on.
  Test: `test/add-ons.test.mjs`.
- **Labels in parts** (docs/docs/labels.md, `engine/LabelTemplate.ts`): a label is parts separated by `;`, each its
  text and at most one value: `Client: ${data.clientId}; Order: ${data.orderNo}` is shown as `Client: abc · Order:
  1234`. A part whose value is missing is left out, its text too. Each value is a column and a filter of the lists,
  named by its part's text without a trailing `:` (*Client*), else its path's last name. A part with no value is always
  shown. `labelParts(template)` replaces `parseTemplate`. **Compatibility:** the earlier `${Name = path}` form is still
  read, and `verifyModel` suggests the parts (`label-old-form`, a warning). A plain `${data.x}` in an earlier label is
  now one of its values, named by the text before it. Test: `test/labels.test.mjs`.
- **Add-ons** (docs/design/add-ons.md, `engine/AddOns.ts`): the engine no longer calls the policies. They are
  add-ons in `src/addons/`, each depending on the engine only, that register (`register(server)`) for the engine's own
  events. **Who works on a user task** is changed in one engine step, `Execution.assignItem(item, fields, why)`: it sets
  the fields, records what decided it (`item.assignment`) and fires `assign`, with `before`, `assignment`, `why`,
  `previous`, `changed` and `by` (the person; none as the task starts). A person's `assign` (a claim, a reassignment)
  goes through it, and so does the assignment add-on as a user task starts: it evaluates `camunda:assignee`,
  `candidateUsers` and `candidateGroups`, adds the lane's group, applies the policy, and sets them once. The
  notification policy tells on `assign` (`assigned`: as the task starts, and when a person changes who works on it),
  `end` (`completed`) and `process.end` (`ended`). What has no event, an
  add-on registers in `server.registrations`: its model checks (`addModelCheck`: `verifyNode`, `verifyProcess`,
  `decisionFiles`) and its decisions by their tests' name (`addDecisionLookup`); the engine runs what is registered. A server has its
  configuration's `addOns(server)`, by default `policyAddOns()`; `addOns: () => []` is the engine alone, and an
  application may add its own. A subscriber that throws is reported and fails nothing. `roleNames`, `roleNameProblem` and `saveRoleNames` moved to `engine/Roles.ts`,
  `isExpression` to `engine/Expressions.ts`. **Compatibility:** everything is still exported from the package's entry.
  A model checked without a server (`verifyModel(source, undefined, …)`) and `invokeDecision` on an object that isn't a
  server have no add-ons unless given (`options.addOns`, `addOns`): no policy checks, no `<name>.policy`. A
  configuration that isn't a `Configuration` has no policies unless it gives `addOns`. A user task's description shows
  every `owf:` attribute the engine doesn't read. Who works on a user task is decided on its `start` event, so a
  `start` script sees no assignee yet (as before), and one on `wait` the final one. With no add-ons, a task's
  `camunda:assignee` and candidates are not read. A person's reassignment is now told to the notification policy
  (`assigned`). Test: `test/add-ons.test.mjs`.
- **The services' names from the configuration** (`serviceNames`, set by the host as it starts: bpmn-web reads them
  from the delegate's source, `delegateFile`): a launched server with no application code knows them so, else asks the
  engine. `servicesFile` (a services.json) is no longer read.
- **List columns** (`engine/ListColumns.ts`): `listColumns`, `columnValues`, `columnSortPath`, `sortRecords`; the
  label filter (`labelQuery`) takes a data path as its field, and `gt`/`lt`. Test: `test/list-columns.test.mjs`.
- **The application's contract** (docs/docs/app-contract.md): `app-contract.json` read and checked (`AppContract.ts`;
  `DefaultAppDelegate.describe()`); `verifyModel`
  checks a model against it (`function-unknown`, `function-arguments`, `page-unknown`, its roles,
  `function-write-in-decision`); the start compares it with the delegate's code. Test: `test/app-contract.test.mjs`.
- A connector's own answers outside production can depend on the input (`cases`: `when`, `status`, `output`; a
  status other than 2xx fails as the API would), and `testing.environments` limits it to development or test.
- `invokeDecision(server, ref, data)` is exported, and finds a policy by its tests' name (`<name>.policy`,
  `<name>.security-policy`, `<name>.notification-policy`).
- **Connectors outside production** (docs/docs/connectors.md#outside-production): a connector's `testing`, where
  APP_ENV is development or test: its OpenAPI document's examples (nothing called; `exampleOf` makes one from a
  schema; `testing.answers` by operationId first) or a sandbox's address. Production, or no APP_ENV, always calls the
  real API. Test: `test/connectors-testing.test.mjs`.
- **A security policy narrows the store's query** (`SecurityPolicy.seeQuery`, `engine/SecurityQuery.ts`): a superset of
  the cases a user may see, from the rules that may grant `see` (their tests on the user, and on an actor as a
  condition on the items). The policy still decides each case. Test: `test/security-query.test.mjs`.
- A load test of security policies (`test/load/security.test.mjs`): what one case's check costs, with the built-in
  default, a decision table, and an application hook that waits.
- `findNotifications` lists test runs' notifications with the others (marked `test`); `test: true` gives only
  theirs, `test: false` none of them.
- `bpmn-server setup` asks for the environment as `development`, `test` or `production`.
- The engine's `facts()` also says the application's delegate: its class and the methods it defines
  (`delegate: { name, methods }`), for bpmn-web's Integration page. `parseEnv` and `renderEnv` (a `.env` read and
  changed in place) are exported from the package; `renderEnv` takes who set the lines it adds.
- **Lists and lookups in forms** (docs/design/form-lookups.md, `elements/FormLookup.ts`): a form field's choices from
  a source, asked for while the form is filled. `<owf:list>` (a drop-down) or `<owf:lookup>` (a search) on a
  `camunda:formField`:
  - `source`: `service:<name>`, a function of the application's services, called with `{ text, filter }` and who
    asks; or `connector:<connector>/<operationId>`, with the text and the filter as its inputs `text` and
    `filterInput`.
  - `key` (saved), `display` (shown), `filter` (a data path, `${data.<field>}`), `items` (the rows in the answer).
  - `formFieldLookup(field)`, `lookupChoices(server, lookup, criteria, context)`, `choicesOf`; the engine call
    `formChoices`, so the source runs where the application's code and the connectors' keys are.
  - `verifyModel` checks the source (`lookup-source`, `lookup-service-unknown`, `connector-unknown`, ...), its
    inputs and its filter.

  Test: `test/form-lookup.test.mjs`.
- **Security policies**, a first slice (docs/design/security-policies.md, `engine/SecurityPolicy.ts`): who sees a
  case, which of its data, and what they may do with it and its tasks. A process names one (`owf:securityPolicy`), a
  user task may too, for its actions: a DMN table in `policies/security/<name>.dmn.xml`, hit policy COLLECT, a denial
  winning. `new SecurityPolicy(definitionsPath)`: `decide(user, instance, task?)`, `actorsOf`, `combine`, `data`,
  `visibleData`, `model`, `on` (an application may subclass it and override a step: `context`, `builtInDefault`); `on` when the
  application has `policies/security/`, or `SECURITY_POLICY=default`, and off otherwise. Its actions: `see`, `data`,
  `claim`, `complete`, `assign` (giving a task to someone else), `restart`, `events`. `DMNEngine`'s `listInputs`: an input whose value is a list matches a test when one of its values does.
- **OmniWorkflow's attributes are `owf:`** (docs/design/owf-namespace.md): `owf:assignmentPolicy`, `owf:label`,
  `owf:endLabel`, `owf:exceptionsAsErrors`, in `xmlns:owf="http://omniworkflow.com/schema/owf/1.0"`; `camunda:` is
  only for what Camunda defines. The old `camunda:` names are still read, and `verifyModel` warns of them
  (`owf-attribute-legacy`). `owfAttribute(def, name)`, `legacyAttributes(def)`, `OWF_NAMESPACE`.
- **Notification policies** (docs/design/notification-policies.md, `engine/NotificationPolicy.ts`), a first slice: a
  process (and a user task) names one, `owf:notificationPolicy`: a DMN table in `policies/notification/<name>.dmn.xml`,
  every matching rule notifying. Asked when a user task waits (`assigned`), is completed (`completed`) and when the
  instance ends (`ended`), with the names every expression reads and `event`. Its outputs: `notify` (actors, users,
  groups, a `$(...)` expression), `template` (a file in `policies/notification/templates/`, its first line the subject,
  or the text; `${...}` filled in), `channel`. The application delivers, the new optional `appDelegate.notify`; each is
  kept in `wf_notifications` (`recorded`, `sent`, `failed`), and a test run's, or every one with
  `NOTIFICATIONS=record`, only kept. Never fails the process; the Rationale says it. `notificationsOf(server, id)`;
  `verifyModel`: `notification-policy-not-found`, `-invalid`, `-output`, `notification-template-not-found`.
- **One set of names for every expression** (docs/design/expressions.md, `engine/DecisionContext.ts`): JavaScript
  and FEEL, conditions, scripts, a business rule task's decision, an assignment policy and a security policy see the
  same names: `data` (the item's, in its scope), `instance`, `item` and `this` (FEEL too: `this.data.amount` is no
  longer a silent null), `input`, `output`, `user` (the application's, as it gives it), `actors`, `task`,
  `appServices`; a decision table also reads the data's fields and its task's prepared inputs by name, then the
  application's facts from the new optional `appDelegate.decisionContext(context, about)`. A process's own script
  reads `data`. A list input matches when the list or one of its values does, in every table.
- **A decision table's own variables:** an input column whose label is a plain name (`employeeManager`) is a
  variable of the table, calculated there (`appServices.managerOf(actors.initiator)`) once, and read by name in its
  rules' outputs; over a data field of that name, never one of the protocol's. `evaluateAsync` works out a call once.
- **An assignment policy's `[]` clears a field:** an empty list in `candidateUsers` or `candidateGroups` clears what the
  task's attributes or lane gave ("this assignee, and no one else"); an empty cell still leaves it as it was.
- **An actor is the user who completes a user task, or starts the process at a start event:** `owf:actor` is read
  there only; on another element `verifyModel` warns (`actor-element`).
- **Actors:** who did what in an instance, worked out from its items, nothing stored: `actors.initiator`,
  `actors.assignee`, `actors.candidate`, and `actors.<name>` for the elements a model names so
  (`owf:actor="approver"`): who completed them, a list when several, latest first; in a multi-instance, those of the
  item's branch. A rule asks "is this user the approver" with an `actors.approver` column and `user.userName` in its
  cell. `verifyModel` warns of an actor no element is (`actor-unknown`). A security policy deciding about a task reads
  its item's actors and data.
- **FEEL calls the application's services:** `appServices.regionOf(data.requester)` in a condition or a decision
  table's input; an async one is awaited (`DMNEngine.evaluateAsync`).
- `SecurityPolicy.whoMay(instance, { users, roles, admins })`: the reverse of a security policy, who may do what with
  an instance, and the actors each person is.
- **In place of PR #286's proposals:** labels are templates in the model, filled in when shown and never stored (no
  `display` settings, no label saved at each save); roles and assignment are `roles.json` and DMN policies in
  `policies/assignment/` (no `resolveAssignment` hook, no `camunda:properties`, no `assignment` settings): a policy's output
  can be a `$(...)` expression to reach the application's code. The delegate's optional `instanceLabel` stays.
- **Assignment policies** (docs/docs/assignment-policies.md, `engine/AssignmentPolicy.ts`), a first try: a user task's
  `camunda:assignmentPolicy` names a DMN table in `policies/assignment/<name>.dmn.xml` (one written directly in
  `policies/` is moved there when read); when the task starts, its first matching
  rule sets `assignee`, `candidateUsers` and `candidateGroups` (a FEEL value, or a `$(...)` model expression), over the
  task's attributes and lane. The item keeps `assignment: { policy, rule }`; the Rationale says who and why, or why
  nobody (no match, no policy, a failing one: the task is not failed). `roles.json` lists the roles (`roleNames`, `saveRoleNames`, `roleUses`: where each is used). `verifyModel`:
  `assignment-policy-not-found`, `assignment-policy-invalid`, `assignment-policy-output`, `role-unknown`,
  `roles-invalid`. `DMNEngine` keeps output cells a caller names as text (`keepOutput`) and the rules matched (`matched`).
- **Labels** (docs/docs/labels.md, `engine/Labels.ts`): `camunda:label` on the process, `camunda:label` and
  `camunda:endLabel` on any element, templates with their values named (`Client: ${Client = data.clientId}`);
  filled in when shown, from the case's data and its own model, nothing stored: `labelInstances`, `labelItems`,
  `fillTemplate`, `templateProblems` (`engine/LabelTemplate.ts`, no dependencies). A missing value takes its name
  along. Defaults: the delegate's optional `instanceLabel(instance)`, else `<model> #<caseId>`. `verifyModel`
  reports a label that is not a template of data paths (`label-template`).
- **Filters by label:** `labelFields(server)` (the named values the models' case labels offer, with their data
  paths) and `labelQuery(fields, { model, field, op, value, search })`: a query on those paths, for `findInstances`
  and `findItems` (contains in any case, or is; a number as a number too; search everything).
- **Filters by label work on what a label shows:** `labelFields` offers every `${data.…}` placeholder of a case
  label, a plain one under its path's last name (`${data.caseId}` is caseId), and `caseId` for a model with no case
  label (unless the delegate's `instanceLabel` labels it); `labelQuery` with a value and no field looks in every field.
- `labelInstances` reads the sources of cases given without one (a summary, an API's answer) in one query, so they
  are labeled by the model they run; a value that is only spaces is missing, like an empty one; an end label's
  `${completedBy}` is filled from a task's `completedBy` when it has no `userName` (an API's task).
- **`bpmn-server setup [folder]`**: an application's `.env` settings step by step, from bpmn-web's settings schema:
  the database (checked), the first administrator, the site, sign-in and design, email, the API keys, AI access, the
  environment and API trace. A profile (production, development) suggests the values; nothing is written until the
  summary is confirmed, and the `.env` before is kept as `.env.bak`. With no application in the folder it runs `init`
  first. `--yes` for the profile's values, `--no-check`.
- **`$regex` (with `$options`) in the in-memory and SQLite stores' queries** (`DocumentQuery`), as MongoDB has it: an
  application's query, and bpmn-web's lists that leave test instances out, work on them. `$where` and other operators
  they do not know are still refused.
- **The in-memory and SQLite stores give a document stored without an `_id` one ordered by time** (`orderedId()`, 24
  hex characters), as MongoDB's ObjectIds are: newest-first paging by `_id` (the instance lists, `find` with `after`)
  now means the same on them. Documents stored before keep their ids; in a SQLite file made before, they sort among the
  new ones by their text.
- `settingProblem(value, entry)` and `settingsProblems(env, schema, names)`: settings checked against bpmn-web's
  settings schema, one line each (a wrong kind of value; a name close to a setting's). `setup` and bpmn-web's start use
  them.
- `setup`'s database step offers SQLite (`sqlite:<file>`, written as `DATABASE`; its folder checked), beside MongoDB
  and memory.
- **`init` at a terminal asks setup's steps**: the folder and what it serves (both, api, ui), then the same steps as
  `setup`, before `npm install`. `init --yes` and its options are unchanged, for scripts. The settings schema is packed
  with bpmn-server (`templates/settings.schema.json`) so `npx bpmn-server init` has it before bpmn-web is installed;
  without it, `init` asks its own questions, as before.
- **An application's `npm run setup` runs `bpmn-server setup`, then prepares the database** as before. With no
  terminal (`install.sh`, the Docker image, CI) setup asks nothing and changes nothing, so those are unchanged. `init`'s
  next steps no longer list `npm run setup`: `npm start` prepares the database.

### Changed
- **`SECRETS_KEY` is `CONNECTORS_KEY`'s new name**: the server's key for the secrets it stores encrypted (each
  connector's own key), not a connector's credential. `CONNECTORS_KEY` is still read when `SECRETS_KEY` is not set, and
  the log says once to rename it; with the same value, the stored keys decrypt as before (`secretsKey`). Test:
  `test/connectors.test.mjs`.
- **Each policy add-on has a folder of its own**, in the code and in the models folder.
  - The code: `src/addons/assignment`, `notification` and `security`, beside the other add-ons; what the three share
    (the actors, the policy folders) in `src/addons/basics`, which is no add-on. `policies` in `app-config.json` is
    still the three (`policiesAddOn`, deprecated).
  - The models folder: `assignment/`, `notification/` (its `templates/` too) and `security/`, where they were
    `policies/assignment/` and so on. A folder from before is moved to the new one the first time it is read, and the
    log says so once (`movePolicyFolder`); a file already in the new folder is kept, and the old one left where it is.
  - Tests: `test/assignment.test.mjs` (the move), `test/add-ons.test.mjs` (no add-on imports another; `basics/` is
    shared).
- **Add-ons' titles**: Modeling tools is **Model History**, Forms and display **Extended Forms**, Security **Access
  Control**; their names (`modeling`, `forms`, `security`), what an `app-config.json` says, are as they were.
- **The policies are three add-ons** (were one, Policies): **Assignment** (`assignment`: who works on each task and who
  may start a process, assignment policies), **Notifications** (`notification`: notification policies) and **Access Control**
  (`security`: security policies), each with its manifest, its settings and its doc page, on or off on its own. What
  they share, the actors (`actors`, `instance.actors`), is there while any of them is on (`policies/basics.ts`); the
  roles are the server's. `"policies"` in an `app-config.json` means the three (`addOnNames`); `policiesAddOn`,
  `policyAddOns()` and `policiesManifest` are kept. A model using an add-on that is off is warned once for each.
- **Indexes for task lists and dashboards on MongoDB.** `dataStore.install()` (setup, and each start of bpmn-web) also
  makes `{items.status, items.elementId}`, `{items.status, items.type}`, `{name, status}` and `{status}` on the
  instances (`DataStore.QUERY_INDEXES`). Before, the waiting tasks, a process's instances and the dashboard counts read
  every instance, ended ones included. With 50,000 ended and 1,000 waiting, a task list took about 300 ms (a user's
  about 1,100 ms) and now takes about 30 ms; the counts take under 5 ms. Existing databases get them at their next start.
  The in-memory and SQLite stores are unchanged. Test: `test/indexes.mongo.test.mjs`.
- **A new application's `.gitignore` leaves out `api-trace.jsonl`**, the API trace `bpmn-server setup` turns on
  (`API_TRACE`): what the running app writes is not committed.
- **A page of a list is cut in the database.** The storage port's `find` takes an optional `limit` (the first that
  many after sorting: MongoDB's `limit`; the in-memory and SQLite stores the same), and `findInstances(query, {
  projection, sort, limit })` passes it. `findItems(query, { lean: true })` (and `BPMNAPI.data.findItems(query, user,
  { lean: true })`) reads each item's instance without its data and tokens, for lists: the items have no `data` or
  `instanceData`. An adapter written before `limit` still works: the data store cuts what it returns.
- **A launched server's host writes nothing of the engine's** (docs/design/engine-isolation.md). Its `dataStore` is a
  read-only instance viewer, `definitions` model access (the models' files, no database), and `connectors` keeps the
  connectors' files; a write of the engine's data through them (an instance, a lock, the models' index, a connector's
  key or test, `install`) throws `ENGINE_ONLY`, naming the call to use, and `server`, `db` and `monitor` are not
  there. New: `server.models` (`save`, `rename`, `remove`, `deleteVersion`: the files, then the engine told);
  `server.documentStore`, the host's own store; engine calls `releaseLocks`, `claim`, `releaseClaim`,
  `install({ rebuild })`, `modelSaved`, `modelRenamed`, `modelRemoved`, `setConnectorKey`, `clearConnectorKey`,
  `testConnector`, `connectorRemoved`; `ModelsDatastore.saveFiles`, `renameFiles`, `deleteFiles` (files only) and
  `indexModel`, `unindexModel`, `renameIndex` (the index only); `Connectors.setScheme`, `storeKey`, `clearScheme`,
  `forgetKey`, `removeFile`, `forget`, the halves of `setKey`, `clearKey`, `remove`. An embedded server
  (`new BPMNServer`) is as before.
- **Connectors are files in the models folder's `connectors` folder**, `connectors/<id>.connector.json` (one written
  beside the models by an earlier 3.7 build is moved in the first time it is read), near the models that call them: the same
  document the `wf_connectors` collection held (name, address, operations, groups, the key's scheme, the OpenAPI
  document, now as JSON). Kept in Git and released with the models, found by their tests, copied with an application's
  folder. Each server keeps its own key (encrypted with its `CONNECTORS_KEY`) and last connection test in
  `wf_connectors`; a file holds no key. A connector kept whole in the collection before is written out to its file the
  first time it is read, its key kept. `server.connectors` keeps its methods (docs/design/connectors-as-files.md).

### Fixed
- **A matching key is its throw's only**: the key a throw event's script set (`this.context.messageMatchingKey`) stayed
  on the execution and narrowed every later throw in the same run, one meant to reach every instance too. It is read
  once for its throw, and cleared. Test: `test/throw-events.test.mjs`.
- **The application's `instanceLabel` hook labels cases seen from a host** (#295): a launched server's delegate is
  only what it knows of the application, so the hook was never there and every case without a model label showed
  `<model> #<caseId>`. The host now asks the engine, where the code is, for all of a list's cases in one call (an engine
  call, `instanceLabels`; the engine's `facts` say whether there is a hook), in this process or at `ENGINE_AT`. Test:
  `test/instance-label-hook.test.mjs`.
- A scenario's `@evaluate` failed in an engine in the same process (`npm test`): `server.engine.invokeDecision is not
  a function`. It evaluates the decision itself, and finds a policy by its tests' name.
- **MongoDB paging by a field many instances share** (`dataStore.find` with `sort` and `after`, Aggregate.ts;
  discussion #247). Page after page repeated some instances and left others out:
  - The sort had no tie-break, so MongoDB could order a tie differently from one page to the next, while the cursor
    broke ties by `_id`. Rows are now sorted by `_id` after the sort field.
  - The cursor read the type of its value from the text. Text that reads as a date ("Stage 1", "A-1") was compared
    as a date, and text that reads as a number ("007") as a number, so the next page found nothing.
    - The cursor now writes the value's own type: `d:` for a date, `n:` for a missing value, a number as it is.
    - Text is written as it is, or as `s:<text>` when it would read as one of those.
    - Cursors from before still read as they did.
  - A missing value gave an `undefined` cursor. Sorted descending, the instances without the value were left out.
  - A nested path (`data.a.b`) gave the cursor `[object Object]`.
  - A value with a `|` in it split the cursor.
  - A sort field that an inclusion `projection` leaves out sorted every row as a tie. It is now kept in the
    projection and returned.

  Test: `test/paging.mongo.test.mjs` pages each sort one, two and three rows at a time and checks every instance
  comes once, in the unpaged order.
- **Logging a `null` no longer throws.** `Logger.toString` read `null.constructor`, so a `null` among a log call's
  values (or `[null]`, or an object without a prototype) threw a TypeError in the caller: `engine.throwSignal(null)`
  threw where it means to answer `null`. Tests: `test/logger.test.mjs`; `test/throw-events.test.mjs`, which also covers
  a signal starting a process and reaching the throwing instance's own waiting branch.
- **A security policy's data path that is not there shows nothing.** `SecurityPolicy.visibleData` with the path
  `a.b.c`, where `a.b` is not an object, showed `a: { b: {} }`: a wrong value, and the data's shape. Now the path adds
  nothing. Tests in `test/security-policy.test.mjs` (now tagged security-policies), with a policy name that leaves the
  folder (`../x`) refused, `SECURITY_POLICY=off`, a policy that cannot be read, and paths given as text.
- **On MongoDB, paging items by an item's field no longer skips the rest of the cursor's instance.** `dataStore.find`
  with an item filter gives a row per item; its cursor (`<value>|<instance _id>`) left out every row of that instance,
  so its later items never appeared on the next page (a task list sorted by an item's field lost tasks). Now a later
  value is enough, as the other stores page (DocumentPager). Test: `test/paging.mongo.test.mjs`, which runs the paged
  search on MongoDB through every case the other stores' test does.
- **A signal that reached an instance is not issued as uncaught.** `DefaultAppDelegate.signalThrown` checked
  `throwSignal`'s answer for `.instance`, but it is a list of what the signal reached, so `issueSignal` (for a signal
  nobody catches) was called for every signal, caught or not. Test: `test/throw-events.test.mjs`, the first of a model's
  throw events through the default delegate. Removed: `Model.ts`'s `DataQuery`, `InstanceQuery` and `ItemQuery`, and
  `DefaultAppDelegate.ts`'s `delay`, none of them exported or used (the exported `Query` stays).
- **Error, escalation and signal events describe themselves rightly.** An error event said "catches message 'E1'" (as
  did an escalation), and a signal event's `describe()` gave one `[label, text]` pair instead of a list of them, so the
  designer's descriptions (which keep only the pairs) left signals out. Now `Error` / `catches error 'E1'` (`'any'`
  with no code), `Escalation` / `throws escalation 'Late'`, and `[['Signal', …]]`. `Definition.getJson()` carries the
  same. Test: `test/describe.test.mjs`, which also covers every behaviour's description and `BehaviourLoader.register`.
- **A `$py` script on a server without Python fails the script, not the server.** The spawn's error (ENOENT) had no
  handler, so it was an uncaught exception that ended the whole process. Now the script fails with "Python could not
  be started". Test: `test/python-missing.test.mjs`.
- **A log saved to a file can be read on Linux.** `Logger.save` (and `saveForInstance`, with `logFolder`) created the
  file with mode `666` in decimal (octal 1232): its owner could not read it. Now `0o666`. Windows ignores the mode, so
  only Linux and macOS were affected. Test: `test/logger.test.mjs`, which failed on Linux.
- **An escalation is caught by an escalation event, and an error by an error event.** Looking for a catcher, any
  boundary event without the thrown kind's definition counted as a catch-all: a script's escalation went to the
  task's error boundary event, and an error could go to an escalation boundary event. And an escalation boundary
  event's code was never read (moddle gives the reference as `escalationRef`, as `errorRef` for errors), so one for
  a code caught every code. Test: `test/boundary-kind.test.mjs`; testSampleApp's test-escalation2.
- **A multi-instance task on a branch an exclusive merge cancels no longer keeps the instance running.** When
  another branch reached the merge first, the loop's rounds were cancelled but the loop's own token stayed running,
  so the instance never ended. Test: `test/loop-exclusive-merge.test.mjs`; testSampleApp's Complex Approval Process.
- **An item is saved once.** A loop's token with an empty path borrows its first round's item (issue 186's
  workaround); `Execution.getItems` listed it, and the instance saved it, twice. Same test.
- `Loop.cancel` with no other round no longer throws (#289), as on 3.6.1 and main.
- **`this.token.loop.end()` ends a parallel or sequential multi-instance loop.** Called by a round's script or
  listener, the loop ends when that round does: the rounds still waiting are cancelled and the process goes on, as
  when a completion condition holds. Before, a parallel loop ended this way waited for ever (not even its last round
  moved it on), and a sequential one ran every round regardless. A standard loop is unchanged. Test:
  `test/loop-end.test.mjs`; testSampleApp's Standard Loop feature.
- `Execution.assign`'s log line says to whom a task was assigned (`to:{"assignee":"agent-1"}`), not
  `to:[object Object]`, and what it was before (reported on PR #286). A claim or a reassignment now writes a Rationale
  entry (*is claimed by dora*; *is reassigned by mgr: assigned to ed*, why: what it was and what decided it). A
  reassignment by someone other than the one taking it replaces `item.assignment` with `{ userName }`, now one of
  `{ policy, rule }` or `{ userName }`; a claim keeps the policy that offered it. An assign that leaves the same people
  (a form sends every field) writes nothing and keeps what decided.
- **Checking a model with a compensation association** (a compensation boundary event to its handler) no longer fails
  (`Cannot read properties of undefined (reading 'forEach')`); the editor's Problems list stayed empty for it.
- `scheduling process <model> at ...` is logged once for a process timer: the timers read again (at start, by the
  re-read) logged it each time, though it was scheduled only once.
- `SecureUser.qualifyModels` gives the query back when the security rules are off, as the other `qualify*` do (it gave
  `true`).
- **A query for a field that is `undefined` matches a document without it, on SQLite too** (`DocumentQuery`): `undefined`
  is `null`, as MongoDB's driver sends it. A document read back from JSON has no key where one kept in memory had
  `undefined`, so on SQLite the models' start events (`findEvents({ 'events.subType': undefined })`) were not found.
- **A connector written out from the database (before 3.7) keeps only the key fields it had**: no `setBy: undefined`,
  which one store kept, another dropped and MongoDB would make `null`.

### Removed
- **`IUserService`**: the engine never used it (who acts is the `IUserInfo` each call carries; a task's assignee and
  candidates are names it checks against that person). Finding and managing users is the host application's: bpmn-web's
  own users are its `UserService`. An application that implemented `IUserService` keeps its class; only the type is gone.

### Changed
- In the repository, the sample application is at `apps/sampleApp` (was `sampleApp`): `npm run template` copies it from
  there, and `bpmn-server init` run from a checkout reads it there. The published package is unchanged.
- **On a server, the names are `owf`**: the command (`owf status`, `owf logs`, `owf password`, ...), a native install's
  folder (`/opt/owf/<app>`), its service (`owf-<app>`), user and group (`owf`), `/etc/owf.conf` and `/var/log/owf-install.log`;
  the Docker installation's command (`owf`, `owf.cmd`, `owf.ps1`). The npm packages, the Docker image
  (`bpmnserver/bpmn-server`) and the `BPMN_` settings keep their names. An install made before keeps its `bpmn` names
  when `install.sh` runs again, so nothing that runs moves; `bpmn` stays another name for the command, and the Docker
  folder's `bpmn`, `bpmn.cmd` and `bpmn.ps1` run `owf` (downloading it the first time), until 4.0.

## Release 3.6.0 (2026-11-10)
### Added
- **Each operation's outcome in the log**: when it saves, the engine logs `{"type":"outcome"}`, with the instance's status,
  the items whose status changed and the items that wait. A timer the server fires is logged as `Timer Fired`, a
  restart as `Restart Item`, not as `Invoke Item`.
- **`engine.deleteInstances(query)` and `engine.tagInstance(id, tag)`**: what changes an instance is the engine's. A delete takes each instance's lock, so a call running it finishes first, and cancels its timers. `api.data.deleteInstances` and bpmn-web's deletes go through it, wherever the engine runs; reads stay with the data store.
- **`startEngineService(server, { port, host, key, calls })`**: the engine on a port of its own, for its host's `BPMNServer.launch(configuration, logger, { engine, engineKey })`. `calls` adds to what the engine can be asked.
- `server.testStubs`: stubs of a service or a timer for a test's own instances, which no engine call or start option can set.
- **`camunda:elementVariable`** gives each round of a multi-instance its element and `loopCounter`; **`bpmn:completionCondition`**, with `nrOfInstances`, `nrOfCompletedInstances`, `nrOfActiveInstances` and `rounds`, ends a loop early, cancelling the parallel rounds still running.
- Output parameters on a call activity say what comes back; without them, all of the called process's data, as before.
- `dataStore.tagInstance(instanceId, tag)` marks a saved instance with a tag of the caller's, indexed by `tag.process`. The engine's saves leave it as it is.
- **`BPMNServer.launch(configuration)`**: a server seen from outside its engine. Its engine calls answer a JSON copy (`id`, `status`, `instance`), never a running execution; the delegate and services stay inside and keep theirs. `new BPMNServer(...)` embeds the engine, as before. `{ engine: 'none' }`: no engine; models can be read and saved, and what would run answers `EngineNotRunningError`. The settings `moddleOptions` and `servicesFile` say what it needs of the application without its code.
- **`new ScriptHandler({ context })`** (and `SandboxScriptHandler`): variables of the application's that scripts and expressions see, each computed from a copy of the data.
- A `language="JavaScript"` condition may give its value by **`next(error, value)`**, as an expression or in statements.

- `runTimers` and `runServiceTasks` in the configuration, a setting each (`demo` is deprecated: both false). A run's decisions
  now say "on this server" rather than "in this demo".
- `new SandboxScriptHandler({ callServices: true })`: a sandboxed script's calls to `appServices` and `appUtils` run, in the
  server, with JSON copies; only methods are reached, through plain objects. Without it they run nothing, as before.
- **FEEL conditions**: a sequence flow's condition with `language="FEEL"` is FEEL, over the data's values by name. JavaScript stays the
  default, and `${...}` is a wrapper whatever the language.
- `engine.start(..., options.instanceId)`: the caller may name the instance (an application whose record of it shares its id).
- `flags.only` (engine.start's `options.flags`): the instance runs one element, the one it starts at
  (`startNodeId`), and ends once that element is done; a user task waits first. To test a task by itself.
- `ModelsDatastore.deleteVersion(name, version)` (`ModelHistory.remove`): one saved version of a model removed; the
  others keep their numbers. It takes its turn with the saves.

### Fixed
- **A connector task with output parameters and no input parameters** (a list operation, `${output}` mapped to the
  data) failed on MongoDB with "Cannot convert circular structure to BSON" when the instance was saved during the call
  (a boundary event waiting on the task saves it). Its outputs were made on entering, as a throw event's are:
  `${output}` was the task's own output, set inside itself, and made before the call answered. Only throw events make
  their outputs on entering now; a task's are mapped at exit, from its result.
- **An instance with a multi-instance loop, saved with save points (every test run), failed in the memory store** with
  "function ... could not be cloned": restoring it wrote the live execution into its stored loops, which a save point
  shares, so the next save carried the whole server. The stored loops stay as stored.
- **`init`'s Leave Application is ready for production**: dates checked, any manager deciding, reminders while it waits,
  the approved leave recorded through a service (with HR fixing a refusal), the employee told, every element documented,
  and its tests beside it (`Leave Application.feature`, every path). The tutorials explain its design.
- **`npm test` in a new application** runs every model's tests (`processes/*.feature`) in memory, for a release and
  for CI; it exits 1 when one fails.
- **`npm run services` in a new application** pointed at a folder that only this repository has: it is
  `bpmn-web-services` now, a command of bpmn-web.
- `deploy/install.sh --packages <folder>` installs packed packages (`npm pack`) instead of npm's, to test a release
  before publishing; the application's `.env` is its user's and group's only.
- `init`'s sample application has the model **GitHub repository**: a service task calling GitHub's REST API through a
  connector added from the catalog, and a 404 caught by an error event (tutorial 8).
- **Renaming or deleting a model left its tests behind**: its `.feature`, `.engine.feature` and `.tests.json` now go with it, and a
  rename changes the model's name in its tests (the `Feature:` line and each `process:` naming it).
- **A user task in a lane with one candidate group failed when it started** (`item.candidateGroups.push is not a function`): one group is text, and the lane's was added as to a list. Both are kept, once.
- **A cancelled transaction ended its instance.** Every item had ended, but the token that waited on the transaction stayed waiting, so the instance stayed `running`.
- **A transaction inside a sub-process is undone when cancelled.** Its cancel found the sub-process, not the transaction, so nothing was compensated. And an instance whose compensation had run could not be loaded again: the association it went along was not found by its id.
- **A process timer's claim goes by its stored occurrence**, the same on every server; it went by a due time worked out on each, which could differ when overdue. A server that lost a claim takes the timer up again from the store (`timers.pollInterval`), so a repeating one goes on if the winner dies.
- **A repeating timer stopped when its server stopped right after it fired**: the stopping engine refused the next repetition. A repetition now goes on while the server finishes its running work, which waits for it.
- **A repeating timer stopped at a restart.** `R3/...` recovered by a server fired once and no more: how far it had got was not saved, and only the server that started it would go on. Its remaining repetitions now run.
- **Locks refuse to run with nothing to exclude anyone.** When the unique index can not be made, it is tried; if two inserts of one id both succeed, locking fails rather than giving no protection.
- **A process's timer start event started at the wrong place.** Its element id was passed as the user: with several start events the process began at one a user can start, and not at the timer's.
- **A lock lasts as long as its holder lives.** A running execution renews it, so one longer than `locks.staleAfter` (5 minutes) is no longer taken over by another server while it runs. Only a dead holder's goes stale.
- The engine's service answers an oversized request with 413, not a broken connection.
- `engineTimeout` (`ENGINE_TIMEOUT_MS` in bpmn-web): a host stops waiting for its engine, with an error, `ENGINE_TIMEOUT`, that says the engine may still be running what it was asked. Nothing is tried again.
- A timer's text (`PT${data.hours}H`) was written back into its definition when first filled in, so later rounds of a loop got the first value; each item now fills in its own.
- With `timers.forceTimersDelay`, a cycle's repeats were not read, so `R3` fired once.
- A sub-process that finished within its own start could go on twice, and failed with `this.currentNode.getOutbounds is not a function` after an exclusive gateway with a default.
- A call activity's called process runs as the user whose action reached it, in the caller's tenant; it ran with no user and no tenant.
- A called process that ended within the call lost its data, and the call failed with "query produced no items".
- Filtering items with several comparisons on one field (`{ $gte: 5, $lt: 10 }`) checked only the last of them; every one must now hold.
- An error end event outside any sub-process no longer crashes the engine and leaves the instance running: the error goes to what catches it, or the instance ends there.
- A model with several start events, started with none named, begins at one a user can start; it began at the
  first drawn, a message, signal or timer start included.
- A joining gateway is one item. Each branch that arrived added one (a join of 3 branches showed 3 gateway
  items, since the first release); now the item that goes on keeps the first arrival's seq and start, and the
  waiting branches' items are dropped. Its log tells it as one item: Started, Waiting, `Arrived` (a later
  branch), Ended.
- An item's end is logged once (a join's item logged `Ended` twice).
- A restored instance numbers its new items after its highest seq; it counted its items, which gave two items
  the same seq once seqs had a gap.

### Changed
- Items are numbered from 1 (`item.seq`; it was from 0), as bpmn-web shows them. Instances already started
  keep their numbers.
- Decisions in the log are a block each: `seq:` (the item's seq) and the element, `action:` (taken, not taken,
  takes ..., waits, continues, ...) and `why:` (the condition, its result and the values it read, a gateway's flows,
  what a join waits for). The log entry also keeps `seq`, `element` and `action`. `token.decision()` takes an
  `ExecutionDecision` (`{ seq, element, action, why }`); a string is still logged as it is.

## Release 3.5.2 (2026-11-04)
### Added
- **Connectors** (`src/connectors/`): REST APIs described by OpenAPI 3.0 or 3.1 (JSON or YAML), which a service
  or send task calls with `camunda:connector` (`<connector>/<operationId>`) and the connector's own input and
  output parameters. `server.connectors` adds them (from a URL or a document), updates, refreshes, removes, tests
  and calls them; documents are kept compressed, their local `$ref`s resolved in memory. Keys (bearer, API key,
  basic) are encrypted with AES-256-GCM (`CONNECTORS_KEY`) and never returned. A call has a timeout, retries for
  idempotent methods on network errors, 429 and 5xx, a response size limit, and `CONNECTORS_ALLOW_HOSTS`; a
  non-2xx status is the BPMN error `HTTP_<status>`. Demo mode does not call. `configuration.connectors`:
  `timeout`, `retries`, `retryDelay`, `maxResponseBytes`. Kept in `wf_connectors`, in the backup.
- `verifyModel` checks connector tasks: `connector-not-named`, `connector-and-service`, `connector-unknown`,
  `connector-unreadable`, `connector-operation-unknown`, `connector-input-missing` (errors);
  `connector-disabled`, `connector-operation-disabled`, `connector-input-unknown` (warnings). A connector task
  is no longer reported as naming no service.
- **SQLite storage:** `SqliteDocumentStore(file)` (`node:sqlite`, Node 22.5 or later), a table per collection,
  unique indexes, WAL so servers can share the file. `npm run test:sqlite` runs every suite on it.
- The storage port's optional `count`, `DataStore.countInstances`, and `backup()` on the data store and the
  models datastore.
- **Exceptions:** a task whose work throws is saved with the status `error` and the message
  (`statusDetails.error`, `.code`) instead of staying `start` with nothing to say why; `engine.retry(itemQuery)`
  (and `api.engine.retry`) runs its work again. `camunda:exceptionsAsErrors="true"` on a service, send or script
  task raises its exceptions as BPMN errors (the code: the exception's `code`, else its name) for an error event
  to catch.
- **Model history:** every save of a model is kept as a file in the models folder, `.history/<name>/0002.ann.bpmn`
  (the version, who saved it; when and the size are the file's). A save that changes nothing adds nothing.
  `modelHistory: false` in the configuration keeps none. `definitions.save(name, bpmn, svg, owner,
  savedBy)`; `history(name)`, `historySource(name, version)`, `purgeHistory(name)`; renaming a model moves its
  history, deleting it deletes it. `ModelHistory` is exported.
- `engine.upgradeRunning(models?, { dryRun? })`: moves the instances that have not ended onto their model's
  current saved source. With `saveSource` each instance keeps the source it started with, so a corrected model
  never reaches it otherwise. Before any change the model is checked with `verifyModel` (a model with errors is
  refused); an instance is upgraded under its lock, and only when every step it has open still exists in the new
  model. Ended instances are never touched (`engine.upgrade` rewrites them too). The report gives each instance's
  outcome: `upgraded`, `would-upgrade` (dry run), `current`, `ended`, `stranded` (an open step is gone; listed
  with the step), `busy` (locked by a running step; run it again) or `failed`. Running it twice changes nothing.
- `appDelegate.verifyModel({ name, source, definition })` (optional): the application's own model checks, run by
  `verifyModel` after its own and reported with them (`severity` defaults to `error`). The model editor's check,
  the import checks and `verify` with a server all include them. A check that throws becomes a warning
  (`application-check-failed`).

### Fixed
- `DocumentQuery`: `null` matches an array element without the field, and a missing field equals `null`, as in
  MongoDB.
- An empty `<camunda:inputOutput />` failed to load.
- Behaviours' fields set in `init()` were reset when running from the TypeScript source (`npm run dev`).
- Locks were kept in a database named `bpmn` when the configuration named no database (`database.MongoDB.db`
  unset), while the instances went to the database in `db_url` (or the driver's default, `test`). Every
  application on the default configuration therefore shared one lock collection, and dropping or restoring the
  application's database left its locks behind. The database is now the one `db_url` names (`databaseName()`),
  for the instances, the models and the locks alike; `db` still wins when set.
- The locks' unique index was only made by `npm run setup` (`dataStore.install()`). A server started on a
  database without it could lock the same instance twice from two processes. The locker now makes the index
  before its first lock; if it cannot (no permission), it logs one warning and carries on as before.

## Release 3.5.1 (2026-11-02)
No changes to bpmn-server; released with bpmn-web and bpmn-client 3.5.1, which share its version.

## Release 3.5.0 — init, ${...} expressions, scripts in the debugger (2026-11-02)
bpmn-server, bpmn-web and bpmn-client are now one repository (bpmnServer/bpmn-server) and are released
together, with the same version.

### Upgrading from 3.2
Applications on bpmn-web 3.1 get this release on their next install. What can change for a model that ran on
3.2 (details: [What's new in 3.x](https://bpmnserver.github.io/docs/whats-new-3), Upgrading from 3.2):
- A text with `${...}` in it is evaluated: a Camunda-style bare name (`${id}`) now fails the run; write
  `${data.id}`. `bpmn-server verify` lists them (`expression-unknown-name`).
- Decision tables: columns are read by their input expression (not their label); no matching rule gives `null`
  or `[]` (not `{}`); a missing decision stops the task with a message naming it.
- `item.userName` of a completed task is the user who completed it.
- A failing script or expression throws its own error, not a new `Error` made from it.
- The model check has more checks: models that checked clean may show issues.
- A sub-process's execution listeners run once, on its item (they also ran as process listeners, where `this`
  was the execution, with no `token`). A repeating timer `R3/...` fires three times, not four.

### init: an application on bpmn-server and bpmn-web
- `npx bpmn-server init [folder]` creates a workflow application with bpmn-server and bpmn-web as its
  dependencies, then runs `npm install`. It asks what it is not told: `--mongo <url>` or `--memory` (a
  MongoDB in the application's process, mongodb-memory-server, to try it without a database server),
  `--port`, `--api-only` / `--ui-only`, `--no-auth` (no sign-in and no security rules, for development);
  `--no-install`, `--yes`. `.env` gets generated keys; `docker-compose.yml` runs a MongoDB when one is needed.
- It creates the sample application (bpmnServer4's `sampleApp`): models (Hello, Buy Used
  Car, Leave Application, employee-onboarding, Business Rules with its decision table), the services they call
  and element templates (`connectors/`), the app delegate (`delegates/`), `settings/config.ts`, `index.ts`.
  `--minimal` creates a one-model Hello application.
- The application's `package.json` takes the template's scripts and dependencies; `bpmn-server` and
  `bpmn-web` are this bpmn-server's version (the two are released together, with the same version).
  `.env` has `SERVE` (both, api or ui) for `--api-only` / `--ui-only`.
- Packing bpmn-server copies `sampleApp` into `templates/app` (`npm run template`, run by `prepack`;
  `postpack` removes it); in the repository, `init` reads `sampleApp` itself.

### Engine
- `engine.restart(..., { rewind: true })`: an instance that has not ended goes back to an item too, from the
  save point where it waited: a waiting task waits again, another element runs again.
- Instance flags, `engine.start(..., { flags })`, saved with the instance: `savePoints`, `saveLogs`; unset, the
  data store's `enableSavePoints` and `saveLogs` apply.
- Decisions in the log (entries of type `decision`; `Logger.decision`): a flow's condition with the values it
  read and whether it was taken; the flows a gateway took and why (the default flow, several conditions held at
  an exclusive gateway, none could be taken); a joining gateway waiting for its branches; the event that won at
  an event-based gateway; a timer's due time and what set it.
- An invoked item's `userName` is the user who invoked it (it kept the user of the call that created it), so
  completed tasks can be listed by who completed them.

### Fixed
- Branches arriving at a parallel join together joined twice: the second join went on from a sequence flow
  (`this.currentNode.getOutbounds is not a function`, 3.2 too). A branch between two nodes counts as still on
  its way. Seen after an inclusive gateway taking one flow (the sample's employee-onboarding).
- A boundary timer firing while a call on its instance was still running (a long service task) left that call
  waiting for itself: `engine.start` never returned (#124).
- A process's start and end listeners were not awaited: an error in one was an unhandled rejection; it now
  fails the call.
- A signal reaching several boundary events: thrown inside the instance, the engine refused the call back into
  it (`ReentrantCallError`); now the instance's own catching items are signalled on its running execution
  (`engine.throwSignal(..., from)`). Thrown from outside, a target that an earlier one ended
  (`ItemNotWaitingError`) is skipped.
- Ad hoc sub-processes: every activity without an incoming flow is offered at once; the sub-process completes
  when all are done, one reaches an end event, or its `completionCondition` holds. It used to end at once (its
  start event ended it), ending the flow next to it too.
- A user task whose form has no fields (`<camunda:formData />`) failed to load (`Cannot read properties of
  undefined (reading 'forEach')`): saving the model failed, and so did the pages that load it, such as the
  instance page.

### Tests
- The engine's feature scenarios (`test/scenarios`, mocha) moved to bpmnServer4's `testSampleApp`, where they
  run on the sample application's delegate; mocha, chai and mocha-cakes-2 are no longer dev dependencies.
- bpmn-web's old `src/examples` were checked against the tests. The features they showed and no test covered
  are now `testSampleApp/examples` (a sub-process loop, an event-based gateway, a multi-instance vote, an
  escalation, a restart), written to be read; the GitHub issues without a test are `testSampleApp/test/issues`
  (#124, #233, #245), and the problems found on the way, fixed above.

### Scripts and expressions in the debugger
- A model's scripts and expressions are compiled under names that say where they are,
  `bpmn:///<model>/<element>/<label>.js` (labels: the event of a listener, `script`, `condition`, an
  assignment's attribute, `collection`; a process's own scripts under `process`), numbered from their own first
  line. A debugger lists them by name and stops at their breakpoints and at `debugger;`; an error's stack points
  at the element and line.
- A failing script or expression throws its own error (its type, message and stack), not a new `Error` made from
  it; the error log names the script instead of printing the generated code.
- `IScriptHandler.evaluateExpression` and `executeScript` take an optional `label`.

### Package exports
- `repository`: bpmnServer/bpmn-server, folder `packages/bpmn-server` (the repository holds bpmn-server,
  bpmn-web, bpmn-client, the docs and the sample application).
- `exports`: `.` is the build as before (`dist/index.js`, its types); with the `bpmn-source` condition it is
  the TypeScript source (`src/index.ts`), for running from the source under tsx (bpmnServer4's `npm run dev`).
  `./*` keeps every other path of the package importable, as it was without an `exports` map.

### Expressions: ${...}
- `${js}` as a whole value is an expression, like `$js` and `$(js)`: conditions, assignments, timers,
  input parameters, loop collections.
- A text with `${...}` parts has each part's value filled in: `Order ${data.id} for ${data.customer}` (input
  parameters), `${data.region}-managers,auditors` (assignments, split at commas after), `PT${data.hours}H` (timers).
  An application's own script handler gets each part through its `evaluateExpression`.
- The model check compiles the `${...}` parts too, and reports Camunda habits: JUEL operators
  (`expression-juel`: `gt`, `and`, `eq`, ... with the JavaScript to write), names an expression does not have
  (`expression-unknown-name`: `amount` is `data.amount`), and a `${` without its `}` (`template-not-closed`).
  Input parameters are now checked as well.

### Data objects
- A data object (or data store) connected to an element by a data association, either way, is loaded by the
  application when the element runs: `appDelegate.loadDataObject(name, item)` (optional), its result put in the
  instance data under the name the diagram shows (`data.client`) and saved with the instance. Later elements
  read and change it like any data.
- `verifyModel`: `data-object-not-loaded` (a data object connected to nothing) and `no-data-object-loader`
  (the application has no `loadDataObject`).

### Decisions (DMN)
- Business rule tasks evaluate decisions as the DMN standard describes them, with FEEL (feelin) for input
  expressions and cells: quoted text, ranges (`[600..700]`), lists (`"gold","platinum"`), `not(...)`,
  comparisons, and FEEL expressions in output cells (`0.1 * income`). The earlier evaluator mis-read most of these.
- Hit policies: UNIQUE (the default; more than one match is an error), FIRST, PRIORITY and OUTPUT ORDER (by the
  output values' order), ANY, COLLECT with SUM, MIN, MAX or COUNT, RULE ORDER.
- Columns are read by their input expression (they were read by their label). Values arrive typed by the
  column (`"800"` from a form is 800 in an integer column).
- A file may hold several decisions; decisions that require others (DRDs) and literal expression decisions
  are evaluated.
- `camunda:decisionRef` names a file (`<name>.dmn.xml`) or a decision id in the models folder.
- The task's inputs are the instance data, overridden by its input parameters. `camunda:resultVariable` saves the
  result in the data; `camunda:mapDecisionResult` (singleEntry, singleResult, collectEntries, resultList)
  shapes it.
- **Changed:** when no rule matches, a single-hit table's result is `null` (it was `{}`) and a multi-hit
  table's is `[]`.
- Parsed files are kept until they change. The log says which rules matched; a missing decision or a cell that
  is not FEEL stops the task with a message that names it. No more console output.
- `DMNEngine` and `DMNParser` are exported.
- `verifyModel` checks business rule tasks against the models folder (or `options.decisionsFolder`; the CLI uses
  the model's folder): `decision-not-named`, `decision-not-found`, `decision-invalid` (unknown hit policy,
  cell counts, FEEL that does not parse), `decision-result-not-saved`, and `decision-input-from-data` (info).
- `verifyModel`: `parameter-is-text`, an input or output parameter written like an expression without its `$`.
- Samples: the Business Rules model and its loan approval table work (inputs had no `$`, the table had cells that
  were not FEEL).

### Timers
- Timers more than 24.8 days away (setTimeout's limit, 2^31-1 ms) are waited out in steps everywhere. Cron did
  this since 3.1.0; the timer's own fallback (a server without Cron) still passed the whole delay, which Node
  runs after 1 ms. A test now covers start timers and waiting timers of 30 and 40 days. **3.0.x and earlier fire
  such timers at once, and a start timer starts an instance every millisecond: upgrade.**
- A model's start timer record (`events[].timeDue`) held a promise (the timer's async timeDue(), not awaited):
  stored as `{}` by MongoDB, refused by the in-memory store, and an unhandled rejection for a `$` expression. It
  is now the first due time, or null for an expression.

### Definition
- `Definition.load()` starts over when called again; a second load listed each flow twice.

### verifyModel
- Checks multi-instance loop collections: they must compile as expressions (they are always evaluated).
- Checks `appServices.<name>` in scripts and expressions against the application's services (when the services
  provider can be had without a running execution): calling one the services do not provide is an error,
  reading one is a warning (`unknown-app-service`). A model looping over `Object.keys(appServices.rules)`
  with no `rules` in the services failed only when it ran; it is now reported before.

## Release 3.2.0 — Speed and memory (2026-10-28)

Measured with `npm run bench` (the expense process: start and two user tasks, in-memory store), before → after:

| | before | after |
|---|---|---|
| CPU per process | 21.6 ms | 9–14 ms |
| a process end to end (wall, machine-dependent) | 84–102 ms | 5–20 ms |
| a waiting instance, live-instance cache on | 316 KB | 49 KB (29 KB without saved logs) |
| a waiting instance, no cache | 41 KB | 28 KB |
| logger messages kept in memory | every message, never freed | none (unless asked) |

### Fixed
- **A fixed 10 ms pause on every step** (release 2.3.3, "avoid code blocking"): it made a process about 10× slower
  than its work. A step now yields with `setImmediate`, which keeps other work running without the wait.
- **The logger kept every message in memory**, for the life of the server, even when not printed or saved (about 90
  per process); it keeps them only when asked (`new Logger({ keepMessages: true })`) or when per-instance log files
  are written (`logFolder`).
- **Each definition built its own BPMN type registry** (`BpmnModdle`, about 190 KB and most of a load's time): one
  is shared (`Definition.moddleFor`); parsing a model takes 0.3 ms instead of 2.4 ms.
- **An instance collected its log lines even when they were not saved**: it keeps them only with
  `dataStore.saveLogs` (the default, so nothing changes by default).

### Added
- `test/perf.test.mjs` (in `npm test`): no fixed waits between steps, other work runs while a process runs, nothing
  accumulates in the logger, one shared type registry, logs kept only when saved, a memory ceiling per cached
  instance. `npm run bench`: speed (median of several rounds) and memory per waiting instance.
- `npm run test:load` (`test/load/`, not in `npm test`; about 3 minutes in memory, 6 on MongoDB). On the in-memory
  store, or on MongoDB with `LOAD_MONGO_URL` (database `bpmn_load_test`, dropped first); `LOAD_SCALE` multiplies
  every count.
  - stress: hundreds of processes at once, each keeping its own data; mixed processes with service tasks awaiting
    I/O; I/O waits overlapping across instances; many callers for one task, exactly one going through; three
    servers on one database; throughput and latency at 1, 10, 50 and 200 requests in flight.
  - speed: CPU budgets for a process and for a model load; a process costing the same as the store grows (MongoDB;
    a known limit of the in-memory store, which checks every document); finding waiting tasks among many instances.
  - memory: nothing held after instances are deleted, after servers stop, or after cached instances end; heap per
    waiting instance; peak heap of a burst of 500 requests.

## Release 3.2.0 — Runtime model reads, consistent instance visibility, verifyModel (2026-10-28)

3.1.0 restricted the runtime API further than its security rules required, which broke task
portals and end-user applications for non-admin users (bpmn-web among them).

### Changed
- `BPMNAPI.model` is back, **read-only** (`APIModelReader`): `get`, `list`, `findEvents`,
  `findStartEvents` (candidate rules of the start event apply), `getSource`, `load`, `verifyModel`,
  scoped to the principal's tenant. 3.1.0 had moved all model calls to `BPMNAdminAPI`, so a client
  that only needed to list startable processes or read a task form had to hold the API that also
  saves, deletes and renames models.
- `BPMNAdminAPI.model` (`APIModel`) extends the reader with `save`, `delete`, `rename`, `export`.
- `api.data.findInstances` returns the instances a principal may see whole again, as `findItems`
  does. 3.1.0 stripped data and items for non-admins, but `findItems` still returned the same data,
  so the stripping protected nothing and broke task and assignment forms.

### Fixed
- Model reads called without a query (`list(undefined, user)`) no longer fail; reads no longer
  change the caller's query object.

### Added
- `verifyModel(source, server?)` and `api.model.verifyModel(nameOrSource, user)`: checks a model without running it (XML and references, structure, gateways, diagram, the engine's own load, script/condition/expression syntax, timers, services, called models) and returns `{ valid, errors, warnings, issues }`.
- `bpmn-server verify <file-or-folder>... [--json]` (`npx bpmn-server verify model.bpmn`): `verifyModel` from the
  command line, no server or database; one line per issue, exit code 1 when a model has errors.
- Tests: `test/runtime-api.test.mjs` drives the runtime API as a task portal does, with non-admin
  principals (start events, forms, tasks, data, completion, tenant isolation); API boundary and
  security tests for the reader/admin split.

### Not changed (documented by a test)
- Instance visibility: `qualifyInstances` admits an instance when any of its items has no assignee
  and no candidates (e.g. its start event), so any principal of the tenant sees every instance.
  Tasks stay restricted to their candidates. Tightening this is a separate decision.

## Release 3.1.0 — Embeddable engine: ports, lifecycle, independent servers (2026-10-23)

Each change is described, as a future upstream pull request, in [UPSTREAM.md](UPSTREAM.md).

### Added
- Storage port `IDocumentStore` (MongoDB the default adapter; `MemoryDocumentStore`; any other through the configuration's `documentStore`), with `DuplicateKeyError` and the shared query semantics `DocumentQuery`.
- Lock port `ILockManager` (`lock`, `release`, `claim`), injectable (`locker`); owner identity (`serverId`), stale takeover (`locks.staleAfter`).
- `server.ready`, `BPMNServer.create(...)`, an idempotent `shutdown()` that waits for running executions; `onLifecycle(listener)` subscribers, awaited and isolated.
- `engine.cancel(query, user)`: terminates an instance and keeps it.
- `IDataStore.updateInstanceSource`; `DataStore.find` on any storage adapter (`DocumentPager`).
- Configuration: `documentStore`, `locker`, `serverId`, `locks`, `shutdownTimeout`, `timers.pollInterval`.
- `ItemNotWaitingError`, `ReentrantCallError`.
- Tests: `test/` (the engine on memory and MongoDB) and `test/scenarios` (bpmn-web's feature suite, `npm run test:scenarios`).

### Changed
- Several servers per process, each with its own engine, cache, listeners, timers and connections; `BPMNServer.getInstance()` and `BPMNServer.engine` kept, deprecated.
- No process-wide `uncaughtException` handler.
- Timers are the server's: cancelled on shutdown or cancellation, claimed so one server fires each, re-read so another server fires a stopped server's.
- Errors reach the caller as themselves; an ended item is not invoked again; a call on an instance its caller holds is refused.
- Services are called with their provider as `this`.
- The security bypass of `REQUIRE_AUTHENTICATION` / `ENFORCE_SECURITY` is each user's own, not latched for the process.
- Each save is one version (0 first); model files are written whole; modules import from their defining modules, not barrels.
- Package renamed `@ai-mde/bpmn-server` (private) in this repository.

### Fixed
- A message goes to the instance waiting for it before a start event: a waiting instance is never passed over for a new one (`throwMessage`; `waitingFor(kind, name, query)` finds every waiting item). A message start no longer passes the element id as the user.
- A data store's `db` replaced after it was made (an in-memory one, in a test) is the one its locker uses.
- `signalThrown` is awaited, as `messageThrown` is: the delegate's decision and its failure are part of the step.
- Queries on items: a dotted path into an item without its parent is no value (it threw); `$exists: false` holds (it never did).
- A called process ending advances its caller before returning (the CallTask race).
- Lifecycle subscribers were never notified; `process.exception` never ran after a failure.
- A lost connection was retried as lock contention; locks could be released by another owner.
- `timers.forceTimersDelay` left timers without a due time.
- `upgrade`'s `$nor` query (`elemMatch` without `$`); `saveInstance` kept every update promise for the store's life.
- The paged search opened a database the configuration does not name.
- A configuration factory not given was set to `undefined`.

## Unreleased — Require trusted workflow principals (#4)

- Require authenticated principals for workflow execution operations.
- Remove the runtime API's implicit default-user fallback.
- Reject engine calls when the integration layer has not supplied a trusted principal.

## Unreleased — Separate runtime and administration APIs (#2)

- Keep workflow execution operations on `BPMNAPI`.
- Move workflow-definition administration to the explicit `BPMNAdminAPI` surface.
- Add boundary tests preventing runtime clients from acquiring model-management capabilities.

## Release 2.3.8  -- 2026-3-15
Fix NPM i
## Release 2.3.7  -- 2026-02-04
Fix #257
## Release 2.3.6  -- 2026-01-27

- Fix Issue with displaying wrong svg
-  with saveSource option = true, started workflow should continue with the definition it started, however, svg was not refreshed, this release fixes this issue
-  fix design: svg is now saved with the instance in db

## Release 2.3.5  -- 2025-04-09
= enhance `dataStore.find` added more scenarios see docs/data_find.md

## Release 2.3.4  -- 2025-04-09
= enhance `dataStore.find` to ignore items 

## Release 2.3.3  -- 2025-03-27
- Avoid code blocking, adding puase() between operations
- Minor changes to logging
- Fix bugs in input/output parameters
## Release 2.3.2  -- 2025-03-26
- Added method `dataStore.find` to use mongodb aggregate function #247
- Added support for `python scripts`, now scripts stating with `$py` are treated as python, see `engine.ScriptHandler.ts` #248
## Release 2.3.1  -- 2025-03-20
- Fix bug, savePoints not saved
- Improved logging to help with animation
- Added variable `instance` to all javascript triggers to access root data: so 
```js
  instance.data // now refers to root data available to all subprocesses or loop items
```
## Release 2.3.0  -- 2025-03-14
Added Support for DMN 1.3 Rules Engine

## Release 2.2.23  -- 2025-03-10

Enhance Datastore Configuration #246
- change collection names from default
- saving of logs is optional
- saving of source bpmn xml is optional

## Release 2.2.22  -- 2025-03-10
- Fix Bug # 245:
    Error Event causes process status to be ended , while still other tokens active, error cancel events first then process its flow
    Fix: move Token.TokenEnded(token) to Execution.CheckEnd()

## Release 2.2.21  -- 2025-03-03
- Patch fixes for previous release, fixing problems with loop and subprocessing ending

## Release 2.2.20  -- 2025-03-02
- Adjust parentToken for escalation to be parent of subprocess

## Release 2.2.19  -- 2025-02-24
- Fix bug that signalId, messageId are not being saved in item
- Change response signature of engine.throwSignal now returns array of {instanceId,itemId}
## Release 2.2.18  -- 2025-02-18
- Fix bugs with Loop , completed counter is now correct
- Fix bug with loop subprocess not proceeding
- Fix bug with standard loop
Issue #233 , Issue #237 , Issue #238 , Issue #235
## Release 2.2.17  -- 2025-01-24
- Fix bugs with escalation, also cancels pending items
## Release 2.2.16  -- 2025-01-23
- Fix bugs with loop firing twice
## Release 2.2.15  -- 2025-01-22
- Fix error when token.currentItem is missing
## Release 2.2.14  -- 2024-11-13
  To fix issue #231
- engine.invoke noWait option changed behaviour:
  Old Behaviour:  engine.invoke complete the target node and continue execution till a wait state of end of process
  New Behaviour:  with 'noWait' option now it will complete the target node and return before continue with the rest of the process till wait state
  Example:
```ts
    let res = await api.engine.start('test-wait-invoke', {},user);

    console.log('about to invoke with noWait option')
    res=await api.engine.invoke({ "id": res.instance.id, "items.elementId": 'Activity_0z113lq'},{},user,{noWait:true}),
    console.log(`invoked`,res.item.element.type,res.item.status);

    report(res.instance);
```
## Release 2.2.13  -- 2024-09-20
- All JavaScript triggers are now async
- ScriptHandler can be assigned to a different class at configuration.ts
- This release require changes configuration.ts to add scriptHandler, add the following to new Configuration call
```ts
		scriptHandler: function(server) {
			return new ScriptHandler();
		},
```

## Release 2.2.12  -- 2024-09-19
Fix bug #227 - Erorr Handler from direct boundary event

## Release 2.2.11  -- 2024-0822
Fix bug #222

## Release 2.2.10  -- 2024-08-10
1.  Added item.statusDetails to contail bpmnError code 
2.  item.output is now saved to the db

## Release 2.2.9  -- 2024-08-09
  Minor changes

## Release 2.2.7  -- 2024-06-19
  data.findItems: Added $in condition
  Fixed Bug with query in items.vars.<varname>
## Release 2.2.6  -- 2024-06-12
  rollback last commit
## Release 2.2.5  -- 2024-06-12
  fixed bug, instance.data is now impacted by change on item.input during validate
## Release 2.2.4  -- 2024-05-30
### engine:
  added api.engine.upgrade()
  ade(model:string,afterNodeIds:string[]):Promise<string[]|{errors}>;

### ModelsData
    added the following to process:
            candidateStarterGroups
            candidateStarterUsers
            historyTimeToLive
            isStartableInTasklist
## Release 2.2.3  -- 2014-05
- Fixed bug with callTask
- JavaScript events errors now throw exceptions
- Logger.log  is now optional:  {includeLog: true}
- DataStore.findInstances now accepts sort as an option

```
	 * @param option
	 * 		-'summary'	minimal data
	 * 		- 'full'
	 * 		- {projection,sort} 
	async findInstances(query, option: 'summary' | 'full' | any = 'summary'): Promise<IInstanceData[]>{

```
- Added execution option: 'parentItemId' for callService
```
		if (options['parentItemId']) {
			execution.instance.parentItemId=options['parentItemId'];
		}
```
- Fix issue with async scripts for 'Task Assignment' by adding return

```
        else if (exp.startsWith('#')) {
            val = await ScriptHandler.executeScript(item, 'return '+exp.substring(1));
        }
```
## Release 2.2.1  -- 2014-04
### Fix Issue 186 
-  Loops/SubProcess/Transactions directly after gateways caused error of a token without any items, since loops create own tokens, fix: borrow item for subprocess
## Release 2.2.0  -- 2014-04
### API - no changes
### Events
- Added eventsDetails to event to include more details
### Logging:
-  some improved logging , log level
### Datastore:
-  findInstnaces options accepts projection
### Cancel/End processing
- almost total rewrite of the Cancel/End processing for nodes, loops
### Testing
- More test cases focusing in Loops, Transactions
## Release 2.1.13 -- 20414-04
Fix Issue #194 , loops inside loops 
## Release 2.1.10  -- 2024-03
- Now support escalation and error code in defining the catchEvent
- Added return { bpmnError:'code'}
- Added return {  escalation:'code'}
- Added process.exception event
- Added data sanitanizer 
- Fixed bug with gateway, added test scenario
- Fixed bug with loop and subprocess, loop and subprocess have own item now 
- Moved docs to mkDocs host at github.io
## Release 2.1.6  -- 2024-03
### Added
- .env.ENABLE_PROFILER will display MONGODB timing on console
- server.dataStore.archive(query)

## Release 2.1.5  -- 2024-03
- Add support to ad-hoc subprocesses
- Removed reference to UserService from back-end, kept in front-end only
- Fixed bug with subprocess not ending correctly
### Loop Changes:
- Change itemKey to contain entire dataPath
- Change Data Structure for loop from Array to Object
- Fixed bug with loop info not loaded on restore

## Release 2.1.0  -- 2024-03
### API model:
- Add: ```get(query:any ,user: ISecureUser): Promise<object[]>```  returns full model data, including documentation
- Change: ```getList(..)``` returns only names
### API engine

- Add: ```   restart(itemQuery, data:any,user:ISecureUser, options?:IEngineOptions) :Promise<IExecution>``` 
    restarting an already completed instance at a particular node
 

## Release 2.0.1 -- 2024-02
- Moved webApp as a separate Repo 
- Changed install procedure 
- Compile src into dist , repos only include src (TS)
- Re-Write docs 
- Added Docusaruas
- Configuration.ts: - Added UserService
- AppServices.ts is the location for all services
- Logger: added `info` to summarize actions
- Support TaskListener 
- Input/Output Variables now supports multiple types
- Timer: now supports timeDate type and repeat
- Process: supports script events
- ServiceName can now include child objects
- UserService: added `validate` Event

## Release 1.5.0 -- 2023-11
- New API
- Added User Authentication for WebApp
- Added User Management; Signup and Admin
- Added Assign function, users can Assign other users to the task
- Improved Users Interface to support above changes 

## Release 1.4.1 -- 2023-10-2
- Added Instance Locking, supporting multiple nodeJS servers running against same MongoDB
- Support lanes as role see [userAssignment](security.md#Pool-as-a-role) 
- Improve documentation

## Release 1.4.0 -- 2023-09-20

- Removes ACL/IAM and relies on the front-end to provide user authentication
- Uses UserTask assignment fields to capture assignment information
-- Add assignment fields to Item class
-- see [userAssignment](security.md) for details

## Release 1.3.22 -- 2023-05-18
-Fixed Issue with DataObject interface 
-Added item.vars to storage
## Release 1.3.21 -- 2023-05-16
-Fixed Issue Exclusive Gateway Convergence #87
## Release 1.3.18 -- 2023-05-07
- Fixed Issue # 84 https://github.com/ralphhanna/bpmn-server/issues/84
- Fixed Issue with Input Parameters #85
- Fixed Request to update dependencies #79   

## Release 1.3.15 -- 2022-11-20

- Added to .env
    definitions_path
- Timer now supports Repeat format R3PT15M
- Fixed bug with gateway converge
- Added the following to API
  - definitions/import
  - definitions/delete
  - definitions/rename

## Release 1.3.10 -- 2022-09-20
- SendTask is working same as Service Task - Issue #58
- Support Repeat Timers using format R3/PT3S
- Improved support for Error Event
    need to support errorId
- Added Escalation Event Type
- Added Transaction support
-   Cancel Transaction
-   Compensate Transaction
- Added Color scheme for Activity Status

## Release 1.3.9    - 2022-07-09

- SendTask now behaves same as ServiceTask
- BoundaryEvents
  - Handle interrupting and non-interrupting
  - Interrupting cancel the parent task and its flow

## Release 1.3.8    - 2022-07-09

- Fix errors in throwSignal/throwMessage in bpmn-client
- Fix errors in throwSignal/throwMessage in api [#52](https://github.com/bpmnServer/bpmn-server/issues/52)
- Fix bug showing instance 'end' while still running when in gateway
- Fix issue with editing element name in property panel [#54](https://github.com/bpmnServer/bpmn-server/issues/54)
- Include tmp folder in install [#56](https://github.com/bpmnServer/bpmn-server/issues/56)
- Minor changes to UI - preserve the last process

## Release 1.3.4    - 2022-01-09

Fix bugs with Throwing Messages and Signals

## Release 1.3.3    - 2022-31-08

### [Issue #41](https://github.com/ralphhanna/bpmn-server/issues/41) Fixed - configuring service task in BPMN-Properties-Panel

No need to edit the bpmn file.

### [Issue #42](https://github.com/ralphhanna/bpmn-server/issues/42) Fixed - running engines after processes end

Now engines are removed as they complete

### [Issue #43](https://github.com/ralphhanna/bpmn-server/issues/43) Fixed - Discrepancy with findItems

Now FindItems returns all the items within the instance that meet the condition

## Release 1.3.2    - 2022-30-08

Fixed import process error due to old version of connect-busboy

## Release 1.3.1    - 2022-30-08

Fixed compile error with updated tsc

## Release 1.3.0    - 2022-21-08

This is a major release, requires an upgrade and changes to existing code base.

### Support bpmnjs properties-panel

Provides a UI to edit bpmn definition, therefore, no longer a need to edit the bpmn file

In order to provide this, changes to bpmn specification to be more compliant as follows:

#### Event Script definition

- the only events are: start,end 
- old format:

```xml

    <bpmn:startEvent id="StartEvent_1ohx91b">
      <bpmn:extensionElements>
        <camunda:script event="start"><![CDATA[
        console.log("This is the start event");
          this.applyInput({records:[1,2,3]});
          console.log(this.data);
          console.log("This is the start event");]]></camunda:script>
      </bpmn:extensionElements>
      <bpmn:outgoing>Flow_18xinq3</bpmn:outgoing>
    </bpmn:startEvent>
    
```
- New format:
```xml
      <bpmn2:extensionElements>
        <camunda:executionListener event="start">
          <camunda:script scriptFormat="JavaScript">
			script1
		  </camunda:script>
        </camunda:executionListener>
        <camunda:executionListener event="end">
          <camunda:script scriptFormat="JavaScript">
			script2
			</camunda:script>
        </camunda:executionListener>
      </bpmn2:extensionElements>
```


#### Input/Output Definition

Handling Input and Output has changed please [this for details](data.md#Input-Output_Data)

#### Conditional Flow
- Old Format:
```xml
    <bpmn:conditionExpression xsi:type="bpmn:tExpression">
		<![CDATA[(this.needsCleaning=="Yes")]]>
	</bpmn:conditionExpression>
```
- New Format:
```xml 
    <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="JavaScript">
		(item.data.needsCleaning=="Yes")
	</bpmn:conditionExpression>
```

## Release 1.2.5    - 2022-16-08
Added API
    engine/status

## Release 1.2.4    - 2022-08-08
### Added:

- Access Control Rules 
- Client API can specify the userId 
- Improved documentation

## Release 1.2.0    - 2022-08-08

Added WebAPI calls
Added Remote access through bpmn-client package
improved documentation

## Release 1.1.4    - 2020-07-21

### Added
- docs\examples.md add lot more examples
- engine.start(...,options)
- AppDelegate now has serviceProvider class as a separate object
- 

### Changed
- signature to service calls
  - old format: service(item);
  - new format: return=service(input,executionContext);

### Removed
-   server.cron.checktimers();

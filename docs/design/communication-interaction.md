# Communication and interaction: the design

**Status:** built; reworked 2026-12-02: the outbox is the engine's, kept in the instance (In brief, below), on every store. First built on the `communication-interaction` branch (2026-11-30), **tests run and passing** (2026-12-02: packages/bpmn-server/test/communication.test.mjs, apps/testSampleApp/test/web/endpoints.test.mjs; the outbox and inbox on a store with transactions made for the tests, one test on a real replica set when MONGO_REPLSET_URL is set; the endpoint pages with the add-on on are not covered): the MongoDB transaction and save triggers (§8; messaging and item sync run on MongoDB on a replica set only, decided 2026-11-30), the messaging add-on (outbox, inbox, §3, §4), interaction endpoints (§5) and replication (§10) as add-ons that are off until `app-config.json` names them. Not built: queue adapters (§6), notifications through the outbox (§7), the contract card's steps for these, the item event coverage test. The design as first written (2026-11-30): It follows [communication-architecture.md](communication-architecture.md), which
decides *what* is where: the engine executes workflows, the host application manages communication and external interaction.
This document says how that is done on what OWF has today, in what order, and what is still open.

It is the "outbox, later" that [roadmap-3.8.md](roadmap-3.8.md) left for after the integration work. It is **not** the engine's
lifecycle-event feed an application would read by cursor (that stays out of scope, see §11): this moves messages and invitations
*between* OWF and other systems, and it lives in the host.


## In brief: the OWF Outbox (agreed 2026-12-02)

One optional Outbox component in the host application supports outbound BPMN messages, inbound BPMN messages through an
inbox, and item synchronization to external databases. It shares worker, retry, and recovery logic across all three. The
BPMN engine owns message correlation and workflow execution.

* **Outbound messages and item synchronization.** The agent raises a trigger during the OWF commit. The component saves the
  outgoing work in the same transaction as the workflow change. A worker sends the message or applies the external
  database update after commit. Retries use stable operation IDs, and item updates use version checks to prevent stale
  writes.
* **Inbound messages.** The component saves the message before acknowledging receipt. A worker invokes OWF, and the
  workflow change and applied-message marker commit together to prevent duplicate processing.
* **MongoDB storage.** The implementation can use a separate collection in the same database and transaction, or embed
  outbound records in the instance when one atomic update covers both writes. The inbox supports messages that arrive
  before an instance exists.
* **Notifications.** Notification remains an independent service that decides when, whom, and what to notify. It can use
  the Outbox for durable delivery or handle delivery itself.

**As built (3.8, 2026-12-02, decided the same day): the outbox is the engine's, part of every instance.** Not an option: every server
has it; what each entry does is up to whoever registers for its kind.

| Point | Built |
|---|---|
| Outgoing work saved with the workflow change | Yes, **in the instance**: `instance.outbox`, written with its state in the same single-document save. No transaction, no replica set: every store |
| A worker after commit | Yes: once an engine call has saved and released the instance, its committed entries are handed to their kind's handler (`registrations.addOutboxHandler`); the call returns after. A **pass** (at start-up, then every `OUTBOX_POLL_SECONDS`) delivers what is pending: what a stop left, what failed and is due again |
| Retries, stable operation IDs, recovery | Each entry's key is stable; how it went is kept apart (`wf_outbox_status`), written only by the outbox, so it never races the instance's saves; a delivered entry is pulled out of the instance by its key. Backoff, dead after `OUTBOX_MAX_ATTEMPTS`, a lease for one left `sending` |
| Messages between instances | Through the outbox, both ways the model runs: the receiver gets it after the thrower's save, and once (`appliedMessages`, its key kept in the receiving instance's save). The thrower's own items still get its signals in its step |
| Messages no model takes | To the application (decided 2026-12-02 for this release): `appDelegate.issueMessage` / `issueSignal` with the entry's key, the matching key and the thrower; a throw is tried again. Routes to other systems in Settings: later. Signals as messages, the same logic |
| Notifications | An outbox kind (`notification`): kept in the case's outbox in its step (or under its lock by `engine.appendOutbox`, from the timer pass), told through the application's `notify` after the save, kept in `wf_notifications` with how it went, tried again when `notify` fails |
| Item updates with version checks | An outbox kind (`itemsync`): a snapshot older than one sent for the item is `superseded`, not sent; each carries the instance's `version` |
| Inbound: saved before the acknowledgement; change and applied marker together | Yes: the inbox (`wf_inbox`, the Messaging add-on's), its entry's key kept by the instance the call changes, in its own save: applied once without a transaction. Processed in the outbox's pass (one worker for both). Links (interaction endpoints) are the inbox's side too: doors prepared for what comes in |
| Messages before their instance exists | Yes: tried again for `INBOX_RACE_MINUTES` (10), then dead |

Not built, for later: queue adapters with samples (§6), the contract card's steps for these, an engine-level feed of what happened
read by cursor (the engine-level outbox, superseded; its design removed 2026-12-08, in git history as docs/design/outbox.md). §3, §4, §8 below describe the first design (one transaction on a replica set);
where they differ, this section is what is built.

The engine's own record of what happened, for an application to read by cursor (docs/design/outbox.md, removed), is superseded
by this: one Outbox, in the host.

## 1. What exists today

| Need | What is there | What is missing |
|---|---|---|
| A model sends a message | `appDelegate.messageThrown(messageId, data, matchingKey, item, context)`; the default tries `engine.throwMessage` (another process may receive it), else calls `issueMessage(messageId, data)`; signals the same (`signalThrown`, `issueSignal`). The delegate is **awaited**: its failure is the step's | A delegate that delivers reliably: nothing is persisted, retried or shown |
| An outside system sends a message | `engine.throwMessage(id, data, matchingKey, user)`, `engine.throwSignal`; API v3 `POST /messages/:id`, `/signals/:id` (the system's credential only) | No receiver for a webhook or a queue; no record of what arrived; no retry when the message came before the process was ready |
| A person is told | The Notification add-on (a decision table) keeps every notification in `wf_notifications` (`recorded`, `sent`, `failed`) and gives it to `appDelegate.notify` | Delivery has no retry or tracking of its own; a notification cannot carry a link that works without a sign-in |
| A person opens one page of OWF without signing in | **Handoffs** (`routes/api/handoffs.ts`, `routes/embed.ts`): a one-visit link for one person and one page (a task's form, a start form, a case), traded for a short session; spent by its first visit; 1 to 5 minutes | Made for a signed-in person of the application, not for a link in an email: too short, spent by a mail scanner's visit, no start/complete without a page, no message |
| Calling an outside API | Connectors (`connectors.call('hr/op')`) | Used by service tasks only; nothing queues a call |
| Claiming work across servers | The lock port (`timer:<item>:<due>`; a claim goes stale and the work is tried again) | Not yet used outside timers |

**The engine's logic needs no change, but its persistence needs one small, generic addition (§8).** The delegate already gets every
outgoing message with its item and matching key, and every incoming operation is an existing engine call. What the existing
contracts do **not** give is an outbox entry written **in the same transaction as the instance's state**: the engine saves an
instance as one document (`DataStore.saveInstance`: an insert, or an update of that one document), after the delegate has run, and
the document-store port has no transaction. The requirement (decided 2026-11-30): **the outbox entry is written in the same
transaction, in the same database, as the process state.** That is the architecture's §9 met as written, not approximated, and
§8 below is the design of it.

## 2. The pieces and where they live

```
 model ──message──▶ engine ──▶ appDelegate.messageThrown ──▶ Outbox ──▶ dispatcher ──▶ adapter ──▶ REST / email / webhook / queue
                      ▲
 outside ──webhook / queue──▶ Interaction Endpoint ──▶ (direct)  ──────────────────────────────┐
                              Queue consumer ─────────▶ Inbox ──▶ processor ──▶ engine calls ◀─┘  (throwMessage, start, invoke)
 Notification add-on ──▶ appDelegate.notify ──▶ Outbox (email / sms / webhook adapter), links from Interaction Endpoints
```

* They are **host services** in `bpmn-web` (`packages/bpmn-web/src/services/`), not add-ons and not engine code. The add-on rule
  ([add-ons.md](add-ons.md): an add-on depends on the engine only, never on another add-on) is why: the Notification add-on must not
  import the outbox. It calls `appDelegate.notify`, and the standard delegate's `notify` is what writes to the outbox when that
  service is on. The add-on is unchanged.
* Each is **on or off** (a setting, off by default for a plain host) and replaceable: an application that brings its own
  `WebAppDelegate` subclass decides what `messageThrown` and `notify` do; the services are libraries it may call, not a framework it must use.
* They keep their records in the store's `wf_*` collections through the storage port, as handoffs, tokens and notifications do, so
  they work on MongoDB, SQLite and memory with no new dependency. They share one **message store** (`wf_outbox`, `wf_inbox`).

## 3. Outbox

**Entry** (`wf_outbox`):

| Field | Meaning |
|---|---|
| `id` | |
| `key` | **Unique.** `instanceId:itemId:messageId` (a message), or the notification's id. The duplicate guard (§8) |
| `kind` | `message`, `signal`, `notification`, `call` |
| `adapter`, `target` | Which adapter delivers it, and where (`connector: hr/leaveApproved`, `webhook: <url>`, `email`, `queue: leave.events`) |
| `payload`, `headers` | What is sent: the message's data and matching key, a notification's text; `X-OWF-Key: <key>` for the receiver's own duplicate check |
| `status` | `pending`, `sending`, `sent`, `failed` (will retry), `dead` (gave up) |
| `attempts`, `nextAt`, `lastError` | Retry state |
| `createdAt`, `sentAt`, `instanceId`, `itemId` | Tracking, and the link back to the case |
| `correlationId` | The trace of the request that made the entry (§9): never the key |

**Writing.** The standard delegate overrides `messageThrown`: it lets the engine try first (another process may receive the
message: the existing behaviour, unchanged); when none does, it **notes** the entry for the save (§8). Nothing is
written yet. The entry is written **by a trigger of the instance's own save, in its transaction**, or not at all: if the step fails and the
state is not saved, no entry exists, and a message is never sent for a state that was not kept.

**Routing** is a small table in the application's contract (`app-contract.json`), because the contract is already where the
application's decisions live:

```json
"messages": [
  { "id": "LeaveApproved", "to": { "connector": "hr/leaveApproved" } },
  { "id": "PayrollEvent",  "to": { "queue": "payroll.events" } },
  { "id": "Audit",         "to": { "webhook": "AUDIT_URL" } }
]
```

A message with no route is delivered to `issueMessage` as today and kept in the outbox as `dead` with the reason, so a wrong
name is seen, not dropped. (Open question Q2: whether routing belongs in the contract or in code.)

**Dispatcher.** One loop in the host process: take entries with `status` pending, failed or sending (a lease over) and `nextAt <= now`, **claim** each
through the lock port (`outbox:<id>`; a claim goes stale, so a dispatcher that died mid-send is retried, as a timer is), call the
adapter, then mark `sent`, or `failed` with `nextAt` set by exponential backoff (1 min, 5, 30, 2 h, 12 h), or `dead` after
`OUTBOX_MAX_ATTEMPTS` (default 8). Several servers may run dispatchers: the claim keeps an entry to one. On start-up the loop
simply starts. Taking an entry holds it for a lease (`sending`, its `nextAt` five minutes ahead); an entry left `sending` by a
restart or a crash is due again once its lease is over, its attempt counted, so it is never left behind for good. The inbox's
`processing` is the same. That is "recovery following restart".

**Adapters** are `{ name, deliver(entry): Promise<void> }`, throwing to retry. In the box: `connector` (a connector's operation: the
auth, timeouts and the key store already exist), `webhook` (POST JSON, signed `X-OWF-Signature: HMAC-SHA256(secret, body)`),
`email` (the existing delivery). A **queue** adapter is a contract and a sample in the docs (RabbitMQ, Azure Service Bus); the
broker client is not a dependency of `bpmn-web` (§6).

**Visibility.** An administration page *Messages* (Settings area, administrators): counts by status, the oldest pending, the
failed and dead with their error, a **Retry** and a **Discard**, and each case's page lists its messages. API v3 `GET /outbox`
for an application's own monitoring (service credential).

## 4. Inbox

**Entry** (`wf_inbox`): `id`, `source` (`webhook:<endpoint>`, `queue:<name>`), `externalId`, `type` (`message`, `signal`, `start`,
`complete`, `event`), `target` (the message id, process, task), `payload`, `status` (`received`, `processing`, `done`, `failed`,
`dead`), `attempts`, `nextAt`, `result`, `receivedAt`, `processedAt`, `correlationId` (the sender's `traceparent` when it sent one, else made on receipt: §9). **Unique on `(source, externalId)`:** a second delivery of
the same message is recognised, answered as accepted, and not run again. A sender with no id gets none checked, said plainly in
the endpoint's description (`Idempotency-Key` header, or the broker's message id, is the `externalId`).

**Processor.** Claims an entry (`inbox:<id>`), calls the existing engine call for its type as the system user, and sorts the
answer, which is the engine's to give:

| Engine says | Inbox does |
|---|---|
| Accepted | `done`, keeps the result (the instance reached) |
| *No waiting receiver for that message and key* | **Retry** for a window (default 10 minutes, backoff), then `dead`. The common cause is a message that arrives before the process has got to its receive task |
| Refused on its merits (the task is done, the data is invalid) | `failed`, no retry: it would answer the same |
| Error (store down, the engine busy) | `failed` with `nextAt`, retried like the outbox |

**Direct or deferred, per endpoint.** An endpoint for a person (task, start) is **direct**: the person needs the engine's answer at
once (a validation message), so no inbox. An endpoint for a system, and every queue consumer, defaults to the **inbox** (reply 202,
process after). The choice is one attribute of the endpoint (`deferred: true`), never a global switch.

## 5. Interaction Endpoints

One concept for what was two (webhooks and pre-authorised task links): **a token that binds a caller to one engine operation.**

**Endpoint** (`wf_endpoints`):

| Field | Meaning |
|---|---|
| `id` | Public, for listing and revoking |
| `hash` | SHA-256 of the token, never the token (as handoffs and tokens) |
| `operation` | `{ type: 'start', process, startNodeId? }`, `{ type: 'complete', task }` (the item id), `{ type: 'message', messageId, matchingKey? }`, `{ type: 'signal', signalId, matchingKey? }`, `{ type: 'event', instance, element }` |
| `actsAs` | `{ userName, groups }` the operation runs as: the task's assignee, the starter the application names, or none for a system message. Never `ADMIN`, `SYSTEM` or `DESIGNER` (the same refusal as tokens and handoffs) |
| `correlation` | Fixed server-side (`matchingKey`, the instance): the caller cannot choose another case |
| `presentation` | Optional: `form` (OWF's own page for that task or start form, the one the embedded pages draw), or a URL of the application's page |
| `deferred` | §4: through the inbox or not |
| `expiresAt`, `revokedAt` | Optional expiry (default for a link in a notification: 14 days; none for a system webhook), and revocation |
| `createdBy`, `createdAt`, `uses`, `lastUsedAt` | Visibility only. The endpoint's `id` is recorded as the `via` of whatever it starts, completes or delivers (§9). `uses` is counted and shown, **not a limit**: no consumed status |

**URL and behaviour.** `https://<site>/e/<token>` (the token is 256 bits of randomness):

* `GET` has **no effect on any state**. With a `presentation` it draws the form (a task's, a start form) from the engine's current
  state, read-only until submitted. Without one it answers a small JSON description of the operation (what it does, whether the
  target still accepts it) so a human or a tool can see what the link is for. A mail scanner or a link preview that opens it
  changes nothing. (This is the difference from a handoff, which a visit spends.)
* `POST` performs the operation, with the data in the body. For a task it validates as the form's rules do (the same code as the
  embedded page's completion), so a person gets the field errors back.
* **The target decides.** An answer is the engine's: a second POST to a completed task gets the engine's refusal (409/404
  with its code), a start endpoint starts another case each time, a message endpoint goes to correlation. The endpoint records
  `uses`, and keeps no state of its own about whether it is "used".
* An unknown, expired or revoked token answers the same **404**, with no hint which, so tokens cannot be probed.

**Making and ending them.** API v3 (service credential, as handoffs): `POST /endpoints` `{ operation, actsAs, expiresIn?, presentation?, deferred? }`
answers `{ id, url, expiresAt }` (the URL once; the token is not recoverable); `DELETE /endpoints/:id` revokes; `GET /endpoints?instance=&task=`
lists without tokens. The Notification service calls the same function in the host (`endpoints.issue(...)`) while composing a
message, so a link exists only for a notification that is delivered; revoke on the task's completion is a **courtesy**, not
required (the engine refuses a second submission anyway), and is left to a later step.

**Security.** The token is the whole credential, so: it is not logged (`API_TRACE`'s redaction learns the `/e/` path, and access
logs must not keep it: said in the setup notes); the responses carry `Referrer-Policy: no-referrer` and `Cache-Control: no-store`;
no cookie or session is ever set by an endpoint, so there is no cross-site request to forge; comparison by hash, constant time;
a rate limit per token and per address; a body limit (default 256 KB, JSON or form encoding only); the operation's `actsAs`
is fixed when the endpoint is made, never read from the request. A message endpoint's payload comes from outside: it is data, put
where a model reads it, so a model that uses it in an expression treats it as untrusted, as any form input (Q4: an optional JSON
Schema on the endpoint, so a bad payload is refused at the door).

**Handoffs stay.** A handoff is for a person *already signed in to the application*: short, spent by the visit, ending in a
session and a return address. An endpoint is for a person or system with *no sign-in at all*. Sharing the page code is the aim
(the embedded pages draw both); sharing the record is not (Q5).

## 6. Message queues

No broker client is a dependency of `bpmn-web`. A **queue** is an adapter pair a host adds:

* out: a `deliver(entry)` that publishes, registered under a name the contract's route uses (`queue: leave.events`);
* in: a `consume(handler)` that, per message, calls `inbox.receive({ source, externalId: brokerMessageId, type, target, payload })`
  and **acknowledges only after that returns** (so a crash re-delivers, and the inbox's unique key drops the duplicate).

The package documents both against RabbitMQ and Azure Service Bus with working samples under `docs/examples/`, tested against a
fake broker in the repository's tests, and against a real one by the people who use it. OWF does not ship a broker.

## 7. Notification Service

Unchanged in what it decides (the policy: when, who, what, which channel). Changed in what happens after:

1. The policy's notification is kept (`wf_notifications`, as today).
2. The standard `notify` hands it to the outbox with `kind: notification`, the adapter from its `channel` (`email`, `sms`, `webhook`),
   and the notification's id as the `key`. Its status in `wf_notifications` follows the outbox entry (`recorded` → `sent` or `failed`),
   so the existing Notifications page keeps telling the truth, and now a failed delivery is retried.
3. A message may carry `${endpoint('complete', item)}` (or `start`): the host resolves it when it delivers, issuing the endpoint at
   that moment (§5). First slice: the application's own `notify` calls `endpoints.issue`; later, a decision-table output column.

An application that wants its own delivery overrides `notify` as today, and the outbox is not involved.

## 8. Reliability: one transaction

**The rule.** An outgoing message's outbox entry, and an incoming message's inbox update, are written **in the same database
transaction as the instance's state**. Same store, same transaction, one commit: the state and the message exist together or
neither does. There is no window to reason about, no duplicate to deduplicate on the sending side, no phantom message.

**What the engine gains (generic, not messaging).** The engine learns nothing of outboxes. Two additions to its persistence, each
useful to any host:

1. **A transaction on the document-store port**, optional: `transaction(fn: (tx: IDocumentStore) => Promise<T>): Promise<T>`,
   all of `fn`'s writes or none. MongoDB uses a session (`withTransaction`), on a replica set; SQLite and memory
   have none, and the add-ons that need it refuse them.
2. **A save trigger**, registered by the host: `server.onSave(trigger)`. `DataStore.saveInstance` runs the instance's insert or
   update **and** every trigger in one `transaction`; a trigger is called `(tx, state, execution)` and writes through `tx`. That is
   all the engine does: it calls what the host registered, inside its transaction, and knows nothing of what the trigger writes. A
   trigger that throws rolls the whole save back, which the host wants: an outbox entry that cannot be written means the state is
   not kept either, and the step fails and shows.

The standard delegate notes each thrown message while the step runs (`messageThrown`); its trigger writes them to `wf_outbox` through `tx`. The inbox
processor (§4) makes its engine call and the same kind of trigger marks the entry `done`, so a message is **marked processed in the
transaction that applied it**: processed exactly once, whatever fails around it. A replica (§10) is one more trigger.

**Same database.** The outbox and inbox are collections of the **engine's own store** (the one `dataStore.db` writes the instances
to). A separate database cannot share the transaction, so it is not offered: a host that wants messages in another system gets
them by the dispatcher delivering to it, which is what the adapters are for.

**Stores.**

| Store | Transaction | Notes |
|---|---|---|
| SQLite | Not offered | Not realistic for this load (decided 2026-11-30): messaging and item sync refuse it |
| Memory | Not offered | The same |
| MongoDB | Yes, **only on a replica set** (or sharded cluster) | A standalone `mongod` refuses a transaction. Production deployments (Atlas, a managed or self-run replica set) have one. The template's `docker-compose.yml` and `docker/docker-compose.mongo.yml` are one-node replica sets, and `MONGO_DB_URL=memory` starts one (built 2026-11-30) |
| An application's own adapter | Only if it implements `transaction` | |

**No quiet downgrade.** With `OUTBOX` or `INBOX` on and a store with no transaction, the server **refuses to start**, naming the
cause and the fix (a replica set), rather than running with a weaker guarantee that nobody asked for. An application that accepts
at-least-once with duplicates may say so (`OUTBOX_TRANSACTIONAL=false`), which is its decision, shown in the Messages page, and
its entries then carry the deterministic key (`instanceId:itemId:messageId`) for the receiver to deduplicate on.

**What the transaction does and does not cover.**

* It covers: the instance's state, the messages thrown in that save, the inbox entries applied in it.
* It does not cover the **delivery**: the dispatcher sends after the commit and marks the entry `sent` in its own write. A crash
  between the send and the mark delivers **again**: delivery is at least once. The receiver deduplicates on the entry's key (sent
  as `X-OWF-Key`), which is stable across the retries. That is the one place a duplicate is possible, and it is the standard
  outbox contract.
* A save is one transaction per instance. A message thrown in a child instance (a call activity) is saved with that instance's
  own save, in its own transaction.

**What to check before building.**

* **V1.** That `Execution.save()` is the only place an instance's state is written for a step, and that a trigger, given the
  execution, can tell which of the notes it holds belong to items that ended (a throw whose step then failed leaves nothing behind). Read of the code: `save()` runs `process_saving`, then
  `saveInstance`, one document; a test that fails the save and finds no entry proves the rule.
* **V2.** That the engine's answer to a message nobody is waiting for can be told from a refusal on its merits (§4 retries the
  first, not the second). The delegate's default path suggests it answers nothing in that case.
* **V3.** That the engine's call, with the engine launched separately, carries the request context the correlation id rides in
  (§9). With the engine launched separately the transaction is the engine's own (it holds the store), and the dispatcher, in either
  process, reads committed entries only.
* **V4.** That MongoDB's driver session works through the port's adapter, on a one-node replica set in the tests
  (`mongodb-memory-server` can start one).

**Incoming, in short.** The `(source, externalId)` key drops a second delivery before it is processed; the processor claims an
entry (the lock port), makes the engine call, and the entry's `done` is written in the **instance's** transaction (above), so there
is no state in which the message was applied and the entry says it was not, or the reverse. A start message that must not repeat
needs its `externalId` and the inbox, because a repeated start starts another case.

## 9. Correlation and tracing

Three ids, three questions. None replaces another.

| Id | Answers | Lifetime |
|---|---|---|
| **Instance id** | Which case? The durable business thread, across days and many requests | The life of the case |
| **Item id** | Which step of it? | The life of the case |
| **Correlation id** | Which request chain caused this: a person's click, the application's call to OWF, OWF's call back, the message sent after | One request chain; copied onto durable records so it can be looked up |

The instance and item ids say what happened to a case; they cannot say *which request* produced it, or tie the application's log line
to OWF's and back. The correlation id does, and it is the only one of the three that crosses systems.

**It is not the duplicate key.** The outbox's guard (§3, §8) must be the same on a retried step, so it is derived from the state
(`instanceId:itemId:messageId`); a random per-request id would differ on the re-run and let the duplicate through. The correlation
id is for finding, never for deciding.

**Format.** W3C `traceparent` (and `tracestate`), with `X-Correlation-Id` accepted where a caller has no trace context. The HR
application is .NET, which already puts `traceparent` on its outgoing calls (and any OpenTelemetry setup joins by it), so honouring
and passing it on gives joined traces with no custom plumbing on the application's side.

**Where it is made.** At the edge: use the caller's id when there is one, else generate one, for each of API v3 and the other APIs,
an interaction endpoint's request, the outbox dispatcher's delivery (the entry's own id carries on: the delivery continues the
trace of the request that made the entry) and the inbox processor's run.

**Where it goes.**

| Place | What |
|---|---|
| `API_TRACE` lines | The id on every line, so one request's calls are found together |
| Responses | Echoed as a header, and in the body of an error, so a person reporting a failure can quote it |
| Engine calls | In the request-identity context the engine already carries for the acting user, so a delegate, a service and a connector call see it; with the engine launched separately, passed with the call (V3: confirm the call carries it) |
| Connector and webhook calls | Sent as `traceparent` (a new span of the same trace), so the application's logs show whose call it was |
| The instance's start | Kept once, as the instance's **origin**: `{ correlationId, via }`, `via` being the endpoint, the application's user, the timer or the message source that caused it. Not on every item: the origin and the trace log are enough, and the items stay as they are |
| Outbox and inbox entries | The id, beside the key; shown on the Messages page and in a retry's log |
| Interaction endpoints | The endpoint's `id` is in `via`, so every start, completion or message through a link can be traced to the link (the audit gap: a public link acts as one fixed user, and `actsAs` alone would hide which link) |
| The integration card's evidence | Each test's request shows the id it used, so a failure there can be found in the application's own logs |

**Kept small.** An incoming id is untrusted text: length-limited and restricted to safe characters (no log injection), and a
malformed `traceparent` is replaced, not rejected. It is never used for security, ordering or deduplication. There is no store of
traces here: OWF records the id where it records anything, and the lookup is a search of those records and of the log.

**First slice, before the rest of this design.** It is useful alone and the services then inherit it: the edge middleware, the id in
`API_TRACE` and the response header, the outgoing `traceparent` on connector calls, and the id shown in the card's evidence.

## 10. Replicating items to another database (the item sync add-on)

Built as the **item sync** add-on (`itemsync`, contract key `itemSync`), named so to keep it apart from a MongoDB replica set
(renamed from "replication", 2026-11-30). Which items is a filter (`itemSync.items`): rules by type, model, element and
change, any one matching (docs/docs/add-ons/item-sync.md).

**The capability, and no more.** An application may want its user tasks (or other items) in its own relational database. OWF does not
design that replica. It gives the host **the place to do it**: a **save trigger** (§8), the same one the outbox uses, called inside
the save's transaction with the execution in hand, and the **item events** that say what changed. What the application writes, in
what shape, to which database, who may read it and how it is kept true are **the application's**: no schema, no security rules, no
consumer contract and no resync in OWF. The engine knows nothing of it; the engine is the only writer of workflow state, and a
replica is the application's copy.

**What changes an item's state is already an event.** The engine fires an item event, awaited, for each change, before the save:

| Event | When | Details |
|---|---|---|
| `enter`, `start`, `wait` | The item is reached, begins, waits (a user task waits for its person) | |
| `assign` | Who works on it changes: a claim, a reassignment, an assignment policy as the task starts | `before`, `assignment`, `changed` (whether who works on it changed), `by`, `why` |
| `end`, `terminated` | The item finishes, or is cancelled | |

They reach the server's listeners (`'all'`) and the delegate's `executionEvent`, each with the item (its id, status, assignee,
candidates, due date, data). So **no new event is needed** to see an item's status change. A host listener notes the items touched
during the step; the trigger writes them at the save.

**Two ways to write, the application's choice.**

1. **Through the outbox** (reliable): the trigger writes the changed item, as the application shapes it, to `wf_outbox` in the
   save's transaction (§8). The dispatcher delivers it (a webhook, a queue, an adapter that writes the SQL) and the replica catches up. A
   change is never lost and never sent for a state that was not kept. Delivery is at least once, so the receiver's write should be
   repeatable; the item snapshot and the instance's version (which increases on each save) are what to use for that.
2. **Straight to the application's database from the trigger** (simple): possible, and **not atomic**. A different database cannot be
   in OWF's transaction, so the write can happen and the save then fail, or the reverse, and the replica can drift. An application that
   chooses it accepts that; the docs say so in one sentence and recommend the first.

Where the application's tables are **in the same database** as OWF's store, the trigger may write them through `tx`, and then the
replica *is* atomic, with no outbox.

**Not in scope.** Deleting an item or an instance is not evented and is not handled now (deletion is not an issue for the first use);
the application removes its copy when it removes the case. Who may read the replica, and what OWF's security policies would hide,
is not OWF's concern once the data is the application's.

**Checks before building.** That `terminated` fires for every item of a cancelled instance (the whole-case cancel path), and that each
way an item's state is changed (invoke, claim, reassign, a timer, a boundary event, a restart) fires one of the events above before
its save. A test over those paths, on a trigger that records them, is the proof, and it is all of the work this section adds to the
engine's side.

## 11. Out of scope, and kept apart

* **The engine's lifecycle events as a feed** an application reads by cursor: separate, and still not built. If it is, it is
  the engine's own durable record (the lifecycle docs' outbox pattern), and the **outbox here may consume it** instead of the
  delegate hooks, with no change to the services.
* A general message broker; per-tenant outboxes (held with multi-tenant work, 3.8+); a retry policy per message (one policy for
  now); message transformation beyond a route's mapping (the application's job: `architecture §8`).

## 12. Settings

Small, in `.env` (a host setting, read at start): `OUTBOX` (`on`/`off`), `OUTBOX_MAX_ATTEMPTS` (8), `OUTBOX_POLL_SECONDS` (5),
`INBOX` (`on`/`off`), `INBOX_RACE_MINUTES` (10), `ENDPOINT_BODY_KB` (256), `ENDPOINT_LINK_DAYS` (14). The adapters' addresses and
secrets (a webhook's URL and signing secret, a queue's connection) are connector-like keys, kept with the connectors' encrypted
store, never in the contract. `SITE_URL` (already there) is where endpoint links point.

## 13. Order of work

Each step has tests and documentation in the same change, as the repository's rules ask.

| # | Step | Proves |
|---|---|---|
| 0 | **The transaction**: `transaction` on the store port (MongoDB on a replica set), the save trigger and the one-transaction save, V1 to V4; the start-up refusal; the compose file and `init --memory` as replica sets | A step that throws a message and then fails leaves no entry; a crash between any two writes leaves state and entry together or neither; a store with no transaction is refused |
| 0b | **Correlation, first slice** (§9): the edge middleware, the id in `API_TRACE` and the response, `traceparent` on connector calls, the id in the card's evidence; V3, whether the launched engine's call carries it | A request is found across the application, OWF and back; nothing here depends on the services below |
| 1 | **Outbox**: store, dispatcher with claim and backoff, `connector` and `webhook` adapters, the delegate's `messageThrown`, the Messages page | A thrown message is delivered, survives a restart, retries, dedupes, and is visible; an unrouted one is dead with a reason |
| 2 | **Interaction Endpoints**: `message`, `start`, `complete`; the safe GET, the POST, revocation, expiry, the 404 rule; API v3 create/list/revoke; the contract card's step "an endpoint answers" | A link works without a sign-in; a scanner's GET changes nothing; a second submission is the engine's refusal; a revoked or expired token is a 404 |
| 3 | **Inbox**: store, processor, the race retry, `deferred` endpoints, duplicate detection | A message before its receive task is held and delivered when the process gets there; a duplicate is accepted and ignored |
| 3b | **Item replication, the capability** (§10): a test of the item events over every way an item's state changes, a sample trigger that writes changed items to the outbox, and a page of the docs | The trigger sees every status change of an item, once, before the save; a killed save leaves no row |
| 4 | **Notifications through the outbox**, the `email` adapter, `${endpoint(...)}` in a message | A failed email is retried and shown; a link in an email completes a task |
| 5 | **Queue contract and samples** (RabbitMQ, Azure Service Bus), a fake broker in the tests | At-least-once in, acknowledged after the inbox has it |

The contract card's integration steps (Settings → Contract) gain one for each of 1 and 2 as they land: *an outgoing message is
delivered* (the card sends a test message to the route and shows the receiver's answer) and *an endpoint answers* (the card makes
one, GETs it, and says what it would do), in the same form as the existing steps, with their evidence.

## 14. Decided, and questions that need a decision

**Decided (2026-11-30).**

* **The outbox and inbox are written in the same database transaction as the instance's state** (§8), in the engine's own store.
  The engine gains two generic persistence additions (a transaction on the store port, and a save trigger the host registers) and still knows
  nothing of outboxes. This is a change to the architecture's "no engine changes are required": it holds for the engine's logic
  and its contracts of behaviour, and not for its persistence, which the requirement itself needs.
* **With the engine launched separately**, the engine process writes the entries in its transaction; the dispatcher reads
  committed entries, in either process.
* **A correlation id** is carried for tracing, and is not the duplicate key (§9).
* **Items can be replicated by the host** (§10): through the same save trigger the outbox uses, inside the transaction, writing what the
  application needs. OWF provides the trigger and the item events (which exist already); the replica, its schema, its security and its
  upkeep are the application's. Deletion is left out for now.

**Questions.**


* **Q1. One package or three?** Outbox, inbox and endpoints in `bpmn-web/src/services/` (the plan), or the outbox and inbox as a
  separate optional package so a host that wants neither carries no code? The plan favours one place until a host objects.
* **Q2. Routes in the contract or in code?** The contract is the application's record of its decisions and the card could edit
  them; code (a delegate method) is more flexible. The plan: contract, with a delegate override for what it cannot say.
* **Q3. Default expiry** of a link in a notification (14 days proposed) and whether a task's endpoint should be revoked when the
  task completes (courtesy; proposed for step 4).
* **Q4. A schema per message endpoint**, so a bad external payload is refused at the door. Proposed, optional, step 3.
* **Q5. Should a handoff become an endpoint** (a one-visit endpoint with a session presentation)? It would remove one record and
  one redeem path, but it brings back the "consumed" idea the architecture removed. Proposed: no, share the page code only.
* **Q6. Start endpoints are repeatable by design**: one leaked link can start cases without end. The mitigations are expiry,
  revocation, the rate limit and the visible `uses`; the architecture rules out a use limit. Confirm that is acceptable, or allow
  an optional `maxUses` that is a *limit*, not a status.

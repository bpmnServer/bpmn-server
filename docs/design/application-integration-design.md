# Application Integration — Architecture and Design Proposal

> **Integration protocol (canonical):** [OWF Integration Protocol](../design/integration-protocol.md) defines the application-scoped operation allowlist, OpenAPI entity discovery, native-form lookups and shared editor/runtime validation. Existing features versus proposed extensions are distinguished there.


- **Status:** Proposed design; nothing here is implemented unless it says so. Phase 1, the task API, is built. **Section 12 is the 3.8 plan** (identity and the screens), written 2026-11-27.
- **Date:** 2026-11-04, revised 2026-11-05
- **Scope:** BPMN Server 3.5+ evolution, including future multi-application hosting
- **Placement:** the integration is built in `bpmn-web`, where the API is, with as little change to `bpmn-server` as possible

> **Delivery update (2026-11-26):** This page records the earlier service and task API design. For the current side-by-side architecture and rollout, see [Side-by-side application integration](embedded-ui-integration.md) and the [integration protocol](integration-protocol.md). The first delivery is services only (API v3); embedded UI is a later optional increment using host-provided controller/details containers. Existing historical phase numbering below refers to the older service implementation sequence, not the new delivery phases.

## 1. Overview

BPMN Server should integrate with an existing business application without requiring custom TypeScript for ordinary operations. The application owns its user interface, business rules, authoritative business data and identities; BPMN Server owns process execution, waiting items, task state, tokens, timers and workflow history.

The integration model has five complementary surfaces:

| Surface | Direction | Contract |
| --- | --- | --- |
| Inbound process events | App → BPMN | Authenticated HTTP API / named webhook routes |
| Outbound application operations | BPMN → App | Connector operations (`<connector>/<operationId>`); later, manually configured HTTP or SQL |
| Human tasks | Both | BPMN creates/waits; app lists or receives notification, shows its UI and completes task via workflow API |
| Workflow data | Both | Shared store, selective replication, event notification or on-demand workflow API |
| Custom extensions | Both | Existing appDelegate/services remain optional escape hatches |

The server may host multiple logically isolated applications in a future release. Multi-app configuration and isolation are **future design requirements**, not existing 3.5 capabilities.

## 2. Current baseline and gaps

This proposal builds on the current repository documentation:

- [Application integration](../docs/customization.md) documents embedding, the sample host, delegates/services, API callers, and ownership of business data.
- [Connectors](../docs/connectors.md) documents **implemented** OpenAPI 3.0/3.1-backed REST connectors for service and send tasks, with admin registry, secrets, modeler wizard and execution policies. Connector identifiers currently use `<connector>/<operationId>`.
- [Scripting](../docs/scripting.md) documents JavaScript execution/model listeners, task listeners and application-wide event listeners. Scripts currently expose `appServices`, `appUtils` and `appDelegate`; they do not document calling a connector from a script, though section 4.3 shows that it works.
- [Managing data](../docs/data.md) describes instance, item and workflow-data queries; [Custom persistence](../docs/persistence.md) describes MongoDB, SQLite, memory and an `IDocumentStore` adapter.

**Identified gaps:** a task API for an application acting for its users; task events that survive a crash; a clear inbound webhook-to-event contract; direct SQL operation configuration; explicit data-sharing/replication choices; comprehensive User Task integration examples; future application scoping. These are proposals, not claims of current implementation.

### 2.1 What the server does today

Each of these is checked by a "today" test in `apps/testSampleApp/test/web/task-api.test.mjs`. The design works with them; none is changed in the engine.

| Behavior | What it means for integration |
| --- | --- |
| `/api2` acts as one configured service account and ignores any user the caller sends. | An application cannot complete a task as its user. |
| `BPMNAPI` narrows a call to the item: a user with no part in a task cannot complete it. | The rule for outsiders exists and is reused. |
| A candidate can complete a task assigned to someone else through `BPMNAPI`. | The task API adds the assignee check itself, in `bpmn-web`. |
| A second `engine.invoke` of an item is refused under the instance's lock (`ITEM_NOT_WAITING`). | Completing twice is safe, and can be answered with a 409. |
| Failed `/api2` calls such as invoke and `throwMessage` answer 200 with `errors`. | An application cannot rely on the status. New routes answer with real ones. Existing routes stay as they are. |
| A lifecycle subscriber hears of a waiting task before it is saved. | A call made from there can reach the application before the task can be found. |
| A subscriber's failure does not reach the execution; a model listener's failure stops it. | Notifying from a model listener can stop the process when the application is down. |
| `throwMessage` needs a `SYSTEM` service account. | An ordinary API key cannot deliver a message. |
| A message nothing waits for starts a process if a model has it as a start event, each time it is delivered. | A retried webhook can start a second process, so webhooks do not use `throwMessage`. |
| A script reaches `appDelegate.server.connectors.call(ref, input)`, except in the sandbox. | Calling a connector from a script needs no new engine API. |

## 3. Conceptual architecture

```mermaid
flowchart LR
  subgraph APP[Business application]
    UI[Task inbox and business forms]
    API[Business APIs]
    DB[(Business data)]
  end
  subgraph BPMN[BPMN Server]
    IN[Workflow API / webhook dispatcher]
    ENG[Execution engine and task state]
    IR[Connectors]
    STORE[(Workflow store)]
    DEL[Optional appDelegate / services]
  end
  API -->|start / message / signal / complete| IN
  UI -->|list / claim / complete tasks| IN
  IN --> ENG
  ENG --> STORE
  ENG --> IR
  IR -->|HTTP| API
  IR -->|SQL, optional| DB
  IR -->|notifications| API
  ENG --> DEL
  DEL --> API
```

A **connector operation** such as `HR/getEmployee` or `HR/notifyTask` is the stable name a model uses. It already decouples models from the endpoint and the credential: the administrator can change the base URL or the key without touching a model. A **delegate** is an optional code implementation.

## 4. Outbound connectors

### 4.1 Reuse the existing OpenAPI connector capability

- Keep the current OpenAPI REST connector registry and service/send-task support. Do not replace or break the existing `camunda:connector` XML format or `<connector>/<operationId>` references.
- **No separate registry of named integrations for now.** `<connector>/<operationId>` is the name. A registry can be added if applications need to swap the implementation behind a name.
- Prefer OpenAPI discovery when the app publishes a specification; also allow manually configured HTTP operations for apps without OpenAPI.
- Business writes should generally go through the app API so authorization, validation, audit and events remain authoritative.

### 4.2 SQL integration

Allow an operation to execute a parameterized, approved SQL query against a configured application database. Use a driver/adapter internally; **do not require SQL to be transported over HTTP**. If a remote SQL service is preferred for deployment reasons, it may also be reached using HTTP.

Protect database access using least-privilege credentials, parameter binding, allowlisted statements or operations, timeouts, quotas, audit logs and explicit write permissions. The application owns its schema and business rules; direct SQL writes are opt-in and should not silently bypass application invariants.

### 4.3 Calling a connector from a script

Service/send tasks **already** support REST connectors. A script can already reach the same call, so this needs documentation and tests rather than a new engine API:

```js
// In a script or listener. Works today; not available in the sandbox.
try {
  const { output } = await appDelegate.server.connectors.call('HR/getManager', { employeeId: data.employeeId });
  data.manager = output.userName;
} catch (error) {
  // Without this, a failed call stops the process: a listener's failure reaches the execution.
}
```

This call runs inside the execution, under the instance's lock and before the save, and its connector's `groups` are not checked at run time. **Task notifications do not use it**: they use the task events of section 7.1.

Existing `appServices` and `appDelegate` contracts remain supported as an **escape hatch**. No deprecation is proposed.

## 5. Inbound webhooks and API

The business application can initiate a process, deliver a message/signal to a waiting execution, or complete a User Task via BPMN APIs. Named webhook routes are an optional friendly facade over existing engine operations, **not a second event engine**.

**Proposed example, not an existing route:**

```http
POST /apps/hr/hooks/contract-signed
Content-Type: application/json

{"employeeId":"123","contractId":"456"}
```

A route configuration maps the payload to a `start`, `message` or `signal` operation and establishes correlation (application id, business key, instance id or message matching key). Validate signature/token, replay protection, payload schema, authorization and deduplication. Keep internal engine IDs out of external contracts when a stable business key suffices.

The routes live in `bpmn-web`. They do not call `throwMessage`, which can start a process when it meant to resume one (section 2.1). A route says which it does: to resume, it finds the waiting item with `engine.waitingFor` and invokes it; to start, it records the delivery's ID first, so that a retry starts nothing. The engine has no business key field today, so correlation uses a data path, as a message matching key does.

### 5.0.1 Opaque hook IDs (parked for later design)

**Not built.** This is a direction to design further, and it replaces the named route in the example above.

The caller should not learn how we route its event, so the URL carries only an opaque ID and our side holds everything else.

**What the caller sees**

- One URL with a long random ID: `POST /hooks/h_7Kq2…`. No application, message, process or key names.
- It posts its own payload, as the sending system produces it.
- The answer is always `202 Accepted`. It has no instance ID, no message name, and doesn't say whether anything matched or waited. Different answers would reveal the internals and let a caller probe which keys exist. This replaces the 404-when-nothing-waits answer above.

**What we keep, per hook**

| Field | Meaning |
| --- | --- |
| Name | For us only, such as `contract-signed`. The Rationale and the logs show it, never the caller. |
| Action | One per hook: start a process, throw a message or throw a signal, and which one. |
| Matching key | Built from the payload, such as `{ 'data.contractId': body.contract.id }`. |
| Data mapping | Which payload fields become process data, so that the whole body doesn't land in the instance. |
| Dedup field | The sender's delivery ID, from a header or the body. A retry with the same ID does nothing, so a retried delivery never starts a second instance. |
| Signature | Optional: an HMAC secret or a shared header, for senders that sign, such as GitHub and Stripe. |

**Where it lives**

- The mapping is configuration with no secrets: a `webhooks` section of the application's configuration file, keyed by the name.
- The hook's ID and its signing secret are secrets, so they go in the store or `.env`, not in checked-in JSON. An administrator can rotate the ID without touching the models or the mapping.
- The Settings page creates a hook, shows its URL once, rotates it, and turns it off without deleting it.

**Security.** The ID works as a password, but URLs end up in the sender's settings and in logs, so the signature is the real protection wherever the sender supports one. Each hook also has a rate limit and a body-size cap.

**The Rationale.** The receiver's row names the hook: `receives message 'ContractSigned' from webhook 'contract-signed'`, where an API call today says `from outside (an API call)`. The engine's `throwMessage`/`throwSignal` already take who threw it, so the engine needs no change.

**Still open**

- Whether the matching key and the data mapping are expressions (`$(body.contract.id)`, as in the models) or plain field paths. Paths are simpler and run no code.
- How long a delivery ID is kept for dedup.
- Whether a hook may do more than one action. The current answer is no: one hook, one action.

### 5.0.2 Provider webhooks: registering with PayPal and others (parked for later design)

**Not built.** An example of the gap: a process creates a PayPal order and waits for the payment.

**Today**

- The model waits at a message catch, such as `PaymentReceived`, usually with a timer boundary for "not paid in time".
- The order carries the case's key in PayPal's `custom_id` or `invoice_id`, and PayPal sends it back with each event.
- The application's own handler receives PayPal's webhook (`PAYMENT.CAPTURE.COMPLETED`). It verifies the webhook with PayPal, skips event IDs it has already seen, and calls `POST /api/v3/messages/PaymentReceived` with `messageMatchingKey: { "data.orderNo": resource.custom_id }`.
- Without a handler, the model can poll instead: a timer loop calls the connector's "get order" operation.

**What is missing**

1. **Registering with the provider.** Someone has to register our URL with PayPal, in its dashboard or with its API (`POST /v1/notifications/webhooks`, with the URL and the event types). PayPal answers with its own **webhook ID**. Its signature check needs that ID, so we must store it. Sandbox and live each need their own registration.
2. **The connector.** The PayPal profile in `catalog/connectors/profiles/paypal.json` has only the Payments API: 8 operations for authorizations, captures and refunds. It lacks:
   - the **Webhooks** API: register, list, delete and verify a signature;
   - the **Orders** API, which creates the order that carries our `custom_id`.
3. **A public URL.** The server must know the base URL the provider can reach (a setting). It can't be localhost or behind a proxy. For testing, use a tunnel or the provider's webhook simulator.

**The direction: three parts**

| Part | What it does |
| --- | --- |
| Events in | The opaque hook of 5.0.1: it receives the event, verifies it, dedups it and throws the message. |
| Registration out | The connector's webhook operations: register, list, delete. |
| The provider's details | A new `events` section of the connector profile, next to `operations`. It lists the event types, how to verify an event (PayPal's verify call, or Stripe's and GitHub's signing), the dedup field (PayPal's event `id`) and the usual correlation field (`resource.custom_id`). |

**How it would work**

- **Creating a hook in Settings:** pick the connector, the events and, for each event, the message (or signal or start) it becomes, plus the matching key. Settings registers our URL through the connector and keeps the provider's webhook ID and signing secret with the hook's secrets.
- **Rotating** our hook ID updates the provider's registration. **Deleting** the hook removes that registration. A **check** lists the provider's registrations and shows any mismatch.
- **Event types nobody mapped** are accepted with the same 202 and ignored.
- **Providers with no registration API** register only in their dashboard. For those, Settings shows the URL to paste in and asks for the secret the provider gives back.

**Still open**

- Whether the connector import, from OpenAPI, can fill in the `events` section. OpenAPI 3.1 has `webhooks`, and the GitHub profile already lists them.
- Where the provider's credentials for registering come from: the connector's own credentials, the same as for its operations.

## 5.1 Phase 1 contract: the task API

**Built.** The tests are in `apps/testSampleApp/test/web/task-api.test.mjs`. The routes are in `bpmn-web` (`routes/taskApi.ts`); the engine is unchanged.

**Who calls.** A new secret, `API_ACTING_USER_KEY`, is for applications trusted to authenticate their own users. It is unset by default, and then the routes answer 404.

| Header | Meaning |
| --- | --- |
| `x-api-key` | `API_ACTING_USER_KEY`. `API_KEY` is refused here, and this key opens no other route. |
| `x-acting-user` | The user the application has authenticated. Required. |
| `x-acting-groups` | That user's groups, comma separated. `SYSTEM`, `ADMIN` and `DESIGNER` are refused with a 403: this key cannot make an administrator. |

The tenant is the service account's (`API_SERVICE_TENANT_ID`), never taken from a header.

**Routes**

| Route | Does | Answers |
| --- | --- | --- |
| `GET /api2/tasks?limit=&after=` | The waiting user tasks this user can work on. | 200 `{ tasks, next }` |
| `GET /api2/tasks/:id` | One task, with its instance's data. | 200, 404 |
| `POST /api2/tasks/:id/claim` | Assigns the task to this user. | 200, 403, 404, 409 |
| `POST /api2/tasks/:id/complete` | Body `{ data }`. Completes the task, recording this user. | 200 `{ task, instance }`, 400, 403, 404, 409 |

**Rules**

- A user **has a part** in a task when they are its assignee, a candidate user, in a candidate group, or the task has no assignment at all.
- With no part, or no such task, or an item that is not a user task: 404, the same answer each way, so an ID cannot be probed.
- A task assigned to someone else: 403 to complete, 409 to claim.
- A task that has ended: 409. Completing relies on the engine's own check under the lock (`ITEM_NOT_WAITING`).
- Errors are `{ errors, code }`, with a real status. A lock still busy after its retries is a 503.

**Claims.** A claim holds the lock manager's `claim` across its check and its assignment, so two at the same moment cannot both succeed: the other answers 409. A server that crashes holding one leaves that task unclaimable until the claim goes stale (`staleAfter`, five minutes by default), while completing it still works.

## 6. User Task integration

A User Task is not a call that launches a remote user interface. When BPMN reaches it, the task is persisted and the execution **waits**.

1. BPMN creates a waiting User Task (assignee, candidate roles/users, business key, optional form/task type).
2. `bpmn-web` **may** send a task event to the application (section 7.1). Notification is optional; an app may instead query the task API.
3. The application presents the task in its own inbox, notification center or existing case/task system.
4. The user initiates opening the application form. The app retrieves business data from its own API/DB and task state from BPMN if needed.
5. The authenticated application calls the workflow task completion API with result data; BPMN validates authorization and resumes execution.

```mermaid
sequenceDiagram
  participant W as BPMN Server
  participant A as Business App
  actor U as User
  W->>W: Create User Task; persist WAIT
  opt Task events configured
    W->>A: task.created, after the task is saved
  end
  U->>A: Open inbox / task
  A->>W: Query task (optional)
  A-->>U: Render application form
  U->>A: Submit decision
  A->>W: Complete waiting task via authenticated API
  W->>W: Advance process
```

Do **not** add a notification subsystem to the engine. Task events are a lifecycle subscriber in `bpmn-web`, and they call the application through a connector. A form reference is application metadata, not an instruction to open a browser remotely.

For task assignment, a task names a role (by default its lane) or its policies (`owf:policy`; an assignment policy's decision table before 3.8), and the engine remains responsible for assignment state and enforcement. A policy reads the application's people through its delegate (`resources()`, `managerOf`, a term's service, `findResources`: [policy-architecture.md](policy-architecture.md)), and may call a connector operation (`hr/getEmployee`). PR #286 proposed an `appDelegate.resolveAssignment(item, intent)` for this: the design note *Business labels, task roles and assignment* (proposed on PR #281 and #286, not built; the policies took its place; the note removed 2026-12-08). The app may act on its own business transaction before completing the BPMN task, or the workflow may orchestrate the business API update; document idempotency/recovery for partial success in either mode.

## 7. Workflow data-store integration

Workflow records include instances, items (including waiting User Tasks), tokens, execution data, logs/history and event-related state. Four supported integration patterns should be available **per application**:

| Pattern | Mechanism | Ownership / caution |
| --- | --- | --- |
| **Shared data store** | Configure BPMN's store adapter to persist into the app-managed database or shared database namespace. | Share physical persistence, **not engine write ownership**; app reads through stable views/API; completion and state mutation still go through engine API. |
| **Selective replication** | Publish selected workflow/task projections to app storage via listeners + integration connectors (initial design). | App's tables are read models, not engine source of truth; use idempotent upserts, version/order handling and reconciliation. |
| **Event notification** | Emit task/instance/item lifecycle notifications using existing JavaScript listeners and connectors. | App decides what to fetch/store; at-least-once delivery requires deduplication. |
| **On-demand access** | App queries BPMN APIs for tasks, instances and history. | Least coupling and simplest initial model; API latency/availability applies. |

**Default recommendation:** on-demand access, optionally accompanied by event notifications. Selective replication is valuable when an existing application must maintain a local inbox or search index. Shared storage is supported as a deliberate deployment/adapter choice, not a requirement for integration.

Important subtleties:
- Existing `IDocumentStore` supports custom persistence; a production shared-store adapter needs explicit schema, concurrency, transaction, migration and lock compatibility checks.
- Workflow data should normally store business IDs, small execution variables and required audit snapshots, not become the authoritative application record.
- For notification/replication guarantees, prefer durable outbox or equivalent retryable event log; arbitrary inline trigger HTTP calls alone do not guarantee delivery across a crash. No exactly-once claim.
- Publish only authorized fields; segregate credentials and personally identifiable business information.
- The application must **not** directly mutate engine-managed instances/items/tokens, even when it can read the shared database.

### 7.1 Task events, without an engine change

A lifecycle subscriber hears of a task before the task is saved, and its failure does not reach the execution. Task events in `bpmn-web` are built on both facts:

1. On a user task's `wait` or `end`, the subscriber writes a record through the `IDocumentStore` port, so it works on MongoDB, SQLite and memory. Its ID is `<item.id>:<event>`, under a unique index.
2. A worker in `bpmn-web` picks up each record and delivers it through the configured connector operation only once the store shows that state saved, and so after the task can be found.
3. Delivery retries with a growing delay. A failure leaves the process untouched.
4. A record whose state is never saved, because the server crashed first, is dropped after a time limit: the application never hears of a task that does not exist.

**Delivery is at least once.** The application removes duplicates by the event's ID.

**Known limits**, to be covered by tests and stated in the guide: if writing the record itself fails, the subscriber's failure is only logged and that event is lost, so an application that cannot miss a task reconciles against the task API. Each user task adds a write to the store. Workers on several servers need to claim a record, which `lockManager.claim` offers.

## 8. Configuration and multiple applications

Settings are split in two, as [Settings](../docs/settings.md) describes:

```text
.env                  # the installation: what differs per machine, and secrets
settings/config.ts    # the application: how it behaves (typed, in Git)
```

There is no separate `configuration.json`. Application behaviour (label templates, list columns, default assignment policies, connector and hook settings) goes in the application's `settings/config.ts`. Code (resolvers, hooks) goes on its delegate. Secrets stay in `.env` or a secret store and are referenced, never checked in. New settings are read from the server's configuration object, not from module-level state or `process.env` at request time. See PR #286 (its design note, *Business labels, task roles and assignment*, removed 2026-12-08).

Several applications on one server, and tenants, are planned in their own design note, [Several applications on one server, and tenants](multi-app-tenants.md) (draft). Each application (a workspace) would have its own `settings/config.ts`, delegate, models, users and data. Until then this is a constraint: nothing added may be global in a way that would block it. An installation must never access another application's data through shared registry names or guessed task IDs.

## 9. Security and operational contract

- Authenticate inbound calls and enforce app scope, user claims, task assignment and authorization at the BPMN boundary.
- Authorize connector access **at runtime**, not merely at model-design time; validate app ownership and secret access.
- Prevent SSRF from configurable HTTP endpoints; restrict SQL permissions and query templates.
- Explicit retry/idempotency policies for remote side effects; log invocation ID, outcome and redacted diagnostics.
- Document delivery semantics for task notifications and replication (eventual consistency, duplicates and failure recovery).
- Correlate all requests and callbacks with app ID, integration ID, instance ID, item ID and business key as appropriate.
- Audit task decisions, connector calls and privileged data access without logging secrets.

## 10. Implementation increments

| Phase | Work | Verification |
| --- | --- | --- |
| **1 — Task API** | The routes of section 5.1, in `bpmn-web`. Existing routes unchanged. | The contract tests pass; an unassigned outsider is refused; history shows the real user; completing twice runs nothing again. |
| **2 — Task events** | Section 7.1, in `bpmn-web`. | A crash loses no saved task's event and reports no unsaved task; duplicates carry an ID; a failed delivery leaves the process untouched. |
| **3 — Worked example** | A small external application with its own inbox and form, using only phases 1 and 2. | An end-to-end test on MongoDB and SQLite; the guide is based on it. |
| **4 — Connector calls from scripts** | Document section 4.3. | A test of the same operation from a service task and a listener, including a failure and the sandbox. |
| **5 — Inbound webhooks** | Section 5, in `bpmn-web`. | A retry never starts a second instance; signature, correlation and no-match tests. |
| **6 — APIs without OpenAPI** | Manually configured HTTP operations, with SSRF protection. | Blocked addresses are refused. |
| **Later** | SQL, shared storage and multi-app hosting, each with its own design first. | Crash, migration, isolation and cross-app denial tests. |

Phases 1, 2 and 5 are expected to need no change to `bpmn-server`. If one turns out to need it, keep the change small and call it out for review. They should also leave room for an application ID, so that multi-app hosting does not rework them.

## 11. Decisions and boundaries

**Agreed direction**
1. Connectors are the normal outbound integration mechanism; OpenAPI is preferred but not mandatory.
2. Scripts can call the same connector operations as Service Tasks. There is no registry of named integrations for now.
3. Task notifications are a lifecycle subscriber in `bpmn-web`, not a mechanism in the engine and not a model listener.
4. The UI belongs to the application. The engine owns waiting tasks and advances when its API receives completion.
5. The app can use shared storage, replication, notifications or on-demand queries; choose per integration need.
6. **Keep appDelegate** fully available as an optional escape hatch, with backward compatibility.
7. Plan for an eventual server capable of hosting multiple applications with isolation.
8. An application may act for its users, with a separate key, off by default, and never as an administrator.
9. Integration is built in `bpmn-web`, where the API is, with minimum impact on `bpmn-server`.

**Pending detailed contracts**
- Supported SQL engines, read/write policy and driver deployment.
- Webhook naming and correlation schema and which existing API routes are reused.
- Durable notification/replication delivery and reconciliation implementation.
- Stable task projection schemas.
- Definition of application identity/user roles and task assignment resolution across apps: designed in [request-identity.md](request-identity.md); see section 12.

## 12. 3.8 implementation plan: identity and the screens (2026-11-27)

This section is the plan to build what is left of the integration, in one pass. The earlier sections are the architecture; the
working prototype is `owf-integration-demo` (`sampleApp2` and `hrdemo2`, side by side) and the guide
([integrating-an-application.md](../docs/ai/integrating-an-application.md)). What is decided is in [roadmap-3.8.md](roadmap-3.8.md).

### 12.1 What is built, and what is only designed

| Part | State |
|---|---|
| Side by side: two servers, nothing of one in the other | built, in the demo |
| API v3 per-person tokens, handoffs, `form.fields`, choices, `FORM_INVALID` field errors | built |
| Connectors from OpenAPI; the contract card (models, roles, flows, two prompts); `.env` addresses | built |
| `X-OWF-On-Behalf-Of` on connector calls (the name, or `SYSTEM`) | built (committed) |
| `sv`, a service called on its own | built (committed) |
| Browser test `bpmn-web-e2e`, replaying the models' `.feature` flows with evidence | built; run on one agent result |
| The guide in two parts, one prompt for each | built; Part 1 run once by an agent, Part 2 not yet on its own |
| **Identity on every request: the whole profile, a request id** | **designed, [request-identity.md](request-identity.md), not built** |
| **The application's screens, as reusable components** | **specified below; the reference code is only in the demo's agent result** |
| Test and production | decided: the same code, only `.env` differs (section 12.5) |

### 12.2 Identity

The full design is [request-identity.md](request-identity.md): every request, in both directions, says who it is for (the whole
profile: user, role and group ids, tenant) and carries a unique request id. The key proves the caller; the intended user's privileges
are still checked by whoever receives the request. Its impact on the code is its section 9. It is a prerequisite of the screens: the
application's proxy asks for a token with the profile, and every request through it carries the request id.

### 12.3 How the screens are implemented

The application draws every screen. OWF's own pages (`/owf/...`) are a stopgap, reached by a handoff, for a form the application has
not built yet. There are **five components in the application and one proxy**; nothing of them is in OWF.

**The proxy (the application's back end).** For each request from the signed-in person's browser: find or ask for that person's
OWF token (`POST /api/v3/tokens`, the service key, the person's profile), cache it per person for its life, and forward the call to
`/api/v3` with `Authorization: Bearer <token>` and the request id. The browser never holds the service key or a token. Signing out revokes
the person's tokens. A failed call is answered with OWF's status and error body unchanged (the field errors included), and the request id.
Reference: `owf-proxy.js` in the guide's examples; the application's own language is free.

**The components** (React in the example; any framework does). Each takes what it needs from the proxy, shows what the call returns, and
does not decide again who may see what.

| Component | What it shows and does | Fed by | Rules |
|---|---|---|---|
| **FormRenderer** | one reusable renderer: a form's `fields` become controls by type (text, number, date, boolean, list, lookup); validation is OWF's, so it sends the data and shows each refusal on the field it names | `form.fields` of a task or a start event; `POST /tasks/{id}/choices/{field}` for a list's or lookup's choices | **each control's `id` is the field's id** (the browser test finds it by it); a `required` mark and the defaults come from the field; a model's new form needs no new code |
| **To do** | the person's waiting tasks; claim an offered one; a **Start** action listing what they may start; filtered to the models the contract chose | `GET /api/v3/tasks`, `POST /tasks/{id}/claim`, `GET /processes/startable`, `GET /api/v3/application` (the contract's `models`) | the list is read each time, never written into the application; a task whose form names the application's own page (`camunda:formKey`) opens that page with identifiers only |
| **Start** (a form opened from To do) | the start event's form, then the new case | `startable` (its fields), `POST /processes/{name}/start` | uses FormRenderer; a start event may name its own address |
| **A task** | the task, its case's data as the person may read it, its form; complete | `GET /tasks/{id}`, `POST /tasks/{id}/complete` | uses FormRenderer unless the model names the application's own page, then that page reads and completes the task through the proxy as the person |
| **My cases, and a case** | newest first, a page at a time; a case's status, data, who has it and why | `GET /instances`, `/instances/{id}`, `/access`, `/rationale`, `/notifications` | recommended, not required; a case's diagram and replay are OWF's pages and are not drawn by the application |

**The order**, each working before the next: proxy, FormRenderer, To do with Start, a task, then my cases and a case. Until a form is
migrated, a handoff to OWF's page is the way, and the application says which forms still are. **Dynamic**: the application never
writes a model's fields, steps or roles into its code.

**Proof.** `bpmn-web-e2e` replays the models' `.feature` flows through the application's pages, as ordinary people, and writes the
evidence. The application only configures it (servers, sign-in selectors, users by role, start and task addresses, the contract).
The guide is the prompt for an agent; the contract card chooses what it builds (the services, the screens, or both).

**What is not decided about the screens:** the filter of what a form may submit back (12.6, item 2); whether a "my cases" screen is
required for "done" or stays recommended; a second reference implementation outside React (the example is React only).

### 12.4 The plan, in order

Each step is built, tested and committed on its own, but the work is done in one pass. A step is done when its verification passes.

| # | Work | Verification |
|---|---|---|
| 1 | **Identity, packages** (request-identity.md section 9): the user model and profile; connector headers and the request id; tokens with a profile (both stores); the door and handoffs; the request id on API v3 and in its log; `BPMNClient3`; `sv` with a profile; the OpenAPI file | unit and web tests: profile in, profile on the request, tenant and group refusals, request id in and out, a local server sees the headers |
| 2 | **Identity, demos:** the proxy asks for a token with the profile; the services pass `context.user`; HR reads `X-OWF-User`, logs `X-OWF-Request-Id`, and applies its own access rules for the user | an end-to-end case: start as one user, complete as another, let a timer fire; HR's log names the user and the id of each request |
| 3 | **The screens, reference code:** the proxy and the five components of 12.3, in the demo (`hrdemo2`) and as `guide/examples` | `bpmn-web-e2e` passes the chosen scenarios; the evidence is in `e2e/evidence/` |
| 4 | **The guide and the card:** the guide's Part 2 states the components; the card shows the identity as informational; both prompts say it; the demo's guide copy is synced from `docs/docs/ai` | a fresh agent run of Part 2 on `start-bare`, measured with `codexlog.py`, then reviewed against this page |
| 5 | **The outstanding items of 12.6** that are decided | each its own test |
| 6 | **Gates:** `npm run build`, `npm test`, `npm run features -- --check`, `git diff --check`, the demos' own tests; both changelogs; `docs/features.yaml` | all pass; nothing pushed until you say |

### 12.5 Decided, recorded here so they are not asked again

- **The application owns every screen**; OWF's pages are a stopgap by handoff. The application's To do, Start, task, my cases and a case are
  fed by API v3, as the person.
- **Side by side**, two servers; the OWF host holds the models, connectors and the contract; the application holds its own users, pages and API.
- **No events and no polling now.** After a person completes or starts something the application waits for the new status and
  reads the next task; an outbox comes later.
- **Test and production are two environments of one code.** Only `.env` differs: the keys, the database, the providers' addresses. A test
  environment is a whole test environment (the application and OWF, with test data), so every service may run for real in it, `sv`
  included. Behaviour that must differ is the application's own, by the database and provider it is connected to. The separation holds
  because the keys differ: a test OWF's keys do not open production.
- **No sign-in for a sample** is a `.env` choice (`REQUIRE_AUTHENTICATION=false`), refused under `NODE_ENV=production`.
- **API 2 cannot carry a person**; applications use API v3.

### 12.6 Outstanding issues

Each needs your answer, or a plain "later". The first is the five open decisions of the identity design.

1. **Identity: the five open decisions** (request-identity.md section 8): role id and group id, tenant, a group outside the contract's
   roles, extra claims, correlation headers.
2. **What may a form submit back on completion?** Today `POST /tasks/{id}/complete` accepts any data object; it only checks that it is
   an object and does not keep to the fields the form declares. This is the question you put off earlier, as far as I can tell from the
   record; confirm that it is. It matters for security: a person could write a case's data the form never offered.
3. **Users of the application for a side-by-side host:** `listUsers` and a "users in a role" operation (roadmap-3.8, pending review).
4. **`TestServices` in the samples:** by the principle of 12.5 they should go from `sampleApp` and `sampleApp2` (the `APP_ENV=test` branch), so
   the scenarios run the real services against test HR; `@stub` stays for what a scenario must force. Not yet done or confirmed.
5. **`recordLeave` in `apps/hrdemo` and `apps/testSampleApp`** still makes up an id and returns before calling HR. Change them, or say they stay as stand-ins.
6. **The demo HR apps should refuse a request with no valid key**, and check the identity header arrived. Asked, not answered.
7. **No agent has built Part 2 from the guide on its own.** Part 1 was run once (and it built screens too); the browser test has not been run on that result.
8. **Not built, parked:** the scaffold script; the run-time choice "run without the services, or build stubs?" with the status derived from facts; a script
   that syncs `sampleApp2/guide` from `docs/docs/ai` (the copies can drift).
9. **Known test problems:** `sampleApp`'s "Assign Employee" scenario fails with "No connector 'hr'" (it failed before this work); three sandbox
   tests in `bpmn-server` hit their 100 ms limit on a busy machine and pass alone.
10. **Release:** nothing is pushed. 3.7.5 goes by npm `next`, 3.7.6 is export and import, 3.8 is the integration only; tenants are held.

## 13. The app delegate and app services (2026-11-27)

Where does a thing the application provides belong: the app delegate, or an app service? One rule decides it.

> **The app delegate implements a fixed interface: what OWF itself needs from the application. Everything else a model or a decision table can name is an app service.**

An **app service** is whatever a model names: a service task, a script, or an expression in a DMN (`appServices.managerOf(...)`). It is open-ended
and belongs to the application's business (`recordLeave`, `departments`, `managerOf`). A **delegate member** is something OWF calls on its own
account, whatever the models say. To place something, look at the interface: if the member is not in it, it is a service.

### 13.1 The interface

OWF will not ask for anything else. The list is declared here, and it is short.

| Member | What OWF uses it for | Side by side (host and application apart) |
|---|---|---|
| `getContract()` | what exists: expressions, types, roles, APIs, pages. Returns an `IAppContract` (13.2) | the default delegate returns the contract file's object; it may come from the application over HTTP |
| `getUserManager()` | the people: `listUsers(filter?)`, and, embedded only, sign-in and sessions (13.3) | a user manager made from the contract's connector: only the directory half applies |
| `getServicesProvider(...)` | the door to every app service | the connector operations the models name |
| `notify(notification)` | delivery to a person or a group, by any channel (email included) | a connector operation, called with the notification |
| `loadDataObject(name, item)` | BPMN data objects, when an element connected to one runs | a connector operation, by data object name |
| `verifyModel(model)` | the check OWF runs on a model against the application | answered from the contract |
| lifecycle calls | start-up, execution started, message and signal | not called: nothing of the application runs inside the host |

Every member is optional with a default, so an application implements only what it has, and an application that implements none still runs. A
call made through the interface is a request like any other: it carries the profile and a request id ([request-identity.md](request-identity.md)).

**Out of the interface.** These are on `IAppDelegate` today and stay working for existing applications, as optional and deprecated members. They
are no longer part of the contract, the card does not ask for them, and the guide does not tell an agent to build them.

| Member | Why it is out | Where it goes |
|---|---|---|
| `instanceLabel(instance)` | **a case's label is the model's**: its `owf:label` template ([labels.md](labels.md)); OWF has a complete answer without the hook, and side by side it would be one call per case shown | a `$(...)` expression in the template that calls an app service |
| `decisionContext(...)` | it adds facts to a decision that the table did not name; a table can call `appServices.x`, and the user's own facts (groups, tenant, ids) come from the identity profile | an app service the DMN names |
| `sendEmail(...)` | delivery is `notify`; an email is one channel of it, and how to send it is the application's choice. OWF's own mail (its own users) is bpmn-web's, not the application's | `notify` |
| the manager of a person | **OWF never needs a manager**; only a model or a DMN does | `appServices.managerOf` |

### 13.2 The contract is a type: `IAppContract`

The contract is an object the delegate returns, declared as a type exported by bpmn-server, not a JSON layout described in prose.

```ts
interface IAppContract {
  name: string; description?: string;
  expressions?: { kind: 'function' | 'variable'; name: string; params?: { name: string; type: string }[]; returns?: string; effect?: 'read' | 'write' }[];
  types?: Record<string, JsonSchema>;
  roles?: { name: string; permissions?: string[] }[];
  apis?: { id: string; openapi: string }[];     // a path; the address is in .env
  pages?: { /* as app-contract.md section 3.3 */ }[];
}
```

- **`getContract(): IAppContract | Promise<IAppContract>`** replaces `describe()`, which stays as a deprecated alias.
- **`app-contract.json` is one serialization of the type.** The default delegate reads the file and returns it as an `IAppContract`. A JSON
  schema is generated from the type, so the file is validated against the code (today nothing checks its shape).
- **Embedded:** the application builds the object in code and can list its own services and roles, so the contract cannot drift from the code.
  **Side by side:** the host has no application code, so the file (or the application's published contract) is the object, of the same type.
- The rules do not change: the contract says what exists and never how; the model is self-contained; at run time the engine resolves names
  against the delegate's code and the connectors, never the contract; an address is never written in it, only paths.
- **Roles** come from `getContract().roles`: declared, not fetched. An application may publish them over HTTP so a person need not type them.
  A group that appears in `listUsers` and is not in the contract is shown as "people hold it, no model uses it"; a lane the contract lacks is
  flagged the other way (as today).

### 13.3 The people: `getUserManager()`

- The delegate returns an implementation of the user manager. Absent, OWF uses bpmn-web's own, as today. `start({ userManager })` stays as an
  override, so nothing existing changes.
- **Where the type lives.** `IUserManager` is in bpmn-web, and the delegate is a bpmn-server interface, which cannot name a type from the package
  above it. A small **`IUserDirectory`** (`listUsers` only) is declared in bpmn-server; `IUserManager` in bpmn-web extends it with the sign-in half
  (`init`, `setup`, `apiUser`), which is a web concern.
- **`listUsers(filter?)`** keeps its name (`apps/hrdemo` implements it) and gains an optional `{ group, userName, query }`; it returns the
  identity profile's shape. "Users in a role" and "find a person" are filters of this one call, not members.
- Who asks it today: the case's "who may" (`caseAccess.ts`), the instance and user dashboards, the site guide, `GET /api/v3/users`.
- Side by side, `listUsers` maps to one operation of the application's API, with `group`, `userName` and `query` as parameters.

### 13.4 Decided

- The delegate is the fixed interface of 13.1; everything a model or DMN can name is an app service.
- `getContract()` returns an `IAppContract`; the file is its serialization.
- `getUserManager()` is a member; the directory is `IUserDirectory` in bpmn-server; `listUsers` takes a filter.
- A case's label is the model's; `instanceLabel`, `decisionContext` and `sendEmail` are out of the interface (kept, deprecated).
- OWF never needs a manager.

### 13.5 What it touches when coded

- The existing `describe()` callers (`BPMNServer.ts`, `LaunchedServer.ts`) move to `getContract()`; `DefaultAppDelegate` reads the file; the JSON
  schema is generated by the build and checked by a contract test.
- Docs to correct when coded: [labels.md](labels.md) and `docs/docs/labels.md` (the hook is no longer "the application's part"), the guide's list
  of what OWF may need, `app-contract.md` (the type replaces the prose layout), `connectors.md`, both changelogs, `docs/features.yaml`.
- Names to confirm: `getContract()` (async allowed) and `IUserDirectory`.
- Not built. Nothing here is coded until you say so.

## 14. Related documentation

- [Application integration (current)](../docs/customization.md)
- [Connectors (current)](../docs/connectors.md)
- [Scripting and listeners](../docs/scripting.md)
- [Workflow data](../docs/data.md)
- [Installation, configuration and storage](../docs/setup.md)
- [Runtime APIs](../docs/api-summary.md)
- [Identity on every request](request-identity.md)
- [Labels](labels.md)
- [3.8 roadmap and decisions](roadmap-3.8.md)
- [The integration guide for an AI agent](../docs/ai/integrating-an-application.md)
- [The browser test](../docs/e2e.md)

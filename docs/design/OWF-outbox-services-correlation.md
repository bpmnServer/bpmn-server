# OWF Inbox and Outbox: Services, Correlation, Idempotency, and Recovery

## Executive summary

This document consolidates the previously verified OWF 3.8 source findings and extends the architecture discussion to cover both the Inbox and the Outbox.

The central reliability rule is:

> Persist responsibility before acknowledging receipt, then process asynchronously with leases, retries, idempotency checks, and recovery.

For an incoming message, OWF should follow:

```text
Receive -> Persist Inbox entry -> Commit -> Receipt ACK -> Claim -> Process -> Commit workflow state and appliedMessages -> Mark Inbox complete
```

For an outgoing message or external-service request, OWF should follow:

```text
Commit workflow state and Outbox entry -> Claim -> Dispatch -> Retry or reconcile -> Mark Outbox complete
```

These patterns provide durable, at-least-once processing. They do not make a database commit and an arbitrary remote side effect one atomic transaction; external services therefore require stable idempotency keys and, where necessary, reconciliation.

## Corrections against the code (3.9, 2026-12-05)

Checked against bpmnServer4 branch 3.9 (`bpmn-server/src/engine/Outbox.ts`, `bpmn-web/src/addons/messaging/`). Corrected
below in place; in brief:

- **Adapters exist.** The messaging add-on defines a delivery-adapter contract (`registrations.addAdapter`, `IDeliveryAdapter`:
  `deliver(entry, { server })`, throws to be retried) and brings two: a connector's operation and a signed webhook. A queue is
  an adapter a package adds. Today only item sync sends through them.
- **The outbox entry is not a separate insert.** It is kept in the instance document itself (`instance.outbox`), so the state
  and what it sends are one write, on every store, with no transaction. How each entry went is kept apart, in
  `wf_outbox_status`, written by the outbox only.
- **Delivery is immediate, then by the pass.** After the engine call is saved and the instance released, its entries are
  delivered at once (`deliverAll`); the periodic pass (`OUTBOX_POLL_SECONDS`, 5) delivers what a stop left and what failed
  and is due. The inbox's processor runs in that same pass (`addPendingPass`).
- **Most of the proposed delivery metadata exists**: a claim is the status `sending` with `nextAt` as its lease end (5
  minutes); `attempts`; `lastError`; backoff 1, 5, 30, 120, 720 minutes; `dead` after `OUTBOX_MAX_ATTEMPTS` (8) or at once on
  `OutboxGiveUp`; `superseded`; Retry and Discard (the Messages page, API). The inbox: `received`, `processing`, `done`,
  `failed`, `dead`, `nextAt` (not `nextAttemptAt`), unique `dedupe` (`<source>|<externalId>`).
- **A message that arrives before its receiver waits** is tried again for `INBOX_RACE_MINUTES` (10), then dead: not in the
  first draft.
- **Services (3.9, new):** a service sends by the case's outbox: `context.outbox.add(kind, data, key?)`, kept with the step's
  state, delivered after the save by the host's handler for the kind; a step that fails sends nothing it added. A connector
  *step* still calls its operation directly, in the step (its failure makes the step `error`, retried by `engine.retry`).
- **Correlation (3.9, new):** an outbox entry keeps the request it was made in (`entry.correlation`: id, trace id), and is
  delivered under it, by a later pass too: what its handler sends on carries the same `traceparent` / `X-Correlation-Id`;
  its status row names it (`correlationId`). Inbox entries kept it already.
- **Section 10's "3.9 not available"** no longer holds: see *What 3.9 has* there.

## Evidence and status

### Verified OWF 3.8 findings retained from the source review

- OWF 3.8 includes an Inbox in the `bpmn-web` messaging add-on. The Outbox is part of the engine-side messaging architecture.
- Inbox receipt is durable before the receipt response is returned. The implementation awaits the Inbox insert and returns an accepted/deferred result only after that write succeeds.
- The Inbox supports duplicate detection using the source and a stable `externalId` when one is supplied.
- Correlation data is persisted, and `matchingKey` is used for message correlation.
- Inbox work is processed by `InboxProcessor` within the periodic Outbox worker rather than by a completely separate scheduler.
- Processing uses a claim/lease pattern. The previously reviewed default processing lease was five minutes.
- Workflow state and the `appliedMessages` marker are saved together in the workflow instance persistence operation.
- Retries, recovery after restart, abandoned-lease recovery, delivery claims across servers, and administrative retry are part of the reviewed design.
- Incoming operations reviewed in 3.8 include BPMN messages, BPMN signals, process starts, task completion through `invoke()`, and start-event triggers.
- ~~The reviewed source did not provide dedicated message-queue adapters as a general feature.~~ Corrected: there is an adapter contract (`registrations.addAdapter`) with a connector and a webhook adapter; no queue adapter is shipped (a package adds one).
- `appliedMessages` retains only the most recent 200 keys per instance. This is a real deduplication-retention limitation, not an unlimited idempotency ledger.
- Broadcast signals need additional care because more than one receiving instance may commit independently.

### Proposed architecture and enhancements

The following are design proposals or operational recommendations, not claims that they already exist in OWF 3.8:

- Make all four Inbox boundaries explicit in documentation and observability: T1 receipt, T2 claim/lease, T3 workflow application, and T4 completion.
- Treat Outbox dispatch as at-least-once and require an idempotency contract for every external connector.
- Add durable failure metadata, retry scheduling, dead-letter/dead states, watchdog metrics, and administrator alerts.
- Add crash-injection tests at every transaction boundary and immediately before and after external dispatch.
- Add a reconciliation worker for external operations whose request may have succeeded even though OWF crashed before recording the response.
- Make correlation and idempotency identifiers explicit in every connector contract instead of relying on an informal convention.

## 1. Unified Inbox and Outbox architecture

The Inbox and Outbox solve opposite sides of the same distributed-systems problem:

| Component | Responsibility | Durable hand-off |
|---|---|---|
| Inbox | Accept an incoming request or event and take responsibility for processing it | Persist the incoming entry before the receipt ACK |
| Workflow transaction | Apply the message to the process instance | Persist workflow state and the applied-message marker together |
| Outbox | Remember an outgoing message or external-service operation that must be dispatched | The entry is part of the instance document (`instance.outbox`): one write with the workflow change; its delivery status apart, in `wf_outbox_status` |
| Shared worker | Claim, execute, retry, recover, and complete Inbox/Outbox work | Use leases and completion states |

```mermaid
flowchart LR
    A[External sender] --> I[Inbox]
    I --> W[Shared worker]
    W --> E[OWF engine]
    E --> D[(Durable database)]
    E --> O[Outbox]
    O --> W
    W --> C[External service or connector]
    C --> A
```

In OWF the engine delivers an instance's entries right after its save (the call that made them), and the shared worker (the outbox's periodic pass, with the inbox's processor in it) delivers what is left: a stop, a failure due again. The shared worker may be one scheduling loop with separate Inbox and Outbox claim queries. It may later be split into independently scaled workers, but the durable state model should remain the same.

## 2. Inbox commit-before-ACK protocol

The recommended protocol is to commit receipt before acknowledging it. The ACK means “OWF has durably accepted responsibility,” not “the workflow has finished.”

```mermaid
sequenceDiagram
    participant S as Sender
    participant I as Inbox
    participant D as Database
    participant W as Shared worker
    participant E as OWF engine

    S->>I: Message + source + externalId
    rect rgb(220,235,250)
        Note over I,D: T1 — Receipt transaction
        I->>D: Insert wf_inbox entry
        D-->>I: COMMIT
    end
    I-->>S: Receipt ACK: accepted/deferred

    rect rgb(245,235,215)
        Note over W,D: T2 — Claim transaction
        W->>D: Claim entry + leaseUntil
        D-->>W: COMMIT
    end

    W->>D: Read/check appliedMessages
    alt Message not previously applied
        rect rgb(215,240,225)
            Note over E,D: T3 — Workflow transaction
            W->>E: Process message + messageKey
            E->>D: Save workflow state + appliedMessages
            D-->>E: COMMIT
        end
    else Already applied
        W->>W: Skip business execution
    end

    rect rgb(220,235,250)
        Note over W,D: T4 — Completion transaction
        W->>D: Mark Inbox entry done
        D-->>W: COMMIT
    end
```

### Why not delay the ACK?

Delaying the ACK until workflow processing finishes couples the sender to OWF execution time, increases timeout risk for long-running processes, and makes the sender responsible for retry behavior. Commit-before-ACK allows OWF to recover a message after a process crash and keeps receipt responsibility with OWF.

The two acknowledgements should remain conceptually separate:

- **Receipt ACK:** the Inbox entry is durable and OWF owns the work.
- **Processing confirmation:** the message was successfully applied to the workflow.

If a business process needs processing confirmation, OWF can emit a confirmation through the Outbox.

## 3. Inbox transaction boundaries

| Boundary | Atomic responsibility | Must not include |
|---|---|---|
| **T1 — Receipt** | Insert the incoming message, source, external ID, correlation fields, payload reference, and initial status; commit before sending the receipt ACK | Workflow execution or a remote network call |
| **T2 — Claim/lease** | Atomically assign ownership, increment the attempt, and set an expiry time | Long-running workflow execution or a remote network call |
| **T3 — Workflow application** | Apply the message, persist workflow state, persist `appliedMessages`, and create any resulting Outbox entries in one workflow persistence boundary | Waiting for an external service response |
| **T4 — Completion** | Mark the Inbox entry done, or record a retryable/permanent failure and next-attempt time | Repeating business execution after T3 already committed |

These are logical atomic boundaries. They do not require one database transaction spanning the entire message lifecycle, and they should not hold a database transaction open while a remote service is called.

## 4. Inbox state model and recovery worker

```mermaid
stateDiagram-v2
    [*] --> Received
    Received --> Processing: Worker claims entry
    Processing --> Done: T3 succeeds, then T4 commits
    Processing --> Failed: Retryable exception
    Processing --> Processing: Lease expires and entry is reclaimed
    Failed --> Processing: nextAttemptAt is due
    Failed --> Dead: Retry limit or permanent failure
    Processing --> Dead: Permanent failure
    Dead --> Received: Administrative retry
    Done --> [*]
```

The recovery worker should periodically find:

- newly received entries;
- failed entries whose `nextAttemptAt` is due;
- processing entries whose lease has expired;
- entries that need reconciliation after an external operation may have succeeded.

```mermaid
flowchart TD
    A[Periodic shared worker] --> B[Find due Inbox and Outbox entries]
    B --> C{Inbox status}
    C -->|Received| D[Claim with lease]
    C -->|Failed and due| D
    C -->|Processing lease expired| D
    D --> E{appliedMessages contains messageKey?}
    E -->|Yes| F[Skip execution]
    E -->|No| G[Invoke OWF engine]
    G --> H{T3 committed?}
    H -->|Yes| F
    H -->|No| I{Retryable?}
    I -->|Yes| J[Record failure and schedule backoff]
    I -->|No| K[Mark dead and alert]
    F --> L[Commit T4: mark Inbox done]
    J --> B
    K --> B
    L --> B
```

The worker is responsible for processing, retrying, recovering abandoned leases, checking idempotency markers, and surfacing permanently failed entries. ACK does not remove this responsibility; it transfers it from the sender to OWF.

## 5. Outbox protocol for services and outgoing messages

The Outbox protects the opposite direction: an OWF workflow change and the intent to perform an external action must survive the same process failure.

```mermaid
sequenceDiagram
    participant E as OWF engine
    participant D as Database
    participant W as Shared worker
    participant X as External service

    rect rgb(215,240,225)
        Note over E,D: O1 / T3 — Workflow and Outbox transaction
        E->>D: Save workflow state with its outbox entries (key = idempotency key) in the same document
        D-->>E: written
    end
    Note over E,W: delivered at once by the engine after the save; else by the pass

    rect rgb(245,235,215)
        Note over W,D: O2 — Outbox claim transaction
        W->>D: Claim: wf_outbox_status 'sending', nextAt = lease end
        D-->>W: COMMIT
    end

    W->>X: Dispatch request with idempotencyKey
    X-->>W: Response, timeout, or unknown outcome

    rect rgb(220,235,250)
        Note over W,D: O3 — Dispatch result transaction
        W->>D: Mark delivered, retryable, or reconciliation-needed
        D-->>W: COMMIT
    end
```

### Services correlation proposal

Every Outbox operation that crosses a process or service boundary should carry a stable envelope such as:

| Field | Purpose |
|---|---|
| `messageId` | Identity of this specific OWF message or operation |
| `idempotencyKey` | Stable key reused on every retry of the same external side effect |
| `correlationId` | Groups a request, response, and related workflow activity |
| `matchingKey` | OWF message-correlation key used to locate the waiting process or event subscription |
| `source` / `target` | Identifies the producing and consuming boundary |
| `attempt` | Operational retry count; not a business identity |
| `workflowInstanceId` | Links the operation to the originating process instance when appropriate |

**What OWF has for this envelope (3.9):** `key` is the identity and the idempotency key (unique, stable across retries: give your own to keep it stable across a step's retry); `kind` names who delivers it; `itemId` the step; the status row `instanceId`, `attempts`; `correlation` (id, trace id) the request it was made in. `matchingKey` is in a message's data. A separate `messageId` is not kept: `key` serves.

`correlationId` should not be used as the only deduplication key: one business correlation can legitimately contain multiple messages. The idempotency key must identify the single side effect being retried.

## 6. Failure and crash recovery matrix

| Failure point | Expected behavior | Duplicate/limitation note |
|---|---|---|
| Before T1 commit | No receipt ACK; sender may retry | No durable OWF responsibility yet |
| After T1 commit, before receipt ACK | Sender may retry; duplicate detection uses source plus stable `externalId` | Requires the sender to provide a stable external ID |
| After receipt ACK, before T2 | Entry remains durable and is picked up by the worker | Recovery is asynchronous |
| During T2 processing | Lease expiry makes the entry claimable again | The lease must be long enough for normal work but finite |
| After T3 commit, before T4 | Reclaimed attempt checks `appliedMessages` and skips reapplying the message | The marker must be retained long enough to cover duplicates |
| After external dispatch, before Outbox result commit | The remote side effect may have happened even though OWF still shows pending | At-least-once delivery; connector idempotency or reconciliation is required |
| Retryable failure | Record error, increment attempt, and schedule exponential/backoff retry | Avoid hot-loop retries |
| Permanent failure or retry exhaustion | Mark dead, retain diagnostic data, alert, and support administrative retry | Manual retry must preserve the original identity or explicitly create a new operation |
| Process/server restart | Shared worker resumes due and expired entries | Requires durable database state and correctly implemented claims |

The architecture therefore provides **at-least-once processing with idempotent application**, not exactly-once execution across arbitrary external systems.

## 7. Correlation and idempotency rules

1. Require a stable `externalId` for incoming messages whenever the sender can provide one.
2. Scope incoming duplicate detection by source/producer and external ID; the same ID from two unrelated producers must not collide.
3. Generate one `messageKey` per logical incoming operation and record it with the workflow state in T3.
4. Reuse one `idempotencyKey` for every retry of one Outbox side effect. Do not generate a new key on each attempt.
5. Use `correlationId` to join related messages and responses, not to decide whether two operations are duplicates.
6. Use `matchingKey` for BPMN/OWF correlation, while keeping transport identity and business identity separate.
7. Include the original identity in failure, dead-letter, and reconciliation records.
8. Make connector behavior explicit: a connector must either support idempotent retries, expose an idempotency lookup, or be reconciled by a later read/compensation step.

## 8. Shared worker responsibilities

The 3.8 source review found Inbox processing inside the periodic Outbox worker. A shared worker is a reasonable baseline because both queues need the same operational primitives:

- due-item polling;
- atomic claim and lease expiry;
- retry backoff;
- durable success/failure state;
- restart recovery;
- metrics and alerting.

The worker should keep Inbox and Outbox claim domains separate so that a backlog in one does not starve the other. Recommended controls are independent concurrency limits, per-domain retry budgets, and metrics for age, attempts, lease expiries, dead entries, and reconciliation-needed entries.

The worker must never hold T2 or T3 open while waiting for an external network response. Claim first, execute outside the database transaction, then record the result in a new transaction.

## 9. Limitations and operational cautions

- The receipt ACK is only meaningful if the Inbox write is durable and the transport adapter does not acknowledge earlier than OWF does.
- A stable `externalId` is required for reliable duplicate detection when a sender retries after an uncertain response.
- `appliedMessages` is bounded to the most recent 200 keys per instance in the reviewed 3.8 behavior. Long-lived or high-volume instances need a retention strategy, a durable idempotency table, or another business-appropriate deduplication mechanism.
- Broadcast signals can fan out to multiple receiving instances; correlation and idempotency must be evaluated for each receiver.
- Database durability, indexes, clock behavior, and atomic claim semantics affect the real recovery guarantee.
- A remote service can commit successfully and still leave OWF uncertain because of a timeout or crash. No local transaction can prove the remote outcome without a service-side idempotency/query contract.
- Dedicated message-queue adapters were not established as a general 3.8 feature in the reviewed source.
- Monitoring and administrative alerting are essential; retries without visibility can turn a transient failure into an invisible permanent backlog.

## 10. Recommended 3.9 enhancements

**What 3.9 has** (verified 2026-12-05): services send by the outbox (`context.outbox.add`); outbox entries carry their
request's correlation and are delivered under it; the Playground shows a case's outbox (pending, and how each went), inbox
and save points; delivery metadata as in *Corrections*. Still proposals:

1. Document and expose the T1/T2/T3/T4 boundaries and their state transitions.
2. ~~Add explicit lease, attempt, next-attempt, last-error and dead metadata~~: they exist (`nextAt` is the lease end while `sending`, and the next attempt while `failed`).
3. Add watchdog metrics and administrator alerts for expired leases, retry exhaustion, old pending entries, and reconciliation-needed operations.
4. Provide a connector contract that specifies `idempotencyKey`, correlation fields, retry safety, and outcome lookup.
5. Add a reconciliation worker for unknown external outcomes.
6. Add crash-injection tests after each commit and around every external dispatch.
7. Define retention or archival behavior for Inbox, Outbox, and applied-message records.
8. Add integration tests for duplicate receipt, duplicate worker claim, lease expiry, restart recovery, and the “workflow committed but completion marker did not” case.

## 11. Verification boundary

This document preserves the OWF 3.8 source findings previously reviewed in the referenced conversation and expands them with the Inbox/Outbox design proposals above.

- Corrected against the 3.9 branch on 2026-12-05 (see *Corrections*); the engine's outbox and inbox tests (`bpmn-server/test/outbox*.test.mjs`, `communication.test.mjs`) were run for that revision.
- No runtime tests, crash-injection tests, transport tests, or external-service integration tests were run for this revision.
- The diagrams describe transaction boundaries and recovery intent; they are not evidence that every deployment uses identical database or adapter semantics.

### Source references from the 3.8 review

- [`Inbox.ts` in the reviewed 3.8 source](https://github.com/bpmnServer/bpmn-web/blob/3.8/packages/bpmn-web/src/addons/messaging/Inbox.ts)
- [`Messaging` add-on in the reviewed 3.8 source](https://github.com/bpmnServer/bpmn-web/blob/3.8/packages/bpmn-web/src/addons/messaging/index.ts)


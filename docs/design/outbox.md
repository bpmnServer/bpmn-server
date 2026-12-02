# The outbox: what happened, for the application to read

**Status:** designed 2026-12-01, not built. Not to be confused with the **Messaging add-on's outbox**, which is built
([communication-interaction.md](communication-interaction.md) §3, [add-ons/messaging.md](../docs/add-ons/messaging.md)):
that one carries messages *between* OWF and other systems, in the host, on MongoDB on a replica set. This one is the
engine's record of what happened to cases, for the application to read, on every store. It follows the decision in [roadmap-3.8.md](roadmap-3.8.md) §4: events are
recorded by the engine as an outbox, and the application reads it by cursor. Notifying people stays the application's.

## 1. What it is

When a step of a case changes (a task waits, is assigned, is completed; a case starts or ends), the engine writes a
record of it **with the state change**. The record is either saved together with the change or not at all. The
application reads the records in order, by a cursor it keeps. Optionally, OWF sends them itself (§5).

It replaces nothing yet. API v3 stays as it is, and the in-process events (`listener.subscribe`) stay as they are.

## 2. The record

One record per item (step). **The item's id is the record's unique id**: a step that changes again updates its record
and moves it to the end of the line. A change with no item (a case cancelled from outside) uses the case's id.

```ts
interface OutboxRecord {
    id: string;              // the item's id (unique): the application de-duplicates on it
    seq: number | null;      // the cursor: given after the save (§3); null while staged
    instanceId: string;
    version: number;         // the instance's version saved with this change
    event: string;           // the item's latest: 'task.waiting' | 'task.assigned' | 'task.completed' | 'case.started' | 'case.ended' | …
    elementId: string;
    processName: string;
    status: string;          // the item's status
    assignee?: string | null;
    candidateUsers?: string[];
    candidateGroups?: string[];
    data?: object;           // only the fields the model marks for the application; never secrets
    correlationId?: string;  // the request that caused it (currentCorrelation().id): for finding, not for ordering or de-duplicating
    traceId?: string;        // its W3C trace id, to follow it in the application's traces
    at: Date;                // when it happened
    stagedAt: Date;
}
```

**One record per item means the latest state, not every event.** If a task is assigned and then completed between two
reads, the reader sees it once, completed. That is what the decided uses need: the next task, a status, an inbox. A
consumer that needs every intermediate event needs a log, keyed by item and event; that would be a second design.

The correlation id is the one the change happened under: the person's request, the application's API call, a timer
(its own, made when it fired). It answers "which request caused this", across OWF's and the application's logs.

## 3. Written with the state, without transactions

The data stores (MongoDB, SQLite) have no transaction across two documents, and the instance save is one document.
So the record is written in three steps around the save:

```
1. stage     upsert wf_outbox { id: item.id, seq: null, version: v, …, stagedAt: now }
2. save      saveInstance: version becomes v
3. number    seq = nextSequence('outbox'); update wf_outbox { id, version: v } set { seq }
```

- A crash before 2 leaves a staged record whose instance never reaches version v. The repair (§6) drops it.
- A crash between 2 and 3 leaves a staged record whose instance is at version v. The repair numbers it.
- A record is read only once it has a number. **The cursor never passes a change that was not saved.**

**Gaps.** Numbers are taken in order but written by whichever save finishes first. A reader may find 7 written and 6
not yet. It reads up to the first gap and stops there. A gap still open after `OUTBOX_GAP_SECONDS` (30) is skipped: its
writer gives up a number it could not write within that time, and takes a new one (step 3, again). No record is written
under a number a reader may already have passed.

## 4. Reading: the application polls by cursor

```
GET /api/v3/outbox?after=<seq>&limit=100
→ { records: [ … ], cursor: <the last seq returned> }
```

- The application keeps its cursor; after a crash it reads again from it. A record may come twice (it changed again, or
  the application crashed before saving its cursor), so the application de-duplicates on `id` and keeps the latest.
- The service key and a token, as every API v3 call. A record's `data` holds only what the model marks for the
  application.
- **OWF keeps nothing per reader.** No acknowledgement, no lease, no retry state.

## 5. Polling or sending

The record is the same either way; only who moves it differs.

| | The application polls (§4) | OWF sends (async) |
|---|---|---|
| The application needs | a loop that calls `GET /outbox` | an endpoint OWF can reach, with the key OWF sends |
| Delay | its poll interval | moments after the save |
| OWF keeps | nothing per reader | the sender's cursor, its retries, a lock (one sender) |
| A failing application | reads later, from its cursor | OWF retries with backoff; the line waits (in order) |
| Ordering | by `seq` | by `seq` |
| Delivery | at least once | at least once |

**Decided default: polling.** It needs no endpoint in the application, no state in OWF, and it is what roadmap-3.8.md
§4 says.

**Sending is an option** for an application that asks for it (`OUTBOX_SEND=<connector>`). It is a reader like any other:
- It runs inside OWF, reads from its own cursor (kept in `wf_outbox_cursors`) and hands each record to the application
  (`appDelegate.receive(record)`, or a connector operation).
- It saves its cursor only after the application answers.
- It is woken after each save (in process) and by a timer every `OUTBOX_SEND_SECONDS` (10), which catches what a
  wake-up missed.
- A record the application refuses is retried with backoff (2 s, 4 s … 10 min). The line waits behind it, as order
  matters.
- After `OUTBOX_SEND_ATTEMPTS` (10) the record is parked (`wf_outbox_parked`, shown on the Settings card) and the line
  goes on.
- Only one sender runs, whatever the number of servers: it holds the lock `outbox:send` (the server's locker), renewed
  while it runs.

Sending is never inline in the save: a slow or failing application never slows or fails a case.

## 6. Startup

When a server starts, before it serves:
1. **Indexes:** `wf_outbox` unique on `id`, and on `seq`; staged records by `stagedAt`.
2. **Repair:** each staged record (`seq: null`). Its instance at `version` or later: numbered (step 3). Older than
   `OUTBOX_STALE_MINUTES` (10) with its instance below `version`: dropped (its save never happened). Otherwise: left;
   its save may still be running elsewhere.
3. **The sender**, if one is configured: it takes the lock `outbox:send` or leaves it to the server that holds it, and
   goes on from its saved cursor.
4. The same repair runs every `OUTBOX_SEND_SECONDS` while the server runs, so a crash on one server is mended by another.

`nextSequence` is a stored counter, so numbers go on after a restart; a gap left by a crash is skipped (§3).

## 7. The engine's side

```ts
// Execution.save()
const changed = this.changedItems();                    // the items this step changed, and the case's own change
const correlation = currentCorrelation();
const version = (this.instance.version ?? -1) + 1;      // the version this save will have
if (changed.length) await outbox.stage(this.instance, version, changed, correlation);
await dataStore.saveInstance(this.instance);           // version becomes `version`
if (changed.length) await outbox.number(changed.map(i => i.id), version);   // a failure here: the repair numbers them
outbox.wake();                                           // the sender, if any
```

`outbox.stage`, `outbox.number` and the repair are the whole of the engine's part. Reading is API v3; sending is the
host's (bpmn-web), with the application's delegate or a connector.

## 8. What it does not do

- **No exactly-once.** At least once, de-duplicated by `id`.
- **No intermediate events** (§2), and no business events of the application's own.
- **No email.** Notifying people is the application's (`notify`); the outbox may tell it that a task waits.
- **No push into a browser.** A page reads the API.

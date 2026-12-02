# Messaging (add-on)

The **Messaging** add-on keeps the messages a model sends and receives: an **outbox** for what a model throws for others, an
**inbox** for what comes in from outside, both kept in the same database transaction as the instance, delivered or applied by a
background pass, retried when they fail, and shown on **Dashboard ▸ Messages**. It is **off** until `app-config.json` names it:

```json
{ "addOns": ["assignment", "notification", "messaging"] }
```

It runs on **MongoDB on a replica set** (a one-node replica set will do; a standalone `mongod` refuses transactions). SQLite and the
memory store are not for this: on any other store the server **does not start** and says why, rather than run with a weaker guarantee. [Why one transaction](../../design/communication-interaction.md)

On your machine, both ways OWF offers a MongoDB are one-node replica sets already: the `docker-compose.yml` that `init` writes
(`docker compose up -d`; its health check starts the set the first time) and `MONGO_DB_URL=memory`. Atlas is one too. A `mongod` you
run yourself needs `--replSet rs0` and, once, `rs.initiate()` in `mongosh`.

## The outbox

A message or signal a model throws that **no process receives** (a message end event, a send task) is written to the outbox **by the
instance's own save, in its transaction**: the state and the message exist together, or neither does. A background dispatcher then
delivers it, one entry at a time (claimed through the lock port, so one server sends it), retrying after 1 minute, 5, 30, 2 hours,
12 hours, and giving up after `OUTBOX_MAX_ATTEMPTS` (8): the entry is then `dead`, kept with its error, and can be retried on the
Messages page.

Where a message goes, in order:

1. `messages` in `app-contract.json`:
   ```json
   "messages": [
     { "id": "LeaveApproved", "to": { "connector": "hr/leaveApproved" } },
     { "id": "AuditEvent",    "to": { "webhook": "AUDIT_URL" } },
     { "id": "PayrollEvent",  "to": { "queue": "payroll.events" } }
   ]
   ```
   (`webhook` is an address, or the name of an environment value that holds one).
2. By convention: a connector that has an operation named as the message (`LeaveApproved`).
3. Neither: the entry is written as `dead`, with the reason, so a wrong name is seen and not dropped.

Delivery is **at least once**: a crash between the send and its being marked sent delivers again. Each delivery carries the entry's
`key` (`instanceId:itemId:messageId`, stable across retries) as `X-OWF-Key`, for the receiver to deduplicate on, and the request's
`traceparent` and `X-Correlation-Id`. A webhook is signed (`X-OWF-Signature: sha256=<hmac of the body>`) with `<NAME>_SECRET` or
`OUTBOX_WEBHOOK_SECRET`. A **queue** is an adapter a package adds (`server.registrations.addAdapter({ name: 'queue', deliver(entry) })`),
which throws to be retried: no broker client is a dependency of OWF.

## The inbox

What comes in from outside (an interaction endpoint marked `deferred`, a queue's consumer, an application) can be **kept first**:
`registrations.incoming({ source, externalId, type, target, payload })`. A second delivery of the same `source` and `externalId` is
recognised and not run again. A processor then makes the engine call (a message, a signal, a start, a task's completion, an
event) and the entry is marked `done` **in the transaction of the instance the call saved**: it is applied once and shown applied.
A message that arrives before its receiver is waiting is tried again for `INBOX_RACE_MINUTES` (10), then given up.

## Settings

| Setting | |
|---|---|
| `OUTBOX_MAX_ATTEMPTS` | Attempts before a message is given up (8) |
| `OUTBOX_POLL_SECONDS` | How often the outbox and the inbox look for work (5) |
| `INBOX_RACE_MINUTES` | How long a message waits for its receiver (10) |
| `OUTBOX_WEBHOOK_SECRET` | The secret that signs webhooks |

See also [Interaction endpoints](endpoints.md) and [Item sync](item-sync.md).

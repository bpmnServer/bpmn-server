# Messaging (add-on)

Every OWF server has an **outbox**: what a case sends (a message to another case, a signal, a notification, an item's snapshot) is
kept **in the case itself**, saved with its state in the same write, and delivered **after the save**. A case never sends from a
state that was not saved, and a stop between the save and the delivery loses nothing: the outbox's pass delivers it when the server
is back. This is the engine's, on every store (MongoDB, SQLite, memory), with nothing to turn on. [How it works](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/communication-interaction.md)

The **Messaging** add-on adds an **inbox** for what comes in from outside, applied once, and the delivery adapters (a connector's
operation, a webhook; a queue a package adds) that [item sync](item-sync.md) sends through. It is **off** until it is turned on:
its switch on **Dashboard ▸ Settings ▸ Messaging**, or its name in `app-config.json`'s list, beside the add-ons on by default:

```json
{ "addOns": ["messaging"] }
```

!!! note "`addOns` adds to the defaults"
    A name in `app-config.json`'s `addOns` turns that add-on on as well as those on by default (Policies, Labels,
    Model Options, Extended Forms, AI Agents); `-name` turns a default one off (`["messaging", "-labels"]`). The
    add-on's switch on the [Settings page](../integration-settings.md#add-ons-on-and-off) writes it for you. Before
    3.9.3 the list was the whole set: one it left out was off.

Both the outbox and the inbox are shown, with what is pending, failed and given up, on **Dashboard ▸ Administration ▸ Messages** (administrators).

## The outbox

A message or signal a model throws (a message end event, a send task, a throw event) is kept in its case's outbox and saved with
its state. Once that save is committed, it is delivered:

1. To another case: the first case waiting for it takes it, or a process that starts on it starts (a signal: every case waiting for
   it, and every process that starts on it). It is **applied once**: the case that takes it keeps its key, so a second delivery
   (after a stop) is not applied again. Same as before for the model: the receiver has it by the time the call that threw it returns.
2. When no model takes it: to **the application**, which deals with it in its own code: `issueMessage(messageId, data, context)`
   (a signal: `issueSignal`) on its delegate, `context` with the entry's `key`, the `matchingKey` and the `thrower` (its case and
   element). Routes to other systems, set in Settings, are for a later release.

   ```ts
   class MyDelegate extends DefaultAppDelegate {
       async issueMessage(messageId, data, { key }) {
           // at least once: a repeat comes with the same key
           await myQueue.publish(messageId, data, { id: key });
       }
   }
   ```

A delivery that throws (the application's `issueMessage`, a receiver that is down) is tried again by the outbox's pass after 1
minute, 5, 30, 2 hours, 12 hours, and given up after `OUTBOX_MAX_ATTEMPTS` (8): it is then `dead`, kept with its error, and stays in its case until the Messages page's
**Retry** (tried again from its first attempt) or **Discard** (given up for good: out of the case, and Retry has nothing left to
send). Each pass reads at most 100 cases with something in their outbox, the next ones each time, so a case is reached however
many others wait for their time. Delivery is **at least once**: each carries the entry's `key`, stable across retries, for the receiver
to deduplicate on. Item sync's adapters send it as `X-OWF-Key`, with the request's `traceparent` and `X-Correlation-Id`; a webhook is
signed (`X-OWF-Signature: sha256=<hmac of the body>`) with `<NAME>_SECRET` or `OUTBOX_WEBHOOK_SECRET`. A **queue** is an adapter a
package adds (`server.registrations.addAdapter({ name: 'queue', deliver(entry) })`), which throws to be retried.

What else uses the outbox: the Policies' **notifications** (told through the application's `notify` after the case's save, kept in
`wf_notifications` with how it went, tried again when `notify` fails) and [item sync](item-sync.md)'s snapshots. An add-on adds its
own kind with `server.registrations.addOutboxHandler(kind, handler)`, and keeps entries with `addToOutbox(execution, entry)` in a
step or `engine.appendOutbox(instanceId, entries)` outside one.

**A service sends by the outbox too** (3.9): `context.outbox.add(kind, data, key?)` in its context, delivered by the handler
registered for the kind ([delegates](../delegates.md)). Each entry keeps the request it was made in, and is delivered under it,
by a later pass too: what its handler sends on carries the same `traceparent` and `X-Correlation-Id`.

**When a server is killed** (no shutdown), what the case saved holds (`packages/bpmn-server/test/crash.test.mjs` kills one at
each point):

| Killed | What the next server finds | What happens |
|---|---|---|
| between steps | the case as it was saved | it goes on when the next step is done |
| after a step was saved, before its entry was sent | the entry in the case, its status `sending` | sent by the pass once its lease (5 minutes) runs out |
| after the entry was sent, before it was marked sent | the same | sent again, with the same key: the receiver applies it once |
| in the middle of a step's work | the step `start` (saved before its work), the case's lock held by the dead server | the lock goes stale after `locks.staleAfter` (5 minutes); Administration's *Invoked again* runs the step's work again, then on |

## The inbox

What comes in from outside (an interaction endpoint marked `deferred`, a queue's consumer, an application) can be **kept first**:
`registrations.incoming({ source, externalId, type, target, payload })`. A second delivery of the same `source` and `externalId` is
recognised and not kept again. The outbox's pass (one worker for both) then makes the engine call (a message, a signal, a start, a
task's completion, an event) with the entry's key, which the case it changes keeps in its own save: it is applied once, even when the
server stops between the call and marking the entry `done`.
A message that arrives before its receiver is waiting is tried again for `INBOX_RACE_MINUTES` (10), then given up.

## Settings

| Setting | |
|---|---|
| `OUTBOX_MAX_ATTEMPTS` | Attempts before a message is given up (8) |
| `OUTBOX_POLL_SECONDS` | How often the outbox's pass (and the inbox's) looks for work (5) |
| `INBOX_RACE_MINUTES` | How long a message waits for its receiver (10) |
| `OUTBOX_WEBHOOK_SECRET` | The secret that signs webhooks |

See also [Action links](endpoints.md) and [Item sync](item-sync.md).

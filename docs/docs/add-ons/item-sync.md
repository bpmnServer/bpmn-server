# Item sync (add-on)

An application may want its user tasks in **its own relational database**, to list, join and report on them as it likes. The
**Item sync** add-on (`itemsync`) writes a full **snapshot of an item** each time it changes (starts, waits, is assigned or reassigned, ends,
is cancelled), to the [outbox](messaging.md), **in the same transaction as the instance's state**. The messaging add-on delivers it
(a webhook, a connector, a queue) with retries. **Both must be on**: `"addOns": ["messaging", "itemsync"]`, on **MongoDB on a
replica set** (as messaging needs).

What the application writes, in what shape, where, and who may read it, are the application's: OWF holds no copy and writes no schema.
Nothing writes workflow state in the copy; a claim, an assignment or a completion goes to the API and comes back as the next change.
Deleting a case or an item is not sent yet.

Item sync is not a MongoDB **replica set**: that is the server mode messaging runs on (for its transactions). Item sync is
the application's own copy of the tasks, which it may want or not.

In `app-contract.json`:

```json
"itemSync": {
  "to": { "webhook": "REPLICA_URL" },
  "items": ["userTask"],
  "data": ["requester", "days"]
}
```

`items` (default the user tasks): `userTask`, `serviceTask`, any BPMN type. `data`: the case's fields that go with an item, never the
whole of it.

The snapshot (the body of each delivery, with `key`):

```json
{ "kind": "item", "itemId": "...", "instanceId": "...", "instanceVersion": 7, "processName": "Leave",
  "elementId": "Approve", "name": "Approve", "type": "bpmn:UserTask", "status": "wait", "seq": 3,
  "assignee": null, "candidateUsers": [], "candidateGroups": ["People Manager"],
  "dueDate": null, "followUpDate": null, "priority": null, "startedAt": "...", "endedAt": null,
  "data": { "requester": "david.kim@example.test", "days": 3 } }
```

**Delivery is at least once and may arrive out of order**: apply a snapshot only if its `instanceVersion` is **at or above** the row's
(`UPDATE ... WHERE version <= @v`), and write by `itemId` so a repeat changes nothing. The instance's `version` rises with each save.

The copy is **eventually consistent**: after an action through the API, show the API's answer for the case just acted on, and use
the copy for lists. It sits outside OWF's access rules: the application's own queries decide who sees which task.

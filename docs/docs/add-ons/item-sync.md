# Item sync (add-on)

An application may want its user tasks in **its own relational database**, to list, join and report on them as it likes. The
**Item sync** add-on (`itemsync`) keeps a full **snapshot of an item** each time it changes (starts, waits, is assigned or reassigned,
ends, is cancelled: `terminated`) in the case's [outbox](messaging.md), **saved with the case's state**, and delivers it after the save
through the messaging add-on's adapters (a webhook, a connector, a queue), with retries. **Both must be on**, beside the
add-ons on by default: their switches on the Settings page (**Messaging**, **Item sync**), or in `app-config.json`:

```json
{ "addOns": ["messaging", "itemsync"] }
```

!!! note "`addOns` adds to the defaults"
    A name in `app-config.json`'s `addOns` turns that add-on on as well as those on by default (Policies, Labels,
    Model Options, Extended Forms, AI Agents); `-name` turns a default one off (`["messaging", "itemsync", "-labels"]`). The
    add-on's switch on the [Settings page](../integration-settings.md#add-ons-on-and-off) writes it for you. Before
    3.9.3 the list was the whole set: one it left out was off.

Any store will do.

A snapshot older than one already sent for the same item (a retry that comes late) is **not sent**: it is marked `superseded`, so OWF
never writes an older state over a newer one. Each snapshot still carries the instance's `version` for the receiver to check.

What the application writes, in what shape, where, and who may read it, are the application's: OWF holds no copy and writes no schema.
Nothing writes workflow state in the copy; a claim, an assignment or a completion goes to the API and comes back as the next change.
Deleting a case or an item is not sent yet.

In `app-contract.json`:

```json
"itemSync": {
  "to": { "webhook": "REPLICA_URL" },
  "items": ["userTask"],
  "data": ["requester", "days"]
}
```

`data`: the case's fields that go with an item, never the whole of it.

## Which items: the filter

`items` is a list of rules; an item is sent when **any one** rule matches it. With no `items`, every user task is sent.

A rule is a **type** (`"userTask"`, `"serviceTask"`, `"bpmn:ScriptTask"`), or an object whose fields **all** must match:

| Field | Matches | Example |
|---|---|---|
| `type` | the BPMN type | `"userTask"`, `"*Event"` (every event), `"boundaryEvent"` |
| `process` | the model's name | `"Leave Application"` |
| `element` | the element's id in the model | `"Approve"`, `"Approve*"` |
| `on` | the changes it is sent on: `enter`, `start`, `wait`, `assign`, `end`, `terminated` (default all) | `["end"]` |

`type`, `process` and `element` take `*` as a wildcard. For example:

```json
"items": [
  "userTask",
  { "process": "Leave Application", "element": "RecordLeave" },
  { "type": "*Event", "on": ["end"] }
]
```

sends every user task on each change, one service task of one model, and every event once it has happened.

The snapshot (the body of each delivery, with `key`):

```json
{ "kind": "item", "changes": ["start", "wait"], "itemId": "...", "instanceId": "...", "instanceVersion": 7, "processName": "Leave",
  "elementId": "Approve", "name": "Approve", "type": "bpmn:UserTask", "status": "wait", "seq": 3,
  "assignee": null, "candidateUsers": [], "candidateGroups": ["People Manager"],
  "dueDate": null, "followUpDate": null, "priority": null, "startedAt": "...", "endedAt": null,
  "data": { "requester": "david.kim@example.test", "days": 3 } }
```

**Delivery is at least once and may arrive out of order**: apply a snapshot only if its `instanceVersion` is **at or above** the row's
(`UPDATE ... WHERE version <= @v`), and write by `itemId` so a repeat changes nothing. The instance's `version` rises with each save.
`changes` says what happened to the item in that save (an item that started and now waits: `["start", "wait"]`).

The copy is **eventually consistent**: after an action through the API, show the API's answer for the case just acted on, and use
the copy for lists. It sits outside OWF's access rules: the application's own queries decide who sees which task.

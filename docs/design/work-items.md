# Work items: subtasks, notes, people and documents on a task

**Status:** discussion, 2026-12-02. Not decided, not built.

A user working a task breaks it into **subtasks**, and attaches **notes**, **people** and **documents** to it. The model
is not changed and the flow is not affected: a subtask is not a BPMN element, has no token, and is not in the diagram.

## 1. What exists today

- API v3 can read, claim and complete a task (`GET /tasks`, `GET /tasks/:id`, `POST /tasks/:id/claim`,
  `POST /tasks/:id/complete`, `POST /tasks/:id/choices/:field`: `routes/api/v3.ts`). It cannot change a task without
  completing it.
- The engine can: `engine.assign(itemQuery, data, assignment, userName)` updates a waiting item's data, its assignment
  or both, without moving the case (`Engine.ts`, `api.engine.assign`). Only the frozen `/api` and `/api2` expose it
  (`PUT /engine/assign`). A `PATCH /tasks/:id` in API v3 would be small.

## 2. Out of scope: subtasks as engine items

A subtask with its own token, assignee, policies, timers and place in every list would be a task the model never drew:
verification, the case view, tests, policies and item sync would all have to handle it. When a subtask needs that
(a form, an SLA, its own assignment policy), it is modelled: an ad-hoc subprocess or a called process.

## 3. Option 1: in the instance, as data

Subtasks, notes, people and document references are kept in the instance, beside the items (`item.subtasks` or
`instance.extras`), **not** in `instance.data`, so model expressions do not come to depend on them.

For:

- **One unit.** Saved, exported, imported, archived and deleted with the case; one source of truth.
- **Access as it is.** Whoever may see the case may see its subtasks.
- **The channels that exist.** OWF's task UI, API v3, the case timeline, the outbox (a subtask reminder is a
  notification) and item sync all carry them.
- **Optional gate.** `complete` can refuse while subtasks are open, without changing the model.

Watch:

- **The lock.** Every edit is an instance save and takes the instance lock, against the engine running the case. Fine
  at human speed; a busy team editing one case would contend.
- **Size.** Notes and documents grow the instance (MongoDB's 16 MB limit; every engine load reads all of it). Documents
  are references (URL, id, name, who, when), never the file; the application keeps the file.
- **"My subtasks" across cases** is a query over nested arrays: the same path task lists already take over items.

## 4. Option 2: outside the engine, in the synchronized database

Item sync already copies tasks to the application's database; that database keeps subtasks as a hierarchy under the
task's row, and manages them.

For:

- **A real hierarchy.** Subtasks of subtasks, their own indexes, no instance lock, no size limit.
- **Where the application is.** The application owns the UI ([integration boundaries](communication-interaction.md));
  its own screens and permissions work on its own tables.

Costs:

- **Item sync is one way** (OWF to the application). Option 2 makes that database authoritative for something; OWF's
  UI, API v3 and the timeline do not see subtasks unless they read them back.
- **A gate crosses the boundary.** For `complete` to wait for subtasks, the engine asks the application
  (an `appDelegate` call).
- **Re-syncs must not overwrite them.** A re-sync or a superseded item rewrites the task's row; subtasks live in their
  own table, keyed by the item's id.
- **Only where item sync is on.** It is an add-on: a server without it has no subtasks. Export, import and archive do
  not carry them.
- **Two sources of truth for one task**, and a reconciliation story for retries, restores and restarts.

## 5. Leaning: option 1, carried out by item sync

The instance is the one source of truth, written through API v3; item sync sends subtasks out as child rows. The
application reads a hierarchy without owning it, and option 1's guarantees stay.

Option 2 alone fits only if subtasks are the application's own: worked only in its UI, never shown by OWF, never
gating the flow, kept after the case is gone. Then they are not workflow data, and the engine should not hold them.

**The question that decides it:** does finishing a task ever depend on its subtasks? If it does, option 1; if never,
option 2 is clean.

## 6. Open questions

1. **Assigned outside the task.** May a subtask go to someone who is not among the task's assignees? If yes, they need
   it in their inbox (a "my subtasks" list, or merged into `GET /tasks`) and access to the case (case access counts
   them). This is the part that needs the most care.
2. **Due dates and reminders.** Subtasks have no policies; a due date and a reminder of their own, delivered as an
   outbox notification, may be enough.
3. **History.** Subtask changes and notes on the case timeline: a feed from the subtasks, not engine events.
4. **People on a task.** Watchers or collaborators: what may they do (see, comment, complete subtasks)?

## 7. The API, either way

```
GET    /tasks/:id/subtasks          POST /tasks/:id/subtasks        PATCH /subtasks/:sid
GET    /tasks/:id/notes             POST /tasks/:id/notes
POST   /tasks/:id/people            POST /tasks/:id/documents
PATCH  /tasks/:id                   (data and assignment, through engine.assign)
```

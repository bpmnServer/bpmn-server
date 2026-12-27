# Action links (add-on)

*Called interaction endpoints in the design and the API (`/api/v3/endpoints`).*

An **interaction endpoint** is a secret address, `/e/<token>`, that does **one engine operation** for someone with no sign-in: start a
process, complete a user task, deliver a message or a signal, trigger an event. It is for a link in a notification, and for a webhook.
**Off** until it is turned on: its switch on **Dashboard ▸ Settings ▸ Action links**, or its name in `app-config.json`'s list,
beside the add-ons on by default:

```json
{ "addOns": ["endpoints"] }
```

!!! note "`addOns` adds to the defaults"
    A name in `app-config.json`'s `addOns` turns that add-on on as well as those on by default (Policies, Labels,
    Model Options, Extended Forms, AI Agents); `-name` turns a default one off (`["endpoints", "-labels"]`). The
    add-on's switch on the [Settings page](../integration-settings.md#add-ons-on-and-off) writes it for you. Before
    3.9.3 the list was the whole set: one it left out was off.

With it off, `/api/v3/endpoints` answers `404 ADDON_OFF`.

## Making one

With the service key (`x-api-key`), `POST /api/v3/endpoints`:

```json
{ "operation": { "type": "complete", "task": "<the task's id>" },
  "actsAs": { "userName": "sarah.chen@example.test", "groups": ["People Manager"] },
  "expiresIn": 10080 }
```

| `operation` | |
|---|---|
| `{ "type": "start", "process", "startNodeId"? }` | Starts a process, as `actsAs` |
| `{ "type": "complete", "task" }` | Completes a user task (its item id), as `actsAs` |
| `{ "type": "message", "messageId", "matchingKey"? }` | Delivers a message, as the system |
| `{ "type": "signal", "signalId", "matchingKey"? }` | Throws a signal |
| `{ "type": "event", "instance", "element" }` | Triggers an event of an instance |

| Other fields | |
|---|---|
| `actsAs` | `{ userName, groups }`: the person a `start` or a `complete` is done as (required for those two) |
| `expiresIn` | minutes, more than 0 and at most 366 days (527040) |
| `presentation` | `form` (the default for a start or a task: GET draws its form) or `none` |
| `deferred` | `true`: a use is kept in the [inbox](messaging.md) first (below) |

The answer (`201`) has the `id`, the `url` (the token is in it, once: it is not kept), `expiresAt` when it ends, the
`operation` and `actsAs`. `actsAs` is refused for ADMIN, SYSTEM and DESIGNER. A request that is refused says why in its
message, with `400` and a code: `BAD_OPERATION`, `BAD_USER`, `BAD_GROUPS`, `BAD_EXPIRY`, or `403 GROUP_REFUSED` (before
3.9.3 every refusal answered `500 TASK_FAILED`). A link to a person **ends** (14 days, `ENDPOINT_LINK_DAYS`, unless `expiresIn` says otherwise); one to
a system lasts until revoked. `GET /api/v3/endpoints?task=&instance=&process=&messageId=` lists them (no token), and
`DELETE /api/v3/endpoints/<id>` revokes one.

## Using one

* **GET changes nothing.** For a task or a start it draws the form, from what the engine says now; for the rest it says what the address
  does. A mail scanner that opens the link changes nothing.
* **POST does it**: the form's fields (or JSON `{ "data": {...} }`). The engine says whether it is still valid: a task already completed
  is refused (`409`), a start starts another case each time, a message goes to correlation (`409 NO_RECEIVER` if none waits for it).
* An unknown, expired or revoked token is **404**, the same for each. The answers say not to be cached or sent on as a referrer, no cookie
  is set, and the log has the endpoint's id and the request's correlation id, never the token.
* `deferred: true` keeps a message in the [inbox](messaging.md) first and answers `202`; with no inbox it is done at once. An
  `Idempotency-Key` header is the inbox's duplicate check.
* A request is limited to `ENDPOINT_BODY_KB` (256) and to about a minute's worth per address; the form's lookups are not offered.

Not built: showing a custom (application) form, and a use limit: `uses` is counted and shown, never a limit.

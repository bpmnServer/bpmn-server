
# The client API

An application calls a running server over **API v3** (`/api/v3`), from any language. bpmn-client is a small Node.js
package for it: its `BPMNClient3` issues and renews each user's token with the service key
([how](bpmn-client.md#using-it-api-v3-bpmn-web-37-and-later)). Calls in other languages:
[Calling it from C#, Python and curl](integration-examples.md).

[An example: Buy Used Car from another application](examples/buy-used-car.md#from-another-application-over-the-api)

To try the API by hand, import its OpenAPI document, `https://your-site/api/v3/openapi.json`, into Postman (or any
OpenAPI tool): every operation, its parameters and how to sign in, always up to date.

## API v3

`/api/v3` is the API the next versions build on ([its design](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/api-v3.md)).
Every call acts as one user, and says who in one of two ways:

- **A user's token**, `Authorization: Bearer <token>`: the user it was issued for, with their groups and the models'
  security rules.
- **The service key**, `x-api-key: <API_KEY>`: the service account (`API_SERVICE_USER_NAME`), for the application's own
  work, and for issuing tokens.

A header naming a user is never trusted. How an application uses it:

1. A user signs in to the application, the application's way: OmniWorkflow never sees their password.
2. The application's back end asks for a token for them, with the service key.
3. The application (its back end, or its pages) calls the API with that token, as that user.
4. When the user signs out, or is disabled, the back end revokes their tokens.

A token is random; the server keeps only its SHA-256 (in `wf_tokens`), so a token can not be read back, and it holds
across a restart and for every server on the same database. It lasts `minutes` (15 by default, at most 1440).

Every call, its parameters, its body, its answers and the shapes they have: the [API v3 reference](api-v3.md), made
from the API's OpenAPI document (`GET /api/v3/openapi.json`, no key needed). The calls, by area:

| Area | Calls | Who |
|---|---|---|
| Who am I | `GET /me` | anyone |
| Processes | the ones this user may start, a process's guide, starting one, a start form's choices | the user |
| Tasks | their tasks (list, one with its form, a field's choices), claim, assign, release, complete | the user |
| Instances | the ones they may see, one, its rationale (why it went its way), its diagram, its notifications, who may do what (`/access`), an event, restart, stuck joins, a case's data (`POST /instances/{id}/data`), delete | the user; some for administrators or the service key |
| Models and their tests | list, read, save, delete, rename, verify, an element, the `.feature` file, run the tests | design: a designer's token or the service key |
| Policies and their tests | list, read, save, check, test, delete (`client.policies`) | read and checked by anyone; saved, tested and deleted by design |
| Rules | evaluate a decision table | anyone |
| Messages and signals | throw one | the system (the service account in `SYSTEM`) |
| Conditions | `POST /conditions/evaluate`: start each model whose conditional start event holds | administrators and the service key |
| Users, settings | users and their groups and passwords; the settings, their schema and checks | administrators and the service key |
| Tokens and handoffs | a token for a user, revoking them; a [handoff](handoffs.md) to one of OWF's pages | the service key |
| The application | `GET /application`: the application's [contract](app-contract.md) | anyone |
| Workload, analytics | `GET /workload` (a person's or a team's open work), `GET /performance/*` | see the reference |
| Action links | `/endpoints`: make, list, revoke ([Action links](add-ons/endpoints.md), an add-on) | the service key |

Changing models and running tests is design: a designer's token, or the service key (`403 DESIGN_REFUSED`; `404
DESIGN_OFF` with `DISABLE_DESIGN`).

## API v3 error codes

A refusal is `{ "error": { "code", "message" } }` with a real HTTP status (some add `details`: a form's broken rules, a
model's check). Act on the code, not the message. These are the codes the API's routes answer
(`packages/bpmn-web/src/routes/api/`):

| Status | Code | Means |
|---|---|---|
| 400 | `BAD_USER`, `BAD_GROUPS`, `BAD_MINUTES` | a token's or a handoff's `userName`, `groups` or `minutes` is wrong |
| 400 | `BAD_PAGE`, `BAD_RETURN`, `BAD_STYLESHEET` | a handoff's `page`, `returnTo` or `stylesheet` is wrong |
| 400 | `BAD_DATA`, `BAD_ITEM`, `BAD_MODELS`, `BAD_ASSIGNMENT` | the body's `data`, `itemId`, `models` or assignment is not what the call takes |
| 400 | `FORM_INVALID` | the task's form rules refuse the data: `details` says what each field breaks |
| 400 | `BAD_LIMIT`, `BAD_CURSOR` | a page's `limit` is out of range, or `cursor` is not a page's `next` |
| 400 | `BAD_SORT`, `SORT_REFUSED`, `BAD_FILTER`, `FILTER_REFUSED` | a list's sort or filter is not one it takes; `_REFUSED`: with security policies, only the values the labels name |
| 400 | `BAD_NAME`, `BAD_SOURCE`, `BAD_TEXT`, `BAD_MODEL`, `BAD_FEATURE`, `BAD_KIND`, `BAD_DMN`, `BAD_TESTS` | a model's, a policy's or a test's name or text is wrong |
| 400 | `BAD_PASSWORD`, `BAD_WORKLOAD` | a password under 8 characters; a workload call that names neither or both of `user` and `group` |
| 401 | `UNAUTHORIZED` | no credential, or a wrong service key |
| 401 | `TOKEN_INVALID` | the token is unknown, expired or revoked: ask for a new one |
| 403 | `SERVICE_KEY_REQUIRED` | only the service key does this (tokens, handoffs, action links) |
| 403 | `GROUP_REFUSED` | a token or a handoff can not have `SYSTEM`, `ADMIN` or `DESIGNER` |
| 403 | `CROSS_SITE` | a call with a session cookie that changes something, from another site |
| 403 | `POLICY_DENIED` | a security policy refused it; the message names the rule |
| 403 | `TASK_ASSIGNED` | completing a task assigned to someone else |
| 403 | `ADMIN_REQUIRED`, `SYSTEM_REQUIRED`, `DESIGN_REFUSED` | the call needs an administrator (for most, the service key too), the system (the service account in `SYSTEM`), or a designer (or the service key) |
| 403 | `PERFORMANCE_REFUSED`, `NOT_YOURS` | analytics, or someone else's workload, is not this user's to see |
| 403 | `AI_OFF`, `LEVEL_REFUSED` | an AI agent's link: the AI Agents add-on is off, or the link's level does not reach this |
| 404 | `TASK_NOT_FOUND`, `INSTANCE_NOT_FOUND`, `MODEL_NOT_FOUND`, `ELEMENT_NOT_FOUND`, `PROCESS_NOT_FOUND`, `USER_NOT_FOUND`, `RULE_NOT_FOUND`, `POLICY_NOT_FOUND` | no such thing, or not one this user may see: the same answer either way |
| 404 | `NOT_STARTABLE` | no such process that this user may start (at that start event) |
| 404 | `NO_FEATURE`, `NO_TESTS`, `SCENARIO_NOT_FOUND`, `NO_CHOICES`, `NO_CHECK`, `NO_CONTRACT` | no tests, no such scenario, no list or lookup on that field, no such settings check, no `app-contract.json` |
| 404 | `DESIGN_OFF`, `POLICIES_OFF`, `ADDON_OFF`, `PERFORMANCE_BY_PERSON_OFF` | turned off: `DISABLE_DESIGN`, the Policies add-on, the Action links add-on, `PERFORMANCE_BY_PERSON` |
| 404 | `NO_ROUTE` | no such route in API v3 |
| 409 | `ITEM_NOT_WAITING` | the task has ended (another call got there first) |
| 409 | `TASK_ASSIGNED` | claiming a task assigned to someone else, or being claimed |
| 409 | `TOKENS_ELSEWHERE`, `USERS_ELSEWHERE` | the application signs people in (a user manager): it issues the credentials and manages the users |
| 409 | `MODEL_EXISTS`, `USER_EXISTS`, `EMAIL_EXISTS` | there is one by that name already |
| 409 | `FEATURE_CHANGED`, `POLICY_CHANGED` | the file changed since it was read: read it again |
| 409 | `POLICY_IN_USE`, `SELF` | a policy a model still uses (`force=true` deletes it anyway); an administrator deleting themselves |
| 422 | `MODEL_INVALID` | the model has errors and is not saved (`details`: its check) |
| 422 | `ENGINE_ERROR`, `RULE_FAILED`, `TEST_FAILED_TO_RUN` | the engine, a decision or a test run failed with that message |
| 429 | `RATE_LIMITED` | more than `API_RATE_LIMIT` calls a minute from one address: wait (`Retry-After`) |
| 500 | `NOT_CONFIGURED` | the server has no `API_KEY` |
| 500 | `TASK_FAILED` | anything else that failed; the message says what |
| 502 | `CHOICES_FAILED` | a field's list or lookup source failed |
| 503 | `INSTANCE_BUSY` | the case is locked by another call: try again |

Only `INSTANCE_BUSY`, `RATE_LIMITED` and `TOKEN_INVALID` (with a new token) are worth trying again as they are.
API v3 has no idempotency key: a `start` sent twice starts two cases, and a `complete` sent twice answers the second time
with `409 ITEM_NOT_WAITING`. A request to make an [action link](add-ons/endpoints.md) that is refused answers `400`
(`BAD_OPERATION`, `BAD_USER`, `BAD_GROUPS`, `BAD_EXPIRY`) or `403 GROUP_REFUSED`.

## The old clients (`/api`, `/api2`): deprecated

> **`/api` and `/api2` are deprecated** since 3.7: they keep working, with fixes only, until they go (v1 at 4.0). Their
> answers say so (`Deprecation`, and a `Link` to the API's document); their documents are `/api/openapi.json` and
> `/api2/openapi.json`. New work goes to [API v3](#api-v3), above.

`BPMNClient` (`new BPMNClient(host, port, apiKey, { adminApiKey })`) is the client of `/api`, and `BPMNClient2` of
`/api2`. `BPMNClient`'s three parts:

### The engine: starting and running processes

| Method | Parameters | Answers |
| --- | --- | --- |
| **start** | name, data, startNodeId?, userId?, options? | [Instance](api/interfaces/IInstanceData.md) |
| **invoke** | [itemQuery](data.md#finding-items), data, userId?, options? | [Instance](api/interfaces/IInstanceData.md) |
| **assign** | [itemQuery](data.md#finding-items), data, userId?, assignment | [Instance](api/interfaces/IInstanceData.md) |
| **restart** | [itemQuery](data.md#finding-items), data, userId?, options? | [Instance](api/interfaces/IInstanceData.md) |
| **startEvent** | instanceId, startNodeId, data?, userId?, options? | [Instance](api/interfaces/IInstanceData.md) |
| **throwMessage** | messageId, data?, matchingKey? | the server's answer |
| **throwSignal** | signalId, data?, matchingKey? | the server's answer |
| **get** | [instanceQuery](data.md#finding-instances) | [Instance](api/interfaces/IInstanceData.md) |
| **status** | | the running instances, or the recently completed |

`userId` is ignored by `/api` (the call acts as the service account) unless `API_IMPERSONATION=true`.

### Definitions: the models

| Method | Parameters | Answers |
| --- | --- | --- |
| **list** | | `string[]` |
| **load** | name | the model's XML |
| **import** | name, pathToBPMN, pathToSVG? | |
| **delete** | name | |
| **rename** | name, newName | |

### The data store: cases and tasks

| Method | Parameters | Answers |
| --- | --- | --- |
| **findInstances** | [instanceQuery](data.md#finding-instances), projection? | [Instance[]](api/interfaces/IInstanceData.md) |
| **findItems** | [itemQuery](data.md#finding-items) | [Item[]](api/interfaces/IItemData.md) |
| **deleteInstances** | [instanceQuery](data.md#finding-instances) | the server's answer (`/admin/api`, the `adminApiKey`) |

### The task API: an application acting for its users

!!! note "Frozen since 3.7"
    New applications use [API v3](#api-v3) above, where a token for each user does the same thing and more. This API
    still works, and still receives fixes.

`/api2/tasks` is for an application with its own inbox and forms, which authenticates its own users. It is off unless
`API_ACTING_USER_KEY` is set, and that key opens these routes and no other; `API_KEY` does not open them.

| Header | Meaning |
| --- | --- |
| `x-api-key` | `API_ACTING_USER_KEY` |
| `x-acting-user` | The user the application has authenticated. Required. |
| `x-acting-groups` | That user's groups, comma separated. `SYSTEM`, `ADMIN` and `DESIGNER` are refused. |

The tenant is the service account's (`API_SERVICE_TENANT_ID`), never taken from a header.

| Route | Does | Answers |
| --- | --- | --- |
| `GET /api2/tasks?limit=&after=` | The waiting user tasks this user can work on, oldest first; `after` is a list's `next`. `limit`: 1 to 200, default 50. | 200 `{ tasks, next }`, 400 |
| `POST /api2/tasks/start/:name` | Body `{ data, startNodeId }` (both optional). Starts the process as this user, at a start event they may use (its lane, candidate users and groups decide; the first one, unless `startNodeId` names it). | 200 `{ instance, task }` (`task`: this user's first waiting task in it, or `null`), 400, 404 `NOT_STARTABLE` |
| `GET /api2/tasks/:id` | One task, with its instance's data and its form: `form: { fields, formKey }`, each field `{ id, label, type, defaultValue, values, validation }` as the model has it; `formKey` when the model names the application's own form. | 200, 404 |
| `POST /api2/tasks/:id/claim` | Assigns the task to this user. | 200 `{ task }`, 404, 409, 503 |
| `POST /api2/tasks/:id/complete` | Body `{ data }`. Completes the task, recording this user. | 200 `{ task, instance }`, 400, 403, 404, 409, 503 |

- A user **has a part** in a task when they are its assignee, a candidate user, in a candidate group, or the task has no assignment.
- With no part, or no such task, or something that is not a user task: 404, the same each way, so an id cannot be probed.
- A task assigned to someone else: 403 to complete, 409 to claim. A task that has ended: 409, with the code `ITEM_NOT_WAITING`.
- Errors are `{ errors, code }`, with a real status. An instance still busy after the lock's retries is a 503 (`INSTANCE_BUSY`): try again.

Anyone holding the key can act as any user, so it belongs on the application's server, never in a browser. The Test tab's tasks are listed with the others (development and test servers only).

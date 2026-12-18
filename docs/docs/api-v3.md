# API v3 reference

<!-- Made from packages/bpmn-web/src/routes/api/openapi-v3.ts by `npm run api-docs`: change the document, not this page. -->

Every call acts as one user: a user's token (`Authorization: Bearer`), or the service key (`x-api-key`) for the service account. How to use it: [the client API](client-api.md#api-v3).

The address is `https://<site>/api/v3`. The server serves this document at `/api/v3/openapi.json`, with no credential: a client, or an agent, can read it there.

**Credentials**

- `token`: A user's token, from POST /tokens (`Authorization: Bearer <token>`).
- `serviceKey`: The service key (API_KEY): the service account (header `x-api-key`).

Errors are `{ "error": { "code", "message", "correlationId" } }`, with the status the error's kind gives. Lists are `{ "items", "next" }`: ask for the next page with `?cursor=<next>`; `next` is absent on the last page.

**Tracing a request.** Every answer has an `X-Correlation-Id` header: the request's `traceparent` (W3C trace context: .NET and OpenTelemetry send it on their own) or its `X-Correlation-Id`, if it had one, else one made here. An error body has the same id as `correlationId`, `API_TRACE` writes it on each line, and what this server calls for the request (an application's API, by a connector) carries it on as `traceparent` and `X-Correlation-Id`, so one request is found in the application's logs, here, and back. An id the caller names is letters, digits and `._:=+/-`, at most 64 characters; anything else is replaced. It identifies a request: it decides nothing and is not a duplicate key.

## Operations

| Operation | Does |
|---|---|
| [GET /me](#get-me) | Who this call acts as, and what they may do |
| [GET /processes/startable](#get-processesstartable) | The start events this user may use, with their forms |
| [GET /processes/{name}/guide](#get-processesnameguide) | A process explained, for whoever may start it or works in it: its steps (who does each, what its form asks, where it goes next), its policies, and its scenarios in plain words, each with its test case |
| [POST /processes/{name}/start](#post-processesnamestart) | Start a process as this user |
| [POST /processes/{name}/choices/{field}](#post-processesnamechoicesfield) | A field of a start form with a list or a lookup (&lt;owf:list>, &lt;owf:lookup>): its choices, from the source the model names |
| [GET /tasks](#get-tasks) | The waiting tasks this user has a part in, oldest first; with status=completed, the ones they completed, newest first |
| [GET /tasks/{id}](#get-tasksid) | One task, with its instance's data and its form |
| [POST /tasks/{id}/choices/{field}](#post-tasksidchoicesfield) | A field of a task form with a list or a lookup (&lt;owf:list>, &lt;owf:lookup>): its choices, from the source the model names |
| [POST /tasks/{id}/claim](#post-tasksidclaim) | The task becomes this user's |
| [POST /tasks/{id}/assign](#post-tasksidassign) | Who has the task, or is offered it: a person (assignee); groups or people offered it with no one holding it (assignee null, candidateGroups, candidateUsers). The security policy of its case decides |
| [POST /tasks/{id}/release](#post-tasksidrelease) | No one has the task: back to those it is offered to |
| [POST /tasks/{id}/complete](#post-tasksidcomplete) | Complete the task, recording this user |
| [GET /instances](#get-instances) | The instances this user may see, newest first |
| [GET /instances/stuck-joins](#get-instancesstuck-joins) | The running instances held at a join nothing can reach any more (administrators) |
| [GET /instances/{id}](#get-instancesid) | One instance: its data and items |
| [DELETE /instances/{id}](#delete-instancesid) | Delete it (administrators) |
| [GET /instances/{id}/access](#get-instancesidaccess) | Who was given its tasks, and who may do what with it (administrators) |
| [GET /instances/{id}/notifications](#get-instancesidnotifications) | What its notification policies notified: whom, with what message, delivered or kept |
| [GET /instances/{id}/rationale](#get-instancesidrationale) | Why it went the way it did, step by step |
| [GET /instances/{id}/diagram](#get-instancesiddiagram) | The model's picture of this case, to mark what ran on it |
| [POST /instances/{id}/events/{elementId}](#post-instancesideventselementid) | A start event of the running instance |
| [POST /instances/{id}/restart](#post-instancesidrestart) | Run an item again, and the instance on from it |
| [POST /instances/{id}/data](#post-instancesiddata) | Change the case's data without completing a task (the service key, administrators) |
| [GET /models](#get-models) | The models, with where a person opens each |
| [GET /models/{name}](#get-modelsname) | A model: its BPMN XML, its .feature, where a person opens it |
| [PUT /models/{name}](#put-modelsname) | Create or change a model: checked first (with errors, refused unless force=true); laid out when it has no diagram (design) |
| [DELETE /models/{name}](#delete-modelsname) | Delete a model (design) |
| [POST /models/{name}/rename](#post-modelsnamerename) | Rename a model (design) |
| [POST /models/{name}/verify](#post-modelsnameverify) | Check a model without saving it, the source given, else the saved model: as the editor's Problems, bpmn-server's checks and the editor's modeling rules (bpmnlint/&lt;rule>) |
| [GET /models/{name}/elements/{elementId}](#get-modelsnameelementselementid) | One element: its type, name, documentation, lane, assignment and form |
| [GET /models/{name}/feature](#get-modelsnamefeature) | The tests of the model: its .feature |
| [PUT /models/{name}/feature](#put-modelsnamefeature) | Write the tests of the model: a .feature that reads as tests; with base, only over the text it came from (design) |
| [POST /models/{name}/test](#post-modelsnametest) | Run the tests of the model (its .feature, or the one given), in the engine; with model, on that XML instead of the saved model, nothing saved (design) |
| [GET /policies](#get-policies) | The policies: the .rules ones (since 3.8) and the decision tables (assignment, security, notification), each with the models using it; ?kind= one kind |
| [GET /policies/{name}](#get-policiesname) | A policy: its text (.rules) or xml (a decision table), its tests (feature, or tests), the models using it, its problems |
| [PUT /policies/{name}](#put-policiesname) | Create or change a policy and, when given, its tests: { text, feature? } for .rules, { xml, tests? } for a decision table; with base (the source as read), only over that (design) |
| [DELETE /policies/{name}](#delete-policiesname) | Delete a policy and its tests; one a model uses is refused (409, POLICY_IN_USE) unless force=true (design) |
| [POST /policies/{name}/check](#post-policiesnamecheck) | Check a policy without saving it: the text or xml given, else the saved one |
| [POST /policies/{name}/test](#post-policiesnametest) | Run a policy's tests, saved or given: a .rules' scenarios ({ text?, feature?, scenario? }), a decision table's tests ({ tests? }) (design) |
| [POST /rules/{name}](#post-rulesname) | Evaluate a decision table of the models folder with the data given, as a business rule task does; nothing changes |
| [POST /messages/{id}](#post-messagesid) | A message, to what waits for it or starts on it (the system) |
| [POST /signals/{id}](#post-signalsid) | A signal, to everything that waits for it (the system) |
| [GET /users](#get-users) | The users (an administrator; never an AI link) |
| [POST /users](#post-users) | Add a user (an administrator) |
| [DELETE /users/{userName}](#delete-usersusername) | Delete a user, and end their tokens (an administrator; not themselves) |
| [PUT /users/{userName}/groups](#put-usersusernamegroups) | Set a user’s groups, and end their tokens (an administrator) |
| [POST /users/{userName}/password](#post-usersusernamepassword) | Set a user’s password (an administrator) |
| [GET /settings](#get-settings) | Every setting by group: its value (secrets as ***), where it comes from (an administrator; an AI link at the administer level) |
| [GET /settings/schema](#get-settingsschema) | The settings’ schema: each setting’s type, default, description, group, and whether it is a secret |
| [POST /settings/checks/{name}](#post-settingschecksname) | Run a check: database, engine, url (SITE_URL) or email |
| [POST /handoffs](#post-handoffs) | A one-visit link that opens one page of this server for one of the application's users (the service key) |
| [POST /tokens](#post-tokens) | A token for one of the application's users (the service key) |
| [DELETE /tokens](#delete-tokens) | Revoke every token of a user (the service key) |
| [GET /application](#get-application) | The application's contract (app-contract.json): the functions (appServices) an expression may call, with their types; its roles, APIs and pages; and its problems |
| [GET /workload](#get-workload) | A person's or a team's open work: open tasks claimed and offered, by due band (overdue, this week, later, no date), the oldest waiting, started and completed a week at a time (8 weeks); a team's by member. No effort. Who may ask: the application (its user manager's, else its delegate's mayViewWorkload), else themselves, a group they are in, administrators |
| [GET /performance/processes](#get-performanceprocesses) | How long each model's cases take: started, finished, stopped, running, the duration (median, 90th percentile, milliseconds), finished per period. For the service key, administrators, designers, the groups PERFORMANCE_GROUPS names |
| [GET /performance/steps](#get-performancesteps) | How long each step takes: done; a user task's waiting and working; total; open now and the oldest; on time; escalated (milliseconds) |
| [GET /performance/people](#get-performancepeople) | Each person's (tasks theirs at the end, their working time, theirs open) and each group's (tasks offered to it, how long they waited, offered now). Only with PERFORMANCE_BY_PERSON on |
| [POST /conditions/evaluate](#post-conditionsevaluate) | Start each process whose own conditional start event holds for the data given (the service key, administrators) |
| [GET /endpoints](#get-endpoints) | The endpoints that exist, with no token (the service key; the endpoints add-on) |
| [POST /endpoints](#post-endpoints) | An interaction endpoint: a secret address that does one operation, with no sign-in (the service key; the endpoints add-on) |
| [DELETE /endpoints/{id}](#delete-endpointsid) | Revoke an endpoint: its address answers not found from then on (the service key) |

## Who am I

### GET /me

Who this call acts as, and what they may do.

| Answer | Means | Body |
|---|---|---|
| 200 | The user | [Me](#me) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |

## Processes

### GET /processes/startable

The start events this user may use, with their forms.

| Answer | Means | Body |
|---|---|---|
| 200 | A list | { items, next } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |

### GET /processes/{name}/guide

A process explained, for whoever may start it or works in it: its steps (who does each, what its form asks, where it goes next), its policies, and its scenarios in plain words, each with its test case.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |

| Answer | Means | Body |
|---|---|---|
| 200 | The guide | { name, description, steps, policies, examples } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### POST /processes/{name}/start

Start a process as this user.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `data` | object |  |  |
| `startNodeId` | string |  |  |

| Answer | Means | Body |
|---|---|---|
| 201 | The instance, and this user's first task in it | { instance: [Instance](#instance), task: [Task](#task) or null, confirmation } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### POST /processes/{name}/choices/{field}

A field of a start form with a list or a lookup (<owf:list>, <owf:lookup>): its choices, from the source the model names.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |
| `field` | path | string | yes | The form field |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `text` | string |  | What the person typed: a lookup is searched by it; a list ignores it |
| `data` | object |  | The form values as they are: a filter reads them, then the case data |
| `startNodeId` | string |  | The start event; its first when not given |

| Answer | Means | Body |
|---|---|---|
| 200 | The choices: each key (saved as the value of the field; its label as &lt;id>Display) and what is shown | { items, next } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 502 | A connector the call needs failed | [Error](#error) |

## Tasks

### GET /tasks

The waiting tasks this user has a part in, oldest first; with status=completed, the ones they completed, newest first.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `limit` | query | integer |  | default 50, at least 1, at most 200 |
| `cursor` | query | string |  | A page's `next` |
| `status` | query | `"waiting"` or `"completed"` |  | completed: the latest this user completed (limit, default 10) |
| `model` | query | string |  | Only this model's tasks; its named values for field and search |
| `field` | query | string |  | A value the models' case labels show: by its name (`Client: ${data.clientId}` is Client; `${data.caseId}` alone is caseId); or a field of the cases' data (`data.amount`; with security policies, only one a label reads, else 400 FILTER_REFUSED); none: any of the labels' values |
| `op` | query | `"contains"` or `"is"` or `"gt"` or `"lt"` |  | contains: any case; is: exactly (a number also matches as a number); gt, lt: more, less than (a number as a number, else as text); default "contains" |
| `value` | query | string |  |  |
| `search` | query | string |  | Contained in any named value |
| `columns` | query | string |  | Comma-separated, at most 12: a value the labels name (`Client`) or a data path (`data.amount`). Each item answers `columns`, its values as text, from what this user may read of its case |
| `sort` | query | string |  | started, due, model, name, priority, or one of the columns (default started, oldest first); 400 BAD_SORT for another. With security policies, a data column no label reads is 400 SORT_REFUSED. A sorted list's cursor is its position |
| `order` | query | `"asc"` or `"desc"` |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | A page | { items, next } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |

### GET /tasks/{id}

One task, with its instance's data and its form.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The task |

| Answer | Means | Body |
|---|---|---|
| 200 | The task | [TaskWithForm](#taskwithform) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### POST /tasks/{id}/choices/{field}

A field of a task form with a list or a lookup (<owf:list>, <owf:lookup>): its choices, from the source the model names.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The task |
| `field` | path | string | yes | The form field |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `text` | string |  | What the person typed: a lookup is searched by it; a list ignores it |
| `data` | object |  | The form values as they are: a filter reads them, then the case data |

| Answer | Means | Body |
|---|---|---|
| 200 | The choices: each key (saved as the value of the field; its label as &lt;id>Display) and what is shown | { items, next } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 502 | A connector the call needs failed | [Error](#error) |

### POST /tasks/{id}/claim

The task becomes this user's.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The task |

| Answer | Means | Body |
|---|---|---|
| 200 | The task | { task: [Task](#task) } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 409 | It is not waiting, or it is someone else's | [Error](#error) |

### POST /tasks/{id}/assign

Who has the task, or is offered it: a person (assignee); groups or people offered it with no one holding it (assignee null, candidateGroups, candidateUsers). The security policy of its case decides.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The task |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `assignee` | string or null |  | The user who has it; null: no one does |
| `candidateGroups` | list of string |  | The groups it is offered to |
| `candidateUsers` | list of string |  | The people it is offered to |

| Answer | Means | Body |
|---|---|---|
| 200 | The task as it is now | { task: [Task](#task) } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 409 | It is not waiting, or it is someone else's | [Error](#error) |

### POST /tasks/{id}/release

No one has the task: back to those it is offered to.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The task |

| Answer | Means | Body |
|---|---|---|
| 200 | The task as it is now | { task: [Task](#task) } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 409 | It is not waiting, or it is someone else's | [Error](#error) |

### POST /tasks/{id}/complete

Complete the task, recording this user.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The task |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `data` | object |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | The task and its instance | { task: [Task](#task), instance: [Instance](#instance), confirmation } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 409 | It is not waiting, or it is someone else's | [Error](#error) |

## Instances

### GET /instances

The instances this user may see, newest first.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `status` | query | string |  |  |
| `name` | query | string |  | Only this model's instances; its named values for field and search |
| `limit` | query | integer |  | default 50, at least 1, at most 200 |
| `cursor` | query | string |  | A page's `next` |
| `field` | query | string |  | A value the models' case labels show: by its name (`Client: ${data.clientId}` is Client; `${data.caseId}` alone is caseId); or a field of the cases' data (`data.amount`; with security policies, only one a label reads, else 400 FILTER_REFUSED); none: any of the labels' values |
| `op` | query | `"contains"` or `"is"` or `"gt"` or `"lt"` |  | contains: any case; is: exactly (a number also matches as a number); gt, lt: more, less than (a number as a number, else as text); default "contains" |
| `value` | query | string |  |  |
| `search` | query | string |  | Contained in any named value |
| `columns` | query | string |  | Comma-separated, at most 12: a value the labels name (`Client`) or a data path (`data.amount`). Each item answers `columns`, its values as text, from what this user may read of its case |
| `sort` | query | string |  | started, ended, model, status, or one of the columns (default started, newest first); 400 BAD_SORT for another. With security policies, a data column no label reads is 400 SORT_REFUSED. A sorted list's cursor is its position |
| `order` | query | `"asc"` or `"desc"` |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | A page | { items, next } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |

### GET /instances/stuck-joins

The running instances held at a join nothing can reach any more (administrators).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | query | string |  | Only this model's instances |

| Answer | Means | Body |
|---|---|---|
| 200 | The instances and their joins | { items } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

### GET /instances/{id}

One instance: its data and items.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The instance |

| Answer | Means | Body |
|---|---|---|
| 200 | The instance | [InstanceWithItems](#instancewithitems) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### DELETE /instances/{id}

Delete it (administrators).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The instance |

| Answer | Means | Body |
|---|---|---|
| 200 | Deleted | { deleted } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### GET /instances/{id}/access

Who was given its tasks, and who may do what with it (administrators).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The instance |

| Answer | Means | Body |
|---|---|---|
| 200 | Its assignment and access | { id, name, on, cases, tasks } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### GET /instances/{id}/notifications

What its notification policies notified: whom, with what message, delivered or kept.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The instance |

| Answer | Means | Body |
|---|---|---|
| 200 | Its notifications, oldest first | { id, name, status, items } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### GET /instances/{id}/rationale

Why it went the way it did, step by step.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The instance |

| Answer | Means | Body |
|---|---|---|
| 200 | Its steps | { id, name, status, data, steps } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### GET /instances/{id}/diagram

The model's picture of this case, to mark what ran on it.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The instance |

| Answer | Means | Body |
|---|---|---|
| 200 | Its picture | { id, name, svg } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### POST /instances/{id}/events/{elementId}

A start event of the running instance.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The instance |
| `elementId` | path | string | yes | The start event |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `data` | object |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | The instance | { instance: [Instance](#instance) } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 422 | The engine refused it | [Error](#error) |

### POST /instances/{id}/restart

Run an item again, and the instance on from it.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The instance |

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `itemId` | string | yes |  |
| `data` | object |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | The instance | { instance: [Instance](#instance) } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 422 | The engine refused it | [Error](#error) |

### POST /instances/{id}/data

Change the case's data without completing a task (the service key, administrators).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The instance |

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `data` | object | yes |  |

| Answer | Means | Body |
|---|---|---|
| 200 | The instance | { instance: [Instance](#instance) } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 422 | The engine refused it | [Error](#error) |

## Models and their tests

### GET /models

The models, with where a person opens each.

| Answer | Means | Body |
|---|---|---|
| 200 | A list | { items, next } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |

### GET /models/{name}

A model: its BPMN XML, its .feature, where a person opens it.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |

| Answer | Means | Body |
|---|---|---|
| 200 | The model | { name, source, feature, url } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### PUT /models/{name}

Create or change a model: checked first (with errors, refused unless force=true); laid out when it has no diagram (design).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |
| `force` | query | boolean |  |  |

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `source` | string | yes | The BPMN XML |

| Answer | Means | Body |
|---|---|---|
| 200 | Changed | [ModelSaved](#modelsaved) |
| 201 | Created | [ModelSaved](#modelsaved) |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 422 | The engine refused it | [Error](#error) |

### DELETE /models/{name}

Delete a model (design).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |

| Answer | Means | Body |
|---|---|---|
| 200 | Deleted | { deleted } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### POST /models/{name}/rename

Rename a model (design).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `newName` | string | yes |  |

| Answer | Means | Body |
|---|---|---|
| 200 | Renamed | { name, renamedFrom } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 409 | It is not waiting, or it is someone else's | [Error](#error) |

### POST /models/{name}/verify

Check a model without saving it, the source given, else the saved model: as the editor's Problems, bpmn-server's checks and the editor's modeling rules (bpmnlint/<rule>).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `source` | string |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | Its check | [Check](#check) |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### GET /models/{name}/elements/{elementId}

One element: its type, name, documentation, lane, assignment and form.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |
| `elementId` | path | string | yes | The element |

| Answer | Means | Body |
|---|---|---|
| 200 | The element | { id, type, name, documentation, instructions, confirmation, lane, assignment, form: [Form](#form) } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### GET /models/{name}/feature

The tests of the model: its .feature.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |

| Answer | Means | Body |
|---|---|---|
| 200 | The text | { name, text } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |

### PUT /models/{name}/feature

Write the tests of the model: a .feature that reads as tests; with base, only over the text it came from (design).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `text` | string | yes |  |
| `base` | string |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | Saved | { name, saved } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 409 | It is not waiting, or it is someone else's | [Error](#error) |

### POST /models/{name}/test

Run the tests of the model (its .feature, or the one given), in the engine; with model, on that XML instead of the saved model, nothing saved (design).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The model |
| `raw` | query | boolean |  |  |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `source` | string |  | A .feature, not saved |
| `model` | string |  | The model's BPMN XML, tested in place of the saved one: for this run alone, not saved |
| `models` | object |  | Other models it calls, by name: { name: BPMN XML }, for this run alone |

| Answer | Means | Body |
|---|---|---|
| 200 | Each scenario | [TestRun](#testrun) |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 422 | The engine refused it | [Error](#error) |

## Policies and their tests

### GET /policies

The policies: the .rules ones (since 3.8) and the decision tables (assignment, security, notification), each with the models using it; ?kind= one kind.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `kind` | query | `"rules"` or `"assignment"` or `"security"` or `"notification"` |  | rules: policies/&lt;Name>.rules (since 3.8); assignment, security, notification: &lt;kind>/&lt;Name>.dmn.xml; default "rules" |

| Answer | Means | Body |
|---|---|---|
| 200 | A list | { items, next } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### GET /policies/{name}

A policy: its text (.rules) or xml (a decision table), its tests (feature, or tests), the models using it, its problems.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The policy |
| `kind` | query | `"rules"` or `"assignment"` or `"security"` or `"notification"` |  | rules: policies/&lt;Name>.rules (since 3.8); assignment, security, notification: &lt;kind>/&lt;Name>.dmn.xml; default "rules" |

| Answer | Means | Body |
|---|---|---|
| 200 | The policy | [Policy](#policy) |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### PUT /policies/{name}

Create or change a policy and, when given, its tests: { text, feature? } for .rules, { xml, tests? } for a decision table; with base (the source as read), only over that (design).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The policy |
| `kind` | query | `"rules"` or `"assignment"` or `"security"` or `"notification"` |  | rules: policies/&lt;Name>.rules (since 3.8); assignment, security, notification: &lt;kind>/&lt;Name>.dmn.xml; default "rules" |

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `text` | string |  |  |
| `feature` | string |  |  |
| `xml` | string |  |  |
| `tests` | list of object |  |  |
| `base` | string |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | Changed | [PolicySaved](#policysaved) |
| 201 | Created | [PolicySaved](#policysaved) |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 409 | It is not waiting, or it is someone else's | [Error](#error) |

### DELETE /policies/{name}

Delete a policy and its tests; one a model uses is refused (409, POLICY_IN_USE) unless force=true (design).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The policy |
| `kind` | query | `"rules"` or `"assignment"` or `"security"` or `"notification"` |  | rules: policies/&lt;Name>.rules (since 3.8); assignment, security, notification: &lt;kind>/&lt;Name>.dmn.xml; default "rules" |
| `force` | query | boolean |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | Deleted | { name, kind, deleted, usedBy } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 409 | It is not waiting, or it is someone else's | [Error](#error) |

### POST /policies/{name}/check

Check a policy without saving it: the text or xml given, else the saved one.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The policy |
| `kind` | query | `"rules"` or `"assignment"` or `"security"` or `"notification"` |  | rules: policies/&lt;Name>.rules (since 3.8); assignment, security, notification: &lt;kind>/&lt;Name>.dmn.xml; default "rules" |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `text` | string |  |  |
| `xml` | string |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | Its check | { name, kind, valid, problems, rules } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### POST /policies/{name}/test

Run a policy's tests, saved or given: a .rules' scenarios ({ text?, feature?, scenario? }), a decision table's tests ({ tests? }) (design).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The policy |
| `kind` | query | `"rules"` or `"assignment"` or `"security"` or `"notification"` |  | rules: policies/&lt;Name>.rules (since 3.8); assignment, security, notification: &lt;kind>/&lt;Name>.dmn.xml; default "rules" |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `text` | string |  |  |
| `feature` | string |  |  |
| `scenario` | string |  |  |
| `tests` | list of object |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | Each scenario or test | object |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

## Rules

### POST /rules/{name}

Evaluate a decision table of the models folder with the data given, as a business rule task does; nothing changes.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | A file &lt;name>.dmn.xml, or a decision's id |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `data` | object |  | The decision's inputs, by name |

| Answer | Means | Body |
|---|---|---|
| 200 | What it decided | [RuleResult](#ruleresult) |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 422 | The engine refused it | [Error](#error) |

## Messages and signals

### POST /messages/{id}

A message, to what waits for it or starts on it (the system).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The message |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `data` | object |  |  |
| `matchingKey` | object |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | The instance it reached, or null | { instance: [Instance](#instance) or null } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 422 | The engine refused it | [Error](#error) |

### POST /signals/{id}

A signal, to everything that waits for it (the system).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes | The signal |

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `data` | object |  |  |
| `matchingKey` | object |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | Signalled | { signalled } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

## Users

### GET /users

The users (an administrator; never an AI link).

| Answer | Means | Body |
|---|---|---|
| 200 | A list | { items, next } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

### POST /users

Add a user (an administrator).

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `userName` | string | yes |  |
| `email` | string |  |  |
| `password` | string | yes | 8 characters or more |
| `groups` | list of string |  |  |

| Answer | Means | Body |
|---|---|---|
| 201 | The user | [User](#user) |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 409 | It is not waiting, or it is someone else's | [Error](#error) |

### DELETE /users/{userName}

Delete a user, and end their tokens (an administrator; not themselves).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `userName` | path | string | yes | The user |

| Answer | Means | Body |
|---|---|---|
| 200 | Deleted | { deleted } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |
| 409 | It is not waiting, or it is someone else's | [Error](#error) |

### PUT /users/{userName}/groups

Set a user’s groups, and end their tokens (an administrator).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `userName` | path | string | yes | The user |

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `groups` | list of string | yes |  |

| Answer | Means | Body |
|---|---|---|
| 200 | The user | [User](#user) |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### POST /users/{userName}/password

Set a user’s password (an administrator).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `userName` | path | string | yes | The user |

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `password` | string | yes | 8 characters or more |

| Answer | Means | Body |
|---|---|---|
| 200 | Set | { userName, passwordSet } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

## Settings

### GET /settings

Every setting by group: its value (secrets as ***), where it comes from (an administrator; an AI link at the administer level).

| Answer | Means | Body |
|---|---|---|
| 200 | The settings | { groups } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

### GET /settings/schema

The settings’ schema: each setting’s type, default, description, group, and whether it is a secret.

| Answer | Means | Body |
|---|---|---|
| 200 | The JSON Schema | object |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

### POST /settings/checks/{name}

Run a check: database, engine, url (SITE_URL) or email.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `name` | path | string | yes | The check |

| Answer | Means | Body |
|---|---|---|
| 200 | Its result | { check, ok, message } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

## Tokens

### POST /handoffs

A one-visit link that opens one page of this server for one of the application's users (the service key).

Credential: The service key (API_KEY): the service account only.

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `userName` | string | yes |  |
| `groups` | list of string |  | The groups the application gives the user: not SYSTEM, ADMIN or DESIGNER |
| `page` | { type, id, process, startNodeId } | yes | A task's form ({ type: 'task', id }), a process's start form ({ type: 'start', process, startNodeId }) or a case ({ type: 'instance', id }) |
| `returnTo` | string |  | Where the person goes when done: an http or https address of the application, or a path |
| `stylesheet` | string |  | The application's own stylesheet for the page: an http or https address on the same site as returnTo (which then is an address). The page loads it after its own, so it has the application's look |
| `minutes` | number |  | default 1, at most 5 |

| Answer | Means | Body |
|---|---|---|
| 201 | The handoff: give the url to the person's browser | { handoff, url, expiresAt, userName, page } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

### POST /tokens

A token for one of the application's users (the service key).

Credential: The service key (API_KEY): the service account only.

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `userName` | string | yes |  |
| `groups` | list of string |  | The groups the application gives the user: not SYSTEM, ADMIN or DESIGNER |
| `minutes` | number |  | default 15, at most 1440 |

| Answer | Means | Body |
|---|---|---|
| 201 | The token: keep it secret | { token, expiresAt, userName, groups } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

### DELETE /tokens

Revoke every token of a user (the service key).

Credential: The service key (API_KEY): the service account only.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `userName` | query | string | yes |  |

| Answer | Means | Body |
|---|---|---|
| 200 | How many went | { revoked } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

## Other

### GET /application

The application's contract (app-contract.json): the functions (appServices) an expression may call, with their types; its roles, APIs and pages; and its problems.

| Answer | Means | Body |
|---|---|---|
| 200 | The contract | { name, expressions, types, roles, apis, pages, problems } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### GET /workload

A person's or a team's open work: open tasks claimed and offered, by due band (overdue, this week, later, no date), the oldest waiting, started and completed a week at a time (8 weeks); a team's by member. No effort. Who may ask: the application (its user manager's, else its delegate's mayViewWorkload), else themselves, a group they are in, administrators.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `user` | query | string |  | A person (or group=) |
| `group` | query | string |  | A team or group: team:web (or user=) |

| Answer | Means | Body |
|---|---|---|
| 200 | The workload | object |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

### GET /performance/processes

How long each model's cases take: started, finished, stopped, running, the duration (median, 90th percentile, milliseconds), finished per period. For the service key, administrators, designers, the groups PERFORMANCE_GROUPS names.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `days` | query | integer |  | The cases that ended in the last so many days, and those running; default 30, at least 1, at most 3650 |
| `model` | query | string |  | One model; none: all |
| `tests` | query | boolean |  | Test runs too; default false |

| Answer | Means | Body |
|---|---|---|
| 200 | By model | { from, to, model, cases, capped, periods, items } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

### GET /performance/steps

How long each step takes: done; a user task's waiting and working; total; open now and the oldest; on time; escalated (milliseconds).

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `days` | query | integer |  | The cases that ended in the last so many days, and those running; default 30, at least 1, at most 3650 |
| `model` | query | string |  | One model; none: all |
| `tests` | query | boolean |  | Test runs too; default false |
| `type` | query | string |  | A step type: bpmn:UserTask, bpmn:ServiceTask …; none: every step |

| Answer | Means | Body |
|---|---|---|
| 200 | By step | { from, to, model, cases, capped, items } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |

### GET /performance/people

Each person's (tasks theirs at the end, their working time, theirs open) and each group's (tasks offered to it, how long they waited, offered now). Only with PERFORMANCE_BY_PERSON on.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `days` | query | integer |  | The cases that ended in the last so many days, and those running; default 30, at least 1, at most 3650 |
| `model` | query | string |  | One model; none: all |
| `tests` | query | boolean |  | Test runs too; default false |

| Answer | Means | Body |
|---|---|---|
| 200 | By person and group | { from, to, model, cases, capped, items } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### POST /conditions/evaluate

Start each process whose own conditional start event holds for the data given (the service key, administrators).

Body (JSON):

| Field | Type | Required | Description |
|---|---|---|---|
| `data` | object |  |  |
| `models` | list of string |  | Only these models |

| Answer | Means | Body |
|---|---|---|
| 200 | The cases started, none when no condition holds | { instances } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 422 | The engine refused it | [Error](#error) |

### GET /endpoints

The endpoints that exist, with no token (the service key; the endpoints add-on).

Credential: The service key (API_KEY): the service account only.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `task` | query | string |  |  |
| `instance` | query | string |  |  |
| `process` | query | string |  |  |
| `messageId` | query | string |  |  |

| Answer | Means | Body |
|---|---|---|
| 200 | The endpoints, newest first | { items } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### POST /endpoints

An interaction endpoint: a secret address that does one operation, with no sign-in (the service key; the endpoints add-on).

Credential: The service key (API_KEY): the service account only.

Body (JSON, required):

| Field | Type | Required | Description |
|---|---|---|---|
| `operation` | object | yes | `{ type: 'start', process, startNodeId? }`, `{ type: 'complete', task }` (the item id), `{ type: 'message', messageId, matchingKey? }`, `{ type: 'signal', signalId, matchingKey? }` or `{ type: 'event', instance, element }` |
| `actsAs` | { userName, groups } |  | For a start and a completion: `{ userName, groups }`, the person it is done as (never ADMIN, SYSTEM or DESIGNER) |
| `expiresIn` | number |  | Minutes until it ends |
| `presentation` | `"form"` or `"none"` |  | Draw the form on opening it (the default for a start and a completion) |
| `deferred` | boolean |  | Keep what comes in first (the messaging add-on's inbox) and answer that it was taken |

| Answer | Means | Body |
|---|---|---|
| 201 | The endpoint: give the url to its user, or to the sender | { id, url, expiresAt } |
| 400 | The input is not right | [Error](#error) |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

### DELETE /endpoints/{id}

Revoke an endpoint: its address answers not found from then on (the service key).

Credential: The service key (API_KEY): the service account only.

| Parameter | In | Type | Required | Description |
|---|---|---|---|---|
| `id` | path | string | yes |  |

| Answer | Means | Body |
|---|---|---|
| 200 | Whether it was revoked | { revoked } |
| 401 | No credential, or an unknown, expired or revoked token | [Error](#error) |
| 403 | Not this user's to do | [Error](#error) |
| 404 | No such thing, or not this user's to see | [Error](#error) |

## Shapes

### Error

| Field | Type | Required | Description |
|---|---|---|---|
| `error` | { code, message, correlationId } | yes |  |

### Me

| Field | Type | Required | Description |
|---|---|---|---|
| `userName` | string |  |  |
| `groups` | list of string |  |  |
| `credential` | `"token"` or `"service"` or `"host"` |  |  |
| `may` | { start, design, administer, aiLink } |  |  |
| `environment` | { name, label, readOnly, restrictions, shown } |  | The environment of the server: APP_ENV (null when not set), its label, READ_ONLY, what runs differently here (Timers off, Service tasks off, Scripts in a sandbox), and whether pages show it |

### Form

| Field | Type | Required | Description |
|---|---|---|---|
| `fields` | list of { id, label, type, defaultValue, values, validation, list: [Choices](#choices), lookup: [Choices](#choices) } |  |  |
| `formKey` | string |  |  |

### Startable

| Field | Type | Required | Description |
|---|---|---|---|
| `processName` | string |  |  |
| `startNodeId` | string |  |  |
| `name` | string |  |  |
| `documentation` | string |  | What the process is (the documentation before the Instructions), Markdown |
| `instructions` | string |  | The Instructions (## Instructions), Markdown; placeholders read the person only (no case yet) |
| `form` | [Form](#form) |  |  |

### Task

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | string |  |  |
| `instanceId` | string |  |  |
| `processName` | string |  |  |
| `elementId` | string |  |  |
| `name` | string |  |  |
| `status` | string |  |  |
| `assignee` | string |  |  |
| `candidateUsers` | any |  |  |
| `candidateGroups` | any |  |  |
| `startedAt` | string |  |  |
| `endedAt` | string |  |  |
| `dueDate` | string |  |  |
| `followUpDate` | string |  |  |
| `priority` | any |  |  |
| `completedBy` | string |  |  |
| `assignedBy` | { policy, rule, userName } |  | What decided who works on it, when something did: its assignment policy and rule, or who reassigned it |
| `label` | string |  | Its own label, else its name and its case's; filled in when answered |
| `labelValues` | list of [LabelValue](#labelvalue) |  |  |
| `caseLabel` | string |  | Its case's label |
| `caseLabelValues` | list of [LabelValue](#labelvalue) |  |  |
| `columns` | object |  | The columns asked (?columns=), by key: their values as text, from its case |

### LabelValue

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string |  |  |
| `path` | string |  | The data path it reads |
| `value` | any |  |  |

### Choice

| Field | Type | Required | Description |
|---|---|---|---|
| `key` | string |  | Saved as the value of the field |
| `display` | string |  | Shown, and saved as &lt;id>Display |

### Choices

| Field | Type | Required | Description |
|---|---|---|---|
| `source` | string |  | service:&lt;name> or connector:&lt;connector>/&lt;operationId> |
| `key` | string |  |  |
| `display` | string |  |  |
| `filter` | string |  | A data path, ${data.&lt;field>} |

### TaskWithForm

Everything of [Task](#task), and:

| Field | Type | Required | Description |
|---|---|---|---|
| `documentation` | string |  | What the task is (its documentation before its Instructions), Markdown |
| `instructions` | string |  | Its Instructions (## Instructions in its documentation), Markdown, filled in from the data this user may read; absent when the model has none |
| `data` | object |  |  |
| `form` | [Form](#form) |  |  |

### Instance

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | string |  |  |
| `name` | string |  |  |
| `status` | string |  |  |
| `startedAt` | string |  |  |
| `endedAt` | string or null |  |  |
| `data` | object |  |  |
| `label` | string |  | Its label (the model's owf:label, the application's, else &lt;model> #&lt;caseId>): on the lists, one instance, a start and a completion |
| `labelValues` | list of [LabelValue](#labelvalue) |  |  |
| `columns` | object |  | On a list, the columns asked (?columns=), by key: their values as text |

### User

| Field | Type | Required | Description |
|---|---|---|---|
| `userName` | string |  |  |
| `email` | string or null |  |  |
| `groups` | list of string |  |  |

### Issue

| Field | Type | Required | Description |
|---|---|---|---|
| `code` | string |  |  |
| `element` | string or null |  |  |
| `message` | string |  |  |

### Check

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string |  |  |
| `valid` | boolean |  |  |
| `errors` | list of [Issue](#issue) |  |  |
| `warnings` | list of [Issue](#issue) |  |  |

### ModelSaved

Everything of [Check](#check), and:

| Field | Type | Required | Description |
|---|---|---|---|
| `created` | boolean |  |  |
| `laidOut` | boolean |  |  |
| `url` | string |  |  |

### PolicyProblem

| Field | Type | Required | Description |
|---|---|---|---|
| `line` | integer or null |  |  |
| `severity` | `"error"` or `"warning"` |  |  |
| `message` | string |  |  |

### Policy

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string |  |  |
| `kind` | string |  |  |
| `file` | string |  |  |
| `text` | string |  | .rules |
| `feature` | string or null |  | .rules: its tests |
| `xml` | string |  | a decision table |
| `tests` | list of object |  | a decision table: its tests |
| `models` | list of { model, where } |  |  |
| `problems` | list of [PolicyProblem](#policyproblem) |  |  |

### PolicySaved

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string |  |  |
| `kind` | string |  |  |
| `file` | string |  |  |
| `created` | boolean |  |  |
| `problems` | list of [PolicyProblem](#policyproblem) |  |  |

### TestRun

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string |  |  |
| `passed` | integer |  |  |
| `failed` | integer |  |  |
| `skipped` | integer |  |  |
| `scenarios` | list of { name, status, failedStep, error, instances } |  |  |

### RuleResult

| Field | Type | Required | Description |
|---|---|---|---|
| `decision` | string |  | The decision's id |
| `file` | string |  |  |
| `result` | any |  | Its output: an object, or a list of them for a table with several hits |

### InstanceWithItems

Everything of [Instance](#instance), and:

| Field | Type | Required | Description |
|---|---|---|---|
| `items` | list of { label, labelValues } |  |  |

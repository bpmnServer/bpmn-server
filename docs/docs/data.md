# Managing data

A case's state lives in the store, which is why a process can run for days or months and across several servers. This
page is about the data a case carries, where it is kept, and how to find it again.

## What is stored

| | Holds |
|---|---|
| `wf_instances` | The cases: their data, items, tokens and logs |
| `wf_models` | The models, so cases can be found by what their models contain |
| `wf_locks` | The locks running cases take, so two servers never run the same case at once |

The same three exist whichever store is used, MongoDB, SQLite or memory: see
[Custom persistence](persistence.md). Other collections are made when they are first used:

| | Holds |
|---|---|
| `wf_archive` | Cases moved out of `wf_instances` by the archive ([Data Archiving](advanced.md#data-archiving)) |
| `wf_counters` | Sequences for case numbers ([Case numbers](case-id.md)) |
| `wf_outbox_status` | How each outbox entry's delivery went |
| `wf_connectors` | Each connector's key (encrypted) and its last connection test |

bpmn-web's add-ons add their own, among them `wf_notifications` (the notifications sent, see
[Notification policies](notification-policies.md)), `wf_inbox`, `wf_endpoints`, `wf_rule_timers`, `wf_rule_hung`,
`wf_itemsync_sent`, `wf_handoffs` and `wf_tokens`. A backup takes the whole database.

## The data a case carries

| | Lives | Is |
|---|---|---|
| `instance.data` | In the store, with the case | The case's own data: what forms wrote, what services returned, what scripts set |
| `item.vars` | In the store, with the item | Values belonging to one step |
| `item.input` | In the store, with the item (when it has any) | What was given to the step: its input parameters |
| `item.output` | In the store, with the item | What the step produced, before it is written into the case |

All four are reachable from a process's scripts, expressions and listeners: see [Scripting](scripting.md).

In code, `api.data` reads and writes cases and items, and `api.model` reads the models.

## What a case looks like


A case as it is stored (here on the in-memory store, with a service task done and a user task waiting; the items of
its start event and flows left out, and `tokens`, `logs` and `source` cut short):

```json
{
  "id": "fc2c7571-3723-4b0b-ba7f-93ff0a8946bc",
  "name": "Buy Used Car",
  "status": "running",
  "version": 2,
  "startedAt": "2026-12-22T00:49:44.657Z",
  "saved": "2026-12-22T00:49:44.694Z",
  "data": { "count": 3, "caseId": 9787, "sequence": 7 },
  "actors": { "initiator": "ann", "assignee": "ann", "candidate": null },
  "items": [
    {
      "id": "713723db-0bba-4f93-bf0a-8946bcfa3875",
      "seq": 3,
      "itemKey": null,
      "tokenId": 0,
      "elementId": "svc",
      "name": "Check price",
      "status": "end",
      "userName": "ann",
      "startedAt": "2026-12-22T00:49:44.706Z",
      "endedAt": "2026-12-22T00:49:44.778Z",
      "type": "bpmn:ServiceTask",
      "vars": {},
      "input": { "repeat": 3 },
      "output": { "seq": 7 }
    },
    {
      "id": "23db0bba-7f93-4f0a-8946-bcfa3875e373",
      "seq": 5,
      "itemKey": null,
      "tokenId": 0,
      "elementId": "task_Buy",
      "name": "Buy",
      "status": "wait",
      "userName": "ann",
      "startedAt": "2026-12-22T00:49:44.797Z",
      "endedAt": null,
      "type": "bpmn:UserTask",
      "vars": {},
      "output": {},
      "assignee": "ann",
      "candidateGroups": ["Employee", "Manager"],
      "dueDate": "2026-12-27T00:49:44.804Z",
      "priority": "5"
    }
  ],
  "tokens": ["..."],
  "loops": [],
  "logs": ["..."],
  "source": "... the model's XML ...",
  "svg": null
}
```

Other fields appear when they apply: `endedAt` once the case ends, `parentItemId` for a called case, `savePoints`
when save points are kept, `flags`, and `outbox` while it has something to send. An item may also carry
`statusDetails` (why it failed or how an error was caught), `candidateUsers`, `followUpDate` and `assignment` (what
decided who has it).

### Where instance.data is visible

The entire execution has one data scope object, shared among all nodes, except loops (multi-instance and standard
loops): each run of a loop has a scope of its own, part of the data object, under the loop's id.

A sub-process run once has no scope of its own (since 3.8, as Camunda): what its steps set is the process's data, read
after it by name. Until 3.8 it had one, under its id (`data.<id>`); such a reference still reads the same values (below).

**The scope chain.** A name a step reads that is not in its scope is read from the scope above, up to the process's:
inside a loop's run, `data.salutation` (JavaScript) or `salutation` (FEEL) reads the process's `salutation` when the run
has none. A name written is always the step's own scope. Nothing is copied: it is only how names are found. It holds for
a script's and an expression's `data`, FEEL's names and a decision's inputs; `item.data` is the scope as stored.
Because nothing is copied, an object or a list read through the chain is the scope above's own: changing it in place
(`data.results.push(...)` in a run) changes the process's, which is how the runs collect into one list; setting the
name (`data.results = [...]`) makes the run's own.

![Image description](images/Data_BuyUsedCar.PNG)

## Finding cases and tasks

A query is written as for MongoDB, whichever store is used:

- an instance's fields as they are (`id`, `name`, `status`);
- an item's fields under `items.` (`items.elementId`, `items.status`);
- the case's data under `data.` (`data.caseId`).

### A page of instances: dataStore.find

The most flexible query: a filter on instances and their items, a sort, and pages walked by a cursor, reading only
the fields asked for. A list of cases is built on it. See [Finding instances](data_find.md).

### Finding items

| example                                                        | will retrieve                              |
| -------------------------------------------------------------- | ------------------------------------------ |
| `{ "items.id": "value-of-id" }`                                | find items by id only - unique             |
| `{ id: instanceId, "items.elementId": 'Approve' }`        | find items by instance id and elementId    |
| `{"data.caseId": caseId ,"items.elementId" : 'Request' }` | find items by caseId and item elementId    |
| `{ "name" : "Leave Application" , "items.status": "wait"}`           | find items for the process in a wait state |
| `{ id: instanceId, "items.status": 'wait' }`                   | check for items in "wait"                  |
| `{"items.status": "wait" , "items.elementId": "task_Buy" }`    | find all items that has "wait" status      |

Every `api` call takes the user it is made for (a `SecureUser`, or `SystemUser` for the application itself), and finds
only what that user may see ([Who may do what](security.md)). The application's own code may read the store directly,
with no user: `server.dataStore.findItems(query)`.

```ts

items = await api.data.findItems({ "items.id": item.id, "items.status": "wait" }, user);
```
`findItems` performs the following 
- Adds security conditions

- Parses the query and converts it to MongoDB syntax

- Issue mongoDB query; mongoDb returns instances (not items)

- Filters the items and converts object into items

As an example if the api calls

 -  findItems query: ```{"id":"e213ff1b-bb09-43cf-9392-665036903a2c","items.elementId":"task_clean"} ```
 -  it converts to: ```{"id":"e213ff1b-bb09-43cf-9392-665036903a2c","items":{"$elemMatch":{"elementId":"task_clean"}}} ```
 -  returns on instance with several items
 -  it filters the items and returns only the 1 item as required

### Indexes

On MongoDB, setup (`npm run setup`, and each start of bpmn-web) creates these indexes on the instances. Creating an index that already exists does nothing, so an existing database gets any new ones at its next start:

| index | serves |
| --- | --- |
| `id` (unique) | one instance |
| `items.id` | one item, as invoked |
| `tag.process` | queries by tag |
| `items.status`, `items.elementId` | the waiting items of an element; the count of waiting instances |
| `items.status`, `items.type` | task lists: the waiting user tasks, for an administrator or a user |
| `name`, `status` | a process's instances, running or ended |
| `status` | counts by status |

An item query becomes one `$elemMatch` on `items`, so both fields of an `items.*` index are used. `items.status` comes first because once many instances have ended, few still have a waiting item. With 50,000 ended instances and 1,000 waiting, these indexes take the task list from about 300 ms to about 30 ms (a user's list from about 1,100 ms to about 35 ms), and the dashboard counts from 80–330 ms to under 5 ms.

A query on your own fields (`data.caseId`, a label) still reads every instance. If you run it often on a large database, add an index for it yourself in MongoDB.

The in-memory and SQLite stores make only the unique indexes. The in-memory store checks each instance on every query;
SQLite narrows a query by its plain equalities (`id`, `name`, `items.id`, ...) first, then checks the instances left.
Both are meant for tests and small installs.

### Finding instances

Instance Queries are similar to Items Query but return entire Instances with all the items

```ts
// find instances having elementId

instances = await api.data.findInstances({
  'items.elementId': 'task_Buy',
}, user);

//  find instance by item id

instances = await api.data.findInstances({ 'items.id': item.id }, user);

// find instance by caseId

instances = await api.data.findInstances({ 'data.caseId': 3030 }, user);
```
For many instances, or a page at a time, use [`dataStore.find`](data_find.md) instead: it filters, sorts and pages.


## Input and output

Input and output is used in the following scenarios:

- Subprocess (input/output)
- Service Tasks (input/output)
- Call Tasks (input/output)
- Throw Message/Signal (input)
- Catch Message/Signal (output)
- User Task (input)

### With scripts

| variable        | description                                                         |
| --------------- | ------------------------------------------------------------------- |
| **data**   | refers to Instance Data or the token data for multi-instance tokens |
| **item.input**  | refers to input variable into the called task/event                 |
| **item.output** | is the output of the called task/event                              |

```xml
    <bpmn2:serviceTask id="Activity_00ticbc" name="Add 2 Using scripts" implementation="add" camunda:delegateExpression="add">
        <bpmn2:extensionElements>
        <camunda:executionListener event="start">
          <camunda:script scriptFormat="JavaScript">

            item.input.v1=33;
            item.input.v2=25;

          </camunda:script>
        </camunda:executionListener>
        <camunda:executionListener event="end">
          <camunda:script scriptFormat="JavaScript">

            item.data.result2= item.output + 100;

          </camunda:script>
        </camunda:executionListener>
      </bpmn2:extensionElements>

```

### With input and output parameters

```xml
    <bpmn2:serviceTask id="Task_0xh2iwa" name="service1" implementation="service1">
      <bpmn2:extensionElements>
        <camunda:inputOutput>
          <camunda:inputParameter name="repeat">$item.data.count</camunda:inputParameter>
          <camunda:outputParameter name="sequence">this.output.seq</camunda:outputParameter>
          <camunda:outputParameter name="returnText">'out text:'+this.output.text</camunda:outputParameter>
        </camunda:inputOutput>
      </bpmn2:extensionElements>
```

- the parameter's name is the variable's name;
- an **input** parameter's value is read as any value in a model ([Model expressions](scripting.md#model-expressions)):
  `$item.data.count`, `$(...)` or one `${...}` by itself (`${data.amount + 1}`) is an expression, its value of its own
  type; `Hello ${data.name}!` is that text with each `${...}` filled in; anything else is the text as written
  (`item.data.count`, unmarked, is the text `"item.data.count"`, and the model check warns of it);
- an **output** parameter's value is always a JavaScript expression, marked or not (`this.output.seq`).

A parameter given as a script (`camunda:script`) is the script's value, as in Camunda: one expression's, else the
last statement's; a script with a `return` of its own is what it returns. In 3.9.2 and before, only one expression worked.

```xml
<camunda:inputParameter name="total">
  <camunda:script scriptFormat="JavaScript">var lines = data.lines || [];
lines.reduce((sum, line) => sum + line.amount, 0)</camunda:script>
</camunda:inputParameter>
```

In short, how data passes in each case (pseudo-code: `parameters` are the input parameters, set before the call;
`result` is what the call gives back, mapped by the output parameters):

| Scenario     | before call                              | caller Syntax           | after call                                              |
| ------------ | ---------------------------------------- | ----------------------- | ------------------------------------------------------- |
| Throw Msg    | parameters.var1= '123';<br />output.var1 | throw(msg,parameters)   | -                                                       |
| Catch Msg    | -                                        | catch(msg,parameters)   | data.var1= parameters.var1;                             |
| Call Process | parameters.var1= '123';                  | result=call(parameters) | data.var1= result.var1;                                 |
| Service Call | parameters.var1= '123';                  | result=call(parameters) | data.var1= result.var1;                                 |
| Start Event  | -                                        | start(parameters)       | data.var1= parameters.var1;<br /> data.var1=input.var1; |


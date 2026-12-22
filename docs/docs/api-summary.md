# The engine's API

What an application calls when it holds the engine itself. Every call acts for a user, and the engine applies that
user's rights to it.

This page is the shape of the API; every class and interface with its signatures is the
[generated reference](api/readme.md), made from the source with `npm run _docs:generate:api` in `docs/` (last for
3.9, 2026-12-21).

An application that calls a running server over HTTP uses [API v3](api-v3.md) instead ([the client API](client-api.md)).

## The parts

`BPMNAPI` gives an application these, each enforcing the caller's access:

- [engine](./api/interfaces/IAPIEngine.md) BPMN Execution Engine: `start`, `invoke`, `assign`, `throwMessage`,
  `throwSignal`, `startEvent`, `restart`, `retry` (a failed item's work again), `updateData` (a case's data without
  completing a task: the system and administrators), `evaluateConditions` (start each model whose conditional start
  event holds: the system and administrators), `upgrade`
- [data](./api/interfaces/IAPIData.md) Provides access to the BPMN datastore for instances: `findItems`, `findItem`,
  `findInstances`, `getPendingUserTasks`, `deleteInstances`
- [model](./api/interfaces/IAPIModel.md) Reads BPMN models: `get`, `list`, `findEvents`, `findStartEvents`,
  `getSource`, `load`, [`verifyModel`](verify.md)

`BPMNAPI` is the runtime API: it runs processes and reads models. `BPMNAdminAPI` adds the model changes
(`model.save`, `delete`, `rename`, `export`); give it only to deployment and model administration.

Every call takes the user it runs for; see [Security](security.md).

- **No user:** the call throws (`A trusted authenticated principal is required`).
- **What the user may see:** a query (`findItems`, `invoke`'s item query, ...) is narrowed to what the user may see, so
  an item they may not see is not found. An administrator's is not narrowed.
- **What the user may do:** an action a listener of `pre-action` refuses throws that listener's error; a security
  policy's has `code: 'POLICY_DENIED'`. With no add-ons ([Embedding the engine](embedding.md#the-add-ons)) only the
  built-in rules apply.
- **Options:** the engine's calls take `options` last (`IEngineOptions`): `startNodeId`, and `noWait: true` to answer
  once the execution has started, while it runs on.

To access the service layer API:
```ts
    const server = await BPMNServer.create(configuration, new Logger({ toConsole: false }), { cron: false });
    const api = new BPMNAPI(server);

    console.log('---calling start----- ');

    let response = await api.engine.start('Leave Application', {reason:'I like it',type:'Vacation'}, SystemUser);

    console.log('---calling assign----- ');
    await api.engine.assign({ id: response.id, "items.elementId": 'Request' }, {},{}, SystemUser);

// or you can designate a specific user
    let user1 =new SecureUser({ userName: 'user1', userGroups: ['Owner', 'Others']});

    console.log('---calling invoke----- ');
    await api.engine.invoke({ id: response.id, "items.elementId": 'Request' }, {duration:'20 days'}, user1);

    const items = await api.data.findItems({ id: response.id, "items.elementId": 'Request' }, SystemUser);

```

## Other Components and Topics

- [configuration](configuration.md)
- [appDelegate](delegates.md)
- [events listener](scripting.md#application-listener)
- [Timers](timers.md)


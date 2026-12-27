# Invoking workflows

## From the web application

People who work on cases need a user interface: one to choose a workflow to start, and to see their outstanding and
recent tasks. bpmn-web is one; an application can also call the engine from its own code (below).

[the Buy Used Car example in the web application](examples/buy-used-car.md#in-the-web-application)

## From code, through the API

To Invoke a process from your code:

API provides a security layer on top of the engine,See [Security](./security.md) for more details.
Every call names the user it runs for: a principal your application has authenticated.

```ts
import { BPMNServer, BPMNAPI, Logger, SecureUser, SystemUser } from 'bpmn-server';
import { configuration } from './configuration.js';
```


```ts
    const server = await BPMNServer.create(configuration, new Logger({ toConsole: false }), { cron: false });
    const api = new BPMNAPI(server);

    let response=await api.engine.start('Buy Used Car', {}, SystemUser);

    let instanceId=response.instance.id;

    console.log('Invoking Buy');

    response = await api.engine.invoke({ id: instanceId, 'items.elementId': 'task_Buy' },
        { model: 'Thunderbird', needsRepairs: false, needsCleaning: false },SystemUser);

```
A query names the instance's fields as they are (`id`) and an item's under `items.` (`items.elementId`): see
[Finding cases and tasks](data.md#finding-cases-and-tasks).

The above code uses `SystemUser`, to define another user:
```
    const user1 =new SecureUser({ userName: 'user1', userGroups: ['Owner', 'Others']});
    
```
In real applications, you get userName and userGroups from you application UserAccess. 

## Invoking remotely, over the API

The npm package `bpmn-client` calls a bpmn-server over its web API
([example](examples/buy-used-car.md#from-another-application-over-the-api)):
```ts

import { BPMNClient } from 'bpmn-client';

const client = new BPMNClient(process.env.HOST, process.env.PORT, process.env.API_KEY);

let response = await client.engine.start('Buy Used Car');
``` 

### Asynchronous execution

By default `engine.start` and `engine.invoke` run the case until every branch has ended or waits (for a person, a
timer, a message), and then return.

You can change this behaviour with the `noWait` option, so the call returns without waiting for the execution.

```ts
    const server = await BPMNServer.create(configuration, new Logger({ toConsole: false }), { cron: false });
    const api = new BPMNAPI(server);

    console.log('starting serviceTask');
    let response=await api.engine.start('serviceTask', { v1: 1, v2: 2 }, SystemUser, {noWait:true});

    let instanceId=response.instance.id;

    console.log('immediate response id',response.instance.id);
```
In the above example `engine.start` returns at once, with the new case's id; its steps go on running after the call
has returned, and what the services print comes after:
```js
starting serviceTask
immediate response id d7df99ab-f0b5-4fdf-8ac3-2701d0bf9b79
... the services' own output follows, as they run
```

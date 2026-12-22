# Embedding the engine

Run processes from your own Node.js code, with no web application. Your code holds the engine, its configuration and its lifetime: [Embedded](architecture.md#embedded).

This is the engine alone: no pages, no HTTP API, and no add-ons unless you add them ([below](#the-add-ons)). For
bpmn-web's pages and APIs inside your own Node.js server instead, see [Integration, step by step](integration/integration-guide.md),
section A.

## 1. Install

```sh
npm install bpmn-server
```

## 2. Configure and start it

The configuration names the models folder, the storage and your app delegate (the services your service tasks call). See [Configuring the engine](configuration.md#options), [Custom persistence](persistence.md) and [Custom delegates](delegates.md).

```ts
import { BPMNServer, BPMNAPI, Logger } from 'bpmn-server';
import { configuration } from './configuration.js';

const server = await BPMNServer.create(configuration, new Logger({ toConsole: false }));
const api = new BPMNAPI(server);
```

## 3. Run processes

`api.engine.start`, `invoke`, `throwMessage` and the rest, each with the user it acts for, and `api.data` to find instances and items: [Invoking workflows](invokation.md), [Engine API](api-summary.md). [Tutorial 9](tutorial/tutorial-script.md) runs the leave request this way.

## 4. Lifecycle and persistence

Keep the server for your process's lifetime, and `await server.shutdown()` when it stops: running work finishes first and timers stop. Timers only fire while a server runs; another server on the same storage takes them over. A step that was running when a process crashed is recovered by hand: see [Hung tasks](advanced.md#hung-tasks).

## The add-ons

`bpmn-server` alone has **no add-ons**: its configuration's `addOns()` answers none, and the engine runs BPMN and nothing
else. Who works on a user task is an add-on's, so with the engine alone:

- a task's `camunda:assignee`, `camunda:candidateUsers` and `camunda:candidateGroups`, and its lane, give it to no one:
  the task waits with no assignee and no candidates;
- assignment, notification and security policies, `owf:policy` and the policy language, `owf:label`, and form lists
  and lookups (`owf:list`, `owf:lookup`) do nothing.

The add-ons are bpmn-web's ([Add-ons on and off](integration-settings.md#add-ons-on-and-off)). To have them, install it
beside the engine (`npm install bpmn-web`) and give them to the configuration, in one of two ways:

- **Its add-ons in your configuration:** `enabledAddOns()` gives the add-ons that are on, by the working folder's
  `app-config.json` (or the file named), with the add-ons on by default when there is none; `addOnManifests()` lets the
  model checks say when a model uses one that is off (`add-on-off`).

    ```ts
    import { BPMNServer, BPMNAPI, Configuration, Logger } from 'bpmn-server';
    import { enabledAddOns, addOnManifests } from 'bpmn-web';

    const configuration = new Configuration({
        // definitionsPath, database, appDelegate...: as in Configuring the engine
        addOns: () => enabledAddOns(),
    });
    configuration.addOnManifests = () => addOnManifests();
    const server = await BPMNServer.create(configuration, new Logger({ toConsole: false }));
    ```

- **bpmn-web's configuration:** `webConfiguration(settings, AppDelegate)` is the configuration bpmn-web's own
  `start()` uses: read from `.env`, with its add-ons; what `settings` gives replaces its values.

With either, the add-ons' engine parts run in your process; bpmn-web's pages and APIs do not, unless you start them.

More: [Application integration](customization.md#embed-only-the-engine), [Runtime architecture](architecture.md).

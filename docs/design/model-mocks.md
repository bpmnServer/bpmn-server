# Mocks: services answered by JavaScript beside the model

Status: **decided 2026-12-26; built on the branch catalog-mocks-settings** (engine/Mocks.ts, elements/Tasks.ts; user page docs/docs/mocks.md). The contract check (5) is not built yet. This is an engine feature. Development, tests, try and the catalog all use it, and production never does.

## The idea

When an agent creates a model, it also writes mocks for the services and integration points the model calls. A mock is a plain JavaScript function, kept beside the model. A model can then run, be tested and be simulated before any real service exists, with no TypeScript delegate.

```
models/
  leave-request.bpmn
  leave-request.feature
  leave-request.mocks.js      the model's mocks
  common.mocks.js             mocks every model of the folder may use
  mock-data/
    leave-request.json        what the model's mocks keep between calls
    common.json               what the common mocks keep
```

```js
// leave-request.mocks.js: one function per service, named as the model calls it
function lookupBalance(input, data) {
  return { days: data.employeeId === 'E-100' ? 3 : 20 };
}
function bookLeave(input, data) {
  return { bookingId: 'BK-' + data.employeeId + '-' + input.from };
}
```

## Decided

1. **The order in which a service call is answered:**
   1. **the scenario's** `@stub` (tests only);
   2. **the model's** mock: `<model>.mocks.js`;
   3. **the host's** service: the delegate, or a connector;
   4. **the common** mock: `common.mocks.js`.

   The first one that has the service answers. A common mock is a fallback: a real service the host binds wins over it.
2. **Per model.** Each model has its own mock file. Mocks shared by many models go in `common.mocks.js`.
3. **A mock's own data file** (changed 2026-12-26; this replaced "no state in a mock"). A mock gets copies of the case's data and the call's input, and returns its output. What it keeps between calls goes in its own JSON file, in its own folder: `mock-data/<model>.json` for the model's mocks and `mock-data/common.json` for the common mocks, both in the models folder. The mock gets the object as its third argument, `store`. What it changes there is written back when it returns.
   - Every call reads the file again; it is written only when changed, whole, through a temporary file and a rename.
   - Calls to one file wait for each other within the server, so parallel cases don't lose each other's change.
   - A file that isn't a JSON object stops the call and is left as it is.
   - The cost: a mock's answer can now depend on earlier runs. A test that needs a fixed answer stubs the call or writes the data file first.
4. **No mocks in production.** Mocks answer only where the engine's configuration turns them on: development, tests, try and the catalog. A production engine ignores every `.mocks.js` file and says so once when it starts.
5. **A contract check.** A mock declares the same operation names and the same input and output fields as the service it stands for (the connector's definition, or the delegate's). A check reports any difference, so a mock can't drift from the real service.

## How it runs

- **In the sandbox.** Mocks run in the engine's script sandbox (`SandboxScriptHandler`: QuickJS, no Node, files, network or timers, with a memory and a time limit). So a mock written by anyone, such as a try visitor, is safe in a shared process. Its input, data and `store` are JSON copies, and its result and `store` come back as JSON. The engine, not the mock, reads and writes the data file.
- **What a mock can't do:** reach a network, a file other than its data file (and that only through `store`), or a timer. That is right for simulation and tests, but a mock can't stand in for a real service in an integration test.
- **In the log.** A case records which mock answered each call and what it returned. The test-case files (`test-cases/<model>/<scenario>.json`) keep that, so the catalog's Simulate replays it without running anything.
- **They travel with the model.** `<model>.mocks.js` is one of the model's files: in a package, in the catalog, on try. `common.mocks.js` goes with the models folder, the same as `common.rules`.

## Open

- Whether `mock-data/` is committed with the models (as starting data) or ignored by git, and whether a scenario run should start from a fixed copy of it.
- Two servers sharing one models folder each queue their own calls only; their writes to one data file can still cross.

- The configuration name for turning mocks on, and its default for each environment (development and test on; production off and can't be turned on).
- The exact form of the file: top-level functions, as above, or one exported object.
- How a mock declares its contract for the check: from the connector's definition alone, or with a short declaration in the file.
- Specs to add in `docs/specs.yaml`:
  - the order in which a call is answered;
  - production ignores mocks;
  - a mock sees JSON copies only.

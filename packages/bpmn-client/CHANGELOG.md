# Change Log
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

<!---
your comment goes here
and here
-->
## [Unreleased]
### Added
- **`BPMNClient3.instances.stuckJoins({ name })`**: API v3's `GET /instances/stuck-joins`, the running instances held at a join nothing can reach any more (the service key and administrators; needs the bpmn-web release that adds the route).

## Release 3.9.2 (2026-12-17)
3.9.2 includes 3.8.2 (2026-12-17, released from its own branch), below.

## Release 3.8.2 (2026-12-17)
With bpmn-server 3.8.2 (an upgraded instance takes its model's diagram, #312); no change of its own.

## Release 3.9.1 (2026-12-16)
3.9.1 includes 3.8.1 (2026-12-16, released from its own branch), below.

## Release 3.8.1 (2026-12-16)
With bpmn-server 3.8.1 (the model check reads every diagram page, #311); no change of its own.

## Release 3.8.0 (2026-12-11)
3.8.0 includes 3.7.6 (2026-12-09, released from its own branch), below.
### Added
- **`client.policies`** (API v3's policies): `list({ kind? })`, `get(name, { kind? })`, `save(name, { text, feature? } or
  { xml, tests? }, { kind? })` (with `base`), `check`, `test`, `delete(name, { kind?, force? })`; `PolicyKind`.
- **`tasks.complete` and `processes.start` return `confirmation`** when the model has one (types; docs/docs/documentation.md).

### Added
- **`instances.diagram(id)`** on `BPMNClient3`: the model's picture of a case, `{ id, name, svg }`, each element with its `data-element-id` (`GET /instances/{id}/diagram`).
- **`handoffs.instance(userName, groups, instanceId, { returnTo, minutes })`** on `BPMNClient3`: a handoff to a case (`page: { type: 'instance', id }`), its page for an end user in a frame of the application (docs/docs/handoffs.md).
- **`handoffs`** on `BPMNClient3` (the service key's): `handoffs.task(userName, groups, taskId, { returnTo, minutes })`, or
  `handoffs.start(userName, groups, process, { startNodeId, returnTo })` for a process's start form, or
  `handoffs.issue(userName, groups, page, options)`, asks for a one-visit link that sends one of the application's people to a
  task's or a start form in OWF with no second sign-in (`POST /api/v3/handoffs`, docs/docs/handoffs.md). Tests: `test/unit/client3.test.mjs`,
  `test/contract/client3.test.mjs`.

## Release 3.7.6 (2026-12-09)
### Changed
- Moves with the others to 3.7.6. No changes of its own.

## Release 3.7.5 (2026-11-25)
### Added
- **`BPMNClient3`, the client of API v3** (`/api/v3`, bpmn-web 3.7 and later): every call acts as one user. With the
  service key it acts as the service account, and `as(userName, groups)` gives a client acting as that user: the client
  asks for the user's token, keeps it, renews it before it expires or when the server no longer knows it;
  `signOut(userName)` revokes them. Or `{ token }`, a token the application got itself. Every v3 operation, by area;
  lists page by page (`each`); refusals as `BPMNApiError` (`status`, `code`). Uses Node's `fetch`.
- `tasks.list` and `instances.list` (and `each`) take the filter by label (`LabelFilter`: `field`, `op`, `value`,
  `search`; `model` for tasks); their items carry their labels.

### Changed
- A server since 3.7 ignores the `userId` of `start`, `invoke`, `assign`, `restart` and `startEvent` unless it sets
  `API_IMPERSONATION=true`: it acts as its service account. See bpmn-web's changelog.
- `BPMNClient2` and `BPMNClient` are deprecated with `/api2` and `/api`: new work goes to `BPMNClient3`.

## Release 3.6.0 (2026-11-10)
### Changed
- `definitions.load()` reads `/api` with `API_KEY`, so reading a model needs no administration; on an older server
  it falls back to `/admin/api`.

### Fixed
- **The user given to `engine.start`, `invoke`, `assign` and `restart` was ignored**: it was sent as `userId`, which the
  server does not read. It is sent as `userName`, so a process started for `user1` has `user1` as its initiator.
- The contract tests ran against no server in this repository, and were skipped: they find testSampleApp's harness now.

## Release 3.5.2 (2026-11-04)
No changes to bpmn-client; released with bpmn-server and bpmn-web 3.5.2, which share its version.

## Release 3.5.1 -- 2026-11-02
### Fixed
- `bpmn-client-cli`: `lm` (list models) failed with the admin key's error. `definitions.list()` now reads
  `/api` with `API_KEY`, so it works with administration off; on a server before 3.5.1 it falls back to
  `/admin/api`.
- `bpmn-client-cli` passes `ADMIN_API_KEY` from `.env` for the administration calls, and `bpmn-client-setup`
  writes it.

## Release 3.5.0 -- 2026-11-02
Released with bpmn-server and bpmn-web 3.5.0, now in one repository and with the same version; the client's
API is unchanged from 3.1.0.
### Changed
- `repository` is the bpmnServer/bpmn-server repository, folder `packages/bpmn-client` (it pointed to an earlier
  repository, with a malformed URL).
- The package's own `package-lock.json` is gone: the repository's workspace lockfile is used.
- README: installing is `npm install bpmn-client`, then `npx bpmn-client-setup` (writes `.env`) and
  `npx bpmn-client-cli`; cloning bpmn-client-sample is no longer needed (it remains a complete example).

## Release 3.1.0 -- 2026-10-29
Aligns the client with bpmn-web/bpmn-server 3.x; found by the new contract tests. Verified against
bpmn-web on bpmn-server 3.2.0 (runtime model reads: `model.list`, `findStartEvents`, `findEvents`).
### Fixed
- Failed calls reject with the server's message instead of resolving `undefined` (which made
  callers fail with "Cannot read properties of undefined"): HTTP errors (`401 ...`, `403 ...`),
  failures in a 200 answer (`{ errors }` and `{ error }`; `engine.start` reports `{ error }`), a web
  page instead of the API, and connection errors.
- `BPMNClient2.data.findItems` posts (the server's `/api2/data/findItems` is POST); it returned nothing.
- Model administration goes where the server serves it: `BPMNClient2.model.*` to `/admin/api2/model/*`
  (import was sent to `/api/model/import`), `BPMNClient.definitions.*` and
  `datastore.deleteInstances` to `/admin/api/*`.
- `BPMNClient.definitions.load` is typed as returning the XML source, which the legacy API returns.
### Added
- `BPMNClient2.model.list`, `findStartEvents`, `findEvents` read with the runtime key on servers that
  serve model reads on `/api2` (bpmn-web with bpmn-server 3.2), else from `/admin/api2` with the admin key.
- An empty `errors: []` in an answer is not a failure.
- `new BPMNClient2(host, port, apiKey, { adminApiKey })` (and `BPMNClient`): the key of the
  server's administration API; defaults to `apiKey`.
- Tests: `test/unit` (request shapes and failures against a recording server) and `test/contract`
  (every method against a real bpmn-web). `npm test` runs both; the older scenarios are `npm run test:live`.

## Release 2.2.4 -- 2024-05
- Fix api dataStore/findInstances(query,projection)
## Release 2.1.5 -- 2024-03
- added engine.startEvent
### cli enhancements
- support double quotes, so parameters like: `name "Buy Used Car" ` can now work
- support backspace on input

## Release 2.1.0 -- 2024-03
- added engine.restart

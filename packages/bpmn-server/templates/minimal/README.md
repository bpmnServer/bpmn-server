# __NAME__

A workflow application on [bpmn-server](https://bpmnserver.github.io/bpmn-server/) and bpmn-web.

## Run

```sh
__RUN__
```

__SIGNIN__

## What is where

| | |
|---|---|
| `processes/` | Your BPMN models. Edit them in the browser (Models) or any BPMN editor. |
| `src/appDelegate.ts` | Your services (what service tasks call) and engine events. |
| `src/config.ts` | bpmn-server settings that replace bpmn-web's defaults. |
| `src/index.ts` | Starts bpmn-web: the APIs, the web pages, or both. |
| `test/services/*.feature` | Your services one at a time, with no model and no case, as Gherkin scenarios: `@call service:<name>`, then `@check` what came back. Run by `test/services.features.ts`. |
| `test/services.test.ts` | The same in TypeScript: a list of scenarios (a service, its input, who it is for, what must come back). |
| `test/features.ts` | `npm test`: every model's tests (`processes/*.feature`, as `Hello.feature`) in memory, as the model editor's Run all runs them; `npm test -- Hello` for one model's. |
| `.env` | The database, the port and the generated keys. Not committed. |

To try a service without running a case, add a scenario to `test/services/services.feature` and run `node --import tsx --test test/services.features.ts` (add `--test-name-pattern <words>` for some). Or, in TypeScript, add one to `test/services.test.ts` and run that. A service is a method of `src/appDelegate.ts`, or a connector's operation as `connector/operationId`.

`npm run verify` checks the models in `processes/`. `npm run cli` opens the console: start processes,
list and complete tasks, check locks, recover hung items, list users and set passwords (`spw`).

## The REST API

Callers send `API_KEY` from `.env` (`x-api-key` header). From Node, use bpmn-client:

```js
import { BPMNClient } from 'bpmn-client';
const client = new BPMNClient('localhost', __PORT__, process.env.API_KEY);
const { instance } = await client.engine.start('Hello', { name: 'Ada' });
```

## AI clients (MCP)

`bpmn-mcp` lets an AI client use this server: list models, start processes, complete tasks. `.mcp.json` registers it for
clients that read one, such as Claude Code, which asks you to approve it the first time. It reads `.env`, and the server has
to be running.

**It gets what the keys in `.env` allow, including deleting instances and replacing models.** Take `ADMIN_API_KEY` out of what
it reads, by pointing `BPMN_ENV_FILE` at a file of its own, to stop it changing models.

For other clients, see the [bpmn-mcp README](https://github.com/bpmnServer/bpmn-server/tree/main/packages/bpmn-mcp).

## Upgrading

`npm update bpmn-server bpmn-web bpmn-mcp` brings a new engine and web application; your files stay as they are.

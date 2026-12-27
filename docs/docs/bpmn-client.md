# Installing bpmn-client

A small Node.js package for calling a running OmniWorkflow server from another application: it starts processes,
lists and completes tasks, and reads cases, each call acting as one of your users.
What it offers: [the client API](client-api.md).

## Installation

In the application that calls bpmn-server (a new folder, or an existing Node.js project):

```sh
npm init -y && npm pkg set type=module      # a new project; skip in an existing one
npm install bpmn-client
```

`BPMNClient3` takes the server's address and its service key (`API_KEY`, from the server's `.env`): keep the key in
your application's own settings, on its server.

### Updating to the latest release

```
$ npm update bpmn-client
```

## Using it: API v3 (bpmn-web 3.7 and later)

`BPMNClient3` is the client of [API v3](api-v3.md): every call acts as one
user. The application's back end holds the service key; the client asks the server for each user's token with it,
keeps the token, and asks again before it expires. The process here is the sample application's `Leave Application`
(`npx bpmn-server init owf-app --sample`): its first task, `Request`, is the employee's.

```js
import { BPMNClient3, BPMNApiError } from 'bpmn-client';

const service = new BPMNClient3({ url: 'http://localhost:3000', apiKey: process.env.API_KEY });

// sam has signed in to the application, the application's way; their roles become the models' groups
const sam = service.as('sam', ['Employee']);

const { items } = await sam.processes.startable();                 // what sam may start, with each start form
const { instance, task } = await sam.processes.start('Leave Application', {});
const withForm = await sam.tasks.get(task.id);                      // the task (Request), its instance's data, its form
await sam.tasks.complete(task.id, { LeaveType: 'Vacation', StartDate: '2026-12-01', EndDate: '2026-12-05', RequestReason: 'Holiday' });

const mia = service.as('mia', ['Manager']);
for await (const t of mia.tasks.each()) { /* every waiting task of mia's, page by page: Approve among them */ }

await service.signOut('sam');                                       // sam signed out: their tokens end
```

- **Credentials.** `{ apiKey }` acts as the server's service account; `as(userName, groups)` makes a client acting as
  that user (groups may not be `SYSTEM`, `ADMIN` or `DESIGNER`), one client for each user and set of groups; `{ token }`
  uses a token the application got itself (a string, or a function giving one). The service key belongs on a server,
  never in a browser.
- **Calls**, by area: `me()`, `openapi()`; `processes.startable/start`; `tasks.list/each/get/claim/complete`;
  `instances.list/each/get/rationale/diagram/startEvent/restart/stuckJoins/delete`; `models.list/get/save/delete/rename/verify/element/
  feature/saveFeature/test`; `policies.list/get/save/check/test/delete`; `rules.evaluate`; `messages.throw`,
  `signals.throw`; `admin.users/addUser/deleteUser/setGroups/setPassword/settings/settingsSchema/check`;
  `tokens.issue/revoke`; `handoffs.issue/task/instance/start` ([Handoffs](handoffs.md)); and
  `call(method, path, { query, body })` for anything else. Their inputs and answers are the API's: [the API v3
  reference](api-v3.md).
- **Errors.** A refusal rejects with a `BPMNApiError`: `status`, `code` (`TASK_NOT_FOUND`, `NOT_STARTABLE`,
  `TOKEN_INVALID`, ...: [the codes](client-api.md#api-v3-error-codes)), `message`, `details`. A token the server no
  longer knows (revoked) is asked for again, once.

## The old clients: `BPMNClient2` and `BPMNClient`

`BPMNClient2` and `BPMNClient` are the clients of `/api2` and `/api`, deprecated with them
([the old clients](client-api.md#the-old-clients-api-api2-deprecated)). The package's two commands are theirs:

```sh
npx bpmn-client-setup                       # appends to .env: API_KEY, ADMIN_API_KEY (both 12345), HOST, PORT, BASE_URL
npx bpmn-client-cli                         # a console on the server, through BPMNClient: start processes, list and invoke items
```

Set `.env` to the server: `API_KEY` is the server's (from its `.env`; `ADMIN_API_KEY` too, for model
administration), `HOST` and `PORT` where it runs. `BPMNClient3` reads none of it.

A separate example application: [bpmn-client-sample](https://github.com/bpmnServer/bpmn-client-sample).

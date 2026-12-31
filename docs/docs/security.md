# Security 
In general Application Security deals with the following topics:

- [User Identification and Authentication](#user-identification-and-authentication)

- [Access Control Rules](#access-control-rules)

- [Access Control Enforcement](#access-control-enforcement)

## User Identification and Authentication

The engine (bpmn-server) does not sign anyone in: the calling application authenticates the user and tells the engine who it is. bpmn-web, the web application on top of it, signs users in with its own accounts (or your application's, through a user manager) and enforces the security rules for its pages and its APIs.

Every API call names the user it runs for: a principal your application built after authenticating the user
(a call without one is refused: "A trusted authenticated principal is required"; there is no default user).

### Web App example/ Server Side Scripts

```ts
import { SecureUser, SystemUser } from 'bpmn-server';

const user1 = new SecureUser({ userName: 'user1', userGroups: ['Owner', 'Others'], tenantId: 'acme' });

await api.engine.start(modelName, data, user1, options);
```

`tenantId` keeps a tenant's instances and models apart: the user's calls see only its tenant's.
`SystemUser` is for system work (setup scripts, scheduled jobs); security rules are not applied to it.

### Runtime and administration APIs

`BPMNAPI` runs processes and reads models. Changing models (`save`, `delete`, `rename`, `export`) needs
`BPMNAdminAPI`. Give the runtime API to the parts of the application that run processes (task lists, forms,
integrations), so they can not change models; the admin API only to deployment and model administration.

### REST: who a call acts as

A REST call acts as someone, and which one depends on the API:

- **API v3** (`/api/v3`): your application asks for a **token for each user**, with the service key
  (`POST /api/v3/tokens` with `x-api-key`, and `{ userName, groups, minutes }`), and calls with
  `Authorization: Bearer <token>`. Every call then runs as that person, under the models' rules. The key alone acts as the
  server's service account (`API_SERVICE_USER_NAME`, `API_SERVICE_USER_GROUPS`), never as one of your users.
- **`/api` and `/api2`** (deprecated until 4.0) act as the service account too. A user a call names (`userName`,
  `options.userName`, bpmn-client's `userId`) is ignored, and the answer has a `Warning` header saying so.
  `API_IMPERSONATION=true` keeps the old behavior while you move to API v3; it goes at 4.0. Before 3.7 these APIs acted as
  whatever user they were sent, so anyone with `API_KEY` could act as anyone: keep the key on your application's server.

See [Integration, step by step](integration/integration-guide.md#b-remote-your-application-calls-a-running-server) and
[Upgrading from 3.6](upgrade-3.7.md).

## Using BPMNClient as a service

```ts
const client = new BPMNClient(host, port, apiKey);
// acts as the service account: the user a call names is ignored (unless API_IMPERSONATION=true, until 4.0)
let response = await client.engine.start('Buy Used Car', { caseId: 1050 });
```

For work done as a user, call API v3 with a token for that user.

## Access Control Rules

bpmn along with Camunda Extensions, provide adequate means of defining access Rules:

### Task Assignment
The following properties can be defined for each `User Task`


| Property| Description|
| ------------ | -------------- |
| assignee | defines the userName to perform the task   |
| candidateUsers | defines potential users that can perform the task|
| candidateGroups | defines potential userGroups whose members can perform the task|
| dueDate    | Date the task is due|
| followUpDate    | Date to follow up|
| priority        | Task priority |

Values provided in the model editor, can be static string or an [Model Expressions](scripting.md#model-expressions)

`assignee`, `candidateUsers` and `candidateGroups`, and the lane's group (below), are applied by bpmn-web's Assignment
add-on as the task starts; the engine by itself sets only `dueDate`, `followUpDate` and `priority`
([Where assignment is done](assignment-policies.md#where-assignment-is-done)).

A task can instead name an [assignment policy](assignment-policies.md): a decision table, kept with the models,
whose first matching rule assigns it when it starts.

#### Process Initiator
You can define the variable name for the instance initiator 

![BPMN Editor Initiator](images/initiator.PNG)

This will assign the userId of that started the process
```
    console.log(data.starterUserId)
```
## Lane as a role

A user task in a lane is offered to the group of the lane's name too (its `candidateGroups` get the lane's name), with
bpmn-web's Assignment add-on on.

### BPMN Editor

![BPMN Editor Assignee](images/Assignee1.PNG)

At the start of the userTask the designer values are evaluated into the instance item (by the Assignment add-on).

These fields can accept the following:

- A string value

- JavaScript expression `$(this.data.requester)`

- A call to the application's services, `$(appServices.getSupervisorUser(this.data.requester))`: when it returns a
  promise, the value it gives is used

![image](https://github.com/ralphhanna/bpmn-server/assets/11893416/88299e86-dd9d-4fb0-9324-9209904ef881)

For example: variable data.dueDate is copied into item.dueDate 


## Manual Assignment

An application can provide a UI to allow users to assign tasks to others, this can be done through the `assign` method,
`assign(itemQuery, data, assignment, userName)`:

```

    const assignment = {assignee: 'user3', candidateUsers: ['user4','user5'],dueDate: new Date()};
    const newData={var1:650};


    response = await server.engine.assign({ id: instanceId, "items.elementId": 'task_Buy' }, newData, assignment, user.userName);
```

Through `BPMNAPI` the user comes last: `api.engine.assign(query, newData, assignment, user)`.

## Access Control Enforcement

### Security Rules

The security rules are on unless `.env` turns them off: `ENFORCE_SECURITY=false`, or `REQUIRE_AUTHENTICATION=false`.
A new application's `.env` has both `true`.
### When security checks are bypassed

- A user in the `ADMIN` or `SYSTEM` group has privileged access according to the engine's access-control checks.
- For a `SecureUser` created without an explicit `enforceSecurity` override, the engine disables task access checks when **either** `REQUIRE_AUTHENTICATION=false` **or** `ENFORCE_SECURITY=false` is set in the environment. This decision is made when that user is constructed.
- `new SecureUser(userInfo, { enforceSecurity: true })` explicitly enables security checks for that user, regardless of the environment default.

!!! warning "Production security"
    Set **both** `REQUIRE_AUTHENTICATION=true` and `ENFORCE_SECURITY=true` for a network-accessible application. The host must authenticate callers and pass a trusted principal; never let an untrusted client choose privileged groups or use `SystemUser`. See the implementation in `packages/bpmn-server/src/API/SecureUser.ts`.
   
### What a user may see and complete

With the rules on, a user's calls through `BPMNAPI` find only the items they may see. A waiting item is seen by:

1. anyone, when it has no `assignee`, no `candidateUsers` and no `candidateGroups`;
2. its `assignee`;
3. a user named in its `candidateUsers`;
4. a member of a group in its `candidateGroups`.

Administrators (`ADMIN`, `SYSTEM`) see every item of their tenant.

**Completing a task (`api.engine.invoke`):** a task given to someone (its `assignee`) is completed only by them or an
administrator (`SecureUser.canInvoke`); anyone else is refused with `NOT_ASSIGNEE` (403 in the API), even a candidate
who sees it: they claim it first. A task given to no one is completed by anyone who sees it (its candidates; anyone,
when it has none). Before 3.9.3 anyone who saw a task completed it. **Assigning it (`api.engine.assign`)** is allowed on
any item the user sees.

To refuse more, an application listens to the API's `pre-action` event. It is fired before each action, once for each
waiting item the call's query found (`context.action` is `complete`, `claim`, `assign`, `restart`, `start` or
`events`, with `context.user`, and `context.item` and `context.instance` for an action on an item), and a listener that
throws refuses the call with its error:

```ts
// a task given to no one: only its candidate groups' members, not anyone who sees it
server.listener.on('pre-action', (context) => {
    const groups = [].concat(context.item?.candidateGroups ?? []);
    if (context.action === 'complete' && !context.item.assignee && groups.length
        && !groups.some(g => context.user.userGroups.includes(g)) && !context.user.isAdmin())
        throw new Error('Only a member of ' + groups.join(', ') + ' may complete this task');
});
```

bpmn-web's [security policies](add-ons/security.md) (Access Control, part of the Policies add-on) listen to it, and
decide per case who may claim, complete, assign or restart.

## Searching for Assignment Data

`api.data` provides a method [api.data.getPendingUserTasks](api/interfaces/IAPIData.md#getpendingusertasks) that User Task that a User has access to.

Alternativly, to search for specific items for a particular user or group:

```

    var res = await server.dataStore.findItems(
        {
            "items.status": "wait", "items.elementId": "task_Buy",
            "$or": [
                {"items.candidateUsers":"user5"},
                {"items.candidateGroups":"group1"},
                {"items.candidateGroups":"group2"},
                ]

        }
    );
```

The above will return all items Buy Tasks in wait state assigned to 'user5' or 'group1' or 'group2'

If you have selected to enforce Security Rules, the above will by automatically done for you.

### bpmn-web: sign-in and the security settings

**A new application** (`npx bpmn-server init`) has sign-in and the security rules on: its `.env` has

```
REQUIRE_AUTHENTICATION=true
ENFORCE_SECURITY=true
```

`init --no-auth` writes both `false`, for development on your own machine only; the dialog itself never asks, and
switches both on. Either setting left out of `.env` counts as on.

**An application made before 3.6** may have both `false` in its `.env`: set them to `true` before anyone else can reach
it. In production (`NODE_ENV=production`), `REQUIRE_AUTHENTICATION=false` stops the server at start unless
`ALLOW_INSECURE_NO_AUTH=true`.

**The first administrator**: a server with no users makes `admin` the first time it starts, with a password it makes up and
prints once, where it runs; nothing is written to `.env`. `ADMIN_PASSWORD`, set before that first start, chooses it instead.
There is no admin/admin, and no page that asks for the administrator. See [The first start](setup.md#the-first-start).

**What each role may do** is a table on **Dashboard > Settings > Security**: a row for each role, `PUBLIC` (not signed in),
`User` (anyone signed in), `SYSTEM` (the server itself) and the application's own, and a column for each permission:
**User** (start the workflows it may, work its own tasks), **Designer** (design models) and **Administrator** (manage users,
roles, credentials and the settings). An administrator ticks a cell and it is saved to the application's
[`app-contract.json`](app-contract.md) and takes effect at once, for the pages, the APIs and the engine alike. A role the
contract does not mention keeps the server's default for its name (`ADMIN`, `SYSTEM`, `DESIGNER`); one it mentions decides for
itself, so a role can be given Administrator or have it taken away. A save that would leave no role an administrator is
refused. An application that declares its roles with a `describe()` delegate instead of the file shows the table read-only.

### A public demo

To let the public try a bpmn-web server, turn administration off:

```
DISABLE_ADMIN=true
```

With it, nobody can reach the administration pages (`/dashboard/admin`, `/admin`, impersonating another user,
deleting instances, resetting data, backup, restart) or the `/admin/api` and `/admin/api2` REST APIs. That
includes administrators, and it holds even with `REQUIRE_AUTHENTICATION=false`; those pages and APIs answer 404.
Everything else works as usual. To administer the server, use its console (`npm run cli`) on the machine.

A safe demo setup:

```
REQUIRE_AUTHENTICATION=true
ENFORCE_SECURITY=true
DISABLE_ADMIN=true
```

- Visitors sign up (`/signup`) and sign in. A new account has no groups: it can start processes and work
  on its own tasks, but it cannot design models or administer anything.
- Do not give visitors the `DESIGNER` group, and do not run a demo with `REQUIRE_AUTHENTICATION=false`.
  Without authentication, every visitor is a designer. Models contain scripts, and scripts run inside the
  server process with its permissions: whoever can save a model can run code on the server.
- To let visitors write and run their own models, also set `DEMO_MODE=true`, which sets these
  ([each can be set by itself](#what-runs)):
    - Scripts and expressions run in a sandbox (QuickJS, a JavaScript engine compiled to WebAssembly). They
      have no access to Node.js, files, the network or the server's objects, and each one stops after 200 ms.
      Calling `appServices` from a script returns `undefined`.
    - Timers are disabled so they do not keep the server busy. A timer event waits until it is invoked, and
      no process starts on a timer.
    - Service tasks do not run: they end with no output.
    - Each of these says so in the run's decisions (the Test tab's "Why").
- Run the demo on its own machine or container, with its own database. Give it no secrets it does not need
  (no SMTP account, no API keys of other systems), and reset its database on a schedule.
- Set `API_KEY` and `ADMIN_API_KEY` to long random values, or leave `SERVE=ui` so that only the web pages
  are served.

#### What runs

Each of these is a setting of its own, and says what it changes. `DEMO_MODE=true` only gives them other values when they
are not set; one that is set wins.

| Variable | Default | With `DEMO_MODE=true` | What it does |
|---|---|---|---|
| `SCRIPT_SANDBOX` | `false` | `true` | `true`: scripts and expressions run in a sandbox ([Where scripts run](scripting.md#where-scripts-run-in-the-server-or-in-a-sandbox)). |
| `SCRIPT_SANDBOX_SERVICES` | `true` | `false` | With the sandbox, `true`: a script's calls to `appServices` and `appUtils` run, so those must be safe for whoever writes a model to call. `false`: they run nothing and return `undefined`. |
| `TIMERS` | `true` | `false` | `false`: a timer event waits until it is invoked, and no process starts on a timer. |
| `SERVICE_TASKS` | `true` | `false` | `false`: service tasks and connectors call nothing and end with no output. |

Signing up has settings of its own:

| Variable | Default | What it does |
|---|---|---|
| `SIGNUP_VERIFY_EMAIL` | `false` | `true`: signing up sends a verification email (`SMTP_USER`, `SMTP_PASSWORD`), and `SIGNUP_GROUPS` come once it is verified. |
| `SIGNUP_GROUPS` | none | The user groups of an account that signs up, separated by commas. `DESIGNER`: it can design. |
| `SITE_URL` | the request's | The address links in emails use. Set it on a public server. |

### Sign in with Google

With `GOOGLE_CLIENT_ID` set (an OAuth client id from Google Cloud: a *Web application* client whose *Authorized
JavaScript origins* list this site, such as `https://try.omniworkflow.com`), the sign-in and sign-up pages offer
Google's button. The server checks the ID token Google gives the browser (Google's signature, this client id, not
expired, a verified email) and signs in:

- the account already linked to that Google account;
- else the account with that email address, which is then linked (its groups stay as they are);
- else, unless `DISABLE_SIGNUP=true`, a new account: its user name from the email (`ann.lee@gmail.com` → `ann.lee`), its
  groups `SIGNUP_GROUPS`, no password.

With `GUEST_ACCESS=viewer` a visitor who has not signed in sees what a designer sees and runs models, but saves nothing:
the catalog's Simulate, a model's scenarios (with their recording and debugger) and a policy's or a decision's tests
run; saving, importing or deleting a model, starting a case and anything else that is not looking or running ask them to
sign in. A try site sets both, with `SIGNUP_GROUPS=DESIGNER`: visitors look and run, and signing in with Google lets
them design.

## Handling Access Control

Here is a typical flow of a Process:

1. User1 will `Start` Process `Request Vacation`
2. System will store the initiator as `item.data.requester='User1'` 
3. Since Task Request has `assignee=item.data.requester`, it is User1's: other users do not see it (unless it is also
   offered to them), so they can not complete it
4. Once Task Request is completed by User1 , Task Approve will be created.
5. `Task Approve` Need to be assigned to the requester supervisor: in the model editor, its `assignee` field is
   `$(appServices.getSupervisor(this.data.requester))`. A service that returns a promise (one that reads a database)
   is waited for. A start listener that sets `item.assignee = appServices.getSupervisor(...)` would set the promise,
   not the name: a script can not `await` ([Scripting](scripting.md#model-listeners)).
6. To tell the supervisor, a [notification policy](notification-policies.md) names who is told what as the task is
   assigned.

### Filtering data for Security:
```ts
    let pending = await bpmnAPI.data.findItems({ "items.status": 'wait', "items.type": 'bpmn:UserTask' }, user); 
```
or
```ts
    let pending = await bpmnAPI.data.getPendingUserTasks({}, user);

```
will return all pending tasks that the user is **AUTHORIZED TO SEE** 
To See only Tasks Assigned to User
```ts
    let pending = await bpmnAPI.data.getPendingUserTasks({'items.assignee':user.userName},user);
```
or you can use filter for the items to check `item.assignee`


# Security 
In general Application Security deals with the following topics:

- [User Identification and Authentication](#User-Identificaiton-and-authentication)

- [Access Control Rules](#Access-Control-rules)

- [Access Rules Enfocement](#access-control-enforcement)

# User Identification and Authentication

The engine (bpmn-server) does not sign anyone in: the calling application authenticates the user and tells the engine who it is. bpmn-web, the web application on top of it, signs users in with its own accounts (or your application's, through a user manager) and enforces the security rules for its pages and its APIs.

Every API call names the user it runs for: a principal your application built after authenticating the user
(since 3.x, a call without one is refused; there is no default user).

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
const client = new BPMNClient(url, apiKey);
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

Values provided in the model editor, can be static string or an [Model Expressions](scripting.md#ModelExpressions)

A task can instead name an [assignment policy](assignment-policies.md): a decision table, kept with the models,
whose first matching rule assigns it when it starts.

#### Process Initiator
You can define the variable name for the instance initiator 

![BPMN Editor Initiator](images/initiator.PNG)

This will assign the userId of that started the process
```
    console.log(data.starterUserId)
```
## Pool as a role

BPMNServer allows you to define pools and using the pool name as userGroup

### BPMN Editor

![BPMN Editor Assignee](images/Assignee1.PNG)

At the start of the userTask the designer values are evaluated into the instance item.

These fields can accept the following:

- A string value

- JavaScript expression `$(this.data.requester)`

- JavaScript Async function call `$(return services.getSupervisorUser(this.data.requester))`

![image](https://github.com/ralphhanna/bpmn-server/assets/11893416/88299e86-dd9d-4fb0-9324-9209904ef881)

For example: variable data.dueDate is copied into item.dueDate 


## Manual Assignment

An application can prove a UI to allow users to assign tasks to others, this can be done throught the 'assign' method:

```

    const assignment = {assignee: 'user3', candidateUsers: ['user4','user5'],dueDate: new Date()};
    const newData={var1:650};


    response = await server.engine.assign({id: response.id , "items.elementId": 'task_Buy' },newData,userId,assignment);
```

# Access Control Enforcement

## Security Rules:

The security rules are on unless `.env` turns them off: `ENFORCE_SECURITY=false`, or `REQUIRE_AUTHENTICATION=false`.
A new application's `.env` has both `true`.
### When security checks are bypassed

- A user in the `ADMIN` or `SYSTEM` group has privileged access according to the engine's access-control checks.
- For a `SecureUser` created without an explicit `enforceSecurity` override, the engine disables task access checks when **either** `REQUIRE_AUTHENTICATION=false` **or** `ENFORCE_SECURITY=false` is set in the environment. This decision is made when that user is constructed.
- `new SecureUser(userInfo, { enforceSecurity: true })` explicitly enables security checks for that user, regardless of the environment default.

!!! warning "Production security"
    Set **both** `REQUIRE_AUTHENTICATION=true` and `ENFORCE_SECURITY=true` for a network-accessible application. The host must authenticate callers and pass a trusted principal; never let an untrusted client choose privileged groups or use `SystemUser`. See the implementation in `packages/bpmn-server/src/API/SecureUser.ts`.
   
### User can View/Assign Item if:

-1. Item has no restrictions if (Assignee==null and CandidateUsers == null and CandidateGroups==null)

-2. User has a group indicated in item.CandidateGroups 
  
### User can Execute Item if:

-1. User is the Assignee
   
### Scenarios:

-1. User is Assignee

 --  Can Invoke/Complete Task

 --  Can Assign to another User

-2. User is not Assignee but Can View (see rules above)

-- Can Assign Task to either another user or self (Take Task)

-- Then User can Invoke Task
 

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

-- check following if covered here

### Demo Application Authentication and Security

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

With `GUEST_ACCESS=viewer` a visitor who has not signed in sees what a designer sees but changes and runs nothing: saving,
running or anything else that is not looking asks them to sign in. A try site sets both, with `SIGNUP_GROUPS=DESIGNER`:
visitors look, and signing in with Google lets them design.

## Handling Access Control

Here is a typical flow of a Process:

1. User1 will `Start` Process `Request Vacation`
2. System will store the initiator as `item.data.requester='User1'` 
3. Since Task Request has `assignee=item.data.requester` only `User1` can invoke this task
4. Once Task Request is completed by User1 , Task Approve will be created.
5. `Task Approve` Need to be assigned to the requester supervisor
    A Javascript event trigger on `start' will determine the supervisor userName and assign it the task
```ts
    item.assignee=appServices.getSupervisor(item.data.requester);
```
    Assuming appServices class contain such an async method that my call MongoDB
    Alternatively; in the model editor 
        `assignee` field `$(appServices.getSupervisor(this.data.requester))`

7. To `Notify` the supervisor user, a JS trigger will invoke `notify` function

### Filtering data for Security:
```ts
    let pending = await bpmnAPI.data.findItems({ "items.status": 'wait', "items.type": 'bpmn:UserTask' }, user); 
```
or
```ts
    let pending = await bpmnAPI.data.getPendingTasks({}, user); 

```
will return all pending tasks that the user is **AUTHORIZED TO SEE** 
To See only Tasks Assigned to User
```ts
    let pending = await bpmnAPI.data.getPendingTasks({'items.assignee':user.userName},user); 
```
or you can use filter for the items to check `item.assignee`


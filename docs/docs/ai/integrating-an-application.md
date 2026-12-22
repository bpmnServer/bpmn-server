# Integrating an application with OWF: a guide for an AI agent

You are given two folders and asked to make them work together: the **application** (a business application: its users, its
data, its pages, its API) and the **OWF host** (a bpmn-web server: models, connectors, the application's contract). They run
**side by side**, as two servers. Nothing of one is inside the other. This page is how to do it.

The work is in **two parts**, done in this order; each is useful on its own. Do the part you are asked for; if you are asked for
neither, do Part 1.

| Part | What | Done when |
|---|---|---|
| **1. The services** | OWF calls the application: the operations the models need (people, managers, records, delivery), as connectors to the application's API | The models' tests (`npm test`) pass with the stubs of those services removed, and a case of each chosen model runs from start to end in OWF's own pages. People can already work the cases there |
| **2. The pages** | The application sends people to OWF's own pages (a task, a start form, a case) and keeps its own lists and navigation | The browser test passes |

Read [Building workflows with an AI agent](building-workflows.md) for the models themselves; this page is only the integration.

## The rules

1. **The application owns** its sign-in, its navigation and lists, its business data and sending notifications (`notify`: email or anything
   else). **OWF owns** the models, the cases, who is given each task, and every page where a person works a case (a task's form, a start
   form, a case), which the application embeds by [handoff](../handoffs.md); it checks a form on completion.
2. **No keys in files you write.** A key (the service key `API_KEY`, a connector's `HR_SERVICE_KEY`-like key, `SECRETS_KEY`,
   a session secret) is put in `.env` by a person. Write `.env.example` lines and say which keys are needed; do not invent, print
   or commit a real one. The OWF host's settings are changed by a person; you read them.
3. **The browser never holds the service key or a token.** The application's *server* asks OWF, and its pages call the
   application's own address.
4. **No events and no polling.** After a person completes or starts something, the application reads the answer and sees the
   next task. OWF does not push, and the application does not poll.
5. **Do not change `bpmn-server` or `bpmn-web`.** They are packages you use. Your changes are in the two folders.
6. **Reach the two servers by different host names** on one machine (`localhost` and `127.0.0.1`): a browser shares cookies by
   host, not port, and both keep a session.
7. **This is the side-by-side way, not the embedded one.** [Integration, step by step](../integration/integration-guide.md)
   also describes an *embedded* way (its section A: OWF inside the application's own server). Do not follow section A here:
   nothing of OWF goes inside the application. This page is the method.
8. **Every call says who the request is for.** When OWF calls the application, the call carries the person the request is for (or
   `SYSTEM`) in `X-OWF-On-Behalf-Of`, with the connector's key: the application trusts the header only with the key, and a service method
   passes `context.user` on (`{ actingAs: context.user?.userName }`). When the application calls OWF for a person, it uses a token for the
   person who is signed in, never the service key; the key alone is for what no person started.
   **The `userName` is the one the person signs in with** in the application (what they type to sign in; an application that signs in by
   email has the email), and the same one its user operations return (`managerOf`, `getEmployee`): never a display name or a generated id,
   and never a second name made for OWF. A model's `requester`, an assignee and a manager are all that one name. Nothing else about identity is
   passed (what the application records is its own business). See [Connectors](../connectors.md#who-each-request-is-for).
   **Pass the request's trace on.** Each call OWF makes to the application carries `traceparent` and `X-Correlation-Id` (.NET's activity picks `traceparent`
   up by itself): keep it in the application's logs. When the application calls OWF it sends the same two on the call it is serving (a .NET `HttpClient` does
   with tracing on), and puts OWF's `X-Correlation-Id` response header, and an error's `error.correlationId`, in its own error messages: a failure is then
   one id to look up on both sides. The id only identifies a request; it decides nothing.

# Part 1: the services (OWF calls the application)

No screens here. People work the cases in OWF's own pages (its Start list and its task list) while the application's own are not built.

## What OWF may need from the application

OWF knows nothing of the application's business: its people, its records, its rules. A model gets them by **asking the
application**. Before you write anything, find out what the models ask for, and check that the application can answer. For each
model (the ones that exist, and the ones you are asked to build), list what it needs from this table:

| OWF needs | Why | The application provides it as | OWF side |
|---|---|---|---|
| **Roles**: the names of the roles (groups) people have | A lane or a candidate group in a model is a role; who may start and who is offered each task follows | The list of its roles, and each person's roles when it asks for their token (`groups`) | `roles` in `app-contract.json` (a lane that is not one is a model check's warning) |
| **User queries**: who a person is, who is their manager, who is in a role or a department, find a person by what is typed | To give a task to someone in business terms (the requester's manager, anyone in HR), to fill a form's choice with people, to show who | Read operations: get a user by `userName`; search users (text, role, department); the manager of a user; the users of a role | A connector operation (`hr/getEmployee`, `hr/searchEmployees`), called by a service task, a form's `<owf:lookup source="connector:hr/searchEmployees">`, or a function of the delegate (`appServices.managerOf(userName)`) that calls it |
| **Services**: the application's business operations a process performs | Read what a decision or a task needs (departments, balances); do what the process decides (record the leave, create the assignment, close the order) | Operations with a stable `operationId` and, in the contract, whether each only **reads** or **writes** | A service task naming `<connector>/<operationId>`; `expressions` in the contract with `"effect": "read"` or `"write"` (a decision table may only read) |
| **Delivery**: telling people (email, a message, its own inbox) | OWF decides who is told and what; sending is the application's | One write operation that takes who, a subject and a message (`notifyUsers`) | The delegate's `notify` calls it; OWF does not send email |
| **Pages**: the forms the application draws itself | A task or start form that is the application's own | Its pages, by address, that take identifiers only (`?instance=&item=`) and read and complete the task through API v3 | `pages` in the contract; `camunda:formKey` in the model |
| **The sign-in of a person**: a stable user name, and their roles | OWF acts as that person, and assigns to them by name | Its own session; its back end asks OWF for a token for them | Nothing: OWF takes the user name and groups the application gives |

For a model such as *Leave Application* to run end to end the application needs a way to ask a user's manager, the list of departments
and employees, a write that records an approved leave, and a delivery. **Say which of these the application lacks, and add them**
(each as an operation with an `operationId` in its OpenAPI document, read or write said), rather than putting the application's rules
in the models or a model's script.

Rules for what you add to the application:

- **Operations, not tables.** Each takes the few inputs it needs and answers what a model needs. Do not give OWF the database.
- **A read never changes anything**; a write names what it changes. A model checks the contract: a decision may call only reads.
- **The application decides what a person may see**: a call from OWF carries the OWF host's key, not a person. Return only what a
  model should have, and take the person's name as an input where the answer depends on who is asking.
- **Stable names.** A model names an operation by its `operationId`; renaming one breaks the models that call it.

## What to do

### 1. Read both folders

- **The application:** how people sign in and what *groups or roles* they have; its API (is there an OpenAPI document? does
  every operation have an `operationId`?); what it notifies and how.
- **The OWF host:** `processes/` (the models and their `.feature` files), `connectors/`, `app-contract.json`, `.env.example`,
  its configuration and delegate; run `npm run verify` and read what it says. Where they are depends on what the host was
  made from (`bpmn-server init`):

  | Host made with | Configuration, delegate | `npm test` (the models' `.feature` files) | `test/services/` (the services' scenarios, step 4) |
  |---|---|---|---|
  | `init --sample` (the sample application) | `settings/config.ts`, `delegates/` | yes | no |
  | `init` (the default: the Hello application) | `src/config.ts`, `src/appDelegate.ts` | no | yes |

  Where the host has no `npm test`, run its models' tests on the Design dashboard (**Run all tests**) or with
  `POST /api/v3/models/<name>/test`. Where it has no `test/services/`, the runners are in the Hello template,
  `node_modules/bpmn-server/templates/minimal/test/` (`app.ts` imports `../src/config.js` and `../src/appDelegate.js`:
  point it at the host's own). Say in your report which of these you used.

Write down, before changing anything, what the models need from the application (the table above): its roles, the user queries
and services each model asks for and which of them the application already offers, and the delivery.

### 2. OWF calls the application: a connector

- Make sure the application **publishes an OpenAPI document** (usually `/api/<name>/openapi.json`) with an `operationId` on each
  operation a model will call. If it does not, add one: a model names an operation as `<connector>/<operationId>`.
  OWF must be able to **read the document**. Either the application serves it with no credential (it describes the API and holds no
  data: an application whose every route needs a sign-in, a fallback authorization policy, answers `401` for it, so allow that
  route anonymously), or it accepts the connector's key on it, and the person gives that key and its header when making the
  connector (the contract card's *Its document needs a key*: it reads the document with it and keeps it as the connector's key).
  A call to the document's address must return it, following a redirect (`curl`, with the key if it needs one).
- Declare it in the OWF host's `app-contract.json`: `"apis": [{ "id": "hr", "openapi": "/api/hr/openapi.json" }]` (a path: the host
  is in `.env`, see [An address is never written in the contract](#an-address-is-never-written-in-the-contract)).
- Make the connector from that document with the Settings page's **contract card**: *Application to integrate* (its name and its
  document's address), then *Make connector* and *Test*. In the OWF host's console (`npm run cli`) `coa` adds one and `cot` tests it.
  **Do not write start-up code in the host that makes or refreshes the connector**: it is a second way that disagrees with the card
  (a different address, a different key) and hides which one is wrong. The connector is made once, by the card.
- The application must **accept the connector's key** (for example header `x-hr-key`, `HR_SERVICE_KEY`) on the operations OWF calls,
  from the OWF host only, and the person gives that key on the card. Tell the person which `.env` lines to set in both folders.

**Where it went wrong before: check each of these, with a command, before you say Part 1 works.** Run them against the running
application; put the key in an environment variable of your shell by reading it from `.env`, never print it.

1. **The document is open and has the operations.** `curl -i <host>/<path of the document>` answers `200` and JSON with no key and
   no sign-in (not a redirect to a sign-in page, not `401`). List its `operationId`s: every operation a model will call has one, and
   they are unique. An application's own generated document often has none: add them (in .NET, `.WithName("listEmployees")` on the
   endpoint, or serve a document of the operations OWF may call).
2. **The path is the whole path, the host is only a host.** An application served under a path (`/hr`, a base path) has the document
   at `/hr/api/openapi.json`: that is what the contract's `openapi` holds. `<ID>_URL` in `.env` is the host alone,
   `http://localhost:3005`, with no path: a path in both is joined twice (`/hr/api/hr/api/...`). The connector's base address is the
   operations' root (`http://localhost:3005/hr/api`), which *Make connector* works out from the document's address.
3. **The key is checked, and a missing key is loud.** The operations OWF calls (a route group of their own, such as `/api/owf/...`,
   apart from the application's signed-in API) answer `401` with no key or a wrong one, and `200` with the right one. Test all three
   with `curl`. If the application's key is not set it must say so at start-up (and answer `503` naming the missing setting), and its
   start script must load `.env`: an unset key reads as a silent `503` on every call. The same value is in the application's `.env`
   and the OWF host's `.env`, and the card holds it as the connector's key.
4. **One connector, the right one.** A connector file left from an earlier try (another address, another port) answers with that
   server's errors (a `302` to a sign-in page, a `401`): delete it on the card and make it again from the document.
5. **The application's names are the models' names.** Lanes, candidate groups and `roles` in the contract are the application's own
   role names; do not make aliases in the application. If a model uses another name, rename the model's group to the application's
   role (the Roles page: *Add*, *Rename to*), then change the `.feature` files that log in with the old name.
6. **The order.** The application is up before *Make connector*; after any change to its operations, *Refresh* the connector, then
   *Test* each operation the models call.

### 3. The models and the contract

- A model **calls the application** with a service task naming `<connector>/<operationId>` (inputs by parameter name).
- A lane or a candidate group is a **role of the application**; list them in `app-contract.json` `roles`.
- Say what a model asks of the application in `app-contract.json` too: `expressions` with each function's `effect` (`read` or
  `write`) and its parameters, so a check can find a model that calls one that is not there.
- Do not change a model unless you are told to.

### 4. Make the services real, one at a time

A service is **pending** while a model names it and nothing answers; **stubbed** while only a scenario answers it (`@stub service:<name>`);
**implemented** when a connector operation or the host's delegate does. Take them in turn:

1. write the operation in the application (and in its OpenAPI document);
2. point the model's service task at `<connector>/<operationId>`;
3. remove that service's `@stub` from the scenarios that stubbed it only for convenience, and run `npm test` in the OWF host: the scenario
   must now pass **on the real service**.

Keep a stub where the scenario exists to simulate something the real service will not do on demand (HR refuses the record): that is its
point. A service you could not implement stays stubbed or pending: say so.

**Try each service on its own, before any model.** In the OWF host's console, `sv <service> [JSON input]` calls one of the application's
services the way a service task does, with no model and no case, and prints its answer, or its error, and the time it took:

```sh
npm run cli -- sv managerOf '{"userName":"david.kim"}'
npm run cli -- sv recordLeave '{"requester":"david.kim","LeaveType":"Annual","StartDate":"2026-12-01","EndDate":"2026-12-03","days":3}'
```

It calls the real service and the real application: the whole setup is a test environment with test data, so a service that writes
may be tried. Do it for every service the models name, with an input that works and one the application must refuse (a refusal is a
`bpmnError` such as `RecordFailed`, shown as failed with that code), then run the models. A service that checks its input itself
before calling the application hides what the application would say: let the application decide. Exit code 1 when it failed.

**Keep those tries as scenarios, in Gherkin.** A Hello host has `test/services/services.feature` (a sample host does not: see step 1): each scenario calls one service with `@call service:<name> as :<answer>` (a method of the services, or a connector's operation as `hr/listEmployees`), its input a table or a JSON doc string, who it is for `Given user:<userName> @login` (the one the person signs in with; none: SYSTEM), and checks what came back: `@check :answer ok is true`, `output.userName is "..."`, `error.code is "HTTP_403"`. Add one for each try above, the input that works and the one that is refused, and run `node --import tsx --test test/services.features.ts` (`--test-name-pattern <words>` for some). `test/services.test.ts` is the same in TypeScript, for those who prefer it. A service that reads `context.instance` fails there: it is called with no case, so it must not need one. Report which scenarios passed, failed or were not run.

### 5. Check it works

`npm run verify` reports no errors and the models' tests pass (`npm test`, or as step 1 says where the host has none). Then start both servers (the application first: the connector is made from its
document) and, in OWF's own pages, run one case of each chosen model from start to end: it ends with the data its scenario expects. The
contract card shows each API *connected*.

### 6. Report

Say what you changed in each folder, which services are implemented, stubbed or pending, which keys and `.env` lines a person has to
set, what you did not do and why, and how to run and test it. Do not say it works unless you ran it.

## An address is never written in the contract

`apis` and `pages` hold paths (`/api/hr/openapi.json`, `/hr/forms/assignment`); the host is in `.env` as `<ID>_URL` (`HR_URL=http://localhost:3300`
for the API `hr`), which you add to `.env.example`. The agent starts servers on free ports, so a port is never fixed in a file that is committed.

# Part 2: the pages (the application sends people to OWF)

Only when you are asked for the screens, and after Part 1 works. **OWF draws every page where a person works a case**: a task's form, a
process's start form, and a case. The application does **not** build forms, a form renderer or a case page. It **hands the person
off** to OWF's page ([Handoffs](../handoffs.md)) and takes them back when they are done. What is on those pages is the model's and
OWF's: its fields, lists and lookups, the field rules, the instructions and the confirmation the model's documentation says, a field
shown only when it has something to show, the case's diagram and Simulate. A new model, field or rule needs no new code in the application.

## What the application does

| | |
|---|---|
| **Signs the person in**, and knows their roles | Its own session; the handoff and the token carry their `userName` and `groups` |
| **Keeps its own navigation**: To do, Start, My cases | A list is **data**: one line each (its label, its status, when), read from API v3 as the person. It draws no form and no case |
| **Sends the person to OWF's page** | A line's click is a route in the application's back end that asks OWF for a handoff and redirects the browser to its link |
| **Takes them back** | `returnTo`: the application's page, with `?instance=` after a start. It reads the result there and shows what is next |

| OWF's page | Handoff page | Opened from |
|---|---|---|
| a task's form, with its instructions, and its confirmation after | `{ "type": "task", "id" }` | a line of To do (`GET /api/v3/tasks`) |
| a process's start form | `{ "type": "start", "process", "startNodeId" }` | a line of Start (`GET /api/v3/processes/startable`) |
| a case: the diagram, Simulate, the steps, the items | `{ "type": "instance", "id" }` | a line of My cases (`GET /api/v3/instances`), in a frame |

A model that names **the application's own page** (`camunda:formKey="/forms/assignment"`) is the exception: that page is the
application's, opened at that address with identifiers only (`?instance=&item=`); it reads and completes the task through API v3 as
the person. A handoff for such a task answers 409. Use it only where a model asks for it.

## The screens the application needs

| Screen | | Fed by | Notes |
|---|---|---|---|
| **To do** | required | `GET /api/v3/tasks` (waiting tasks the person is assigned or offered; `?status=completed` for what they did) | Claim an offered task: `POST /tasks/{id}/claim`. Each line opens OWF's task page by handoff |
| **Start** | required | `GET /api/v3/processes/startable` | A button on To do listing what the person may start; each opens OWF's start form by handoff |
| **My cases** | recommended | `GET /api/v3/instances` (newest first, a page at a time: follow `next`) | A line for each: what it is, its status, when. A click opens the case in a frame by handoff |
| **Notifications** | the application's | its own inbox, fed by its `notify` | OWF decides who is told and what; the application delivers and shows it |

Lists are **dynamic**: read each time, never written into the application. The application shows only the models the contract chose
(`GET /api/v3/application` answers the contract, its `models` included): filter the start list and the tasks to them. OWF applies
the person's rights: show what the call returns, and do not decide again who may see what.

**Not available to the application:** the model editor, Settings and the administration pages. They are OWF's, for designers and
administrators who sign in to OWF directly. **Not built yet as handoff pages:** a list of the person's work and a list of their cases;
the application draws those two lines from the data above.

**More screens.** The person who asks may want screens beyond these (a dashboard, a directory, a page of the application's own): they add a line
for each to the prompt they give you. Build those from API v3 too, after the required ones, and say so in your report.

**Done means** the required screens work for an ordinary person, not an administrator: sign in to the application, see the To do list,
open a task (OWF's page) and complete it, start a process from the start list, see the confirmation, and see the case move on. Run the
browser test below, and say which recommended screens you built and which you left.

## Where the API is described

- **The shapes** (paths, bodies, answers): the OpenAPI document, `GET <OWF address>/api/v3/openapi.json` while OWF runs (always the
  version you are running), and a copy, `openapi-v3.json`, if one of the folders you were given has it. It is large: query it
  (`jq '.paths | keys'`, then one path), do not read it whole. [API v3](../api-v3.md) is the same in prose; search it by heading.
- The published docs site shows the last release, which may be older than the OWF you run: prefer the two above.

## What to do

### 1. The application calls OWF: a token for the person, and a handoff

In the application's back end, **ask OWF for a token for the person signed in** (`POST /api/v3/tokens` with the service key,
`{ userName, groups }`), and call API v3 with `Authorization: Bearer <token>`: it acts as that person, under the models' rules. The
groups are the person's roles in the application; OWF refuses `SYSTEM`, `ADMIN`, `DESIGNER`. For another language or framework,
`bpmn-client`'s `BPMNClient3` does it (`service.as(user, groups)`). The browser never holds the key or the token.

To send the person to a page, the back end asks for a **handoff** with the service key (`service.handoffs.task`, `.start`, `.instance`)
and redirects the browser to the link it answers. It is good for one visit, and opens that page and nothing else.

### 2. Build the lists and the routes

In this order, each working before the next: **To do with its Start button**, then **my cases**. Each list line links to a route of the
application's that asks for a handoff and redirects; set `returnTo` to the application's page. Do not draw a form, copy a field rule, or
draw a case: OWF's page does, and its refusals are shown there.

### 3. Prove it

Run the browser test below.

### 4. Report

Say which screens you built and which you left, the browser test's result and evidence, which keys and `.env` lines a person has to set,
and what you did not do and why. Do not say it works unless you ran it.

## Prove it with the browser test

Do **not** write a browser test. OWF has one: `bpmn-web-e2e` replays the models' `.feature` flows (the tests `npm test` already runs)
through **the application's pages and the OWF pages they hand off to**, as ordinary people, and writes the evidence. You write its
config and make your lists testable. Its reference is [the browser test page](../e2e.md) (in an installed host,
`node_modules/bpmn-web/ai/e2e.md`, beside this guide): read it before you write the config.

1. **Install:** `npm install --save-dev playwright && npx playwright install chromium`, in the folder that holds `e2e/`.
2. **Configure:** write `e2e/e2e.config.json`: the servers to start (`command`, `cwd`, `env` with `{port:name}` and `{secret:name}` for free
   ports and throwaway keys, and the address that shows each is `ready`), your `baseUrl`, the login page's selectors, `users` (one
   user for each role a scenario names), `defaultUser`, the addresses of your routes that hand off to a start form (`{process}`) and
   a task (`{task}`), your `todo` page, `apiBase` (your proxy), and `contract` (the path to `app-contract.json`: it gives the chosen
   models and the flows to replay).
3. **Make your lists testable:** To do shows each waiting task by its label or name. OWF's pages already find a control by its
   field's id (`name`); a refused form shows each message OWF gave on the page.
4. **Run it:** `npx bpmn-web-e2e --config e2e/e2e.config.json`, and fix your pages until the scenarios in the contract's `tests` pass.
   Do not edit the `.feature` files or loosen the config to make one pass.
5. **Also check three things it does not:** the service key and any OWF token appear nowhere in a page, response or request the browser
   sees; with the application stopped OWF stays up, and with OWF stopped your pages show a message and do not crash; signing out
   ends the person's OWF tokens. Say how you checked each, or that you did not.

**Report** the run's last line (`N passed, N failed, N not run`), each NOT RUN scenario with the reason it gives, and the files of
`e2e/evidence/` (the runner writes `run.log`, a screenshot after each step and `servers.log`). A scenario with no line in `run.log`
was not run, whatever else is said. A NOT RUN because a scenario stubs services is expected; any other NOT RUN is a gap to say.

## Where the example has each piece

The example is not in the bpmn-server repository: it is a separate checkout, `owf-integration-demo`, with two folders,
`hrdemo2` (the application) and `sampleApp2` (the OWF host, made from the sample). Use this table only if you were given
it; otherwise the steps above are the method.

| | |
|---|---|
| The application's API and its OpenAPI document | `hrdemo2/server/routes.js`, `server/openapi.json` |
| Sign-in and its groups | `hrdemo2/server/userManager.js`, `server/users.js` |
| Its call to OWF (token, handoff routes, lists) | `hrdemo2/server/owf.js`, `server/index.js` |
| Its lists that open OWF's pages | `hrdemo2/src/pages/Workflow.jsx` |
| The OWF host's contract | `sampleApp2/app-contract.json` |
| The connector to the application | none to copy: it is made on the contract card (step 2). `sampleApp2/integration/hrConnector.ts` makes it in start-up code, which step 2 says not to write |
| The models | `sampleApp2/processes/` |

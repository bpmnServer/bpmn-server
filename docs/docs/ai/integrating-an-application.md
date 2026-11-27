# Integrating an application with OWF: a guide for an AI agent

You are given two folders and asked to make them work together: the **application** (a business application: its users, its
data, its pages, its API) and the **OWF host** (a bpmn-web server: models, connectors, the application's contract). They run
**side by side**, as two servers. Nothing of one is inside the other. This page is how to do it.

The work is in **two parts**, done in this order; each is useful on its own. Do the part you are asked for; if you are asked for
neither, do Part 1.

| Part | What | Done when |
|---|---|---|
| **1. The services** | OWF calls the application: the operations the models need (people, managers, records, delivery), as connectors to the application's API | `npm test` passes with the stubs of those services removed, and a case of each chosen model runs from start to end in OWF's own pages. People can already work the cases there |
| **2. The screens** | The application calls OWF: its To do, Start and task pages and forms, in its own look | The browser test passes |

Read [Building workflows with an AI agent](building-workflows.md) for the models themselves; this page is only the integration.

## The rules

1. **The application owns** its pages, its sign-in, its business data and sending notifications (`notify`: email or anything
   else). **OWF owns** the models, the cases, who is given each task, the forms it draws, and checking a form on completion.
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
   person who is signed in, never the service key; the key alone is for what no person started. Nothing else about identity is
   passed (what the application records is its own business). See [Connectors](../connectors.md#who-each-request-is-for).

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
  `settings/config.ts`, `delegates/`; run `npm run verify` and read what it says.

Write down, before changing anything, what the models need from the application (the table above): its roles, the user queries
and services each model asks for and which of them the application already offers, and the delivery.

### 2. OWF calls the application: a connector

- Make sure the application **publishes an OpenAPI document** (usually `/api/<name>/openapi.json`) with an `operationId` on each
  operation a model will call. If it does not, add one: a model names an operation as `<connector>/<operationId>`.
- Declare it in the OWF host's `app-contract.json`: `"apis": [{ "id": "hr", "openapi": "/api/hr/openapi.json" }]` (a path: the host
  is in `.env`, see [An address is never written in the contract](#an-address-is-never-written-in-the-contract)).
- Make the connector from that document: the Settings page's **contract card** has *Make connector* and *Test* buttons; in the OWF
  host's console (`npm run cli`) `coa` adds one and `cot` tests it; or write the start-up code that reads the document from the
  application's own address and makes the connector once (`sampleApp2/integration/hrConnector.ts` if the host has it). If the
  application is down at start-up, warn and go on: the host must not crash.
- The application must **accept the connector's key** (for example header `x-hr-key`, `HR_SERVICE_KEY`) on its API, from the OWF host
  only. Tell the person which `.env` lines to set in both folders.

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

### 5. Check it works

`npm run verify` reports no errors and `npm test` passes. Then start both servers (the application first: the connector is made from its
document) and, in OWF's own pages, run one case of each chosen model from start to end: it ends with the data its scenario expects. The
contract card shows each API *connected*.

### 6. Report

Say what you changed in each folder, which services are implemented, stubbed or pending, which keys and `.env` lines a person has to
set, what you did not do and why, and how to run and test it. Do not say it works unless you ran it.

## An address is never written in the contract

`apis` and `pages` hold paths (`/api/hr/openapi.json`, `/hr/forms/assignment`); the host is in `.env` as `<ID>_URL` (`HR_URL=http://localhost:3300`
for the API `hr`), which you add to `.env.example`. The agent starts servers on free ports, so a port is never fixed in a file that is committed.

# Part 2: the screens (the application calls OWF)

Only when you are asked for the screens, and after Part 1 works. The application draws every screen.

## Who draws the workflow forms

**The application draws every screen, the forms of tasks and start events included.** OWF draws a form itself only as a
**stopgap**, until the application has built its own. So build the application's own form for each task and start event, and use
OWF's pages only where you say, form by form, that you have not yet.

A form's fields come from API v3, as that person: a task's `form.fields` (`GET /api/v3/tasks/{id}`) and a start event's
(`GET /api/v3/processes/startable`): each has an id, a label, a type, a default, `required`, and a list's or lookup's choices
(`POST /tasks/{id}/choices/{field}`). Build **one reusable form renderer** in the application from them (text, number, date,
boolean, list, lookup), not one page per form: then a model's new form needs no new code. The page completes the task with
`POST /tasks/{id}/complete`, or starts with `POST /processes/{name}/start`, and shows the field errors OWF answers with (a 400
names the field and the rule).

| The model | Who draws it | Who checks it |
|---|---|---|
| **No `camunda:formKey`**: it lists the fields (`camunda:formData`) | **The application**, with the renderer above. Stopgap: OWF draws it from the fields and the person is sent to it by a [handoff](../handoffs.md) | **OWF**, when the task is completed: the field rules (`required`, `min`, `max`, a list's choices, a `validate` script), refused with the field's name |
| **`camunda:formKey="/forms/assignment"`**: the application's own page | **The application**, with its own look and pickers: it opens at that address with identifiers only (`?instance=&item=`), reads the task and its case through API v3 as the person, and completes it | **The application**: OWF accepts any data on completion, and has no field rules to check when the model lists none |

What is always the **application's**, whichever way: the person's **task list and "my work"** (`GET /api/v3/tasks`), the list of
**what they may start** (`GET /api/v3/processes/startable`), the navigation, and what happens after a form is done. What is always
**OWF's**: the model, the assignment, the case's data and security, the field rules, and the completion itself.

### Pages to migrate

Every page OWF draws for a person is a page the application replaces. OWF's address, what it shows, and what feeds the application's
own:

| OWF page | The application's screen | Fed by |
|---|---|---|
| `/owf/task/<id>`: a task's form (by handoff) | **a task** | `GET /tasks/{id}`, `POST /tasks/{id}/complete` |
| `/owf/start/<process>`: a start form (by handoff) | **a start form** | `startable`, `POST /processes/{name}/start` |
| `/owf/choices/...`: a field's choices for those forms | the renderer's list and lookup fields | `POST /tasks/{id}/choices/{field}` |
| `/tasks`, the task list in OWF | **To do** | `GET /tasks` |
| `/dashboard/start/<process>`, OWF's own start page | **Start**, a button on To do | `GET /processes/startable` |
| `/instanceDetails`, a case's page (data, items, who has it) | **a case** | `GET /instances/{id}`, `/access`, `/rationale`, `/notifications` |
| `/guide/<process>`, a process's guide | **a process explained** (optional) | `GET /processes/{name}/guide` |

**Not migrated, and not available to the application:** the case's diagram and replay, the model editor, the Settings and the
administration pages: they are OWF's, for designers and administrators who sign in to OWF directly.

**Migrate in this order**, a screen at a time, each working before the next: To do, a task (with the renderer), Start (a button on
To do, with its start form), then my cases and a case. Until a form is migrated, a handoff to OWF's page is the way; say in the application which
forms still are.

## The screens the application needs

The application draws every screen a person works in, **fed by OWF's API v3** as that person (`Authorization: Bearer <token>`,
through the application's back end), **listed dynamically**: what is in To do, what the person may start, and each form's fields
are read from OWF each time, never written into the application, so a new model or field needs no new code. The application
shows only the models the contract chose (`GET /api/v3/application` answers the contract, its `models` included): filter the
start list and the tasks to them. OWF applies the person's rights: show what the call returns, and do not decide again who may
see what.

| Screen | | Fed by | Notes |
|---|---|---|---|
| **To do** | required | `GET /api/v3/tasks` (waiting tasks the person is assigned or offered; `?status=completed` for what they did) | Claim an offered task: `POST /tasks/{id}/claim`. Each task has `form.formKey` when the model names the application's own page |
| **A task** | required | `GET /api/v3/tasks/{id}` (the task, its case's data as the person may read it, its form); `POST /tasks/{id}/complete` | The application's own form, or OWF's by [handoff](../handoffs.md) (`handoffs.task`). A field's choices: `POST /tasks/{id}/choices/{field}` |
| **Start**, and its form: an action on the To do screen (a **Start** button listing what the person may start) | required | `GET /api/v3/processes/startable`; `POST /processes/{name}/start` | The application's own start form, or OWF's by handoff (`handoffs.start`); a start event may have its own address |
| **My cases** | recommended | `GET /api/v3/instances` (newest first, a page at a time: follow `next`) | A line for each: what it is, its status, when. Filter by label where the models have labels |
| **A case** | recommended | `GET /api/v3/instances/{id}` (status, data as the person may read it, items), `/access` (who was given the tasks, who may do what), `/rationale` (the steps and why it went the way it did), `/notifications` (what the policies notified) | A case's page is how a person sees where their request is and who has it |
| **A process explained** | optional | `GET /api/v3/processes/{name}/guide` (its steps, who does each, examples) | Text and the examples of its tests |
| **Notifications** | the application's | its own inbox, fed by its `notify` | OWF decides who is told and what; the application delivers and shows it |

**Not in the application, and not available to it yet:** a case's **diagram and replay**, and the model editor, the Settings and
the administration pages. They are OWF's own pages for designers and administrators, who sign in to OWF directly; a handoff opens
a task's form or a start form only. If the application wants the diagram, say that it is not there, and do not draw one.

**More screens.** The person who asks may want screens beyond these (a dashboard, a directory, a page of the application's own): they add a line
for each to the prompt they give you. Build those from API v3 too, after the required ones, and say so in your report.

**Done means** the required screens work for an ordinary person, not an administrator: sign in to the application, see the To do
list, open a task and complete it (its own form or OWF's), start a process from the start list, and see the case move on. Run the browser test below, and say which
recommended screens you built and which you left.

## Where the API is described, and examples

- **The shapes** (paths, bodies, answers): the OpenAPI document, `GET <OWF address>/api/v3/openapi.json` while OWF runs (always the
  version you are running), and a copy in this folder's `openapi-v3.json` if it has one. It is large: query it (`jq '.paths | keys'`,
  then one path), do not read it whole. `api-v3.md`, beside it, is the same in prose; search it by heading.
- **Example code** for the application's side (the token proxy, one reusable form renderer, To do with Start, a task) is in this
  folder's `examples/` if it has one. Start from it, adapt it to the application's framework, and read its `README.md` first.
- The published docs site shows the last release, which may be older than the OWF you run: prefer the two above.

## What to do

### 1. The application calls OWF: a token for the person

In the application's back end, **ask OWF for a token for the person signed in** (`POST /api/v3/tokens` with the service key,
`{ userName, groups }`), and call API v3 with `Authorization: Bearer <token>`: it acts as that person, under the models' rules. The
groups are the person's roles in the application; OWF refuses `SYSTEM`, `ADMIN`, `DESIGNER`. The pattern is `examples/owf-proxy.js` (a
proxy of what the pages need, on the application's own address) and, for another language or framework, `bpmn-client`'s `BPMNClient3`
(`service.as(user, groups)`). The browser never holds the key or the token.

### 2. Build the screens

In this order, each working before the next: **To do with its Start button**, **a task**, then **my cases** and **a case**. Every form is
drawn by one reusable renderer from the task's or start event's `form.fields` (`examples/FormRenderer.jsx`); a task whose model names the
application's own page (`camunda:formKey="/forms/assignment"`) is that page, opened with identifiers only (`?instance=&item=`), which reads
and completes the task through API v3 as the person. Validation is OWF's: send the data and show the refusal it returns, on the field it
names. Do not copy the rules. A [handoff](../handoffs.md) to OWF's own form is a stopgap for a form you have not built yet; say which.

### 3. Prove it

Run the browser test below.

### 4. Report

Say which screens you built and which you left, the browser test's result and evidence, which keys and `.env` lines a person has to set,
and what you did not do and why. Do not say it works unless you ran it.

## Prove it with the browser test

Do **not** write a browser test. OWF has one: `bpmn-web-e2e` replays the models' `.feature` flows (the tests `npm test` already runs)
through **your pages**, as ordinary people, and writes the evidence. You write its config and make your pages testable. Its
reference is `e2e.md`, beside this guide (and in `node_modules/bpmn-web/ai/`): read it before you write the config.

1. **Install:** `npm install --save-dev playwright && npx playwright install chromium`, in the folder that holds `e2e/`.
2. **Configure:** write `e2e/e2e.config.json`: the servers to start (`command`, `cwd`, `env` with `{port:name}` and `{secret:name}` for free
   ports and throwaway keys, and the address that shows each is `ready`), your `baseUrl`, the login page's selectors, `users` (one
   HR user for each role a scenario names: `Employee`, `Manager`, ...), `defaultUser`, the addresses of your start page
   (`/hr/forms/workflow?process={process}`) and task page (`...?item={task}`), your `todo` page, `apiBase` (your proxy), and `contract`
   (the path to `app-contract.json`: it gives the chosen models and the flows to replay).
3. **Make your pages testable:** every form control carries its field's id as its `id` (the examples do); To do shows each waiting task
   by its label or name; a refused form shows each message OWF gave (`error.details[].message`) on the page.
4. **Run it:** `npx bpmn-web-e2e --config e2e/e2e.config.json`, and fix your pages until the scenarios in the contract's `tests` pass.
   Do not edit the `.feature` files or loosen the config to make one pass.
5. **Also check three things it does not:** the service key and any OWF token appear nowhere in a page, response or request the browser
   sees; with the application stopped OWF stays up, and with OWF stopped your pages show a message and do not crash; signing out
   ends the person's OWF tokens. Say how you checked each, or that you did not.

**Report** the run's last line (`N passed, N failed, N not run`), each NOT RUN scenario with the reason it gives, and the files of
`e2e/evidence/` (the runner writes `run.log`, a screenshot after each step and `servers.log`). A scenario with no line in `run.log`
was not run, whatever else is said. A NOT RUN because a scenario stubs services is expected; any other NOT RUN is a gap to say.

## Where the example has each piece

| | |
|---|---|
| The application's API and its OpenAPI document | `hrdemo2/server/routes.js`, `server/openapi.json` |
| Sign-in and its groups | `hrdemo2/server/userManager.js`, `server/users.js` |
| Its call to OWF (token, proxy, handoff) | `hrdemo2/server/owf.js`, `server/index.js` |
| Its pages that use OWF | `hrdemo2/src/components/TaskPanel.jsx`, `src/pages/StartProcess.jsx`, `AssignmentForm.jsx` |
| The OWF host's contract | `sampleApp2/app-contract.json` |
| The connector to the application | `sampleApp2/integration/hrConnector.ts`, `index.ts` |
| The models | `sampleApp2/processes/` |

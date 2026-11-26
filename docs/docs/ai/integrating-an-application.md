# Integrating an application with OWF: a guide for an AI agent

You are given two folders and asked to make them work together: the **application** (a business application: its users, its
data, its pages, its API) and the **OWF host** (a bpmn-web server: models, connectors, the application's contract). They run
**side by side**, as two servers. Nothing of one is inside the other. This page is how to do it. The working example is
`apps/integration-demo` in the repository: `hrdemo2/` is the application and `sampleApp2/` the OWF host. Read it first.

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

## What to do

### 1. Read both folders

- **The application:** how people sign in and what *groups or roles* they have; its API (is there an OpenAPI document? does
  every operation have an `operationId`?); its pages and forms; what it notifies and how.
- **The OWF host:** `processes/` (the models), `connectors/`, `app-contract.json`, `.env.example`, `settings/config.ts`,
  `delegates/`; run `npm run verify` and read what it says.

Write down, before changing anything: the roles; the application's operations a model should call; the forms that should be the
application's own and those OWF may draw.

### 2. OWF calls the application: a connector

- Make sure the application **publishes an OpenAPI document** (usually `/api/<name>/openapi.json`) with an `operationId` on each
  operation a model will call. If it does not, add one: a model names an operation as `<connector>/<operationId>`.
- Declare it in the OWF host's `app-contract.json`: `"apis": [{ "id": "hr", "openapi": "http://localhost:3200/api/hr/openapi.json" }]`.
- Make the connector from that document: in the OWF host's console (`npm run cli`) `coa` adds one, `cot` tests it; or write
  the start-up code the example has (`sampleApp2/integration/hrConnector.ts`: it reads the document from the application's own
  address and makes the connector once). The Settings page's **contract card** shows the same and has *Make connector* and
  *Test* buttons.
- The application must **accept the connector's key** (the example: header `x-hr-key`, `HR_SERVICE_KEY`) on its API, from the
  OWF host only. Tell the person which `.env` lines to set in both folders.

### 3. The application calls OWF: tokens, then pages

- In the application's back end, **ask OWF for a token for the person signed in** (`POST /api/v3/tokens` with the service key,
  `{ userName, groups }`), and call API v3 with `Authorization: Bearer <token>`: it acts as that person, under the models'
  rules. The groups are the person's roles in the application; OWF refuses `SYSTEM`, `ADMIN`, `DESIGNER`. The example is
  `hrdemo2/server/owf.js` (a proxy of what the pages need: `/api/v3` on the application's own address) and, for another
  language or framework, `bpmn-client`'s `BPMNClient3` (`service.as(user, groups)`).
- **Its task list and its start list** are `GET /api/v3/tasks` and `GET /api/v3/processes/startable`.
- **A task or a start form** is one of two things, decided by the model:
  - the model names the application's own page (`camunda:formKey="/forms/assignment"`): open that page with the identifiers
    only (`?instance=&item=`), and let it read and complete the task through API v3, as the person;
  - the model names none: OWF draws the form. Send the person there by a **handoff**: the application's back end asks
    `POST /api/v3/handoffs` (`BPMNClient3.handoffs.task(...)` or `.start(...)`) and redirects the browser to the link. OWF shows
    the form with no menu and returns the person to `returnTo`. See [Handoffs](../handoffs.md).
- Validation is OWF's: send the form's data and show the refusal it returns. Do not copy the rules.

### 4. The models

- A model **calls the application** with a service task naming `<connector>/<operationId>` (inputs by parameter name).
- A lane or a candidate group is a **role of the application**; list them in `app-contract.json` `roles`.
- Write a scenario (`<Model>.feature`) for each model, with the connector's answers stubbed, and run `npm test` in the OWF host.
- `npm run verify` must report no errors.

### 5. Check it works

Start both (the application first: the connector is made from its document). Then, as an ordinary person, not an administrator:
sign in to the application; start a process from its page; see the task in its list; complete it (its own form, or OWF's by
handoff); see the case move on. Then the OWF host's **Settings, the application's contract** card: the API is *connected*.

### 6. Report

Say what you changed in each folder, which keys and `.env` lines a person has to set, what you did not do and why, and how to run
and test it. Do not say it works unless you ran it.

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

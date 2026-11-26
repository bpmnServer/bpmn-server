# Integrate the application with OWF: instructions for an AI agent

This folder holds two servers that run **side by side**:

| Folder | What it is |
|---|---|
| `hrdemo2/` | **The application**: the HR business application. Its users, its data, its pages (React) and its REST API (`/api/hr`). It has no workflow engine inside it. |
| `sampleApp2/` | **The OWF host**: a bpmn-web server with the workflow models, the contract (`app-contract.json`) and the connector to the application. |

## Your task

Look at **both** folders and integrate them, following the guide:

- `../../docs/docs/ai/integrating-an-application.md` (in the repository), or
  `sampleApp2/node_modules/bpmn-web/ai/integrating-an-application.md` (shipped in the package).

Read the guide before you change anything, in particular **what OWF may need from the application**: roles, user queries
(who is the manager, who is in a role, find a person), services (the business operations a process reads and writes), delivery
(`notify`) and the application's own pages. Find which the application lacks and add them. Then work in both folders: the application calls OWF (tokens, its task list, its start
list, forms by handoff) and OWF calls the application (a connector made from its OpenAPI document).

## Where things stand

The integration in these two folders **already works** and is the reference: `hrdemo2` lists the person's tasks and starts
processes through OWF, and `sampleApp2`'s connector `hr` calls `hrdemo2`'s API. If you are asked to integrate a *different*
application, use this pair as the example and the guide as the method; do not copy the HR code into it.

## Who draws the workflow forms

The model says, form by form. No `camunda:formKey`: **OWF draws it** from the model's fields and checks it on completion; the
person is sent there by a handoff. A `camunda:formKey`: **the application draws it** (its own page) and checks its own data.
The task list, the list of what a person may start and the navigation are always the application's. Choose OWF's form unless the
form needs the application's own look or logic.

## Rules that matter most

- A key is put in `.env` by a person. Write `.env.example` lines; never invent, print or commit a real key.
- The browser never holds the service key or a token: the application's server asks OWF.
- The application owns its pages, its sign-in and sending notifications. OWF owns the models, the cases, assignment and the
  forms it draws. No events, no polling.
- Do not change `bpmn-server` or `bpmn-web` (the packages): your changes are in these two folders.
- On one machine reach the two servers by different host names (`localhost` and `127.0.0.1`).
- Say what you ran. Do not say it works unless you ran it.

## Running them

```sh
cd hrdemo2    && npm install && npm start        # http://localhost:3200/hr/ (needs .env: see .env.example)
cd sampleApp2 && npm install && npm run demo     # http://127.0.0.1:3020 (no sign-in: this machine only, not for a shared server)
```

`npm test` in each folder; `npm run verify` in `sampleApp2`.

# Build a workflow application

Your own application on OmniWorkflow, with your models, users and services. The [tutorials](tutorial/start.md) take you through it with one example.

What `init` makes is a skeleton: bpmn-web with your models and services, working from the first start. Keep its pages for
a team that works inside it, or replace its sign-in and pages with your own application's, keeping bpmn-web's APIs and
Administration behind it, and its model editor as a stand-alone design server: see
[From the skeleton to your application](architecture.md#from-the-skeleton-to-your-application).

## 1. Install

Install Node.js 20.11 or later. To avoid database setup for a first run:

```sh
npx bpmn-server init owf-app --memory
cd owf-app
npm start
```

Open **http://localhost:3000**. Sign in as `admin`, with the password the server prints when it first starts. See [The first start](setup.md#the-first-start). The in-memory database is **temporary** and is cleared when the application stops.

For data that is kept, create the application without `--memory`: it uses MongoDB, or SQLite as [Custom persistence](persistence.md) shows. See [Installation](setup.md).

The generated project is the one-model Hello application:

| Location | Role |
| --- | --- |
| `processes/` | BPMN process models and DMN decisions, with their tests (`Hello.bpmn`, `Hello.feature`) |
| `src/appDelegate.ts` | The app delegate: application hooks, and the services service tasks call |
| `src/config.ts` | How the application behaves |
| `src/index.ts` | Starts the host web application |
| `test/` | Tests of the services on their own, with no model |
| `.env` | What differs per machine, and secrets |

`npx bpmn-server init owf-app --sample` makes the sample application instead, which the tutorials use: more models,
the services in `delegates/appServices.ts`, the delegate in `delegates/appDelegate.ts`, the settings in
`settings/config.ts`, `index.ts` at the root, and `npm test`. See [Installation](setup.md).

## 2. Configure

What goes in `.env` and what in the settings file (`src/config.ts`; `settings/config.ts` in the sample), and every setting: [Settings](settings.md). Add users and their groups from **Administration**: [Security](security.md).

## 3. Design and test

Model in the [model editor](modeler.md): its **Problems** tab checks the model as you edit, its **Test** tab records and runs scenarios. Run a process from **My work**, complete its tasks, and look at the instance and its history.

Tests are Gherkin files beside the models, run in the engine from the editor's **Test** tab. From the command line, `npm test` runs them in the sample application; the Hello application has no `test` script, and runs its services' tests with `node --import tsx --test test/services.features.ts`. See [Testing and debugging models](testing.md), and [Tutorial 7](tutorial/tutorial-testing.md).

A first model to try: the request approval of [try.omniworkflow.com](first-workflow.md#tryomniworkflowcom-your-own-workflows).

## 4. Integrate services

Once your workflow behaves correctly, replace demonstration operations with real application behavior:

1. Connect service tasks to your TypeScript services, or to REST APIs with [connectors](connectors.md): [Connect external services](tutorial/tutorial-connectors.md).
2. Use [DMN decisions](decisions.md) for business-rule tables, or application code for complex logic.
3. Keep authoritative business records in your application database; store workflow state separately. See [Application integration](customization.md).

## 5. Deploy

Choose how it runs, with the engine in the web application's process or its own: [Ways to run it](setup.md#ways-to-run-it). Before real users reach it: sign-in and task authorization ([Security](security.md)), persistent storage, the settings production refuses to start without, and how a crashed step is recovered ([Advanced](advanced.md#hung-tasks)). Re-run model checks and tests after each change. Docker and a one-line server install: [Docker](docker.md), [Installation](setup.md#on-a-server-in-one-line).

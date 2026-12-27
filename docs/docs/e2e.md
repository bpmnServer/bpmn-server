# The browser test of an integrated application

`bpmn-web-e2e` replays the flows in your models' `.feature` files (the tests `npm test` already runs in the engine) in a real
browser, **through the application's own pages**, as ordinary people. It is the proof that an integration works for a person:
sign in, start a model, find the task in To do, complete its form (and be refused by it), and see the case move on. It writes its
evidence, so a result can be read without running it again.

```sh
npm install --save-dev playwright && npx playwright install chromium     # once, in the application's folder (beside e2e.config.json)
npx bpmn-web-e2e --config e2e/e2e.config.json [--feature "Leave Application"] [--scenario "refused"] [--headed] [--strict]
```

Exit code 0: nothing failed (with `--strict`, nothing was left not run either); 1: a scenario failed; 2: it could not start.

## The config (`e2e.config.json`)

Everything about the application is in this file; nothing about it is in the runner.

| Key | Meaning |
|---|---|
| `features` | The folder of `.feature` files (the models' folder), from the config file's folder |
| `evidence` | Where the evidence is written (default `e2e/evidence`; emptied at each run) |
| `servers` | Servers to start: `name`, `cwd`, `command`, `env`, `ready` (an address that answers once it is up). `{port:x}` is a free port, `{secret:x}` a throwaway key; the same name is the same value wherever it is used. Omit it to test servers that are already running |
| `baseUrl` | The application's address, as a browser reaches it |
| `apiBase` | The application's proxy to OWF's API v3 (default `/api/owf`) |
| `login` | `url`, and the selectors of `user`, `password`, `submit`; `after` is a selector that shows once signed in |
| `users` | Who signs in, by the role a scenario names (`@login with role of "Employee"`), else by its user name: `{ "Employee": { "userName": "...", "password": "..." } }` |
| `defaultUser` | A key of `users` for a scenario with no `@login` (the engine runs it as the system; a browser needs a person). Without it such a scenario is not run |
| `start` | The address of a model's start page, `{process}` the model's name |
| `task` | The address of a task's page, `{task}` its id |
| `todo` | The To do page. When set, the task is looked for there before it is opened |
| `models` | The models the application integrates (the contract's `models`); the others are listed as not run |
| `contract` | The path to the application's `app-contract.json`, from the config file's folder: its `models` are the models integrated (unless `models` is given) and its `tests`, when it lists any, are the only scenarios replayed |
| `field` | A form control's selector, `{id}` the field's id (default `[id="{id}"],[name="{id}"]`): **each control must carry the field's id** |
| `submit` | The form's submit button (default `button[type=submit]`) |
| `checkTimeoutSec` | How long a `@check` waits for the case to get there before it fails (default 10) |
| `readyTimeoutSec` | How long each of `servers` has to answer at its `ready` address before the run fails (default 120) |

## What a step does

| In the `.feature` file | In the browser |
|---|---|
| `user:u1 @login with role of "Employee"` | A new browser session, signed in as that role's user |
| `@start process:"Leave Application" as :leave` | Opens the start page, fills the table's fields, submits; the case is named `:leave` |
| `@invoke element:Request in :leave` and its table | Finds the person's waiting task, checks To do shows it, opens it, fills the fields by id, submits |
| `@invoke ... is refused` | The form must be refused (400) and the page must show each message OWF gave |
| `@check :leave status is "end"`, `data.days is 5`, `passed element:Tell 1 times`, `has 1 items of element:Request`, `last element:Approve status is "wait"` | Read through the application's proxy (`GET <apiBase>/instances/{id}`); a check waits up to `checkTimeoutSec` (10 s) for the case to get there |
| `@stub ...` | Ignored: in the browser the real services answer |

A table cell is what the feature reads as a value (`"Ann"`, `50`, `true`): the person types its text. Any other step is **not
mapped**: the scenario is reported as not run, never as passed.

## Reading the result

| Result | Means |
|---|---|
| **PASSED** | Every step ran and every check held |
| **FAILED** | A step did not do what it should (a field is missing from the form, a refusal is not shown, a check differs) |
| **NOT RUN** | It was not proven: a step has no browser mapping, the scenario has no `@login` and no `defaultUser`, the model is not in `models`, a start passes case data the start form has no field for, or **a check differs in a scenario that stubs services** (the engine test forces the answer, here the real service answers: the result says what differed) |

## Evidence

`<evidence>/run.log` (each scenario, its result and time, and why), `<evidence>/<model>/<scenario>/NN-<step>.png` (a full-page
screenshot after each step, and one when it fails), `servers.log` (the servers' output, with the throwaway keys replaced by `***`),
and `results.json`. A scenario with no log line and no screenshots was not run, whatever else is said.

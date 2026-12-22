# The application's contract: app-contract.json

An application tells OmniWorkflow what its workflows may use of it in one file, `app-contract.json`, in its folder
(the folder it runs in; the configuration's `appContract` names another). The design is in
[app-contract.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/app-contract.md).

**It is guidance, not execution.** A model names everything it uses, and runs as it is, with or without the file. The
contract lets the editor offer names, and the checks find a wrong one before it runs.

```json
{
  "name": "hr",
  "expressions": [
    { "kind": "function", "name": "managerOf", "params": [{ "name": "userName", "type": "string" }],
      "returns": "string", "effect": "read" },
    { "kind": "function", "name": "recordLeave", "params": [{ "name": "leave", "type": "object" }], "effect": "write" }
  ],
  "types": { "Employee": { "type": "object", "properties": { "employeeId": { "type": "string" } } } },
  "roles": [{ "name": "Manager", "title": "Manager" }],
  "apis": [{ "id": "hr", "openapi": "/api/hr/openapi.json" }],
  "pages": [{ "id": "assignment", "url": "/hr/forms/assignment" }]
}
```

| Part | What |
|---|---|
| `name`, `description` | The application's name and what it is, for the contract card and an agent. |
| `expressions` | The **functions** an expression calls as `appServices.<name>(...)`: each `{ "kind": "function", "name", "params", "returns", "async", "effect", "description" }` (below). `kind` is `function`, the only kind. A function's `effect` is `none`, `read` or `write`: a decision may not call a `write` one. |
| `types` | JSON Schemas the types name. |
| `roles` | The roles lanes and tasks are given to. Where roles belong since 3.7.5; a `roles.json` beside the models is read only when this declares none. A role may be given `permissions`: `user` (start the workflows it may, work its own tasks), `designer` (design models) or `administrator` (manage users, roles, credentials and the settings), ticked on **Dashboard ▸ Settings ▸ Roles and permissions**. A role's `title` and `description` are what the editor and the
contract card show. A role the contract does not mention keeps the server's default for its name (`ADMIN`, `SYSTEM`, `DESIGNER`); one it mentions decides for itself, either way. |
| `apis` | The application's APIs: each a connector, from its OpenAPI document. An address is environment, not contract: write the path (`"/api/hr/openapi.json"`) and set the host in `.env` as `<ID>_URL` (`HR_URL=http://localhost:3300` for the API `hr`); a full address works too. The Settings card joins them, and says `set HR_URL in .env` until it is set. The card also asks for the application to integrate (its name and its document's address) and writes both for you, then makes the connector. |
| `pages` | The application's own pages, `{ "id", "url", "title" }`: listed on the contract card (and in the tree of the `/ui/` Workbench). A task's form key is the page's address itself (`camunda:formKey="/hr/forms/assignment"`); OWF sends the person there ([Your own forms](integration/integration-guide.md#a9-your-own-forms-optional)). A key written `app:<id>` is not looked up at run time: it would be used as an address. |
| `tests` | The flows the integrating agent must replay in a browser, `{ "model", "scenario" }`: scenarios of the models' `.feature` files, ticked on the Settings contract card. The browser test takes its users, data and expected results from them. |
| `itemSync` | Where [Item sync](add-ons/item-sync.md) sends each task's changes (`to`), which items (`items`) and which of the case's fields (`data`). |
| `vocabulary` | The application's own terms for the [policy language](add-ons/policies.md#the-vocabulary): resource `properties` and `case` fields. |
| `models` | The models the application implements, `{ "name", "forms" }`: `forms` is who draws the model's forms, `application` (the default: the application draws every screen) or `owf` (OWF's own form pages, by handoff: a stopgap). Ticked on the Settings contract card, which also gives the prompt to copy to the AI agent that integrates the application. A model not listed is not integrated. |

A function's fields:

| Field | |
|---|---|
| `kind` | `function` |
| `name` | its name, as expressions call it (`appServices.<name>`) |
| `params` | its parameters, in order, each `{ "name", "type", "description" }`: the checks count the arguments |
| `returns` | the type it answers (a name of `types`, or `string`, `object`...) |
| `async` | `true` when it answers a promise |
| `effect` | `none`, `read` or `write` |
| `description` | what it does, shown by the editor after `appServices.` |

## What checks it

- **The model checks** (`verifyModel`, the editor's Problems, `npm run verify`) warn about an `appServices.<name>` the
  contract doesn't declare, one called with the wrong number of arguments, a
  form key written `app:<page>` it has no page for (`page-unknown`, a check of the older form: the key is an address), a
  lane that is not a role; and refuse a decision the model uses (a
  business rule task's, a policy) that calls a `write` function.
- **At start**, the engine compares it with the delegate's code, in the log: a declared function the code
  lacks is an error; one the code has that the contract doesn't declare, a warning. A contract with no `expressions` says nothing about functions, so none is compared.
- **The editor** offers its functions with their descriptions after `appServices.`.
- **API v3:** `GET /api/v3/application` answers it (and its problems), for an agent building a model; `/llms.txt`
  links it.
- **The Settings page** has a card for it (`/dashboard/settings/contract`): the contract's APIs with the connector made from
  each and how it stands, its pages, roles and functions, its problems, and how the application and this server reach each
  other ([the Settings page](integration-settings.md)).

Not built yet: a delegate in another language over HTTP (`appUrl`), the MDE adapter.

The HR demo has one: `apps/hrdemo/app-contract.json`.

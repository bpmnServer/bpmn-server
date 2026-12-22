# Integrate an existing application

Your application keeps its own UI, users and data, and OmniWorkflow runs its processes, on a private network behind it: [Your application in control](architecture.md#your-application-in-control). The walkthrough [Integrate an existing application](tutorial/tutorial-integrate.md) does it with the leave request.

**Where to start:** [Integration, step by step](integration/integration-guide.md) is the roadmap, with a checklist for each
way (inside your server, or remote over the API), and [Calling OmniWorkflow from your application](tutorial/calling-owf.md)
is the tutorial that builds it with the leave request. This page is the overview of the remote way; section B of the
guide is its checklist. With bpmn-web inside your own Node.js server instead, see the guide's section A.

## 1. Connect

Your application talks to a running OmniWorkflow over its API, [API v3](api-v3.md) (`/api/v3`), from any language, with one key: the server's `API_KEY`. Keep it on your application's server. The API describes itself: `GET /api/v3/openapi.json`, with no key. API v3 needs no other key: changing models takes a designer's token or the service key, users and settings an
administrator's token or the service key. `ADMIN_API_KEY` opens only the deprecated `/admin/api` and `/admin/api2`; a new integration
does not need it ([Settings](settings.md#rest-apis)).

## 2. Map your users

Your application signs its users in, not OmniWorkflow. It acts for them with **tokens**:

- **A token for each user**: with the key, `POST /api/v3/tokens` `{ userName, groups, minutes }` answers a token for that user, with the groups your application gives them (never `SYSTEM`, `ADMIN` or `DESIGNER`). Each call with `Authorization: Bearer <token>` acts as that user, under the models' rules: their lanes, assignees, candidate users and groups. `DELETE /api/v3/tokens?userName=` revokes them when they sign out or leave.
- **Starting a process for a user**: `POST /api/v3/processes/{name}/start` with their token starts it as them, if the model lets them (its start event's lane or candidates), and answers their first task; they are the process's initiator. A model that gives the first task to its initiator, as the leave request does, gives it to them.
- **The key alone** (`x-api-key`, no token) acts as the server's service account (`API_SERVICE_USER_NAME`, `API_SERVICE_USER_GROUPS`), never as one of your users. Use it for system work: messages, signals, issuing tokens.

The older APIs are deprecated since 3.7 and frozen: `/api` and `/api2` act as the service account (a user a caller names is ignored, unless `API_IMPERSONATION=true`, until 4.0), and the task API, `/api2/tasks`, acts for the user named in `x-acting-user` with `API_ACTING_USER_KEY`. [The client API](client-api.md) describes them.

[Integrate an existing application](tutorial/tutorial-integrate.md) shows it with the leave request. See [Application integration](customization.md) and its [design](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/application-integration-design.md), and [Security](security.md) for how assignment works.

## 3. Show tasks in your UI

With a user's token: list their waiting tasks (`GET /api/v3/tasks`), show one with its instance's data and its form (`GET /api/v3/tasks/{id}`), claim it (`POST /api/v3/tasks/{id}/claim`) and complete it with the form's data (`POST /api/v3/tasks/{id}/complete`). Your UI draws the forms; the task's `form` says which fields it has. A user's list holds the tasks of all their processes: pick one by its `instanceId` and `elementId`. Every call and its answers: [API v3 reference](api-v3.md); the error codes: [API v3 error codes](client-api.md#api-v3-error-codes).

Your UI need not draw every screen: a model can name one of your pages as a task's form (`camunda:formKey`, its
address), and your back end can send a person to one of OWF's own pages (a task's form, a start form, a case) with a
[handoff](handoffs.md).

## 4. Services and events

- **Calls out:** service tasks call your application's services, or REST APIs through [connectors](connectors.md) with no code: [Connect external services](tutorial/tutorial-connectors.md). Each call says whom it is for (`X-OWF-On-Behalf-Of`), which your API honours only with the connector's key: [Who each request is for](connectors.md#who-each-request-is-for).
- **Events in:** your application tells a waiting process something happened by delivering a message or a signal through the API (`POST /api/v3/messages/{id}`, `POST /api/v3/signals/{id}`, with the key: the service account must be in `SYSTEM`). A message nothing waits for starts a process that has it as a start event. [Connect external services](tutorial/tutorial-connectors.md#hearing-back-from-outside) has the details. OmniWorkflow has no inbound webhook routes by default: your webhook handler calls the API. With the [Action links](add-ons/endpoints.md) add-on, a secret address (`/e/<token>`, made with the service key) does one operation (a message, a signal, a start, a task's completion) for a webhook or a link in an email, with no key.
- **Events out:** a message or a signal no model takes goes to your delegate's `issueMessage` / `issueSignal`, and a policy's notifications to its `notify`, each after the case is saved ([Messaging](add-ons/messaging.md)); the delegate also hears `executionEvent` and the lifecycle hooks. Those run with the engine: a remote application gets its events with the [Item sync](add-ons/item-sync.md) add-on (and Messaging), which sends each task's changes to its webhook, a connector or a queue, or by reading the tasks or instances it cares about.

## 5. Test and deploy

Test the processes with Gherkin, stubbing the services your application provides: [Testing](testing.md), [Tutorial 7](tutorial/tutorial-testing.md). Then deploy as in [Build an application](build.md#5-deploy).

## Design notes

[OWF Integration Protocol](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/integration-protocol.md):
the application-scoped operation allowlist, OpenAPI entity discovery, native-form lookups and shared editor/runtime
validation, with what exists and what is proposed.

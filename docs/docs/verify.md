# Checking models

`verifyModel` checks a BPMN model the way bpmn-server loads and runs it, without running it. Use it before saving
a model, in a build, or in a test, to find what would otherwise fail only when an instance reaches it: a gateway
with no way out, a script that does not compile, a timer that is not a valid duration, a service the
application does not provide.

## From the command line

No server and no database are needed:

```sh
npx bpmn-server verify "Leave Application.bpmn"
npx bpmn-server verify processes/            # every .bpmn file in the folder
npx bpmn-server verify processes/ --json     # the results as JSON
```

```text
processes/invoice.bpmn: 2 errors, 3 warnings
  error   script-syntax remind: The script does not compile: Unexpected token ')'
  error   timer-invalid wait: Timer duration '2 days' is not a valid ISO 8601 duration or cron expression.
  warning no-end-event invoice: Process has no end event.
  warning no-outgoing wait: Element has no outgoing sequence flow; the path ends here without an end event.
  warning no-diagram: The model has no diagram information (BPMN DI); the modeler can not display it.
```

Each line is the severity, the check's code, the element's id, and the message. The exit code is 1 when a model has
errors, so a build or CI step fails on a broken model.

## Through API v3: the editor's Problems

`POST /api/v3/models/{name}/verify` (the source given, else the saved model) and `PUT /api/v3/models/{name}` answer what
the model editor's **Problems** lists: these checks, and the editor's modeling rules (bpmnlint), each coded
`bpmnlint/<rule>` as the editor names it (`bpmnlint/fake-join`: a task two flows lead into without a gateway). The rules
are the editor's: its defaults, with the changes the team saved in the editor's **Rules** dialog (`bpmnlint.json` in
the models folder). A rule's error makes the check not valid; a save is refused only for bpmn-server's own errors, as in
the editor. The command line and `verifyModel` run bpmn-server's checks alone; `npm run lint:models` runs the rules.

A model saved through the API without a diagram is laid out; a process in lanes is drawn in them, in a pool (a
`collaboration` is added for it), so the editor shows its lanes.

## From code

```ts
import { verifyModel } from 'bpmn-server';

const result = await verifyModel(xml, server);   // server is optional
if (!result.valid)
    for (const issue of result.issues.filter(i => i.severity == 'error'))
        console.log(issue.code, issue.elementId, issue.message);
```

With a server, the checks that need the application run too: whether the services a service task calls exist,
whether a called process is a saved model, and whether a connector task's connector, operation and inputs are
the server's.

Through the API, by model name or source:

```ts
const result = await api.model.verifyModel('Leave Application', user);
```

The result:

```ts
{
    valid: boolean,     // no errors (warnings do not make a model invalid)
    errors: number,
    warnings: number,
    issues: [{ severity: 'error' | 'warning' | 'info', code, message, elementId?, elementName?, processId? }]
}
```

`code` is stable: filter or suppress issues by it.

## What is checked

| Area | Codes |
|---|---|
| XML and references | `empty-model`, `invalid-xml` (error), `unresolved-reference` (error), `duplicate-id` (error), `xml-warning` |
| Processes | `no-process` (error), `empty-process`, `no-start-event` (error), `no-end-event` |
| Flows | `flow-missing-endpoint` (error), `empty-condition` (error), `start-event-incoming`, `end-event-outgoing`, `unreachable`, `no-outgoing` |
| Gateways | `mixed-gateway`, `default-flow-not-outgoing` (error), `flow-without-condition`, `no-default-flow` (info), `event-gateway-target` (error); where BPMN's join rules leave a model waiting or change it ([Gateways](examples/gateways.md#when-branches-meet-bpmns-rules-from-38)): `parallel-join-may-wait`, `parallel-join-loop`, `exclusive-merge-concurrent`, `inclusive-join-loop` (info) |
| Diagram | `no-diagram`, `not-in-diagram` |
| The engine's load | `engine-load-failed` (error) |
| Scripts, conditions, expressions | `script-syntax` (error), `expression-syntax` (error), `empty-script` (info) |
| Timers | `timer-not-defined` (error), `timer-invalid` (error): ISO 8601 durations and dates, cron expressions |
| Conditional events | `condition-not-defined` (error): a conditional event without a condition; `condition-reads-time` (warning): a condition that reads the time, which is checked when the case's data changes, not as time passes |
| Namespaces | `namespace-not-declared` (warning): a prefix used (`camunda:`, `owf:`) without its `xmlns:` declaration; the parser ignores what carries it |
| Services | `service-not-named` (info), `service-not-found` (info), `unknown-app-service` (error when a script calls the missing service, warning when it only reads it) |
| Connectors ([more](connectors.md#checking-models)) | `connector-not-named` (error), `connector-and-service` (error), `connector-unknown` (error), `connector-unreadable` (error), `connector-operation-unknown` (error), `connector-input-missing` (error), `connector-disabled`, `connector-operation-disabled`, `connector-input-unknown` |
| Decisions ([more](decisions.md#when-something-is-wrong)) | `decision-not-named`, `decision-not-found` (error), `decision-invalid` (error), `decision-result-not-saved`, `decision-input-from-data` (info) |
| Data objects | `data-object-not-loaded`, `no-data-object-loader` |
| Parameters and expressions | `parameter-is-text`, `expression-juel` (error), `expression-unknown-name`, `template-not-closed` |
| Data the expressions read ([more](#fields-an-expression-reads)) | `field-not-defined`: an expression reads a field of the case's data (`data.x`) that nothing in the model sets; `field-from-application` (info): a conditional event waits for a field only the application sets |
| Called processes | `call-activity-no-target` (error), `called-model-missing` |
| Link events | `link-unmatched` (error): a link throw with no catch of its name in its process or sub-process; `link-duplicate` (error): two link catches of one name |
| Forms | `field-showif` (error): a field's `owf:showIf` that does not parse |
| The application's contract ([more](app-contract.md)) | `contract-unreadable`, `function-unknown`, `function-arguments`, `page-unknown`, `function-write-in-decision` (error), `roles-invalid` (error) |
| Add-ons and the application | `add-on-off`: the model uses an add-on that is off; `add-on-check-failed`, `application-check-failed`: an add-on's or the delegate's own check failed; `owf-attribute-legacy`: an OWF attribute written as `camunda:` |

Codes not marked are warnings.

With bpmn-web's add-ons on (a server with them, or the editor's Problems), they add their own checks:

| Add-on | Codes |
|---|---|
| [Labels](labels.md) | `label-template` (error), `label-old-form` |
| [Assignment policies](assignment-policies.md) | `assignment-policy-not-found` (error), `assignment-policy-invalid` (error), `assignment-policy-output` |
| [Notification policies](notification-policies.md) | `notification-policy-not-found` (error), `notification-policy-invalid` (error), `notification-policy-output`, `notification-template-not-found` |
| [Security policies](add-ons/security.md) | `security-policy-not-found` (error), `security-policy-invalid` (error), `security-policy-input`, `security-policy-output`, `security-policy-task` |
| [Policies](add-ons/policies.md), shared by the three | `role-unknown`, `actor-unknown`, `actor-element`, `policy-unknown` (error) |
| [Forms](add-ons/forms.md): lookups | `lookup-source`, `lookup-service-unknown`, `lookup-input-missing`, `lookup-input-unknown`, `lookup-filter`, `lookup-filter-unsent` (all errors), `lookup-and-list`, `lookup-no-text` (info) |

### Fields an expression reads

Every field of the case's data an expression reads (`data.x`, `this.data.x`, `data['x']`, `${data.x}`) in a
condition, a timer, an assignment (`camunda:assignee`, `candidateGroups`, `dueDate`, `priority`, ...), an input
parameter, a multi-instance collection, a form field's `owf:showIf` or a script task must be one the model can set
(`field-not-defined`, a warning). A field is set by:

- a form field (`camunda:formField id`) of a start event or a user task (and a lookup's `<id>Display`);
- a step's output: a script that assigns it (`data.x = `, `data['x'] +=`, in any script of the model), an output
  parameter (`camunda:outputParameter`, `zeebe:output`), a business rule task's or Camunda 8 script's
  `resultVariable`, a data object (`data.<its name>`);
- the engine: a loop's `elementVariable` and `loopCounter` (`nrOfInstances`, ...), a start event's
  `camunda:initiator`, an ad hoc sub-process's `outputCollection`, a sub-process's or a loop's id;
- the application's contract: a field its `vocabulary.case` names ([more](app-contract.md)).

Where in the model it is set does not matter. Some steps bring data the model does not name, and a field read
*after* one of them (one that can reach the reader by the flows) is not reported: a service task (a service's
answer is its output, but a service may write any field of the data), a call activity without output parameters
(all of the called process's data comes back), a message or signal event, a receive task, a user task whose form is
the application's (a `formKey`, no fields), a script that writes data by a name it computes (`data[name] =`,
`Object.assign(data, ...)`, `setData`) or calls the application's services. A user task with no form gives no data,
so it sets nothing. It is a warning, not an error: the application can give data when it starts a case (the API's
`data`), and the check cannot know that; a model that expects it can say so on its start event's form.

A conditional event's condition is information (`field-from-application`): it waits for the case's data to change,
often by the application (the API's updateData). FEEL conditions and Python scripts are not read.

### The join checks are an estimate

The four join checks (`parallel-join-may-wait`, `parallel-join-loop`, `exclusive-merge-concurrent`,
`inclusive-join-loop`) read the model's flows, not a run of it: no warning is not a guarantee that a join never
waits for ever or that a merge never runs twice. They do not see:

- for `exclusive-merge-concurrent`, branches made at once by a non-interrupting boundary event or by an event
  sub-process (only gateways, and steps with two flows out, count as splits);
- more than one start event in a process or sub-process: the checks take them as one way in.

Each container (the process, each sub-process) is checked by itself, as a join sees only the tokens of its own scope.
A model that pins a known behaviour can keep a warning on purpose; say so in the gateway's documentation, as the
sample models do (`Issue 233`, `Signal`).

# A model's own record, and Camunda's jobs

**Status:** proposed 2026-12-03; agreed in discussion. Built: 2.1, the job type as the service's name (2026-12-03).

Two things a model brought in from elsewhere needs: a record of what it is and where it came from, kept in the model;
and its service tasks, written for Camunda's job workers, running in OWF without being rewritten.

## 1. The model's record: `owf:model`

In the process's `extensionElements`, one element, in OWF's namespace (published at
`http://omniworkflow.com/schema/owf/1.0`, so other tools can read it):

```xml
<bpmn:process id="Process_pool_ap" name="Swimdraft Accounts Payable" isExecutable="true">
  <bpmn:extensionElements>
    <owf:model name="Accounts Payable" source="swimdraft" sourceRef="https://swimdraft.com/bpmn-examples/accounts-payable">
      <owf:keywords>finance, invoice, payment</owf:keywords>
      <owf:change version="3" at="2026-12-03T19:40:00Z" by="visitor-43672e84">Merged the query loop with a gateway</owf:change>
      <owf:change version="4" at="2026-12-03T20:05:00Z" by="ralph">Bound Execute payment run to the ERP connector</owf:change>
    </owf:model>
  </bpmn:extensionElements>
```

| | What | Who writes it |
|---|---|---|
| `name` | The model's formal name. The file name stays its id, in addresses and calls. | the designer, or the AI |
| `source` | Where it came from: `owf`, `bpmnkit`, `swimdraft`, `camunda`, or another word | whoever brings it in |
| `sourceRef` | The original: a page, a file, a repository and revision | whoever brings it in |
| `owf:keywords` | Words to find it by, comma-separated | the designer, or the AI |
| `owf:change` | One entry per save that says why: the version it made, when, who, and the reason | OWF, from the save's note |

- **The change log is written by OWF, not edited by hand.** The model's history already keeps each save, numbered, with
  who and when; it never kept why. A save may give a reason (API v3: `PUT /models/{name}` with `change`; the editor's Save
  asks for one, optional), and OWF adds the entry, with the version that save makes. An AI that changes a model says
  why in the call; it never writes the log itself, so the log can't disagree with the history.
- **The documentation stays prose.** `bpmn:documentation` is for people; the record is fields, so a tool and an agent
  read it the same way every time.
- **Camunda's version tag** (`zeebe:versionTag`, `camunda:versionTag`) is kept as it is; its value goes in the record's
  first change when the model is brought in.
- **Shown:** the editor's process panel gets a *Model* section (formal name, source with its link, keywords, the change
  log, newest first). API v3's `GET /models/{name}` answers the record as `model`; `GET /models` takes `?keyword=`.
- **Checked:** none of it is required. A `source` without `sourceRef` is a note, not a warning.

## 2. Camunda's jobs: bound in the host, not in the model

A Camunda 8 service task names a job, `<zeebe:taskDefinition type="docusign-send" />`, for a worker to fetch. OWF calls
its services itself. Today a task with only a job type runs nothing (the application's `serviceCalled` gets it), and
the check now says what to bind. The proposal keeps the model as Camunda wrote it, and binds the job in the host:

1. **The job type is the service's name**, when the task names nothing else (`implementation`, `delegateExpression`, a
   connector). The application's service of that name runs; a test stubs it by that name (`@stub service:docusign-send`).
   Nothing in the model changes.
2. **The host maps a job type to a connector operation, or to another service**, in one place: the connectors' settings
   (`connectors/job-types.json`, and on the Settings page):
   ```json
   { "docusign-send": { "connector": "esign/sendEnvelope" }, "requester-notify": { "service": "notify" } }
   ```
   A job type neither the application nor the table answers is reported by the check as a binding to make, with the
   candidates (the existing hint), and by the API's import report.
3. **What the job carried comes with it:**
   - its **headers** (`zeebe:taskHeaders`, e.g. `template="purchase-approved"`) are the service's `context.headers`, and
     a connector's `headers.<key>` in its mappings;
   - its **input and output mappings** (`zeebe:ioMapping`: `<zeebe:input source="=amount" target="total" />`, FEEL) run
     as OWF's input and output parameters do, in FEEL (Camunda 8's `=` FEEL is read since 3.8).
4. **Errors and retries:** a service's failure follows the task's error events, as now (`owf:exceptionsAsErrors`).
   Camunda's `retries` attribute is kept and reported; OWF does not retry a service by itself (a connector's own retry
   settings apply). Decide per binding, in the import report.
5. **Not now:** a job API that external workers poll, as Camunda's do. It is the integration's *outbox, later*.

The mapping note an AI follows today (bpmn-internal, `catalog/CAMUNDA-CONNECTOR-MAPPING.md`) rewrites each task to call a
connector. With this, it fills the host's table instead, and the model stays importable back into Camunda.

## Order of work

1. The record: `owf.json` (published again), the engine's reading, API v3 (`model` in GET, `change` in PUT, `?keyword=`),
   the editor's section; tests; docs.
2. Camunda jobs: the job type as the service's name (1), headers (3); then the ioMapping (3); then the host's table (2)
   and its Settings page.

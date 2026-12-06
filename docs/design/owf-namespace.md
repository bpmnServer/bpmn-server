# OmniWorkflow's attributes: the `owf:` namespace

**Status:** built on `3.7.1`.

A model attribute uses the `camunda:` prefix only when Camunda's own schema defines it: `camunda:assignee`,
`camunda:candidateGroups`, `camunda:inputOutput`, `camunda:initiator`. An attribute bpmn-server adds is in OmniWorkflow's
namespace:

```xml
<bpmn:definitions xmlns:owf="http://omniworkflow.com/schema/owf/1.0" ...>
  <bpmn:process id="Leave" owf:securityPolicy="LeaveCases" owf:label="Leave of ${data.requester}">
    <bpmn:userTask id="Approve" owf:assignmentPolicy="Approval" owf:endLabel="Approved by ${completedBy}" />
    <bpmn:serviceTask id="Notify" implementation="notify" owf:exceptionsAsErrors="true" />
```

| Attribute | On | What it does |
|---|---|---|
| `owf:label`, `owf:endLabel` | the process, its elements | [labels](../docs/labels.md) |
| `owf:assignmentPolicy` | a user task | [assignment policies](../docs/assignment-policies.md) |
| `owf:securityPolicy` | the process, a user task, a start event | [security policies](security-policies.md) |
| `owf:exceptionsAsErrors` | a service, send or script task | [an exception raised as a BPMN error](../docs/execution.md) |
| `owf:category`, `owf:keywords` | the process | what the model catalog shows of it: its category (Finance, HR), and its keywords, comma separated, to search and filter by (3.9) |

Camunda's tools ignore them, and so they don't misread them.

## Models saved before

`label`, `endLabel`, `assignmentPolicy` and `exceptionsAsErrors` were written as `camunda:` before. They still work:

- **The engine** reads `owf:<name>`, else `camunda:<name>` (`elements/owfAttributes.ts`).
- **The model editor** moves them to `owf:` when it opens a model and says so; saving the model keeps the change.
- **`verifyModel`** warns, `owf-attribute-legacy`: *camunda:label is OWF's, not Camunda's: it is read, and the model
  editor saves it as owf:label*.

The old names will be read for at least one release after this one.

## The editor

`modeler/src/owf.json`: the `owf` moddle descriptor (prefix `owf`, the URI above), each type with its description;
`modeler/src/moddle.js` loads it beside Camunda's, for the editor and the page viewers. The prefix is `owf`: the engine
reads the attributes by it.

## Published at its namespace

As Camunda publishes `camunda:`'s descriptor (the npm package `camunda-bpmn-moddle`), OWF publishes `owf:`'s where its
namespace says: `http://omniworkflow.com/schema/owf/1.0` opens a page of the extensions, and `.../1.0/owf.json` is the
descriptor, for other people's tools (bpmn-js, bpmn-moddle) to read `owf:`. `scripts/owf-schema.mjs` makes both from
`owf.json`, into the website's repository, at a release that changes it (bpmn-internal's PUBLISHING.md, 3b). An
extension that changes what an old one means is a new version, `schema/owf/1.1`; the old one stays published.

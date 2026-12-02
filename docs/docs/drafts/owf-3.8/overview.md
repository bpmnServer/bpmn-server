# What is OWF?

OmniWorkflow (OWF) helps an application describe, run, and observe business processes.

A workflow is a set of activities connected by rules. It tells OWF what should happen, in what order, what information is needed, who is responsible for each human step, and what should happen when a path succeeds, waits, or fails.

OWF is built around BPMN, a standard notation for describing processes. You can model a process visually and then execute that model through the OWF engine or through an application integrated with it.

## What OWF gives you

OWF brings together four capabilities:

- **Modeling** — describe a process with BPMN.
- **Execution** — start an instance and let the engine move it through its activities.
- **Interaction** — collect information and wait for people or external services.
- **Observation** — inspect state, data, history, and outcomes.

These capabilities are useful for processes such as approvals, claims, onboarding, purchasing, service requests, and other work that crosses people and systems.

## The basic vocabulary

| Term | Meaning |
| --- | --- |
| Workflow model | The BPMN definition of a process |
| Workflow instance | One running copy of that model |
| Activity | A unit of work, such as a user task or service task |
| Token | The engine's position as it moves through the model |
| Workflow data | The values carried by an instance |
| Case ID | A business-facing identifier for finding an instance |

The most important distinction is between a **model** and an **instance**. A model is the reusable definition. An instance is the execution of that definition for a particular request, customer, employee, or case.

## Who should read this documentation?

- Business analysts and process designers who need to turn a process into a workflow.
- Developers who need to execute workflows from an application.
- Testers who need to verify every path before release.
- Operators who need to understand configuration, deployment, and monitoring.

Start with [Understand workflows](understand-workflows.md), then follow [Run your first workflow](run-first-workflow.md).

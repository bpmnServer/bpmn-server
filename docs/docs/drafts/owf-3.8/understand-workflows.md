# Understand workflows

Before building a workflow, it helps to understand what the engine is doing.

## A workflow is a description of work

A workflow model describes work without performing it. It names the steps, the decisions between them, the information each step needs, and the conditions that determine what happens next.

When you start a workflow, OWF creates an instance of that model. The instance then progresses through the model as work is completed.

```text
model  ->  start an instance  ->  activities become available
                                      |
                                      v
                             people and services act
                                      |
                                      v
                              the instance completes
```

## Activities wait for different reasons

A workflow can pause because it needs:

- a person to complete a user task;
- an application to complete a service task;
- a timer or deadline to occur;
- a message, signal, or other event; or
- a decision based on the instance data.

A paused instance is not necessarily an error. Waiting is part of the workflow's design.

## Data moves with the instance

Workflow data is the information used by the process. A form can collect it, an expression can read it, a service can update it, and a gateway can use it to choose a path.

Keep data names stable and meaningful. Prefer a small, explicit data structure over a large object whose shape changes from one activity to the next.

## People and systems have different responsibilities

A user task represents work that a person must perform. A service task represents work performed by code or an integrated service. The workflow model should make that difference visible.

A useful design question is:

> If this step waits, who or what is expected to make progress?

The answer should be clear from the model and from the documentation attached to the activity.

## A workflow has a history

An instance can be inspected through its current state and its execution history. The current state tells you what is waiting now. The history tells you how the instance arrived there.

Use history when investigating a surprising path, a missing assignment, or a failed service. Use current state when building a work list or deciding what action is available next.

## Next step

Follow [Run your first workflow](run-first-workflow.md) to see the smallest useful end-to-end example.

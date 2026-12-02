# Run your first workflow

This tutorial uses the smallest useful workflow: start, perform one activity, and finish.

The exact command or UI entry point depends on how OWF is deployed. Use the instructions for the OWF application or integration you are working with, and keep the workflow definition itself the same.

## 1. Define the process

Create a BPMN model with:

1. a start event;
2. one user task, such as **Review request**; and
3. an end event.

Connect the elements in that order. Give the user task a clear name. A person should understand what to do without opening the implementation.

## 2. Add the task's data

Decide what the task needs before it begins. For a simple review, that might be:

- `requestTitle`;
- `requester`; and
- `decision`.

Document which values are inputs, which values the user may change, and which values are produced by the task.

## 3. Start an instance

Deploy or load the model according to your OWF setup, then start one instance. Record its case ID.

The instance should enter the user task and wait there. This is the first useful checkpoint: the model started successfully and the engine recognized the human work.

## 4. Complete the task

Open the available work item, provide the required values, and complete the task.

The instance should move to the end event and become complete. If it does not, inspect:

- whether the task was assigned to the expected user or role;
- whether required data was supplied;
- whether the model has a valid outgoing connection; and
- whether the server recorded an error or a different current state.

## 5. Confirm the result

Check the instance by its case ID and verify:

- the final state is complete;
- the recorded data contains the expected decision; and
- the history contains the start, task completion, and end.

## What you learned

You have seen the basic OWF lifecycle:

```text
define -> deploy -> start -> wait for work -> complete -> inspect
```

Continue with [Design your first workflow](design-first-workflow.md) when you are ready to add data, decisions, and more than one participant.

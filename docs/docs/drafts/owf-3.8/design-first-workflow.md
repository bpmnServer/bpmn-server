# Design your first workflow

A good workflow starts with a clear business outcome, not with a collection of BPMN symbols.

This tutorial expands the first example into a request-and-approval process.

## Start with a workflow brief

Write down:

- the business outcome;
- the event that starts the process;
- the people and systems involved;
- the information needed to make decisions;
- the possible outcomes; and
- the deadlines or exceptions that matter.

For example:

> An employee submits a leave request. A manager reviews it. The request is approved or rejected, and the employee can see the result.

The brief becomes the testable contract for the model.

## Model the happy path first

Create the shortest valid path:

1. start;
2. collect or receive the request;
3. assign the review to a manager;
4. record the decision; and
5. finish.

Do not add timers, notifications, integrations, or exception paths until the happy path is understandable.

## Make data explicit

Name the values the process needs. For the leave example:

| Data | Used by | Produced by |
| --- | --- | --- |
| `employeeId` | assignment and notification | starting application |
| `startDate` | validation and review | request form |
| `endDate` | validation and review | request form |
| `decision` | final outcome | manager task |

Use one spelling for each value throughout the model, forms, expressions, tests, and application code.

## Add decisions after the task is clear

A decision gateway should answer one business question. For example:

> Is the requested leave within the manager's approval limit?

Name the outgoing paths so a reader can understand them without tracing expressions. Include an explicit default or otherwise document what happens when no condition matches.

## Assign responsibility deliberately

A task should make its expected owner clear. Separate:

- who may see the work;
- who may claim it;
- who may complete it; and
- what happens if the expected person is unavailable.

Assignment rules belong in the workflow's design documentation as well as in its configuration.

## Add deadlines and exception paths

Only add a timer, escalation, or error path when the business process has a defined response. A timer without a responsible follow-up creates noise rather than resilience.

For every exception path, document:

- the condition that activates it;
- the state of the instance;
- the person or service responsible; and
- how the process returns to normal work or ends.

## Review the model before release

A model is ready for testing when a business reader can explain every path, every required value, and every waiting point. Then follow [Test a workflow](test-workflow.md).

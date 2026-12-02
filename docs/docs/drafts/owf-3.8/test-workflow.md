# Test a workflow

Testing a workflow means proving more than the happy path. You must verify that the model starts, waits, branches, handles invalid input, and reaches the intended end state.

## Test at three levels

### 1. Model checks

Verify the structure before running the process:

- every start path can reach an end;
- required connections exist;
- gateways have understandable conditions;
- activities have the required names and configuration; and
- forms, expressions, and referenced services are available.

Use OWF's model verification facilities where they apply. Fix structural problems before investigating runtime behavior.

### 2. Scenario tests

Write a scenario for each meaningful business outcome. A scenario should state:

1. the starting data;
2. the work that a person or service performs;
3. the expected next state; and
4. the final outcome.

For the leave example, include at least:

- an approval path;
- a rejection path;
- invalid or incomplete dates;
- a request that reaches a deadline; and
- an unavailable or unauthorized assignee.

### 3. Integration tests

If an application starts or completes the workflow, test the boundary as well as the model:

- request and response data;
- authentication and authorization;
- case ID handling;
- retries and duplicate requests; and
- error reporting.

Keep integration tests focused on the application contract. Keep model tests focused on workflow behavior.

## Make assertions about state

A strong test checks the instance state and recorded data, not just whether an API call returned successfully.

Useful assertions include:

- which activity is active;
- who owns or may act on the work;
- which data values were written;
- which path was selected;
- whether a timer or message is pending; and
- whether the instance completed or failed.

## Test failure deliberately

A workflow is part of a system, so test what happens when an external dependency fails. Decide whether OWF should retry, wait, route to an exception path, or stop with an actionable error.

Record the expected behavior in the scenario. Otherwise a test may pass while the process is still operationally unsafe.

## Keep tests readable

Use business names for scenarios and test data. One scenario should demonstrate one business idea. Shared setup is useful, but avoid hiding the important path in helper code.

When a test fails, the failure should tell a modeler what business behavior is wrong.

## Release checklist

Before publishing a model, confirm:

- the model passes structural verification;
- every business outcome has a scenario;
- user tasks have usable forms and assignments;
- service boundaries have failure behavior;
- authorization has been tested; and
- the documentation explains how to reproduce the workflow.


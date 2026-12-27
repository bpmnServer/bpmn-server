# Assignment (part of Policies)

**Assignment** decides who works on each task, and who may start a process. It is a part of the
[Policies](policies.md) add-on (an add-on of its own before 3.8), with no switch of its own: it is on while Policies is
on, which is turned on or off on **Dashboard ▸ Settings ▸ Policies** ([the Settings page](../integration-settings.md);
`/dashboard/settings/assignment` leads there). In `app-config.json`, `assignment` means `policies`.

## What it does

- A user task's assignee and candidates (`camunda:assignee`, `camunda:candidateUsers`, `camunda:candidateGroups`),
  and its lane: the lane's role is offered the task.
- [Assignment policies](../assignment-policies.md) (`owf:assignmentPolicy`): decision tables that decide them.
- Who may start a process (`camunda:candidateStarterUsers`, `camunda:candidateStarterGroups`).
- The actors (`owf:actor`): who did what in a case, kept on it as `instance.actors` and read by expressions as
  `actors`. They are shared with Access Control and Notifications, the other parts of Policies, and are there while
  Policies is on.

The roles (the application's `app-contract.json`) are the server's, not Policies': they are always there (**Dashboard ▸ Settings ▸ Roles and permissions**,
**Administration ▸ Roles**).

## Its settings

None of its own.

## When Policies is off

A model keeps its assignment attributes and policies; the engine ignores them, and the model's checks say so
(`add-on-off`). The Design page lists no assignment policies.

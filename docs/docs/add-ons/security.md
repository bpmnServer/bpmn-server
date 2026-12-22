# Access Control (part of Policies)

**Access Control** decides who may see a case and what they may do in it. It is a part of the [Policies](policies.md)
add-on (an add-on of its own before 3.8), with no switch of its own: it is on while Policies is on, which is turned on
or off on **Dashboard ▸ Settings ▸ Policies** ([the Settings page](../integration-settings.md);
`/dashboard/settings/security` leads there). In `app-config.json`, `security` means `policies`. Which security policies
apply is `SECURITY_POLICY` (below). Its decision tables are in the models folder's `security/` (before 3.7.5,
`policies/security/`: moved there when first read); the policy language's `<view requested>` and other request rules
are in [Policies](policies.md#times-the-rationale-requests).

## What it does

- [Security policies](policies.md) (`owf:securityPolicy`): decision tables that say who may see a case, and who may
  claim, complete, assign or restart its tasks.
- The API asks it before each read (`pre-query`: what the user may see) and each action (`pre-action`: it may
  refuse).
- **A case seen as a summary** (a rule's `see: summary`) is in the person's lists, and its page shows it as a summary:
  its name, status and dates, and the tasks they completed in it, none of its data or its other steps. For example a
  manager who approved a leave, from Recently completed. A case they don't see at all is refused, as before.

## The model's checks

`verifyModel` (the editor's checks, `npx bpmn-server verify`) reports, for each policy the model names and for the
application's `default` when it is there:

| Code | Severity | When |
|---|---|---|
| `security-policy-not-found` | error | a process's or task's policy isn't in `security/` |
| `security-policy-invalid` | error | it can't be read as a decision, isn't COLLECT, or has `$(...)` in a cell |
| `security-policy-output` | warning | an output that isn't an action (`see`, `data`, `claim`, `complete`, `assign`, `restart`, `events`), or a value its action doesn't take (`see: "everything"`) |
| `security-policy-input` | warning | an input that reads none of `actors`, `user`, `task`, the data, nor a field the model names |
| `security-policy-task` | warning | a rule's `task` that isn't a user task of the process |

## Its settings

| Setting | |
|---|---|
| `SECURITY_POLICY` | Security policies: on with `security/`, or `default` |

## When Policies is off

A model keeps its security policy; the engine ignores it, and the model's checks say so (`add-on-off`). Who may see
and do what is as without security policies.

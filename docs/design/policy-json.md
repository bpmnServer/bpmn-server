# A policy as JSON (`owf.policy/1`)

**Status:** built on the `policies` branch (`packages/bpmn-web/src/addons/policies/rules/compiled.ts`). Who uses it and
why: [policy-architecture.md](policy-architecture.md) §5.

A policy's text (`policies/<Name>.rules`) is compiled to the rules that run. This is that compiled form, published so a
provider, an external engine or a tool can read a policy without the language. The text stays the only thing stored and
edited; the JSON is its output, never written back.

```
GET /model/rules-policy/<Name>/compiled       the saved policy, compiled with common.rules
compiledPolicy(compileRules(text, name, common, folder))   the same, in code
```

## The document

```json
{
  "schema": "owf.policy/1",
  "name": "Approval",
  "file": "Approval",
  "ok": true,
  "definitions": [ … ],
  "rules": [ … ],
  "problems": [ { "severity": "error" | "warning", "line": 7, "message": "…" } ]
}
```

- `ok`: no errors. A rule with an error is not in `rules`, as it does not run.
- **Versioning:** a field added keeps `owf.policy/1`; a field changed or removed makes `owf.policy/2`. A reader checks
  `schema` first.

## A definition

Its `form` is what its lead word says (policy-language.md §2); the rest is the form's:

| form | holds |
|---|---|
| `condition` | `condition`: a condition (below) |
| `resource` | `who`: resources (below) |
| `qualifier` | `criteria`: the terms a candidate must hold |
| `value` | `expr` |
| `table` | `header`, `rows` |

Every definition has `term` (its name, lower case) and `line`. The definitions of `common.rules` are included.

## A rule

```json
{ "name": "Who approves: else", "rule": "Who approves", "line": 14, "common": false, "kind": "work",
  "on": { "on": "task", "task": null, "what": "created" },
  "conditions": [ { "is": "not", "part": { "is": "defined", "key": "long leave" } } ],
  "conditionTexts": [ "not ('long leave')" ],
  "actions": [ { "verb": "assign", "who": [ { "kind": "term", "term": "approver", "extra": [] } ],
                 "orElse": [ { "kind": "group", "name": "HR" } ], "text": "…", "line": 21 } ] }
```

- **A branch is a rule of its own.** `if` / `else if` / `else` become rules named `<rule>: <branch>`, each with the
  branches before it negated in its `conditions`; `rule` names the rule of the text. A rule with one `if` keeps its name.
- **Several events** (`on <a>, <b>`) make a rule each; the second and later are named `<rule> (on <b>)`.
- `kind`: `work` (an event or a time) or `access` (a request: its actions are `allow` / `deny`).
- `conditions`: all must hold.

### `on`: the event

| `on` | fields |
|---|---|
| `task` | `what`: created, assigned, claimed, released, reassigned, escalated, completed, cancelled |
| `case` | `what`: starts, completes, cancelled, fails, stuck (hung) |
| `request` | `action`: complete, claim, assign, see, data, restart, events |
| `time` | `kind`: `after` (`after`: the event, `duration`), `dueIn` / `overdue` (`duration` before / after the due date), `due`, `date` (`field`, `before`), `schedule` (`schedule`: `every`, `weekday`, `at`); `until`: the events that cancel it |

A `duration` is `{ amount, unit: minute | hour | day | week, working }`.

### A condition

| `is` | fields |
|---|---|
| `all`, `any` | `parts` |
| `not` | `part` |
| `defined` | `key`: a condition concept |
| `field` | `field` (of the case's data), `op` (is, is not, more, less, atLeast, atMost, contains, notContains, given, notGiven), `values`: one of |
| `compare` | `left`, `op`, `right`: values (below) |
| `askerIs` | `who`: resources; `not`. The one who asks is one of them (a request's) |
| `inGroup` | `who`, `group`, `not` |
| `noOne` | `people`: resources; true when they give no one (`not` of it: someone exists) |

A value is `{ "var": "data.days" }`, `{ "expr": "…" }` (JavaScript, run in the sandbox), `{ "lit": "\"HR\"" }`,
`{ "num": 10 }`, or a resource term of someone `{ "prop": "groups", "of": <resource>, "term": "groups" }`.

### Resources (`who`)

| `kind` | fields |
|---|---|
| `name` | `name`: a user; `user: true` |
| `group` | `name`: a role or group (offered to its members) |
| `actor` | `name`: an actor of the case (`owf:actor`) |
| `role` | `role`: assignee, candidates, asker |
| `of` | `rel`: manager or deputy; `of`: a resource |
| `prop` | `prop`, `of`: a resource term of someone that gives resources |
| `term` | `term`: a resource or qualifier concept; `extra`: the selection criteria |
| `expr` | `code`: an expression giving names |

### A qualifier's criteria

`{ "c": "in", "v": "Techs" }` (a group), `{ "c": "prop", "prop": "skills", "field": "knows", "service"?, "op":
"contains", "v": "\"${skill}\"" }` (a resource term; `service` when the application answers it), and the selection
criteria `fewest`, `preferLast`, `nearest` (`v`). A criterion may carry `if`: a condition it applies only under.

### An action

`verb`: `assign`, `escalate` (`who`, `orElse`), `due` (`in`: a duration, or `by`), `priority` (`value`), `followUp`,
`tell` (`who`, `message`), `remind` (`who`), `set` (`field`, `value`), `record` (`message`), `allow`, `deny`, `table`
(`first`, `header`, `rows`). Every action has `text` (as written) and `line`.

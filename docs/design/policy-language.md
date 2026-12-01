# The policy language

**Status:** agreed 2026-12-01; built on the `policies` branch (`packages/bpmn-web/src/addons/policies/rules/notation.ts`, `vocabulary.ts`), the `findResources` contract call not yet. It replaces the plain-English sentences of the first Policies
([docs/docs/add-ons/policies.md](../docs/add-ons/policies.md)) with a notation where every element is marked by what it
is and who owns it. The worked examples: the artifact *Policy Notation Examples*. This page is the reference the parser,
the vocabulary, the Design page's viewer and the editor's help are built from.

A policy is read by a parser, not by AI: a line that is not in this grammar is an error on its line, never guessed or
skipped.

## 1. Elements

Every word of a policy is one of these. Anything else is an error.

| Element | Written | Example | Owned by |
|---|---|---|---|
| Keyword | as is | `Policy:` `Scope:` `Definitions:` `Rule:` `When` `Then` `And` `if` `else` | the language |
| Connective | as is | `to` `a` `the` `is` `is not` `and` `or` `not` `with` `of` `until` `exists` `is provided` | the language (closed list, §6) |
| Construct | `<…>` | `<task created>` `<assign>` `<fewest open tasks>` `<licensed in>` | OWF core, an add-on, or the application (§7) |
| Context variable | `${scope.name}` | `${data.skill}` `${actors.requestor}` `${task.priority}` `${user}` | the execution context, as the model's expressions name it (§4) |
| Property | `@name` | `@manager` `@licensedStates` | the application's directory (§7) |
| Defined concept | `'…'` | `'qualified technician'` `'long leave'` | the policy, in `Definitions:` |
| Literal | `"…"`, a number, a duration | `"Technicians"` `10` `2 working days` | the policy author |

Stored text keeps every mark. A reader sees it without the marks, each category in its own style; a hover names the
category and its owner (§9).

## 2. A policy

```
Policy: <name>
Scope: task | case

Definitions:
  - '<concept>' : <meaning>
  ...

Rule: <name>
  When <event or time>
  [if <condition>
     Then <action> [And <action> ...]
   else if <condition>
     Then ...
   else
     Then ...]
  | [And <condition> ...]
    Then <action>
    [And <action> ...]
```

- **Scope** says what the policy is about: `task` (attached to a user task with `owf:policy`) or `case` (attached to a
  process). It never names a task; the model attaches the policy.
- **One `When` per rule.** The conditions are its `And` lines, or its `if` branches.
- **`if` / `else if` / `else`** under the `When`: one decision with its branches, each a full `Then`. Only the first
  branch whose condition holds runs. A rule with branches has no `And` conditions of its own.
- Rule names are unique in a policy.

## 3. Events and dates (`When`)

An **event** happens; an event also gives a **date**, when it happened. A **date** alone (no event) is a moment.

| Form | Meaning |
|---|---|
| `When <event>` | when the event happens |
| `When <duration> after <event or date>` | that long after its date |
| `When <duration> before <date>` | that long before it (`<due date>`, `${data.startDate}`) |
| `When <calendar time>` | `<last working day of month> at 17:00`, `<every> <monday> at 9:00` |
| `... until <event>` | on its own line after a time: the time is cancelled if that event happens first |

A plain date never follows `When` alone (`When <due date>` is an error; `When 0 days before <due date>` is how it is
said). The events and dates are registered (§7):

| Construct | Kind | Its date |
|---|---|---|
| `<task created>` `<task assigned>` `<task claimed>` `<task released>` `<task reassigned>` `<task completed>` `<task cancelled>` | event | when it happened |
| `<case started>` `<case completed>` `<case cancelled>` `<case failed>` `<case hung>` | event | when it happened (hung: when the step started) |
| `<completion requested>` `<claim requested>` `<assignment requested>` `<view requested>` `<data requested>` `<restart requested>` | event (a request) | now |
| `<due date>` `<follow-up date>` | date | the task's |

## 4. Context variables

`${scope.name}`, with the scopes the model's own expressions use; each event says which exist. Using one that does not is
an error.

| Variable | Is | Exists in |
|---|---|---|
| `${data.<field>}` | the case's data field (`${case.<field>}` is read the same) | every event |
| `${actors.initiator}` | who started the case | every event |
| `${actors.<name>}` | who completed the element the model names `owf:actor="<name>"` (a start event's: who started it there) | every event |
| `${actors.assignee}`, `${actors.candidate}` | who the task is for, assigned or offered | a task's events and requests |
| `${task.priority}`, `${task.dueDate}` | the task's | a task's events and requests |
| `${case.id}` | the case's id | every event |
| `${user}` | the resource asking | requests only |

## 5. Actions (`Then`, `And`)

| Construct | Takes | Does |
|---|---|---|
| `<assign> to <resources>` | a user: assigns it; a role or group: offers it to its members (the first to claim takes it) | who works on the task |
| `<escalate> to <resources>` | as assign | assigns, and counts an escalation |
| `<set due date> to <duration or date>` | | the task's due date |
| `<set priority> to <literal>` | `"urgent"` `"high"` `"normal"` `"low"` | the task's priority |
| `<notify> <resources> with <literal>` | a text; `${…}` filled in | delivered by the application, kept, in the Rationale |
| `<remind> <resources>` | | a reminder of the task |
| `<allow>`, `<deny>` | (requests only) | answers the request; a deny wins (§8) |
| `by the first row that matches:` / `for every row that matches:` | a table (§6) | the row's actions |

An add-on may register more.

**Resources** (who or what does the work) are typed: `user "ann"`, `role "HR"`, `group "Dispatch"`, `${actors.requestor}`, `${actors.assignee}`, `${actors.candidate}`,
`user ${data.<field>}`, `@manager of <resource>`, a `'concept'`. A lookup with no answer (no manager) is an error of the rule
unless it says `or to <resources> if there is none`; the Rationale names the step that had none.

**Selection criteria**, after the resources of `<assign>`, choose one: `<prefer previous handler>`,
`<fewest open tasks>`, `<nearest to> ${data.site}`.

## 6. Conditions, connectives, literals, tables

**Conditions**: `<value> <comparison> <value>`, where a value is a variable, a property, a literal or a concept:

| Comparison | |
|---|---|
| `is`, `is not` | equal |
| `>`, `<`, `>=`, `<=` | numbers, dates, durations |
| `includes`, `does not include` | a list |
| `is provided`, `is not provided` | has a value |
| `exists`, `no … exists` | a people concept finds someone |
| `<predicate> <value>` | a registered predicate: `<licensed in> ${data.state}` |

Combined with `and`, `or`, `not`, and parentheses; `and` binds before `or`. A defined condition concept is used by its
name: `if 'long leave'`, `if not 'long leave'`.

**Connectives** (the whole list): `to` `a` `an` `the` `is` `is not` `and` `or` `not` `if` `else` `with` `of` `until`
`at` `after` `before` `by` `exists` `no` `is provided` `is not provided` `includes` `does not include` `there is none`
`first row that matches` `every row that matches`.

**Literals**: `"text"` (may hold `${…}`), numbers, and durations: a number and a unit, `minute` `hour` `day` `week`
`working day` (plural allowed). Working days are Monday to Friday until the calendar (`'working day'` may be defined
later by the calendar add-on).

**Tables**: the header names its columns: a context variable is a condition, an action construct is an output. A cell
is a literal, `-` (anything), a comparison (`> 10`), or people (`role "HR"`, `the 'approver'`).

## 7. The vocabulary

Every construct and property is registered, with its kind, what it takes, and its owner:

| Source | Registers |
|---|---|
| OWF core | events, dates, context variables, `<member of role>` |
| An add-on (Policies) | actions, selection criteria |
| The application (`app-contract.json`, `vocabulary`) | properties, predicates (each with the service that answers it and the type of its value), case fields and their types |
| The policy | its concepts |

```json
"vocabulary": {
  "properties": { "manager": "user", "licensedStates": "list of State", "languages": "list of Language" },
  "predicates": { "has skill": { "takes": "Skill", "service": "hasSkill" }, "licensed in": { "takes": "State", "service": "isLicensedIn" } },
  "case": { "lengthOfLeave": "duration", "requester": "user", "skill": "Skill", "state": "State" }
}
```

An unknown construct, property, variable or concept is an error on its line. The same registry drives the editor's
completion and highlighting, the Design page's viewer, and the AI helper.

### Finding resources: `findResources` (to build)

Today OWF asks the application for every resource (`people()`) and checks a concept's predicates itself. An application
with many resources, or with rules of its own (a license that expires, someone off that day), answers one call instead:

```js
findResources({ role: 'Technicians',
  predicates: [{ name: 'has skill', value: 'gas boiler' }, { name: 'licensed in', value: 'TX' }],
  availableAt: '2026-12-02T09:00', limit: 50 })
// → [{ name: 'tom', workload: 3 }, { name: 'rosa', workload: 5 }]   (and, for the Rationale: { name: 'ana', notBecause: 'licensed in TX' })
```

OWF keeps the choice: `<prefer previous handler>`, `<fewest open tasks>` (its own open tasks with the application's
`workload`), and the Rationale. Without `findResources`, `people()` and the predicates' attributes, as now.

## 8. What happens exactly

- **When a rule runs:** its `When` matches; its conditions (or its first branch that holds) decide; its actions run in
  order, who first. The task's changes go through the engine; every decision goes to the case's Rationale with the
  policy, the rule, the values read and why (who qualified, who not, how one was chosen).
- **Two rules decide the same thing** (who, the due date, the priority): the task's policy over the process's; then the
  policy listed first; then the rule written first.
- **A time** is kept for the item (the task, or the case's start item) with the events that cancel it (the task's end,
  `until …`, the case's end) and its actions; a rule changed since it was set drops it.
- **A request:** a deny wins; an allow allows unless a security table denies; no rule answers: the security tables and
  the built-in rules decide.
- **`${actors.requestor}`** is set when the case starts to who started it, unless the start data gives it.

## 9. Display

The stored text keeps every mark. The Design page and the policy's page show it without them: keywords bold,
constructs, variables, properties, concepts and literals each in their style, connectives plain; a hover gives the
category, the stored form and the owner. The editor shows the stored text with the same highlighting, completes from the
vocabulary, and marks an error on its line as it is typed.

## 10. Errors

| Wrong | Said |
|---|---|
| `Then asign to role "HR"` | line 7: `asign` is not a keyword, connective or marked element; did you mean `<assign>`? |
| `Then <assign> to "Dispatch"` | line 7: `<assign>` takes people: `role "Dispatch"`, `group "Dispatch"` or `user "Dispatch"` |
| `When <due date>` | line 3: `<due date>` is a date, not an event: `When 0 days before <due date>` |
| `And ${user} is ${actors.requestor}` in `When <task created>` | line 4: `${user}` exists only in a request |
| `Then <assign> to a 'qualified tech'` | line 9: no concept `'qualified tech'` in Definitions |
| `@licenced` | line 5: no property `@licenced` in the vocabulary; did you mean `@licensedStates`? |

## 11. Open

- Action first (`<remind> ${task.assignee} at 1 working day before <due date>`) is not in the language; event first is.
- The `vocabulary` section's exact format, and whether properties may be used without being declared (no: §7).
- A migration of the first Policies' sentences (testSampleApp's four) to this notation.

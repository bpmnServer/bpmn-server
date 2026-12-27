# The policy language

**Status:** agreed 2026-12-01; built on the `policies` branch (`packages/bpmn-web/src/addons/policies/rules/notation.ts`, `vocabulary.ts`); who does what at run time: [policy-architecture.md](policy-architecture.md). Proposed next (2026-12-06, parked): types, term roles and operations: [policy-vocabulary.md](policy-vocabulary.md). It replaces the plain-English sentences of the first Policies
([docs/docs/add-ons/policies.md](../docs/add-ons/policies.md)) with a notation where every element is marked by what it
is and who owns it. The worked examples: the artifact *Policy Notation Examples*. This page is the reference the parser,
the vocabulary, the Design page's viewer and the editor's help are built from.

A policy is read by a parser, not by AI: a line that is not in this grammar is an error on its line, never guessed or
skipped.

## 1. Elements

Every word of a policy is one of these. Anything else is an error.

| Element | Written | Example | Owned by |
|---|---|---|---|
| Keyword | as is, any case | `Policy:` `Definitions:` `Rule:` `on` `if` `else if` `else` `then` `and` | the language |
| Connective | as is | `to` `a` `the` `is` `is not` `and` `or` `not` `with` `of` `until` `exists` `is provided` | the language (closed list, §6) |
| Construct | `<…>` | `<task created>` `<assign>` `<fewest open tasks>` | OWF core or an add-on (§7) |
| Context variable | `${scope.name}` | `${data.skill}` `${actors.requestor}` `${task.priority}` `${user}` | the execution context, as the model's expressions name it (§4) |
| Resource term | `@name`, `@name-of` | `@skills` `@licensedStates`; a lookup: `@manager-of` | the directory, the application's service, or a designer's request (§7) |
| Defined concept | `'…'` | `'qualified technician'` `'long leave'` | the policy, in `Definitions:` |
| Literal | `"…"`, a number, a duration | `"Technicians"` `10` `2 working days` | the policy author |

A lookup is one element: `@manager-of ${actors.requestor}` is the term `manager` of that resource; it is written with
its hyphen and read "manager of" (`@manager of …`, spaced, is read the same).

Stored text keeps every mark. A reader sees it without the marks, each category in its own style; a hover names the
category and its owner (§9).

## 2. A policy

```
Policy: <name>

Definitions:
  - '<concept>' : when <condition>              a condition
  - '<concept>' : the <resource>                a resource
  - '<concept>' : a resource whose <terms>      a qualifier
  - '<concept>' : <value>                       a value
  ...

Rule: <name>
  on <event>[, <event> ...]
    [if <condition>
     [and <condition> ...]]
      then <action>
      [and <action> ...]
    [else if <condition>
      then ...]
    [else
      then ...]
```

A rule is one of two kinds, by its event:

| Kind | on | then | |
|---|---|---|---|
| Work | an event or a time: `<task created>`, `2 days after <task created>` | `<assign>`, `<notify>`, `<set due date>` … | finds who does it, when, who is told |
| Access | a request: `<completion requested>`, `<view requested>` | `<allow>`, `<deny>` | may `${user}`, who asks, do it |

- **on** names the event; with several (`on <task created>, <task reassigned>`) the rule runs for each.
- **if / else if / else**: one decision; each branch its own `then`. Only the first branch whose condition holds runs.
  Without `if`, the rule always acts.
- **and** goes on with what is above it: under an `if`, the condition; under a `then`, another action.
- Keywords are read in any case (`then`, `Then`). Where a policy applies, a task or a case, is where it is attached
  (`owf:policy` on a user task, or on a process); it never names a task.
- Of before, an error saying what to write: `When` (write `on`), `Scope:` (not written), `And` as a condition of its own
  (write `if … and …`).
- Rule names are unique in a policy.

### Definitions: what each concept is

A definition says what its concept is by the word its meaning starts with; how the concept is used is checked against it.

| Kind | Written | Is | Used as |
|---|---|---|---|
| Condition | `- 'long leave' : when ${data.days} > 10` | true or false of the case: its data, its actors, `${user}` | `if 'long leave'`, `if not 'long leave'` |
| Resource | `- 'approver' : the @manager-of ${actors.requestor}` | a lookup that gives who: one or more resources | `to the 'approver'`, `@manager-of the 'approver'`, `${user} is the 'approver'`, `the 'approver' exists` |
| Qualifier | `- 'qualified technician' : a resource whose @groups includes "Technicians" and @skills includes ${data.skill}` | a test each candidate resource passes or fails | `to a 'qualified technician'` (one who qualifies, chosen), `a 'qualified technician' exists`, `no 'qualified technician' exists`, `${user} is a 'qualified technician'` |
| Value | `- 'limit' : 10` | a number, a text, a duration or an expression | where a value goes |

- **the** for a resource, **a** for a qualifier, wherever it is used: `the 'qualified technician'` or `a 'approver'` is an
  error saying which to write.
- A condition is of the case: a resource term of a candidate (`@skills includes …`) is not one; written in a condition,
  it is an error pointing to `@skills-of …` (someone's) or to a qualifier.
- A qualifier may read the case too: `@skills includes ${data.skill}`, `@languages includes ${data.language} if
  ${data.language} is provided`.
- A definition with no lead word is an error on its line, saying which to write (`'approver' : the …`).

## 3. Events and dates (`on`)

An **event** happens; an event also gives a **date**, when it happened. A **date** alone (no event) is a moment.

| Form | Meaning |
|---|---|
| `on <event>` | when the event happens |
| `on <duration> after <event or date>` | that long after its date |
| `on <duration> before <date>` | that long before it (`<due date>`, `${data.startDate}`) |
| `on <calendar time>` | `<last working day of month> at 17:00`, `<every> <monday> at 9:00` |
| `... until <event>` | on its own line after a time: the time is cancelled if that event happens first |

A plain date never follows `on` alone (`on <due date>` is an error; `on 0 days before <due date>` is how it is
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
| `${actors.assignee}`, `${actors.candidate}` | who the waiting task is for: its assignee; or, while no one has it, its candidates (`candidateUsers` and `candidateGroups` together) | a task's events and requests |
| `${task.priority}`, `${task.dueDate}` | the task's | a task's events and requests |
| `${case.id}` | the case's id | every event |
| `${user}` | the resource asking | requests only |

Anything else in `${…}` is a CEL expression over the same names (`data`, `actors`, `task`, `user`, `caseId`):
`${data.days > 10 && data.department != "Sales"}`. It is checked as the policy is read (JavaScript is an error, with what
to write instead), evaluated by `rules/cel.ts` with the library MDEX uses (`@marcbachmann/cel-js`), and one that fails when
it runs is a failed lookup: its rule is not decided, never false. Whole numbers are CEL's ints, other numbers doubles.

The editor's vocabulary tree lists the actors under **Case data → Actors**: OWF's (`initiator`, `assignee`, `candidate`)
and, under "designated by <model>", each `owf:actor` of the models that attach the policy: on a user task, who completed it; on a start event, who started the case there (on any other element it means nothing).

## 5. Actions (`then`, `and`)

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
`user ${data.<field>}`, `@manager-of <resource>`, a `'concept'`. A lookup with no answer (no manager) is an error of the rule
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
| `in [a, b]`, `not in [a, b]` | one of a list (or none of it): `${data.department} in ["Sales", "HR"]`, `${user} in [${actors.assignee}, ${actors.candidate}]` |
| `exists`, `no … exists` | a qualifier finds someone (`a 'qualified technician' exists`); a resource gives someone (`the 'approver' exists`) |
| `@term includes <value>` | a resource term of the resource being considered: `@skills includes ${data.skill}`; of another, as a lookup: `@groups-of ${user} includes "HR"` |

Combined with `and`, `or`, `not`, and parentheses; `and` binds before `or`. A defined condition concept is used by its
name: `if 'long leave'`, `if not 'long leave'`.

**Connectives** (the whole list): `to` `a` `an` `the` `is` `is not` `and` `or` `not` `if` `else` `with` `of` `until`
`at` `after` `before` `by` `exists` `no` `is provided` `is not provided` `includes` `does not include` `there is none`
`first row that matches` `every row that matches`.

**Literals**: `"text"` (may hold `${…}`), numbers, and durations: a number and a unit, `minute` `hour` `day` `week`
`working day` (plural allowed). Working days are Monday to Friday until the calendar (`'working day'` may be defined
later by the calendar add-on).

**Tables**: the header names its columns: a context variable is a condition, an action construct is an output. A cell
is a literal, `-` (anything), a comparison (`> 10`), or resources (`role "HR"`, `the 'approver'`).

## 7. The vocabulary

Every construct, resource term, case field and actor is registered, with its kind, what it takes, and its owner:

| Source | Registers |
|---|---|
| OWF core | events, dates, the actors `initiator`, `assignee`, `candidate`, the case field `hungStep` |
| An add-on (Policies) | actions, selection criteria |
| The directory (`resources()`) | the resource terms every application has: `@manager` `@deputy` `@groups` `@skills` `@licensedStates` `@languages` `@certifications` `@areas` `@admissions` |
| The application (`app-contract.json`, `vocabulary`) | its own resource terms: a field of `resources()`, or a service that answers (`appServices.<service>(resource, value)`); its case fields |
| A designer (`policies/vocabulary.json`) | resource terms requested of the application (each a service of its name, to implement) and case fields; added with **New term…** |
| The models that attach the policy | their case fields (form fields, data objects, `data.x` in expressions) and their actors (`owf:actor`) |
| The policy | its concepts |

```json
"vocabulary": {
  "properties": { "region": "Region", "licensedIn": { "service": "isLicensedIn", "takes": "State" } },
  "case": { "lengthOfLeave": "duration", "skill": "Skill", "state": "State" }
}
```

A term was once either a property or a predicate (`<licensed in> ${data.state}`); they are one now, a resource term,
however it is answered. An application's `predicates` of before are read as resource terms its service answers.

A requested term is shown *requested* in the tree until the application has a service of its name, then *implemented*;
the Contract card lists the services a model's policies need. A `${data.x}` none of the attaching models knows is a
warning on its line.

An unknown construct, resource term, variable or concept is an error on its line. The same registry drives the editor's
tree, completion and highlighting, the Design page's viewer, and the AI helper.

### Finding resources: `findResources`

An application with many resources finds who may qualify itself, applying the terms it can in its own query; OWF checks
the rest and chooses. See [policy-architecture.md](policy-architecture.md) §3. A lookup that fails is not "no one"
(§2 there).

## 8. What happens exactly

- **When a rule runs:** its `on` matches; its conditions (or its first branch that holds) decide; its actions run in
  order, who first. The task's changes go through the engine; every decision goes to the case's Rationale with the
  policy, the rule, the values read and why (who qualified, who not, how one was chosen).
- **Two rules decide the same thing** (who, the due date, the priority): the task's policy over the process's; then the
  policy listed first; then the rule written first.
- **A time** is kept for the item (the task, or the case's start item) with the events that cancel it (the task's end,
  `until …`, the case's end), its actions and what it was counted from (`basis`: `5 days after the case started (…)`,
  said in the Rationale); a rule changed since it was set drops it.
- **A time already past when it is set fires at once** (decided 2026-12-01). An escalation sets the task's timers again;
  a reminder counted from a due date that has passed (`on 1 day before <due date>`) fires as soon as it is set, so the
  one who now has the task is reminded straight away. Its line in the history says the time it was for.
- **A request:** a deny wins; an allow allows unless a security table denies; no rule answers: the security tables and
  the built-in rules decide.
- **`${actors.requestor}`** is set when the case starts to who started it, unless the start data gives it.

## 9. Display and editing

The stored text keeps every mark. The Design page shows it without them: keywords bold, constructs, variables, resource
terms, concepts and literals each in their style, connectives plain; a hover gives the category, the stored form and the
owner.

The policy's page (`/model/rules-policy/<Name>`) edits that same view: there is one view, the reader's.

- **Each marked element is one piece.** The cursor steps over it, Backspace removes it whole, and its marks stay hidden.
  **Source** shows the marks and edits them as text.
- **What may come next.** Only what the grammar allows at that place is offered, from the vocabulary. It comes as you
  type (after `<`, `@`, `${`, a quote or two letters), with Ctrl+Space, from **+ at the cursor**, and from the **+** of
  a line, which opens a new line after it with the next step.
  - After `on`: events, requests, calendar times, `… after` / `… before`; then `, <…>` for another event.
  - After a duration: `after`, `before`.
  - On the next line: `until`, `if`, `then`; under an `if`, `and` (more of the condition).
  - In a branch: its own `then`, then `and` (an action), `else if`, `else`.
  - After `then`: the actions (`<allow>` and `<deny>` only for a request).
  - After `<assign>`: `to`, then resources (typed, actors, `@manager-of …`, concepts), then the selection criteria and
    `or to … if there is none`.
  - In a condition: values (case data, resource terms, concepts, actors), then a comparison, then a value, then `and`
    / `or`.
  - A choice that leaves more to say opens the next menu.
  - **New term…** is offered when nothing is typed or nothing matches.
- **The vocabulary tree** beside it: Events, Times, Actions, Choosing one, Resources (from the directory, from the
  application, requested, typed), Case data (by who gives each field, and its Actors). A click inserts at the cursor.
  **New term…** adds a resource term (for the application to implement as a service) or a case field to
  `policies/vocabulary.json`.
- **Checked as it is typed** (`POST …/check`): each problem on its line, in the gutter and listed below; a click on one
  goes to its line.

The routes: `GET /model/rules-policy-vocabulary?policy=` (the vocabulary and its tree), `POST /model/rules-policy-vocabulary/term`,
`POST /model/rules-policy/:name/check`, `POST /model/rules-policy/:name/complete` (`{ text, offset }` → `{ options, partial }`).

## 10. Errors

| Wrong | Said |
|---|---|
| `then asign to role "HR"` | line 7: `asign` is not a keyword, connective or marked element; did you mean `<assign>`? |
| `then <assign> to "Dispatch"` | line 7: `<assign>` takes resources: `role "Dispatch"`, `group "Dispatch"` or `user "Dispatch"` |
| `on <due date>` | line 3: `<due date>` is a date, not an event: `on 0 days before <due date>` |
| `if ${user} is ${actors.requestor}` in `on <task created>` | line 4: `${user}` exists only in a request |
| `When <task created>` | line 3: write on, not When: `on <task created>` |
| `then <assign> to a 'qualified tech'` | line 9: no concept `'qualified tech'` in Definitions |
| `@licenced` | line 5: no property `@licenced` in the vocabulary; did you mean `@licensedStates`? |

## 11. Open

- Action first (`<remind> ${task.assignee} at 1 working day before <due date>`) is not in the language; event first is.
- The `vocabulary` section's exact format, and whether properties may be used without being declared (no: §7).
- A migration of the first Policies' sentences (testSampleApp's four) to this notation.
- Typed terms and operations (basic types with money and times; input, concept, who, action, preference; operations
  apart from operands): proposed in [policy-vocabulary.md](policy-vocabulary.md).

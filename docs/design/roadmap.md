# Roadmap

Work agreed and deferred: what it is, why it waits, where it starts. A design note per item when it is taken up.

## Conditional events (next release: 3.9)

**Phase 1 built 2026-12-07** (bpmn-server; user docs: [conditional-events.md](../docs/conditional-events.md)): the
intermediate, boundary (both kinds) and event sub-process start events, checked when a step's data is applied and at
the end of each operation; `engine.updateData`; the model check (`condition-not-defined`, `condition-reads-time`); the
editor's warning dropped; tests. Still to do of phase 1: `updateData` in API v3 (the service key and administrators),
the Report showing a condition, `camunda:variableName` narrowing the check, the catalog's *Order on Hold* sample.

**Agreed 2026-12-06** ([conditional-events.md](conditional-events.md)). An event that fires when a condition on the
case's data becomes true: an intermediate wait, a boundary (interrupting or not), an event sub-process start. Checked
inside each operation that changes the case, before it is saved: no polling, safe with several servers. Today such an
event loads and never fires (the editor warns). Phase 1, about 3 to 4 days: those three kinds, `checkConditions`,
`engine.updateData` (the application's service key and administrators), the model check, the editor, the Report,
docs, the tests the design lists, and the catalog's *Order on Hold* sample. A condition without a language follows a
flow condition's rule. Phase 2, about 1 day: a process's conditional start (`engine.evaluateConditions`, API v3
`POST /conditions/evaluate`).

## Stop and continue: pausing a case or a branch (for discussion)

**Proposed 2026-12-07** ([stop-continue.md](stop-continue.md)), to be discussed in full before anything is built. A case,
or one branch of it, paused where it is (not ended, not cancelled) and later continued from exactly there: a task cannot
be completed while stopped, timers wait, a join waits for the stopped branch, a read back keeps it stopped. The engine
has the start of it (`Execution.stop`, `Token.stop`, `Token.continue`), never finished. Open: the name, what it is for
(an administrator's hold, a legal hold, a supplier on hold, the Playground's stepping), its scope (a branch, a case, a
process, called cases), messages while stopped (dropped or held), the clock for due dates and escalation, work already
handed out (the outbox, callbacks), who may, the tasklist. Then specs and probes first, the engine, API v3, the UI.

## Pages as JSON (3.9)

**Built 2026-12-07** ([pages.md](pages.md); user docs: [pages.md](../docs/pages.md)): the agreed prototype's pages as one
codebase on the server's data (catalog, editor, cases, a case), each a JSON file; an application changes or adds pages
by file; HRDemo uses them. Next: the editor's Save to the server; Run, Fill, Explore and the Playground running for
real; a handoff opening a page; the shell's own places opening these pages.

## Task templates (element templates)

**Hidden in 3.7.1** (`ELEMENT_TEMPLATES=on` shows them): the code, its tests (`test/ui/templates.test.mjs`,
`test/web/templates.test.mjs`) and the sample apps' templates (`connectors/*.json`) stay as they are.

A template is a configured task a designer picks in the model editor (Camunda 7's element template format): a
service task wired to a service, a user task for a group. Checked against what bpmn-server runs
(`packages/bpmn-web/src/routes/elementTemplates.ts`). To finish:

1. **See them in the editor:** the catalog, what each template sets, the templates left out and why (today only
   `GET /model/templates` says it).
2. **Where a value came from:** each property a template filled says *from template Manager approval*, the hidden
   ones too, and when the designer changed it.
3. **The `owf:` attributes:** `owf:assignmentPolicy`, `owf:actor`, `owf:notificationPolicy`, `owf:label`,
   `owf:endLabel`, `owf:exceptionsAsErrors`; and a business rule task's `camunda:resultVariable`,
   `camunda:mapDecisionResult`. A "Manager approval" template then carries its policy, its actor and its notices.
4. **A user task's form fields** (`camunda:formData`), if the template format allows it as we need.
5. **Its documentation:** a page (what they are, the file, an example per element, what is allowed and why, testing
   one), distinct from a notification policy's message templates.

## Notification policies

Built ([notification-policies.md](notification-policies.md)): the policies, the Design page's list, the scenario check
(`@check :i notified "ann" with template "approval-request"`), the instance page's notifications and the
Notifications page, and the `started` event (2026-12-12). A task past its due date (`overdue`) is the policies' rules
language's (`1 day after <due date>`), not a decision table's.

## Work rules and performance

Designed, not built: one set of rules per process for what happens to work, in plain English with Gherkin's keywords
(assigning, due dates, reminders, escalation, telling people, exceptions; finding people by licence, skill, area)
([work-rules.md](work-rules.md)); a Performance dashboard ([scheduling-performance.md](scheduling-performance.md) §4).
Access Control stays the security policy. The business calendar (working hours, holidays) is future.

## Security policies

Built as a first slice ([security-policies.md](security-policies.md)), and `verifyModel`'s own checks for them
(`security-policy-not-found`, `-invalid`, `-output`, `-input`, `-task`, 2026-12-12). Next: "As whom" on the instance page; the
decision editor's Test tab saying what each action comes to; a task's own policy in the editor (a process's is in
its Policies group); narrowing a list's store query by the actors a rule names.

## Expressions

Built ([expressions.md](expressions.md)). Next: a warning for a FEEL name that is none of the standard names nor a
data field the model knows; `instance.data` for an item's script in the sandbox.

## Tests of policies outside the editor

A policy's tests (the decision editor's Test tab, `<name>.policy.dmn.feature`) run in the editor, but an application's
own test runner (the HR demo's `npm test`) can't run them: `invokeDecision is not a function`. Next: the runner
evaluates a policy's tests as the editor does.

## An application's own facts, declared

The `decisionContext` hook adds names every table reads (`employeeManager`); nothing lists them, so the decision editor
can't offer them and a typo reads as `null`. Next: an application declares its facts (name, meaning), the editor offers
them, `verifyModel` checks them.

## With MDE-generated applications

An application generated by MDE (`@ai-mde/runtime`) knows its own design and says it over its API. Today's HR demo
does not: it began as the plain HR demo (`c:\mde\hrdemo.plain`, an Express server and `server/data.js`), not an
MDE application. Before the items below, decide: either the HR demo becomes an MDE application, or it answers the
same routes from its own data.

### The application's knowledge of itself (the meta API)

What the MDE runtime answers (`packages/runtime/src/http/routes.ts`, its `architecture.md`):

- `GET /model`: the entities, with each attribute's type, enum values, required and default; their references,
  states and transitions, operations and rules; the use cases (steps, actors); the pages; the roles with their
  titles; the authorization's grants.
- `GET /use-cases` and `GET /capabilities`.
- `/events/...`: the business events.
- `GET /work`: the caller's work items.
- `/help/...`: the online help, described in the next section.

What it can give us, in place of what an application declares by hand today:

- **Form keys** ([form-keys.md](form-keys.md)): the application's pages are in the model, so a form key can name
  one of them, and the model editor can offer them. This answers §8's question 1, where forms are registered.
- **Roles:** the model's roles, in place of `roles.json`.
- **Policies:** what a decision table may read (the entities' attributes, with their types and values), in place
  of an undeclared `decisionContext` (see *An application's own facts*, above).
- **Triggers:** a business event (an entity's transition) starts a process or a policy.

To settle:
- how bpmn-web reaches the application's model (a URL in the settings, read at start or when needed);
- whether `/work` and our task lists overlap;
- who may read `/model`.

### Help

An MDE application has a help system:
- `@ai-mde/help` (`ws/mdex/packages/help`);
- the application's `docs/` (`user-guide.md`, `walkthroughs/`, `capabilities/`);
- `GET /help/route?path=...` and `GET /help/page/<id>`;
- a React `HelpPanel` on the right of the page.

Our pages, the task form and the editors, would take part in it:
- the help of a task's page, from the model's documentation and the task's form fields;
- the user guide's section for a process.

Not started; noted only.

### Integrating with MDE's specs

MDE's specs (`specs/business/`, `specs/design/`) describe the same application: its workflows, roles, rules and use
cases. Still open: what integrating means. Some candidates:
- models made from the specs' workflows;
- the specs' rules as decision tables;
- a model's tests from the use cases;
- links back from a model to the spec it realizes.

### Project assignment, in the HR demo

A workflow of several steps and actors:

1. The **project coordinator** (who coordinates several projects) records a need: the project, the skills, the
   dates.
2. The coordinator matches the need's skills to employees and proposes one.
3. The employee's **manager** approves the proposal.
4. The **employee** reviews it, agrees or not, and comments.
5. The **project manager** accepts the assignment, and the assignment is added.

It would use:
- the HR demo's employees, skills and projects;
- an assignment policy for each step (the employee's manager; the project's manager);
- notifications;
- the employee's comments kept on the case;
- a form key for the matching step (the application's assignment form).

`Assign Employee` today is service tasks only (read the employee, add the assignment). MDE's `c:\mde\hr` specified
the same domain: project matching, propose and approve, and the project assignment's states
(`docs/diagrams/state-project-assignment.md`).

## On hold

- **One pool of decisions:** policies referenced by role instead of the `assignment|security|notification`
  folders. Not decided.

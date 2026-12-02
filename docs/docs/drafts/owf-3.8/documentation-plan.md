# Editorial standards and documentation plan

This document defines how the OWF 3.8 documentation rewrite should grow.

## Information architecture

The public documentation should have six user-facing sections:

1. **Get Started** — what OWF is, how to try it, and how to run a first workflow.
2. **Use OWF** — start cases, perform work, manage assignments, and inspect history.
3. **Design Workflows** — BPMN modeling, forms, data, decisions, timers, and verification.
4. **Integrate Applications** — APIs, connectors, delegates, embedded UI, messaging, and agents.
5. **Operate OWF** — installation, configuration, deployment, monitoring, security, and maintenance.
6. **Reference** — supported BPMN, extensions, configuration, CLI, APIs, and testing syntax.

Internal architecture and development material should remain separate from the user journey.

## Progressive examples

Use the same examples throughout the documentation:

- **Hello** — start and complete the smallest workflow.
- **Leave Application** — forms, assignments, decisions, rules, deadlines, and tests.
- **HR Application** — integration, connectors, security, embedded UI, and operational concerns.

Readers should gain complexity without having to learn a new business domain on every page.

## Writing rules

- Start with the user's goal.
- Explain the concept before the mechanics.
- Use one authoritative page for each subject.
- Prefer short procedures and verified examples.
- Define a term the first time it appears.
- Use the same name for a concept in the UI, model, API, and tests.
- State prerequisites and expected results.
- Distinguish OWF behavior from host-application behavior.
- Mark draft or version-specific behavior clearly.
- Do not imply that an example was executed unless it was executed.

## Page template

Each task-oriented page should answer:

1. What will I accomplish?
2. What do I need first?
3. What are the steps?
4. What should I see?
5. What can go wrong?
6. Where do I go next?

Reference pages may use a different structure, but they should still identify version, scope, and source of truth.

## Verification workflow

Before a page leaves the draft area:

- verify commands and API examples against OWF 3.8;
- verify navigation and labels against the actual application;
- add screenshots only after the UI is stable;
- test every tutorial from a clean environment;
- check links and code blocks during the documentation build; and
- record unresolved assumptions rather than silently guessing.

This first package establishes the structure. The next pass should verify the tutorials, add screenshots, and expand the Use OWF, Integrate Applications, and Operate OWF sections.

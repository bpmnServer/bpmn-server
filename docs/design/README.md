# Design notes

How BPMN Server (OWF) is meant to work, decided before or while it is built. Each note says its status at its top;
what is released is in the packages' `CHANGELOG.md` and the user documentation (`docs/docs/`). Notes are grouped
here by what they are now (2026-12-08). Removed in the 2026-12-08 cleanup (in git history): `outbox.md` (superseded by
communication-interaction.md and the Messaging add-on), `work-concepts.md` (superseded by work-rules.md),
`business-labels-roles-assignment.md` (built otherwise: labels, list columns, policies; the proposal stays on PRs
#281/#286), and `dev-loop.md` (a how-to, now in CONTRIBUTING.md: The short loop).

## Where things are going

- [releases.md](releases.md): 3.7.6, 3.8 and 3.9 in one page, for contributors, and what is open for review
- [roadmap.md](roadmap.md): what comes next, and what is held
- [roadmap-3.8.md](roadmap-3.8.md): 3.8, application integration (its scope)
- [target-architecture.md](target-architecture.md): the target architecture, the release strategy
- [ui-3.9.md](ui-3.9.md): the 3.9 product UI, being built

## Pages (3.9)

- [pages.md](pages.md): pages as JSON, blocks and panels (built)
- [pages-decisions.md](pages-decisions.md): every decision made on the pages and the designer (B1–B55)
- [pages-package.md](pages-package.md): the pages and the designer as a package of their own (planned)
- [model-view.md](model-view.md): the Model View component (its Catalog part built; the rest taken over by the pages)

## Built: how the code works

- [api-v3.md](api-v3.md): API v3 (its header says draft for 3.7; built since: `docs/docs/api-v3.md`)
- [app-contract.md](app-contract.md): the application's contract
- [case-timeline.md](case-timeline.md): a case's timeline and history
- [communication-interaction.md](communication-interaction.md): communication and interaction
- [conditional-events.md](conditional-events.md): conditional events (phase 1)
- [connectors-as-files.md](connectors-as-files.md): connectors as files
- [context-object.md](context-object.md): one context object
- [decision-context.md](decision-context.md): decision tables, one protocol
- [engine-isolation.md](engine-isolation.md): the host writes nothing of the engine's
- [expressions.md](expressions.md): one set of names for every expression
- [form-lookups.md](form-lookups.md): a field's choices from a source
- [form-rules.md](form-rules.md): form rules
- [gherkin-testing.md](gherkin-testing.md): unified Gherkin testing (steps 1–5)
- [notification-policies.md](notification-policies.md): notification policies (a first slice)
- [owf-namespace.md](owf-namespace.md): the `owf:` namespace
- [policy-architecture.md](policy-architecture.md), [policy-language.md](policy-language.md),
  [policy-json.md](policy-json.md), [policy-notation-examples.md](policy-notation-examples.md): policies
- [security-policies.md](security-policies.md): security policies (a first slice)
- [work-rules.md](work-rules.md), [work-rules-syntax.md](work-rules-syntax.md): work rules
- [workload.md](workload.md): a person's or a team's open work (first version)
- [add-ons.md](add-ons.md): add-ons
- [model-metadata-and-camunda-jobs.md](model-metadata-and-camunda-jobs.md): a model's record, Camunda's jobs (in part)
- [setup-wizard.md](setup-wizard.md): one settings schema, the setup wizard (in part)
- [configuration-inventory.md](configuration-inventory.md): every setting, where it is defined and set

## Designed, not built (or only in part)

- [application-integration-design.md](application-integration-design.md): application integration (phase 1 built)
- [integration-protocol.md](integration-protocol.md): the integration protocol's extensions
- [request-identity.md](request-identity.md): who a request is for
- [host-users.md](host-users.md): users belong to the host
- [form-keys.md](form-keys.md): a task's form from the application
- [assignment.md](assignment.md), [labels.md](labels.md): first drafts (since: policies, the Labels add-on)
- [multi-app-tenants.md](multi-app-tenants.md): several applications, tenants (held past 3.8)
- [scheduling-performance.md](scheduling-performance.md): scheduling and monitoring (its policies now work rules)
- [setup-dialog.md](setup-dialog.md): the setup dialog
- [OWF-outbox-services-correlation.md](OWF-outbox-services-correlation.md): inbox and outbox, correlation, recovery
- [work-items.md](work-items.md): subtasks, notes, people, documents on a task (a discussion)
- [stop-continue.md](stop-continue.md): stopping and continuing a case (for a full discussion)
- [ad-hoc-sub.md](ad-hoc-sub.md): ad-hoc sub-processes (deferred)
- [policy-vocabulary.md](policy-vocabulary.md): the policy vocabulary (parked)

## The product owner's texts, kept as given

- [communication-architecture.md](communication-architecture.md): the communication and interaction architecture
- [functional-groups.md](functional-groups.md): the functional add-on groups

# AI Instructions for BPMN Server Product Development

**Audience:** AI coding agents and human contributors building, fixing and maintaining the BPMN Server product—not application developers who merely use it.

This document expands the mandatory workflow in [CONTRIBUTING.md](CONTRIBUTING.md). AI systems should read both at the beginning of any coding task.

## 1. Operating contract

You are working inside a workflow-engine **monorepo**. First inspect the actual code, package versions, relevant tests, `docs/features.yaml` and documentation. Never assume a feature exists because it appeared in a design proposal or prior chat. Distinguish **implemented**, **proposed** and **unsupported** behavior in your outputs and docs.

Preserve existing public contracts by default: model XML, instance persistence, APIs, interfaces, delegate services, and supported sample applications. Do not substitute a new design for an existing pattern without reviewing backwards compatibility. Keep `appDelegate` available as a supported extension point.

Prefer focused changes with tests to broad speculative rewrites. Minimize unrelated refactors. Ask for design approval when changes affect architecture or compatibility; for an already-approved scoped task, execute through validation rather than repeatedly asking permission.

## 2. AI-assisted change workflow

```mermaid
flowchart TD
  A[Read task + inspect repo] --> B[Map affected features, contracts, tests]
  B --> C[Plan acceptance criteria + risks]
  C --> D[Implement coherent small change]
  D --> E[Add/update automated tests]
  E --> F[Run focused tests and fix failures]
  F --> G[Update docs, examples, changelog]
  G --> H[Update docs/features.yaml and regenerate features.md]
  H --> I[Run full build, tests, feature check]
  I --> J{All required gates satisfied?}
  J -- No --> D
  J -- Yes --> K[Review diff + report results]
  K --> L[Commit, push or open PR]
```

### Stage A — Understand

- Inspect implementation and actual API signatures. Search for equivalent existing functionality and prior design decisions.
- Read tests/examples and locate all affected packages, host integration and documentation.
- Read `docs/features.yaml` for affected features. Do not change catalog status to `supported` before validating real behavior.
- Identify whether the request is a bug, behavior change, documentation update, refactor or architecture proposal.
- Write acceptance criteria with observable outcomes, including failure and security cases.

### Stage B — Change

- Implement the approved change in the responsible package; keep dependency boundaries clear.
- Reuse engine APIs and established execution behavior. Do not invent undocumented APIs in examples.
- For API or storage changes, verify callers, persistence compatibility, startup/recovery, and multi-server concurrency where applicable.
- Add deterministic automated tests that would fail before the fix and pass afterward.
- Avoid changes that silently alter model semantics or security policy.

### Stage C — Evidence

Perform these **before committing or pushing**:

```bash
npm run build
npm test
npm run features
npm run features -- --check
git diff --check
git status --short
```

Then an independent review of the diff against the [engineering policies](#3-specific-quality-rules) (another agent or session, never the one that wrote the change).

Also run package-specific tests and model verification or end-to-end scenarios affected by the change. `npm run features` **writes** `docs/docs/features.md` and test annotations, so inspect those changes before commit.

testSampleApp's web and UI tests run in one process, on one app and one database (`test/all.mjs`, `test/support/webApp.mjs`): each file is a suite, its environment put back after it. A new test file there should not assume a fresh app: use names of its own, and leave what it added. `startWebApp({ env })` sets settings for the file; a setting read only at start, or options about the start itself, get a second app on the same data; `startWebApp({ isolated: true })` gives an app and database of its own, for a file that cannot yet share (to be made to share). One file alone: `node --import tsx --test test/web/<file>` (its own app, as before); `TEST_ONLY=<part of a name>` with `test/all.mjs` runs a few files together (`TEST_ONLY=test-paths node --import tsx test/all.mjs test/ui`: `all.mjs` takes folders, never a file).

A UI test pays for its page and editor (about 2–3 s); keep it to that. **Sign in from the kept session**, not the login page: `signIn(context, web, user)` or `signedInPage(browser, web, user)` (`test/support/signedIn.mjs`); never log out of it, as the session is shared by the whole run: to be someone else, clear the cookies; the login page only where signing in or out is what is tested. **No fixed waits for the product**: await what it does, such as a response, an element, or its own method (`window.bpmnModeler.get('problems').check()` rather than sleeping out the Problems tab's pause). **Time the page spends waiting is the page's clock** (Playwright `page.clock.install()` and `runFor`), as the Test tab's Simulate is played. A setting that waits, such as the browser test's `checkTimeoutSec`, is set short where a test fails on purpose. Measure a change on a few runs: timings vary up to 2× run to run.

The above are documented gates, not a claim that CI or Git hooks currently enforce them. Report actual pass/fail results. If you cannot execute the checks, explicitly label them **NOT RUN** and do not claim the change was verified.

### Stage D — Documentation maintenance

For every observable change, inspect and update:

| Artifact | Requirement |
| --- | --- |
| Source and automated tests | Required for behavior changes |
| `docs/features.yaml` | Update feature entry, supported/partial status and code/test/example links |
| `docs/docs/features.md` | Regenerate using `npm run features`; do not hand-edit |
| `docs/docs/api-v3.md` | Regenerate from API v3's OpenAPI document using `npm run api-docs` (after `npm run build`); do not hand-edit |
| `docs/docs/` | Update affected user documentation, API pages, setup/configuration and examples |
| `packages/*/CHANGELOG.md` | Update affected package(s) for externally visible changes |
| `docs/docs/whats-new-*.md` | Update when preparing a release or explicitly requested |
| Design/ADR | Record substantial architectural choices and migration plan |

Do not mark a proposal as shipped. Do not document a speculative endpoint as an existing endpoint. Preserve the current feature catalog's reference and test-tag conventions.

### Stage E — Final report / PR handoff

Every completed change must include:

```text
Change: <what and why>
Affected packages / features: <paths and feature IDs>
Implementation: <key changes>
Tests: <commands and exact PASS / FAIL / NOT RUN>
Documentation: <updated pages and examples>
Feature catalog: <YAML updates and generated page status>
Changelog: <package/version section or explicit internal-only rationale>
Compatibility / migration: <impact or none>
Engineering policies: <violations found, introduced or existing, and how settled; or none>
Open risks: <unverified areas>
Commit/PR: <link or SHA, only after actual creation>
```

## 3. Specific quality rules

**Automated testing.** New features require positive, negative and regression cases. Bug fixes require a reproducer where feasible. Tests must validate behavior and observable outcomes, not simply exercise functions. The application test harness (`testSampleApp`) is an appropriate place for integration scenarios.

**Model verification.** Check BPMN XML import/export and execution behavior where relevant. Include wait-state, message correlation, duplicate notification and failed-call scenarios for connectors, triggers and User Tasks.

**Persistence.** Exercise MongoDB/SQLite/memory where the change touches shared storage interfaces; if a backend cannot run locally, describe exactly what wasn't tested. Preserve instance/item identifiers, locks, timers and restart semantics.

**Security.** Enforce authenticated task operations and connector authorization; check input validation, secrets, injection, data exposure and application separation where relevant.

**Compatibility.** Preserve delegates as an escape hatch. For breaking changes, document migration, tests and release notes before merge.

**Truthfulness.** Never fabricate test results, checked-in files, commit SHA, or runtime capability. Document limits explicitly.

**Engineering policies.** How the code is built, judged by a reviewer reading the diff and the code it touches (an independent review, such as `/code-review`, before the PR), not by a script. For each policy the change touches: conforms, partly, violates or not checked, with the file and lines; a violation says its severity, its fix, and whether the change introduced it. A violation the change introduces is fixed or explicitly accepted by the maintainer in the PR; an existing one is reported, never fixed in passing unless the change needs it.

| ID | Policy | The reviewer asks |
|---|---|---|
| EP-01 | Engine stays generic | bpmn-server depends on no application, add-on or host: add-ons live in the host and the engine calls back (`appDelegate`, services) |
| EP-02 | Package boundaries | Dependencies go server ← client, web, mcp; no cycles; no package reaches another's internals |
| EP-03 | Contracts | The API, the model (XML, `owf:`/`camunda:`) and the stored data stay compatible; an incompatible change is explicit, with its migration and release note |
| EP-04 | One implementation | No second path for the same behavior; a change that supersedes code removes it (callers and stored data handled), unless compatibility needs it |
| EP-05 | Unfinished is not dead | An unused engine method may be an unfinished feature: propose finishing it, never delete it unasked |
| EP-06 | Nothing speculative | No option, flag or abstraction nobody asked for; BPMN semantics without opt-out flags |
| EP-07 | Refactor rather than patch | Another special case considers the cleaner change, in proportion to the fix and its risk |
| EP-08 | Failures surface | Errors are raised or recorded with their context (item, instance, element), never swallowed |
| EP-09 | No access rule of its own | Security is enforced where the application's design sets it; framework features add no access rule |
| EP-10 | Multi-server safe | Shared state goes through the data store with its locks; nothing kept in one process's memory that another server needs |
| EP-11 | Types at boundaries | Public interfaces typed (`interfaces/`); no needless `any` across them; input from outside validated |

**Scope discipline.** Do not commit generated noise, unrelated files or secrets. Prefer maintainable interfaces/adapters to plugin-specific dependencies in the engine.

## 4. Reusable instruction to an AI assistant

> You are contributing to the BPMN Server product. Follow repository `AGENTS.md`, `CONTRIBUTING.md` and this guide. Inspect actual code/tests/catalog before making assumptions. Implement the requested change with automated regression tests; update affected documentation, `docs/features.yaml`, regenerate `docs/docs/features.md`, and update affected package changelogs. Run build, tests, catalog check and diff validation before commit/push. Report exact outcomes and never claim an unrun check passed.

This is a project instruction to agents, **not** a runtime prompt for end users of BPMN Server.

# AI agents: start here

**Building a workflow on BPMN Server** (a model, its forms, its tests)? Read [docs/docs/ai/building-workflows.md](docs/docs/ai/building-workflows.md); on a server, start with its `/llms.txt`. The rest of this file is for agents changing BPMN Server itself.

# AI contributor instructions

This file applies to the entire repository. Its audience is **coding agents enhancing BPMN Server itself**, not BPMN product users.

Read [CONTRIBUTING.md](CONTRIBUTING.md) and [AI-CONTRIBUTING.md](AI-CONTRIBUTING.md) before editing.

Mandatory pre-commit/pre-push requirements:
1. Inspect implementation, existing tests, related documentation and `docs/features.yaml` before coding.
2. Preserve API/model/storage contracts, backwards compatibility and `appDelegate` as an optional escape hatch.
3. Add or update automated regression tests for behavioral changes.
4. Update relevant documentation/examples and affected package `CHANGELOG.md` files.
5. Maintain `docs/features.yaml`; run `npm run features` to regenerate `docs/docs/features.md` and test tags; do not hand-edit generated page.
   A change to how the engine behaves goes in `docs/specs.yaml` (one rule each), its tests named by `@spec:<id>` (the rule holds) and `@never:<id>` (what it forbids does not happen); run `npm run specs`.
6. Run `npm run build`, `npm test`, `npm run features -- --check`, `npm run specs -- --check`, `git diff --check`; inspect results and diff.
7. Report actual PASS/FAIL/NOT RUN checks, compatibility implications and outstanding risks. Do not claim unrun tests passed or invented functionality exists.
8. Commit and push only after required gates pass; when blocked, disclose the blocker and seek review rather than silently skipping checks.

Follow the fuller change workflow and PR handoff contract in [AI-CONTRIBUTING.md](AI-CONTRIBUTING.md).

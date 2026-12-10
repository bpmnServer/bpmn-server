# Releases: 3.7.7, 3.8, 3.9

**Status:** the plan as of 2026-12-09. Written for contributors: what each coming release holds, where its detail is,
and where help and review are welcome. Released versions are on npm: `latest` is 3.6.1, `next` is 3.7.6 (released 2026-12-09).

| Release | What it is | Branch | State |
|---|---|---|---|
| **3.7.6** | #299, export/import, the licence | `release/3.7.6`, tag `v3.7.6` | Released 2026-12-09 (npm `next`) |
| **3.7.7** | The other known bug fixes, on 3.7.6 | not made yet | Planned; may go into 3.8 instead |
| **3.8** | Application integration, side by side | `3.8` | Built in part; not released |
| **3.9** | Specs, conditional events, the new product UI | `3.9` (includes 3.8) | In progress |

## 3.7.6: released

Released 2026-12-09 from what `release/3.7.6` held: a converging gateway left waiting once nothing can reach it any more
goes on ([#299](https://github.com/bpmnServer/bpmn-server/issues/299)), with export/import and the licence. The fixes
below were not in it. Published by the tag-triggered workflow, the first release it published; on npm under `next`.

## The other known bug fixes: 3.7.7 or 3.8, not decided

3.8 is a feature release with breaking changes, and 3.9 is some way off, so the engine's fixes should ship on their own
first. The fixes were found by the engine's specs (below) and by issues; each comes with its regression test.

- An error a called case does not catch reaches its caller's error boundary (it went on as if the called case had succeeded).
- A standard loop reads its `loopCondition` and `loopMaximum`.
- What a step's end does (its output parameters) is done before the flow goes on; a call activity's boundary events work.
- A sub-process cut short by an error stays cancelled.
- An exclusive merge cancels only the branches racing to it, not one that reaches it by a loop after it.
- A case ends when a signal thrown on another branch ends its last branch.
- An event-based gateway with more than one flow in is a merge, not a join.
- Compensation outside a transaction; a cancelled transaction compensates the latest step first.
- Receive and send tasks use their message; a service can make its task wait; a waiting task's inputs are saved.
- From 3.8, where they apply to 3.7: a `pre-query` listener no longer widens what a user sees; a closed MongoDB store
  stays closed; a task whose element the model no longer has no longer breaks the task list; SQLite on Node 22.5–22.12
  says what is missing; bpmn-web's swapped setting descriptions, the menu on a phone.

Still to decide for that release: whether a terminate end event in a sub-process ending only that sub-process (BPMN 10.5.3; it
ended the whole case) ships in a patch, as it changes how existing models behave. Also: a test naming each closed bug
issue. Every fix is also merged into `3.8`.

## 3.8: application integration

An existing application and OWF side by side: the application keeps its users, sign-in and data; OWF runs beside it,
and the two meet through an identity the application vouches for, OWF's API and pages, and connectors OWF uses to call
the application back. Detail: [roadmap-3.8.md](roadmap-3.8.md).

- The application's contract (`app-contract.json`): its APIs, roles, pages and models; the contract card makes
  connectors from an API's own OpenAPI document.
- Handoffs: a person sent from the application to an OWF page (a task, a start form, a case) with no second sign-in,
  and back.
- An outbox in every instance: what a step sends to another instance goes after the save; a message is taken once.
- Camunda 8 models: FEEL, `zeebe:` task extensions, script and business rule tasks, ad hoc sub-processes (AI agents).
- Policies (assignment, notification, security) as one add-on, with their own language and editor.
- Breaking: a cancelled step is `cancelled` with its end time (it was `end`); a sub-process's data is its parent's, as
  in Camunda; the engine has no add-ons, the host houses them.

Held past 3.8: tenants and quotas, workspaces, Work Management.

## 3.9: specs, conditional events, the product UI

- **Specs**, a catalog of the engine's rules: [specs.yaml](../specs.yaml), its page [specs.md](../docs/specs.md). Each
  rule names its tests (`@spec:<id>`, and `@never:<id>` for what it forbids); a rule still a decision runs as `todo`.
  The rounds so far found the fixes listed under 3.7.7.
- **Conditional events**, phase 1 built: [conditional-events.md](conditional-events.md).
- **The product UI**: pages as JSON, blocks and panels, a page designer: [ui-3.9.md](ui-3.9.md), [pages.md](pages.md);
  the pages and their designer to become a package of their own: [pages-package.md](pages-package.md).
- The task list and a workload view: [workload.md](workload.md).
- For discussion: pausing a case or a branch and continuing it: [stop-continue.md](stop-continue.md).
- Further on: [roadmap.md](roadmap.md).

## Open for review and contribution

- **Converging gateways** ([discussion #298](https://github.com/bpmnServer/bpmn-server/discussions/298)): an inclusive
  join that waits only as BPMN's table 13.3 says (not for a token that can arrive only by a loop onto a flow already
  taken), and an exclusive merge that lets each token through on its own (today the first to arrive goes on and the
  others racing to it are cancelled). Both change how existing models behave, so we see them as opt-ins on the gateway
  (`owf:` attributes) first, the default in a major version perhaps.
- **The specs' open decisions**: the catalog's Gaps list them; each is a question on how the engine should behave.
- **The 3.7.7 fixes**: a review of each fix against BPMN, and models from real use that the specs do not reach.

How: a pull request against `3.9` (or a `release/3.7.7` branch from `v3.7.6`, once made, for a fix), with its rule in `docs/specs.yaml` and its tests;
see [AGENTS.md](../../AGENTS.md) and [CONTRIBUTING.md](../../CONTRIBUTING.md).

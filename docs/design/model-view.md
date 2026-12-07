# Model View

Status: **Catalog increment implemented; Modeller and Instance Details pending** from the Model View brief (2026-12-06), for branch `3.9`.

This design consolidates the model diagram, run evidence, report and history
that are currently repeated across Catalog, Instance Details and the Modeller's
Test tab. The page shows a model and, optionally, one selected run. It does
not change BPMN execution semantics or introduce a new persistence model.

The first implementation is in `packages/bpmn-web/ui/model-view.js` and the
Catalog host. It adds the normalized JSON run boundary while keeping the
existing HTML case-view route available during the migration.

## 1. Goal and scope

Model View is one reusable, framework-free UI component with three hosts:

| Host | Use | Diagram supplied by |
|---|---|---|
| Catalog | Read-only model and scenario results | Model View's SVG diagram |
| Modeller | Scenario recording, running and debugging | The editor's bpmn-js canvas |
| Instance Details | One real case and its permitted actions | Model View's SVG diagram |

The component owns the common run presentation. The host owns how runs are
created, which actions are permitted and which diagram adapter is connected.

The Model View does not replace the model editor, change the engine, or make a
scenario executable as a real case. A scenario dialog is available only in the
Modeller and never on a real case.

## 2. Page structure

The page has these regions, in order:

1. Model summary, using the artifact's optional front matter: title,
   description, tags, objects and industries.
2. Diagram, in one of the view modes described below.
3. Tabs: `Runs`, `Report` and `History`.

The Runs tab is labelled `Scenarios` in Catalog and Modeller, and `Case` on a
real Instance Details page. It has a runs list on the left and the selected
run on the right. On narrow screens the list may become a collapsible region;
the page must not require horizontal scrolling at 390px wide.

The selected-run region contains:

- Simulate, when the host permits it.
- Debug, only in the Modeller.
- The scenario dialog, only in the Modeller and only for test scenarios.
- Filter and timeline.
- Instance information and data.
- Items, open by default.
- Logs, only when logs exist.

Report and History are views over the selected model/run. They reuse the
existing report and timeline data rather than creating a second representation.

## 3. Diagram modes and adapter

The component has two diagram modes of its own:

### View, no run

Draw the model. Clicking an element opens the details that the current Report
provides (`popupsFromReport` is the existing source to replace or wrap).

### View, a run selected

Draw the model with item sequence badges and state colours. Simulate supports
Back, Step, Play and Stop, Show details and close-up. The element being played
stays in view.

The Modeller's edit mode is supplied by the editor, not by a third diagram in
Model View. The editor remains in place and the Test tab's run overlay is
connected through this adapter:

```ts
interface DiagramAdapter {
  mark(elementId: string, marker: string): void;
  clear(): void;
  badge(seq: number): void;
  scrollTo(elementId: string): void;
}
```

The Model View SVG implements the same adapter. The component therefore sends
run decorations to either SVG or bpmn-js without knowing which host owns the
canvas.

The existing simulation modules remain the source of simulation behavior:
`modeler/src/simulation/simulation.js` and `stage.js`.

## 4. Host capabilities

The data contract below is common. Host capabilities are supplied by the
embedding host and are not inferred from the run's `kind` or `status`.

| Capability | Catalog | Modeller | Instance Details |
|---|---:|---:|---:|
| View model | yes | yes | yes |
| Edit model | no | yes | no |
| Record/run/debug scenarios | no | yes | no |
| Simulate selected run | yes, when a catalog simulation exists | yes | as currently supported for the case |
| Retry, assign, force | no | no | only when permitted |
| Scenario dialog | no | yes | no |

The host must enforce permissions. Model View may hide unavailable controls,
but hiding a control is not authorization. Existing permission sources remain:
Catalog readers and guest restrictions, Modeller `READ_ONLY` and `TESTS_OFF`,
and Instance Details API v3 security and item access.

## 5. Normalized data contract

Every host supplies the same normalized shape. The page does not know whether a
run came from a scenario file, an in-memory simulation or a real case.

```ts
interface ModelViewModel {
  model: {
    name: string;
    xml: string;
    frontMatter?: {
      title?: string;
      description?: string;
      tags?: string[];
      objects?: string[];
      industries?: string[];
    };
  };
  runs: Array<{
    id: string;
    label: string;
    kind: 'scenario' | 'simulation' | 'case';
    status: string;
    passed?: boolean;
  }>;
  selectedRun?: {
    id: string;
    instance: unknown;
    items: unknown[];
    logs: unknown[];
    rationale: unknown;
    timeline: unknown;
    data: unknown;
  };
}
```

`selectedRun` is fetched by its `id`; it is absent when no run is selected.
The common fields are intentionally normalized, while the values inside
`instance`, `items`, `logs`, `rationale`, `timeline` and `data` retain the
existing server/modeler shapes until a later contract cleanup.

The server-side source mapping is:

| Model View field | Existing source |
|---|---|
| `model` | model definition/XML and catalog metadata |
| `runs` | catalog scenarios, modeller test runs, or the selected case |
| `selectedRun.rationale` | `rationaleSteps` / existing rationale rendering |
| `selectedRun.items` | `itemStories` / instance items |
| `selectedRun.timeline` | `caseTimeline` |
| `selectedRun.logs` | instance logs |
| `selectedRun.data` | instance variables/data |

`renderInstance` currently computes additional page fields (`vars`, `actors`,
`notifications`, `user`, `person`, `framed`, `accessRules`, `svg`,
`decorations`, `definition`, `lastItem`, `stories`, `testCase`, `access`,
`accessDetails` and `modelJson`). The first Model View adapter may use these
existing values at the host boundary, but the component should consume the
normalized fields above rather than depend on `renderInstance`'s full response.

## 6. Existing routes and persistence

The first implementation wraps existing sources; it does not invent a new run
store.

| Host/source | Existing behavior |
|---|---|
| Catalog list | `GET /ui/data/catalog` |
| Catalog simulation | `POST /ui/data/catalog/simulate` with `{ name, scenario }`; returns `{ scenario, ok, error, status, steps, runId }` |
| Catalog kept run | `GET /ui/data/catalog/run/:id` |
| Catalog report/history/take | `/report/:name`, `/history/:name`, `/take/:name` |
| Instance Details | `/instanceDetails?id=<id>`; `&simulate` keeps the existing simulate behavior |
| Modeller | `/model/edit/<name>` and `/model/test/*` |

Scenarios remain Gherkin in `<model>.feature`. Modeller test runs remain
ordinary database instances with `test-` IDs; the last scenario case may also
be saved under `test-cases/<model>/<scenario>.json`. Catalog simulations remain
in memory, currently 30 runs for one hour. These persistence differences are
hidden by the normalized `runs` and `selectedRun` contract.

URL selection remains host-owned:

- Catalog adds `run=<id>` to its existing hash route.
- Instance Details keeps `id=<id>` and its selected case is the only run.
- Modeller keeps `/model/edit/<name>` and the editor's current Test-tab state.

## 7. Reused implementation boundaries

Move or wrap existing behavior before replacing it:

- Move or wrap simulation: `modeler/src/simulation/simulation.js`, `stage.js`.
- Move or wrap timeline: `modeler/src/instance/timeline.js`.
- Move or wrap report rendering: `modeler/src/report/view.js` (`reportOf`).
- Keep server-side rationale, item stories and case timeline computation.
- Wrap `TestPanel.js`; do not rewrite its roughly 2,200 lines in one change.
- Replace or isolate `popupsFromReport`, because it currently depends on jQuery
  UI's dialog.
- Replace the Catalog iframe of `/ui/data/catalog/run/:id` only after the
  read-only component has the same data and visual behavior.

The new component belongs in `packages/bpmn-web/ui/`, remains framework-free,
and follows the existing `ui/pages/catalog.js` shell conventions.

## 8. Acceptance criteria

The first read-only Catalog increment is complete when:

- A model can be viewed with no run selected.
- Clicking any diagram element opens its Report details.
- Selecting a run shows every item number with the agreed state colour:
  blue started, green done and orange waiting.
- Simulation supports Back, Step, Play, Stop, Show details and close-up; the
  played step remains in view.
- Runs, Report and History are reachable from the page, and Items are open in
  the selected-run view.
- Logs are absent when there are no logs.
- Catalog never exposes scenario recording, debugging or real-case item
  actions.
- The page has no horizontal scroll at 390px wide.

Modeller and Instance Details add their host-specific acceptance criteria in
later increments: editor overlay and debug/recording first for Modeller; real
case permissions and retry/assign/force actions for Instance Details.

## 9. Delivery increments

1. Land this design note and the normalized contract.
2. Build a framework-free Model View component and a fixture for review.
3. Replace Catalog's read-only case iframe and verify the Catalog routes.
4. Integrate Instance Details and preserve permitted real-case actions.
5. Integrate the Modeller's Test tab through the diagram adapter; recording
   and debugging are last because they have the largest compatibility surface.

Each increment should use the existing UI tests and build commands named in the
brief. The test suite is not run as part of this documentation-only increment.

## 10. Open decisions

- Confirm the proposed item colours and the exact blue/green/orange shades.
- Confirm whether `frontMatter` values are arrays or richer metadata objects
  when model artifacts provide them.
- Confirm the final host capability input shape before the component API is
  frozen.
- Confirm how a selected run is restored when a host's model or run no longer
  exists.

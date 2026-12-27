# The model catalog: a read-only entry point of the try site

Status: **direction decided 2026-12-26. Built on the branch catalog-mocks-settings: the index and its command, the list panel as its own piece, the read-only tests and policies, Simulate from the logs** (user page [docs/docs/catalog.md](../docs/catalog.md)). Not built: the catalog as an entry point of the try app (`apps/catalog` still there), Try copying a model into the playground. "Today" below describes the catalog before this.

## Decided (2026-12-26)

- **One site, one application: try and the catalog together.** They are two entry points of the same app:
  - the **catalog** entry browses the curated models read-only;
  - the **try** entry is the playground where you change and run a model.

  `bpmn-internal/apps/catalog` and its separate site go away.
- **Models flat**, saved the OWF way. The only subfolders are `policies/` and `test-cases/`.
- **The list panel is a piece of its own.** It reads a compiled index, `catalog.index.json`, and hands the chosen model's name to whatever sits on the right.
- **The right side is read-only:** the diagram, the scenarios and tests, the data, and the policies with their tests.
- **Simulate reads the log.** It replays the saved test cases and runs nothing.
- **Mocks** ([model-mocks.md](model-mocks.md)) let a model's scenarios run with no delegate code. They produce the logs the catalog replays.
- Separate workspaces on try are discussed in [multi-app-tenants.md](multi-app-tenants.md) §11. They are not decided.

## The idea

The catalog shows models. Its entry point runs nothing: it reads files, the index and the logs, so it needs no engine call, no database and no sign-in, even though the same app serves it.

- **The models are flat** and saved the standard way, in one folder.
- **A list panel on the left** finds models. It is its own piece, with its own data, and filters by tags, description and the model's parts.
- **A read-only view on the right** shows the chosen model: its diagram, its scenarios and tests, its data and its policies. Any scenario can be played in simulation mode.

**Simulate reads the log.** When a model's tests run, OWF already saves each scenario's last run beside the models, in `test-cases/<model>/<scenario>.json` (`packages/bpmn-web/src/testing/testCases.ts`). That file holds:
- the case as it ran: its items, logs, data and tokens;
- the model source it ran against;
- that source's hash.

Production already displays these files read-only. Simulate on the catalog replays that file on the diagram, step by step, with each step's data. So no engine runs on the site, and none runs at build time either. The tests run where the model is developed, and their logs come with the models.

A log whose hash no longer matches its model is shown as out of date, as production already does.

## Today

The catalog site is a full OWF application: `bpmn-internal/apps/catalog`, port 3030, with engine and web. It reads `catalog/models/` through `DEFINITIONS_PATH`. Its page is `packages/bpmn-web/ui/pages/catalog.js`, and its data comes from `/ui/data/catalog*` in `packages/bpmn-web/src/routes/ui.ts`.

| Wanted | Today |
|---|---|
| Models flat, saved the standard way | Yes. It reads `<name>.bpmn`, `<name>.feature`, `<name>.svg` and `policies/<Name>.rules` from one folder. Tags are in the model: `owf:category`, `owf:keywords`. |
| List as a separate piece | No. Search, list and detail are one page. |
| Filter by tags and description | Yes: search, category chips, keyword and BPMN feature. |
| Filter by the model's parts | No. |
| Grouping by topic | Only by `owf:category`, one per model. |
| Read-only model | Yes: diagram with element details, description, Report tab. |
| Scenarios and tests | Scenarios are listed with Simulate. The `.feature` text is not shown. |
| Simulate | Live, in a separate in-memory engine on the server, so the site needs an engine. It doesn't read the saved test cases in `test-cases/`. |
| Policies read-only | No. Policy chips filter the list, and the files can only be downloaded. |
| History | Git commits only. A folder that is not a git repository shows "No history". |
| Speed | Every request checks every file's time and re-reads the policies folder. A model is parsed again when it changes. |

## The models folder

One flat folder, the same layout OWF uses everywhere:

```
models/
  leave-request.bpmn          the model; its tags inside it (owf:category, owf:keywords, owf:subject?)
  leave-request.feature       its scenarios (Gherkin), with their tables and @stub blocks
  leave-request.svg           its diagram, when saved with one
  test-cases/
    leave-request/
      Approved by manager.json  the log: the scenario's last run (case, data, model source, hash); exists today
  policies/
    LeaveApproval.rules       a policy a model attaches (owf:policy)
    LeaveApproval.rules.feature
  catalog.index.json          generated: see below
```

`test-cases/` is the one subfolder, apart from `policies/`. It already exists and is where OWF saves it. The models themselves stay flat.

**Every scenario needs its log.** A model comes to the catalog with its tests run and their logs saved. A scenario with no log, or with an out-of-date log, can be read but not simulated, and the site says so. The index records this per scenario, so the list can filter on "simulatable".

## The index

A script compiles the folder into one file, `catalog.index.json`, so the list never reads every model:

```json
{
  "format": "owf-catalog-index", "version": 1, "built": "2026-12-26T10:15:00Z",
  "models": {
    "leave-request": {
      "title": "Leave request", "description": "…",
      "category": "HR", "keywords": ["leave", "approval"],
      "features": ["Exclusive gateway, conditions, default flow", "Timer events", "User task"],
      "parts": { "tests": 3, "logs": 1, "policies": ["LeaveApproval"], "mocks": true, "diagram": true },
      "scenarios": {
        "Approved by manager": { "log": "current", "ok": true, "ranAt": "2026-12-20T09:12:00Z" },
        "Rejected": { "log": "out of date", "ok": true, "ranAt": "2026-11-02T14:40:00Z" },
        "Withdrawn": { "log": "none" }
      },
      "files": { "leave-request.bpmn": "<sha1>", "leave-request.feature": "<sha1>", "leave-request.mocks.js": "<sha1>",
                 "policies/LeaveApproval.rules": "<sha1>", "test-cases/leave-request/Approved by manager.json": "<sha1>" }
    }
  },
  "by": {
    "keyword":  { "leave": ["leave-request"] },
    "category": { "HR": ["leave-request"] },
    "policy":   { "LeaveApproval": ["leave-request"] },
    "feature":  { "timer": ["leave-request"] }
  }
}
```

- The list panel fetches the index once and filters in the browser. About 100 models is tens of KB.
- The `by` tables answer "which models use this tag or policy", and they also give the counts on the filter chips.
- A scenario's `log` is `current`, `out of date` (its hash no longer matches the model) or `none`. Parts filters such as "has tests", "has policies" and "can be simulated" read this.
- `parts.logs` counts the scenarios with a current log; `parts.diagram` says the model has a layout to draw; `features` are the feature catalog's names (`modelFeatureCatalog.ts`).
- A model's `files` include its logs, so a test run saving a log changes its entry. An entry whose files have the same hashes is taken from the earlier index as it was: only changed models are parsed again. `built` stays the same when nothing changed, so the file is written only when what it says changed.
- **The command** (built): `npx bpmn-web-catalog index <folder>` writes it; `--check` writes nothing and exits 1 when it is missing or stale, so CI catches it. It reads files only and loads no engine: it imports bpmn-server's `ModelNeeds.js` alone (the whole package takes seconds to load). It lives in bpmn-web because the feature catalog does; `owf catalog index` is to forward to it (the `owf` package, not done).
- **In OWF itself** (built): the server builds the index in memory (`GET /ui/data/catalog/index`) and builds it again when the folder's files change (their times and sizes, read on each request), parsing only changed models. It does not write `catalog.index.json` into the models folder; the command does.

## The catalog entry point

The try app serves the catalog's models folder as it is, plus the index, at its catalog entry point (for example `try.omniworkflow.com/catalog`, with `catalog.omniworkflow.com` pointing there). The browser does the rest:

- **the list panel** reads `catalog.index.json`;
- **the diagram** is drawn from the `.bpmn` by bpmn-js in the browser, so no SVG needs to be saved;
- **Simulate** reads `test-cases/<model>/<scenario>.json` and plays it on the diagram, the way a case's page shows a run;
- **the scenarios, the policies and their tests** are shown read-only from their files;
- **Download** fetches the model's files. An OWF package (`.owf.zip`) can be zipped in the browser or by the index script.
- **Try** copies the model into the playground of the same app and opens it there, to change it or run it with your own inputs. The curated original is never edited.

The catalog entry reads files only. It keeps working when the playground's engine is busy or broken. Because it is the same app, Try needs no second site and no cross-site fetch.

## Components

| Component | Needs the engine | What it is |
|---|---|---|
| **Models** | no | The flat folder with its `test-cases/` logs and `policies/`: the catalog repository. Content only. |
| **Index script** | no (bpmn-server's model reader only) | `owf catalog index`, with `--check`. |
| **List panel** | no | A UI component. Input: an index. Output: the chosen model's name. Knows nothing of what sits on the right. |
| **Model viewer** | no | Read-only: diagram, description, scenarios with the `.feature` text, policies with their tests, the log player (Simulate), Report. |
| **Catalog entry point** | no | A read-only entry of the try app: the models folder, the index, the list panel and the viewer. |
| **Try entry point** | yes | The playground: a copy of a model, the editor, real runs (with mocks). |

Tests run where models are developed: in OWF, by Run tests or the Test tab, which already save the logs. That is the only place the engine is involved.

The list panel and the viewer are reused inside OWF. There, the Design page uses the same list panel over the live models folder, with its index served by bpmn-web.

## Where the code lives (to decide)

| Option | Index script and UI | Site | Models |
|---|---|---|---|
| **A (suggested)** | `bpmnServer4/packages/owf-catalog`: the log format and the case-page player are OWF's; OWF's Design page uses the same list panel | the try app (`bpmn-internal/apps/try`) gains the catalog entry; `apps/catalog` goes | catalog repository |
| B | a repository of its own | the try app | catalog repository |
| C | everything in the catalog repository | the try app | same |

With B and C, the viewer copies OWF's log player and must follow changes to the log format.

## Open questions

Answered while building (2026-12-26, the user's "go ahead" with the suggested answers):
- **1, where the code lives:** A, in bpmnServer4, but in bpmn-web rather than a new package: `src/catalog/catalogIndex.ts` and `cli.ts`, `ui/catalog-list.js`. The feature catalog, the log format and the case page are bpmn-web's.
- **4, a scenario without a current log:** shown ("no log" or "out of date") and not simulated; it stays in the catalog.

Still open:

1. ~~Where does the code live: A, B or C?~~ Answered above.
2. The addresses: `try.omniworkflow.com/catalog`, or `catalog.omniworkflow.com` served by the same app?
3. Topics: add `owf:subject` to models, or use keywords as topics?
4. ~~A scenario with no log, or an out-of-date one?~~ Answered above.
5. History on the site: the catalog repository's git log, from the index script, or none?
6. Report tab: drawn in the browser, or produced by the index script?

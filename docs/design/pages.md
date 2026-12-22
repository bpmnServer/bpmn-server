# Pages as JSON

**Status:** built 2026-12-07 (branch `3.9`): the agreed prototype (bpmn-internal `prototypes/catalog`, its four skins)
ported to the product as one codebase on the server's data; each page a JSON file; an application's changes by file;
HRDemo using them. Agreed in discussion 2026-12-06 (a page is JSON; callers ask by action; KISS first).

## 1. The parts

| Part | Where | What |
|---|---|---|
| The codebase | `packages/bpmn-web/ui/page/owf.js`, `owf.css` | the prototype's page: its skins (catalog, editor, cases, instance), its switches, its panels (filters, list, summary, diagram, Simulate with details and close-ups, the timeline, the items, Scenarios as the editor's Test panel with coverage, the Playground, the View menu, auto-hide) |
| The editor's parts | `ui/page/vendor/` | `modeler-panel.js` (OWF's bpmn-js and properties panel, bundled once), `properties-panel.css`, `owf.json` (the owf: extensions) |
| Pages | `ui/page/pages/<name>.page.json` | `catalog`, `editor`, `cases`, `case-viewer`: each names its skin, its title, and may set switches |
| Routes | `src/routes/pages.ts` | the page (the codebase with its JSON in it), the page's JSON, a case's data |
| An application's pages | `<app>/pages/<name>.page.json` (`PAGES_DIR`) | its changes to a product page, or a page of its own |

## 2. A page

```json
{ "title": "Model editor", "skin": "editor", "switches": { "workbench": true } }
```

- `skin`: `catalog` (read, simulate, take), `editor` (the model editor in place, its properties, Scenarios as a Test
  panel, the Playground), `cases` (the cases, the chosen one beside them), `instance` (one case: `?case=<id>`).
- `switches`: `cases`, `single`, `edit`, `workbench`, `simulate`, `pins`, over the skin's: the prototype's. A page file's
  `switches` is not read (2026-12-21): the skin sets them, and the address may (`?skin=…&pins=0`). What a page shows is
  its `blocks`, and its `panels` (section 4).
- `title`: the page's.

## 3. The data: the server's

| What | From |
|---|---|
| The models | `GET /ui/data/catalog` (name, title, description, category, keywords, BPMN features, scenarios, policies, files) |
| A model's XML and tests | `GET /ui/data/catalog/file/<name>.bpmn`, `.feature`: read when it is first shown |
| A scenario's run | `POST /ui/data/catalog/simulate` (run apart, nothing kept), then `GET /ui/data/catalog/run/:id?format=json` (its items, their stories, its data): each scenario of the model shown, one after another |
| A model's history | `GET /ui/data/catalog/history/<name>` |
| The cases | `GET /ui/data/cases` |
| A case | `GET /ui/page/data/case/:id`: its items, their stories, its data, its diagram and its model, as API v3 lets the person read it (`instanceView`, the same gathering as the pug case page); a summary-only case: `{ summaryOnly }`; not theirs: 404 |

## 4. An application's changes

`<app>/pages/case-viewer.page.json`:

```json
{ "title": "HR case", "panels": { "items": { "columns": ["seq", "name", "status", "assignee"] }, "timeline": false } }
```

Its `panels` change the product's by name: `false` takes that panel off the page, an object gives its options (`columns`
for `items` and `caseList`: those a person starts with). Its other keys replace the product's page's; a page of a name the product has not is the application's own (it names its
skin). Read at each request.

## 5. Routes (`/ui/page`, signed in)

| Route | Answer |
|---|---|
| `GET /ui/page/:name` | the codebase (`ui/page/index.html`) with the page's JSON in it |
| `GET /ui/page/:name.json` | the page's JSON, the application's changes merged |
| `GET /ui/page/data/case/:id` | a case, as above |

## 6. HRDemo

- Its menu (ui-shell.json): a section **Pages**: Cases, Model catalog, Model editor (the last two for designers).
- Its screens open a case in the case page (TaskPanel's done task, Workload's task: `/hr/workflow/ui/page/case-viewer?case=…`);
  `workflowAccess.js`: the catalog and the editor are the designers'.
- `apps/hrdemo/pages/case-viewer.page.json`: "HR case".

## 7. Page UI architecture (proposed)

The page's visual layout, its panels and its data should remain separate. The page owns the layout and coordinates the
current selection; a block owns placement and presentation chrome; a panel owns HTML, controls and user actions; a
DataView owns domain data, validation, saving and subscriptions.

```text
Page
├── page definition, layout and selection context
├── layout tree
│   ├── Block / panel slot
│   ├── Split
│   └── Tabs
└── DataView registry
    ├── models
    ├── selectedModel
    ├── cases
    └── selectedCase
        ├── items
        ├── rationale
        └── data
```

### Page, Block and Panel

- **Page**: page identity, title, layout, selection (`modelId`, `caseId`, `itemId`) and coordination between panels and
  DataViews.
- **Block**: position, size, tabs or split children, title-bar controls and other layout chrome. A block does not own
  domain data.
- **Panel**: a JavaScript component that displays or edits data and takes actions. A panel receives the DataViews it
  needs instead of fetching arbitrary data itself.

A block may contain one panel slot or a layout subtree. A panel may be used in different blocks or pages with different
chrome. Therefore a panel and a DataView are many-to-many: one panel may consume several DataViews, and one DataView
may feed several panels.

### Panel design

A panel is a focused interaction surface. It should declare what it displays, which DataViews it consumes, and which
actions it makes available. Panel chrome belongs to the Block; panel content and behavior belong to the Panel.

| Panel type | Purpose | Typical capabilities |
|---|---|---|
| **List** | Browse a collection | columns, sorting, paging or virtual scrolling, row selection, empty/loading/error states |
| **Details** | Inspect one selected entity | read-only and edit modes, field groups, related data, dirty tracking, save/cancel |
| **Filter** | Narrow a collection | field controls, apply/reset, saved criteria, filter chips, result count |
| **Form** | Create or edit a command | field validation, defaults, dependencies, submit/cancel, server errors |
| **Summary** | Show a compact overview | key values, status, metrics, links to details or actions |
| **Diagram / Timeline** | Explain structure or history | zoom or navigation, selection, synchronized highlighting, focused details |

Every panel should handle the same baseline states: loading, empty, error, read-only, and unauthorized. Empty has two
cases: with nothing chosen (no case, no run) the panel is not drawn and its block is left out (B30); with a choice
whose collection is empty, the panel says so. Actions should
be explicit and predictable: selection changes the page context, filters update the collection query, and save/cancel
updates or discards the DataView's draft. A panel should not silently fetch unrelated data or own another panel's
selection.

For reusable panels, keep a small contract:

```text
Panel definition
├── consumes: DataViews and selection context
├── renders: content plus state messages
├── actions: named commands with enabled/disabled rules
└── emits: selection, filter, edit, save and cancel events
```

### DataViews

The page's data should be a graph of DataViews, not the page's layout structure. A DataView may provide:

- loading, data, empty and error states;
- validation and saving through a service;
- subscriptions and refresh/invalidation;
- derived child views.

For example:

```text
cases
└── selectedCase
    ├── items
    ├── timeline
    └── rationale
```

A `ChildDataView` is a view derived from a parent view, not an HTML child. It becomes stale when its parent changes and
handles the parent's loading, empty-selection and error states. Client validation improves feedback, but the server
remains authoritative for authorization, validation and persistence.

The current implementation already has Pages, Blocks and named Panels; fetching, selection, rendering and actions are
still coupled in page modules such as `catalog.js`. Decided 2026-12-08 (B57): a DataView is a panel's JSON binding to the
page's data, not a loader; one orchestrator per page owns the context, the retrieval and the navigation; and this page
framework moves to MDE as a model-driven UI framework on React. The design: the Claude Doc "A model-driven UI framework
(MDE)".

### Layout representation

The layout stays a **12-column grid of blocks** (B1), with a block's panels as tabs (B6) or together (B13), and splits
inside a block or a tab (B41–B49): the page JSON's `panel`, `panels` and `together` as they are. Decided 2026-12-08
(B56): no tree of split and tab nodes for now. If the layout's format is to change, it changes before the pages package
is published (B55), when the format becomes a contract.

### Layout improvements (inspired by DHTMLX)

Already built:

- **Resizing**: smooth, by a block's edges and a split's divider (B17, B47, B49).
- **Collapse and maximize**: a hidden block folds sideways (B12); a double click on the title bar maximizes it (B19).
- **Tabs**: made, moved and reordered in the designer (B40).
- **Undo and redo** in the designer (B48).
- **Keyboard** in the tree control (B54).

To add, one at a time, within the 12-column grid:

- **Declarative sizing**: `minSize`, `maxSize`, `resizable` and `collapsible` on a block.
- **Responsive layouts**: below a breakpoint, side blocks move under the main block instead of forcing horizontal
  scrolling.
- **User layout state**: a person's widths, folded blocks and open tabs kept per page, with a **Reset layout** action,
  and versioned so a changed page definition does not apply stale state.
- **Layout events**: `activate`, `resize`, `collapse`, `expand` and `close`, so panels can refresh or release resources
  without owning layout state.
- **Designer parity**: the designer previews resizing, folding, tab changes and the responsive behavior.
- **Accessibility**: keyboard-accessible splitters and tabs, visible focus, ARIA roles and labels.

These do not change the separation between Page, Block, Panel and DataView.

### Ownership rules

| Concern | Owner |
|---|---|
| Position, size, tabs and splits | Block/layout |
| HTML and controls | Panel |
| Loading and cached data | DataView |
| Validation and persistence | Data service/command, with server authority |
| Selection and coordination | Page context |
| Authorization | Server |

## 8. Not yet

- The editor's Save keeps the change in the browser (as the prototype's): saving to the server is next.
- Run, Run all, Fill and Explore in the editor's Scenarios, and the Playground, act on the scenarios' runs; the model
  editor's own Test tab runs them for real.
- Business objects and topics: a model's category is its topic; the business objects (OKF concepts) come next release.
- A handoff still opens the pug pages; the shell's own places still open today's pages.
- The person's own layout (sizes, columns, folds, pins) is kept in the browser, not per user on the server.

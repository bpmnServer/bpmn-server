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
- `switches`: `cases`, `single`, `edit`, `workbench`, `simulate`, `pins`, over the skin's. The address may set them too
  (`?skin=…&pins=0`), as in the prototype.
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
{ "title": "HR case", "switches": { "simulate": false } }
```

Its keys replace the product's page's; a page of a name the product has not is the application's own (it names its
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

## 7. Not yet

- The editor's Save keeps the change in the browser (as the prototype's): saving to the server is next.
- Run, Run all, Fill and Explore in the editor's Scenarios, and the Playground, act on the scenarios' runs; the model
  editor's own Test tab runs them for real.
- Business objects and topics: a model's category is its topic; the business objects (OKF concepts) come next release.
- A handoff still opens the pug pages; the shell's own places still open today's pages.
- The person's own layout (sizes, columns, folds, pins) is kept in the browser, not per user on the server.

# Pages as JSON

**Status:** first increment built 2026-12-07 (branch `3.9`): the builder, four pages, an application's changes, HRDemo
using them. Agreed in discussion 2026-12-06 (a page is JSON; callers ask by action; KISS first).

One codebase draws OWF's pages: a page is a JSON file that says which panels it has and where; one builder in the
browser lays it out and draws the panels; an application changes a page by a file of its own, and embeds or links a
page by its address.

## 1. The parts

| Part | Where | What |
|---|---|---|
| Pages | `packages/bpmn-web/ui/page/pages/<name>.page.json` | the product's pages: `catalog` and `cases` (today's shell pages, as they are), `case-viewer` (today's case page), `editor` (the models and today's model editor) |
| Builder | `ui/page/page.js` | reads a page's data, lays out its tree, draws and wires its panels |
| Panels | `ui/page/panels.js` | `shellPage` (one of today's shell pages, `ui/pages/<module>.js`, as it is: its hash, its buttons), `frame` (a page of the server's, at its whole height), and finer ones an application can arrange: `instanceHead`, `instanceInfo`, `instanceData`, `diagram`, `simulate`, `runFilter`, `timeline`, `items`, `caseList`, `modelList`, `modelSummary`, `modelDiagram`, `scenarios`, `report`, `history`, `modeler` |
| Actions | `ui/page/actions.json` | an action (`case.view`) → the page (or address) that does it |
| Routes | `src/routes/pages.ts` | the page (the builder with its JSON), the page's JSON, a case's data |
| An application's pages | `<app>/pages/<name>.page.json` (`PAGES_DIR`) | its changes to a product page, or a page of its own |

Today's pages are not rewritten: the catalog and the cases pages are the shell's own modules (`ui/pages/catalog.js`,
`cases.js`) hosted by `shellPage`, the same code and look in the shell and on a page; they route by `ui/route.js` (the
shell's `route`/`go`, moved there so a module works without the shell) and read `data/...` against the page's
`<base href="/ui/">`. The case viewer frames today's case page. Cutting them into finer panels comes after, one at a
time, each the same code moved.

## 2. A page

```json
{
  "title": "Instance Details",
  "params": { "case": { "required": true } },
  "data": { "case": "/ui/page/data/case/{case}" },
  "layout": { "stack": [
    { "panel": "instanceHead" },
    { "split": "h", "collapse": "below", "children": [ { "panel": "instanceInfo" }, { "panel": "instanceData" } ] },
    { "panel": "diagram" }, { "panel": "simulate" }, { "panel": "runFilter" }, { "panel": "timeline" }, { "panel": "items" }
  ] },
  "panels": { "diagram": { "tools": ["tokens", "simulate", "playground"] } }
}
```

- `params`: from the address (`?case=…`).
- `data`: named sources, their `{params}` filled; a panel reads `ctx.data.<name>`. The data routes ask API v3, which
  decides what this person sees; a panel draws what it got.
- `layout`: a tree. `stack` (one under another), `split` (side by side: `sizes`, resizable, kept per page; `collapse:
  "below"` stacks it on a narrow screen), `tabs` (`param`: which is open, on the address), a `panel`, or a `page`
  included (`{ "page": "case-viewer", "params": { "case": "{case}" } }`: the cases page shows the chosen case so).
- `panels`: each panel's options; `false`: not on this page.
- `header: false`: no title line (the page has its own head, as the case viewer).

Framed (a page in the shell's frame, an application's frame) a page has no title line of its own.

## 3. An application's changes

`<app>/pages/case-viewer.page.json`:

```json
{ "title": "HR case", "panels": { "diagram": { "tools": ["tokens", "simulate"] }, "timeline": false } }
```

Merged over the product's by panel: `false` drops it, an object changes its options; other keys replace the product's.
A file of a name the product has not is the application's own page (it needs its `layout`). Read at each request.

## 4. Actions

A panel asks for another page by an action, never by its address: `ctx.act('case.view', { case })`. `actions.json`:

| Action | Page |
|---|---|
| `case.view` | `case-viewer` |
| `case.list` | `cases` |
| `case.debug` | `/dashboard/playground?instance={case}` |
| `model.view` | `catalog` |
| `model.edit` | `editor` |

KISS: one page per action, no conditions; the caller sets where to go back (`return`), none: the page decides.

## 5. Routes (`/ui/page`, signed in)

| Route | Answer |
|---|---|
| `GET /ui/page/:name` | the builder (`ui/page/index.html`) with the page's JSON in it |
| `GET /ui/page/:name.json` | the page's JSON, the application's changes merged |
| `GET /ui/page/data/case/:id` | a case as the viewer draws it (`instanceView`, the same the pug page gathers), as API v3 lets the person read it; a summary-only case: `{ summaryOnly }`; not theirs: 404 |

The builder's files (`page.js`, `panels.js`, `actions.json`, `page.css`) are `/ui`'s static files.

## 6. HRDemo

- Its menu (ui-shell.json): a section **Pages**: Cases, Model catalog, Model editor (the last two for designers).
- Its screens open a case in the case viewer: TaskPanel's done task, Workload's task (`/hr/workflow/ui/page/case-viewer?case=…`);
  `workflowAccess.js`: the catalog and the editor are the designers'.
- `apps/hrdemo/pages/case-viewer.page.json`: "HR case", without the Playground, HR's columns.

## 7. Not yet

- The catalog, the cases and the case viewer are today's pages whole: cutting them into finer panels, one at a time.
- The editor wraps today's modeler (`/model/edit/:name`) in a panel; its Scenarios and Playground are the modeler's tabs.
- The shell's own Work/Design places still open today's pages (`#cases`, `#catalog`); the new ones are in an
  application's sections. Replacing them: after review.
- A handoff (`POST /api/v3/handoffs`) still opens the pug pages; a handoff naming a page or an action: next.
- The person's own layer (sizes, columns, folds) is kept in the browser (localStorage), not per user on the server.

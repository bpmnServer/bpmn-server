# Pages

OWF's pages for an application's people: the model catalog, the model editor, the cases and one case. Each is a JSON
file one codebase draws; an application changes them, or adds its own, with files of its own.

| Page | Address | What |
|---|---|---|
| Catalog | `/ui/page/catalog` | the models: a search, topic and BPMN-feature filters; a model's summary, its diagram (a click: an element's details), its scenarios run apart (Simulate with details and close-ups, the timeline, the items), its report and history |
| Editor | `/ui/page/editor` | the model editor in place, with its properties; the View menu (which panels, where); Scenarios as a test panel (coverage, checks, inspect) and the Playground |
| Cases | `/ui/page/cases` | the cases the person may see, filtered and sorted, the chosen one beside the list |
| A case | `/ui/page/case-viewer?case=<id>` | one case: its information and data, its diagram, Simulate, the timeline, its items and why each happened |

A page is for someone signed in; a case shows what API v3 lets that person read of it.

## A page is a JSON file

The product's are in `packages/bpmn-web/ui/page/pages/<name>.page.json`:

```json
{ "title": "Model editor", "skin": "editor" }
```

`skin` is one of `catalog`, `editor`, `cases`, `instance`; `switches` turns parts on or off (`simulate`, `pins` for
auto-hiding panels, `workbench` for the dark look, `edit`).

## An application's pages

Put files in the application's `pages` folder (or the folder `PAGES_DIR` names). A file named as a product page changes
it; its keys replace the product's:

```json
{ "title": "HR case", "switches": { "simulate": false } }
```

A file of another name is a page of the application's own (it names its `skin`). They are read at each request.

To show them: link to the address (a menu entry in `ui-shell.json`'s sections, a link in the application's screens),
or frame it. HRDemo does both: its menu's **Pages** section, its task and workload screens opening a case at
`/hr/workflow/ui/page/case-viewer?case=<id>`, and its own `pages/case-viewer.page.json` ("HR case").

## Page UI architecture (planned)

A design for separating a page's layout, its panels and their data (Page, Block, Panel, DataView) is proposed in
[docs/design/pages.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/pages.md#7-page-ui-architecture-proposed). None of it changes how pages work today.

## Not yet

The editor's Save keeps a change in the browser; its Run, Fill, Explore and Playground act on the scenarios' recorded
runs (the model editor's own Test tab runs them for real). The design: [docs/design/pages.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/pages.md).

# Pages

OWF's pages for an application's people: the model catalog, the model editor, the cases, one case and analytics. Each
is a JSON file one codebase draws; an application changes them, or adds its own, with files of its own.

| Page | Address | What |
|---|---|---|
| Catalog | `/ui/page/catalog` | the models: a search, topic and BPMN-feature filters; a model's summary, its diagram (a click: an element's details), its scenarios run apart (Simulate with details and close-ups, the timeline, the items), its report and history |
| Editor | `/ui/page/editor` | the model editor in place, with its properties; the View menu (which panels, where); Scenarios as a test panel (coverage, checks, inspect) and the Playground |
| Cases | `/ui/page/cases` | the cases the person may see, filtered and sorted, their columns chosen and resized, the chosen one beside the list |
| A case | `/ui/page/case-viewer?case=<id>` | one case: its information and data, its diagram, Simulate, the timeline, its items and why each happened |
| Analytics | `/ui/page/analytics` | how long cases and their steps take, and a person's or a group's tasks: the report of **Dashboard ▸ Analytics**, as blocks; for administrators, designers and the groups `PERFORMANCE_GROUPS` names |
| Tasks | `/ui/page/tasks` | opens the task list (`/ui/tasks/`), which has its own layout, not blocks |

A page is for someone signed in; a case shows what API v3 lets that person read of it. Analytics and Tasks are pages of
their own (`/ui/page/analytics.html`, `/ui/tasks/index.html`): their addresses above redirect there.

## A page is a JSON file

The product's are in `packages/bpmn-web/ui/page/pages/<name>.page.json`. Shortened, the Cases page:

```json
{
  "title": "Cases",
  "skin": "cases",
  "columns": 12,
  "blocks": [
    { "panel": "caseFilters", "x": 0, "y": 0, "w": 12 },
    { "panel": "caseList", "x": 0, "y": 1, "w": 5, "h": 7 },
    { "panels": ["instanceInfo", "instanceData"], "together": true, "x": 5, "y": 2, "w": 7 },
    { "panel": "timeline", "x": 5, "y": 6, "w": 7 }
  ]
}
```

- `skin` is the kind of page, the code that draws it: one of `catalog`, `editor`, `cases`, `instance`, `analytics`.
- `title` is the page's heading and the browser tab's.
- `blocks` is its layout, on a grid of `columns` (12 unless said): each block at `x`, `y` (from 0), `w` columns wide
  and `h` rows high (1 unless said). A block holds one panel (`panel`), or several (`panels`) as tabs, or side by side
  under one title bar (`"together": true`).

A panel is named by its name in `packages/bpmn-web/ui/page/panels.json` (`caseList`, `diagram`, `timeline`, `items`,
`myTasks`, ...), which says what each one shows. A page has a panel once, and a page draws only the panels its kind
has.

## A page's layout: blocks and panels

Each block has a title bar. A person can click it to hide or show the block, double-click it to maximize it, drag it
onto another block to move it, and drag its edge to resize it. **View ▾** turns panels on or off, and **Reset all
panels** goes back to the page's layout. What a person changes is theirs, kept in their browser.

## The page designer

An administrator lays out a page for everyone:

- **View ▾ → Design this page…** opens a bar over the live page: add a panel (a new block, or a tab of the chosen
  block); move the chosen block, change its width and height, show its panels as tabs or side by side, remove it.
  **Save for everyone** saves the layout; **Discard** drops the changes; **Product layout** goes back to the product's.
- **`/ui/page/`** lists every page, the product's and the application's own, with its kind and where its layout comes
  from; **Design ↗** opens a page in the designer on its own (`design.html?page=<name>`), and **Page customizer ↗**
  shows the pages side by side, with **New page…** (a name, a title, and a page it is based on).

A layout is checked when it is saved: known panels, each once, every block inside the grid, no two over each other. It
is saved as the application's `pages/<name>.page.json` (its other keys kept). The same, as calls (administrators):
`PUT /ui/page/<name>.json` with `{ columns, blocks }` (a new page also gives its `skin` and `title`), and
`DELETE /ui/page/<name>.json`, which takes the application's layout away (an application's own page is deleted).
`GET /ui/page/<name>.json` gives a page's JSON as it is drawn, the application's changes merged.

## An application's pages

Put files in the application's `pages` folder (or the folder `PAGES_DIR` names). They are read at each request.

- **A file named as a product page changes it.** Its keys replace the product's: its `title`, and its `columns` and
  `blocks` (the designer writes these). Its `panels` are merged with the product's by name, as `GET /ui/page/<name>.json`
  shows: `false` takes that panel off the page (a block left with no panel goes); an object gives its options. The
  options a page applies: `columns` for `items` (a case's steps) and `caseList` (the Cases page's list), the columns a
  person starts with, in that order, until they choose their own under **Columns ▾** (kept in their browser). Other
  options are kept in the page's JSON and not used.
- **A file of another name is a page of the application's own.** It has its `skin`, its `title` and its `blocks` (make
  it with **New page…**); a file without `blocks` is not a page. Its name is lower-case letters, digits and `-`,
  starting with a letter (at most 41 characters). It is opened at `/ui/page/<name>`.

HRDemo's `pages/case-viewer.page.json` changes the case page's title and the columns its steps start with; a
`"timeline": false` beside them would take the timeline off:

```json
{
  "title": "HR case",
  "panels": {
    "items": { "columns": ["seq", "name", "started", "ended", "status", "user", "assignee"] }
  }
}
```

To show them: link to the address (a menu entry in `ui-shell.json`'s sections, a link in the application's screens),
or frame it. HRDemo does both: its menu's **Pages** section, its task and workload screens opening a case at
`/hr/workflow/ui/page/case-viewer?case=<id>`, and its own `pages/case-viewer.page.json` ("HR case").

## Page UI architecture

Pages, blocks and panels are built, as above. The design also proposes a DataView, a panel's data apart from its markup
(loading, saving, subscriptions), and more of the layout (declarative sizing, responsive layouts, layout events): those
are not built. See [docs/design/pages.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/pages.md#7-page-ui-architecture-proposed).

## Not yet

The editor's Save keeps a change in the browser; its Run, Fill, Explore and Playground act on the scenarios' recorded
runs (the model editor's own Test tab runs them for real). A person's own layout is kept in their browser, not per user
on the server. The design: [docs/design/pages.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/pages.md).

# Dynamic pages as a package of their own

Status: **planned** (the product owner, 2026-12-08: "make Dynamic Pages with the Designer a separate package; OWF
provides panels only"). Step 1 is done; the move itself waits for the decisions at the end.
Decisions so far: [pages-decisions.md](pages-decisions.md) (B1–B55).

## The boundary

**The pages package** (the framework; knows nothing of OWF):

| Part | Today in bpmn-web |
|---|---|
| Blocks: a page's grid, tabs, split tabs, sizes, a person's sizes and places | `ui/page/blocks.js` |
| Common controls: a block's bar, fold, maximize, close, View ▾, Reset | `ui/page/panels.js`, `panels.css` |
| The designer (its own tab) | `ui/page/design.html`, `design.js`, `design.css` |
| The page customizer, and the page list (`/ui/page/`) | `ui/page/page-customizer.*`, the list in `src/routes/pages.ts` |
| One tree control | `ui/tree.js`, `ui/tree.css` |
| The server: a page's JSON (product's, the application's over it), checking a layout (`layoutOf`), saving and taking back (PUT, DELETE), the list (`data/pages`), the shell | `src/routes/pages.ts` (all but `data/case`, `data/me`) |

**OWF provides panels only**:

| Part | Where |
|---|---|
| The panels' registry: canonical names, titles, types | `ui/page/panels.json` |
| The panels' code, by kind of page | `catalog.js` (catalog, editor, cases, instance), `analytics.js`, `widgets.js` |
| The product's pages | `ui/page/pages/*.page.json` |
| Where each page opens, and where cases are read | `pageAddress()`, `CASES_AT` in `pages.ts` |
| The data the panels read | `data/case/:id`, `/ui/data/cases`, `/ui/tasks/data/*`, `/dashboard/performance/data` |

## The contract between them

- **A page's code** draws its panels for the framework: `drawBlocks(el, page, draw, opts)`, where `draw(name)` returns
  `{ html, cls, count, tab }`, `false` (nothing to show now) or `null` (no such panel). It tells the framework what it
  is: `window.owfPage = { name, page, set(page), panels() }`.
- **The provider tells the server** its registry file, its product pages folder, its kinds of page (`SKINS`), each
  page's address (`pageAddress`), where cases are read (`CASES_AT`), its shell (the HTML a page is drawn in), and
  who may design (`isAdmin`). Applications keep their own pages in `PAGES_DIR`, as now.
- **Static files** are served at the same address, `/ui/page/`, from both (the framework's first, the provider's
  over them), so relative imports (`./blocks.js`) and `panels.json` keep working unchanged.

## Steps

1. **Done (B55):** the framework's code no longer builds OWF's addresses: the server gives each page's `href`
   (and `withCase`), and where cases are read (`casesAt`).
2. Move the framework's files into `packages/<name>/` (`ui/`, `src/pages.ts` as a router taking the provider's options);
   bpmn-web depends on it and passes its options; the second static mount.
3. Drop `panels.js`'s selectors for OWF's older page markup (every page is blocks now), and the old in-page designer
   (`designer.js`), unused since the designer has its own tab.
4. Its own tests (layouts, the designer) moved from `apps/testSampleApp/test/web/page-json.test.mjs`.

## Decisions for the product owner

- **Its name.** `bpmn-pages` follows today's packages; the rename to OWF names is held off (pending big changes).
- **Published to npm,** or kept in the monorepo only for now. Publishing needs its trusted publisher set up.
- **Step 2 re-links `node_modules`** across the workspaces (`npm install`): done attended, after checking for links
  (an earlier removal through linked `node_modules` wiped packages).

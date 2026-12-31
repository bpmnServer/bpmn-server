# Changelog: @omnibuilder/ui

## 0.14.0 (2026-12-31)

A flavor gives a plugin its settings on this site: `plugins: [{ id, settings }]`. The plugin reads them as
`host.settings`, an administrator's own (`GET settings/<id>`) over them. A site's text (a welcome page's, say) is
configuration then, in its flavor, not code. The flavor's schema says so; test/host-app.test.js.

## 0.13.0 (2026-12-31)

A domain service for a model catalog, so a product's catalog page can be a plugin that runs wherever a catalog is.

- `catalog` 1.0.0 (src/contract/services.js): `list()` (the models, the policies, the try site), `diagram(name)` (SVG
  text), `simulate(name, scenario)` and `run(runId)` (a scenario run apart, and that run as a case's page reads it:
  its items, logs, rationale, each step's story, timeline, data), `history(name)`, `policy(name)`,
  `policyHistory(name)`, and `href(kind, …)`: the address of a page or file the catalog links to (a file, a model's
  report, taking it, a run's page, a kept version), for a link or a frame.
- The host API answers it at `<P>/host/catalog/…`, at the same addresses as OWF's own `/ui/data/catalog/…`
  (docs/host-api.md); the host app's client has it (src/host/api.js).
- `owfCatalog(base)` (src/providers/): the service over an OWF site's catalog, for a host that has none.
- The stand-in fakes and server answer it from fixtures (`catalog`: fakes.js says their shape); test/catalog.test.js.

## 0.12.0 (2026-12-30)

The host app is configuration only: every product serves the one page, unchanged.

- `src/host/index.html` is the page of every product: served at `<P>/`, the copy's `src/` at `<P>/ui/`, the host API
  at `<P>/host/` (docs/host-api.md, "Serving the host app"). A product writes no page and no code for the host app.
- `GET session` (host API), read first: signed in or not, where to sign in (`signIn`, `{return}` the page's address),
  and the header a change carries (`csrf: { cookie, header }`). Signed out, the page says where to sign in. The tab's
  title is the flavor's.
- The flavor places the components (`regions`, src/host/placement.js): each region of the layout (app: `menu`,
  `header`; workbench: `tabs`, `panel`, `bottom`, `header`) lists what it shows, in order, each entry for the roles it
  names, with its label; a contribution of any kind the region takes (a panel in the navigator, a command in the
  header); groups in a menu (a menu button over its pages). `home` may be entries by role. `menu` stays, as
  regions.menu. A region left out shows what plugins contribute, as before.
- The stand-in server serves the page as a product does.

## 0.11.0 (2026-12-30)

The host app's client of the host API takes `headers` (an object, or a function of the method giving them each
call): `start({ root, api, headers })`, `httpServices(base, { headers })`. OWF sends its CSRF token so.

## 0.10.0 (2026-12-30)

**The Workbench's frame is here** (`src/host/workbench-frame/`, D8): the MDE Workbench's browser app, moved from the
mde repository (`packages/workbench/client` at c33abd03) with its 25 commits (git subtree). The Workbench takes it
back as a copy of this release and serves the framework's `src/` at `ui/`, from where the frame reads the tokens.
Its CSS is tested for raw colours with the rest.

## 0.9.0 (2026-12-30)

**The `workbench` layout** (`src/host/workbench-layout.js`): the navigator (its tabs the `tab` contributions, its
buttons the pages and `bottomItem`s), the page, the side panel (its tabs the `panel`s), the header actions; each side
folds (its button, Ctrl+B), remembered in the browser with the tabs chosen; drawers on a phone. A flavor's `layouts`
let a person switch (`?layout=app`). The host app defines the widgets for every plugin, which uses them by their tags.
`examples/explorer/` (files in a `ui-tree`, a file page, a details panel).

## 0.8.0 (2026-12-30)

**Any product, any plugin** (`src/providers/`): `processes` over OWF's API v3, `model` over an MDE application's API,
`workspace` over the Workbench's, each by the product's protocol only. `runInWorkbench` takes more services (such a
provider). `examples/my-tasks/` (processes). The matrix test: the four examples in five kinds of host (OWF with model
over MDE, the MDE runtime with processes over OWF, the Workbench alone and with both providers, a host with the core
services only): each runs wherever the services it requires are, and is refused, saying which, where they are not.
The providers are tested against servers answering as the products' own routes do.

## 0.7.0 (2026-12-30)

**Widgets** (`src/widgets/`, [docs/widgets.md](docs/widgets.md)): `ui-table` (sorting, paging, choosing rows by
keyboard, cards on a phone), `ui-field` and `ui-form` (labels, hints and errors tied to their controls, a summary,
the first wrong field focused, the server's errors at their fields), `ui-dialog`, `ui-drawer` and `confirm`,
`ui-tabs`, `ui-tree`, `ui-menu`, `ui-chip`, `toast`; buttons (`ui-button`). Custom elements in the light DOM, on the
tokens (no raw colour, tested), their events `ui-<what>`. Tested in Chromium by mouse and keyboard
(`docs/widgets.html`).

## 0.6.0 (2026-12-30)

**The page model** (`src/pages/`, [docs/layout.md](docs/layout.md)), from the MDE repository where it was written
(packages/pages at 50da57af, with its tests): a page's layout as one tree (`tree.js`: the rules, the changes, a
person's own layout, phones), OWF's 12-column grid as a tree (`from-grid.js`; its test converts OWF's own pages when
bpmn-server is beside this repository), rows nested by a parent field (`nesting.js`). New: `render.js` draws a tree in
the DOM (shares and "auto" sizes, tabs with arrow keys, panels together, one column on a phone). In the host app, a
`page` with a `layout` is drawn from it, each panel the `pagePanel` of its name. Example: `examples/directory/`.

## 0.5.0 (2026-12-30)

**A contract plugin in the MDE Workbench as it is** (`src/host/adapters/workbench.js`). `runInWorkbench(workbench,
folder)` runs a plugin of the contract on the object the Workbench gives its plugins: its contributions go to the
Workbench's places (page, panel, tab, headerAction, menu, bottomItem, viewer, pageTool, details, settingsTab, home),
one asking for a privilege only when the person has it, and a kind the Workbench has no place for is said
(`skipped`); `provide` becomes the Workbench's. The services made of that object: identity, settings (read), storage
(in the browser, per workspace and plugin), files, events, navigation, notify (show); a plugin requiring another is
refused, saying which. A Workbench plugin's entry becomes a three-line shim. `Registry.all()`.

## 0.4.0 (2026-12-30)

**The host app, with its `app` layout** (`src/host/`). `start({ root, api })` reads the flavor from the product's
server, gives each plugin the services the server has over HTTP (`api.js`: `httpServices`, one event stream for all,
each plugin's settings, storage and secrets its own), loads the flavor's plugins (one that cannot load is refused and
said; the others go on) and draws the layout. The `app` layout: the brand, a top menu of the pages (the flavor's
`menu`, or every page by its order), header actions, who is signed in, the page by its address (`#/<address>?params`),
toasts for `notify.show`; on a narrow screen the menu folds behind a button; light and dark from the tokens. The host
API written down ([docs/host-api.md](docs/host-api.md)); `schemas/flavor.schema.json`. `conformance/stand-in-server/`:
the whole host API from fixtures, in Node, so the host app runs with no product, and the host suite runs in a browser
against the services over HTTP. `PluginHost` takes `scoped(pluginId)` for the services that are per plugin.

## 0.3.0 (2026-12-30)

**The plugin contract and the conformance kit** ([docs/contract.md](docs/contract.md)). `src/contract/`: `PluginHost`
reads a plugin's manifest (`manifestProblems`), checks the framework's version and the services it requires (semver
ranges: `satisfies`), imports its entry and calls `activate(host)` with only the services the manifest names, its
settings and the person; `host.contribute` takes only what the manifest declares; turning a plugin off calls what
activate returned and drops its contributions. `Registry`: the contributions by kind (the 17 kinds), in order, for the
person (`privilege`) and the moment (`when`). The host services' interfaces, versioned (`SERVICES`: 10 core, 3
domain). `conformance/stand-in-host/`: every service faked from fixtures, and `page.html` to run plugins in a
browser; `conformance/host-suite/`: what a host runs to show it implements the contract. Two examples:
`examples/hello/` (plain JS) and `examples/react-counter/` (its own React bundled), tested on the stand-in host in
Node and in Chromium.

## 0.2.0 (2026-12-30)

**The design tokens.** `src/tokens/tokens.css`: every token a custom property `--ui-<group>-<name>`, with our names and
IBM Carbon's values (light: Gray 10; dark: Gray 100): 38 colours (surfaces, text, borders, the accent, focus, and
success, warning, error and info with their backgrounds and edges), type, space, radius, shadow, motion and layers.
Dark follows the system unless `[data-theme="light"]`; `[data-theme="dark"|"light"]` on the root or any element
forces one. Made from `tokens.json` (`scripts/build-tokens.mjs`, checked by `npm run check`); a test holds the text
readable in both themes (4.5:1, 3:1 for marks). `src/tokens/base.css`: the page on the tokens. `src/tools/raw-colors.js`:
the raw colours of a style sheet, for each product's check. `docs/tokens.html` shows them all, light and dark.
Licence: MIT.

## 0.1.0 (2026-12-30)

The repository, its checks and the release copy (`scripts/vendor.mjs`); the version only.

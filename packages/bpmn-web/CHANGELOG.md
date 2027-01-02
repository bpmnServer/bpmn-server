# Change Log
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/)
and this project adheres to [Semantic Versioning](http://semver.org/).

<!---
your comment goes here
and here
-->
## [Unreleased]

- **A model's tests act as a person, with the form's data only.** `@start`, `@invoke`, `@assign`, `@restart` (Gherkin)
  and the Test tab's Run and Record go through the API's task and instance operations (what API v3 runs) as the user of
  `@login`, not the engine: their rights, assignments and `<completion requested>` policies hold. A person's step says
  who does it (`say who does this: user:<name> @login` otherwise); the application's steps (receive tasks, message,
  signal and timer starts, `@update`, `@startEvent`) act as the system user. The data a person gives is checked against
  the element's form: a field it lacks, one its `owf:showIf` hides, or any data where it has no form fails the step (a
  `formKey` task with no fields takes any). `... is refused` no longer holds on those mistakes. `*.engine.feature` files
  still call the engine. **Older scenarios need logins:** `migrateFolder(server, folder)` (exported) runs them once the
  old way and writes in who does each step, and lists the data no form has; the sample app's are migrated
  (`test/migrate-logins.ts`), with form fields added to 7 of its models.
- **`Given the resources:` in a model's scenario**: the people (name, groups, manager) a policy asks about, for that
  scenario's instances, in place of the application's `resources()`, as in a policy's tests.
- **The Test tab: stubs, and who acts suggested.** The start form's Stubs picks a service the model calls (its code) or
  a timer (its time), written as `@stub`, read back into the form, and used by Record and Run (a `fail()` in one fails
  the run). User and Role suggest the users and roles (lanes, candidate groups) the model names. The recording's start
  takes the starter's role too.
- **Test all paths and Fill a gap do only what a person can:** values go into the start event's or the task's form
  fields (typed as the field is), never into start data no form asks for; a way that needs such a value is reported
  ("needs amount, which no form asks for"). Each generated step says who does it (the task's assignee or user, else you
  with its group or lane as the role). A step's "Other data" box shows only data a scenario already has off the form,
  as refused when run.
- A test of a model not saved yet (API v3's `POST /models/:name/test` with its XML) starts at the draft's own start
  events: the start-event list reads a draft given for the run in place of the saved model.
- The API's start with no start event named uses the process's own start, never one inside a sub-process or
  transaction (their events were listed with the model's).
- A host with no engine says a test needs one before it asks whether the person may start it.

- **Tasks and Cases as plugins of the host app** (`/ui/app/`, OWF's default flavor: Tasks the home, then Cases and the
  model catalog). Tasks (`ui/plugins/tasks/`): the person's open or done tasks from the `processes` service, searched,
  by process, newest or due first; the task chosen shown as its form, framed, and once done the list is read again and
  the next task chosen. Cases (`ui/plugins/cases/`): the shell's Cases page on the same service (status, process,
  date, mine, test runs; columns, sorting, the list's width), the case chosen as its page, framed; a process started
  from here. The host API's cases and tasks carry `href` (a case's `/instanceDetails`, a task's `/invokeItem` form);
  `processes/cases` takes `mine=1` (a step assigned to them or done by them) and `limit=` (50, at most 200). The full
  Tasklist (`/ui/tasks/`) and the shell's pages stay.
- **A try site's visitors run models (`GUEST_ACCESS=viewer`).** Not signed in, they run the catalog's Simulate, a
  model's scenarios (their recording and debugger too) and a policy's or a decision's tests (`VIEWER_RUNS` in
  routes/common.ts); saving, importing or deleting a model and starting a case still ask them to sign in.
- **The Rationale is shown again, the whole run step by step.** The case page has its Rationale section back (it had
  gone on 2026-12-04, its rows kept only under each item, closed): every step open, what drove it (by whom, with what
  data), what it caused and why (who a task was offered to and by which policy, conditions with the values read,
  gateways, timers); a click on a step closes it; the filters narrow it. The catalog's Simulate, with Show details, shows
  the whole run's Rationale in words under the step's (it had only the step's, the rest as raw JSON).
- The host app (/ui/app/): a welcome page plugin (ui/plugins/welcome/), its words from the flavor's settings for it, shown at a first visit until dismissed, with About this site in the header: OWF's shell welcome page, as a plugin.
- `UI_HOME`: on a site of the new pages only, where its address opens (`/ui/app/`, the host app); unset, `/ui/` as before.
- A catalog site's guest reaches of the host API only what a visitor reads (session, flavor, services, the person, the plugins and their settings, the catalog); the rest asks for a sign-in.
- The framework copy moves to @omnibuilder/ui 0.14.0 (a flavor gives a plugin its settings on the site).
- **The model catalog as a plugin of the host app** (`ui/plugins/catalog/`): the catalog page, on the framework's
  `catalog` service alone, so it runs in any host that has a catalog (OWF's, or a catalog site's over `owfCatalog`).
  It does everything the shell's catalog page does: the filters, the models, the diagram and a shape's details,
  Scenarios simulated on the diagram (the close-up, the Rationale), Report, History, the policies, taking a model.
  OWF's default flavor turns it on (`/ui/app/#/catalog`); OWF's own plugins are served after a site's of the same id.
- **The host API answers the catalog service** (`/ui/app/host/catalog/…`, @omnibuilder/ui 0.13.0): what it reads by
  the catalog's own routes (`/ui/data/catalog/…`, their rights); the pages and files it links to are redirected there.
  `services` says `catalog: 1.0.0`.
- **A guest is in on the host app** (`GUEST_ACCESS`, as on a catalog site): `session` says signed in (and `guest`),
  `me` is Guest, a viewer; the host API refuses a guest any change.
- The framework copy moves to 0.13.0 (the catalog service; nothing else changes), every page with it.

- **The catalog's Simulate shows its close-up again**: a card beside the step shown on the diagram (what it is, who it
  was offered to or done by, the data given there, what the Rationale says of it), and Show details says the step's
  Rationale in words (the raw JSON folded under it). Both are on as a run opens; a flow taken leaves the step before it
  shown. Before, Close-up only scrolled the list of steps and Show details showed raw JSON.

- **The host app is the framework's one page**: `/ui/app/` serves @omnibuilder/ui 0.12.0's `src/host/index.html`
  unchanged (the copy's `src/` at `/ui/app/ui/`); OWF's own `ui/app/index.html` is gone. The host API moves to
  `/ui/app/host/` and answers `session` (signed in, `/login`, the CSRF cookie and header). The flavor can place each
  component and give menus by role (`regions`). The framework copy moves to 0.12.0 (the same tokens), every page with it.

- **The catalog's keywords, fewer at once**: the 8 most used among the models shown, the rest behind "+N more"
  (and "Fewer"); a keyword chosen is always among them. Before, up to 24 chips in two rows.

- **The Omnibuilder UI host app on OWF** (`/ui/app/`): OWF answers the framework's host API at `/ui/host/`
  (`routes/uiHost.ts`): the flavor (`ui-flavor.json`), the services it has (identity, settings, storage, secrets,
  events, notify, processes), each plugin's folder (`ui-plugins/`) and its own settings, storage and secrets
  (`data/ui-host/`), and processes as the person signed in. `/ui/app/` runs the framework's host app (release 0.11.0,
  copied into `ui/vendor/omnibuilder-ui/0.11.0/`) on it, its changes carrying the CSRF token.
  `test/web/ui-host.test.mjs`, in Chromium too.
### Added
- **OWF's colours are the design tokens, and every page has a dark theme.** Release 0.2.0 of `@omnibuilder/ui` is the
  copy now (`ui/vendor/omnibuilder-ui/0.2.0/`; 0.1.0 removed): its `tokens.css` (IBM Carbon's values, light and dark).
  - Every page loads it first, then OWF's few aliases of it (`ui/theme/owf.css`: purple, an area dark in both themes,
    green and red behind white text, and the properties panel's `--bio-*` variables): the `/ui/` shell and its pages,
    the Task List, the pug pages (`includes/head.pug`), the model and decision editors, the classic editor. Both are
    served to everyone, signed in or not (`/ui/vendor/`, `/ui/theme/`).
  - OWF's own style sheets (the shell's, `ui/page`, the Task List's, the editors' chrome and the marks drawn on a
    diagram (`modeler/src`), the pug pages' `public/stylesheets`) have no raw colour left: each is a token. The pug
    pages' libraries (Bootstrap 3, jQuery UI) keep their files; `public/stylesheets/tokens-override.css`, loaded after
    them, gives what shows of them the tokens' colours.
  - Dark follows the system (`prefers-color-scheme`), or `data-theme="dark"` (or `"light"`) on the page's root. A
    diagram keeps bpmn-js's colours: its container is kept light (`data-theme="light"`) on a dark page, with our marks
    (the run, a simulation, coverage, history) on the light tokens there.
  - The Task List's theme (View options) is the system's unless the person picks Light or Dark, and its own dark
    colours are gone: the tokens' dark theme instead.
  - A test (`apps/testSampleApp/test/unit/ui-framework.test.mjs`) lists every style sheet as OWF's own or a third
    party's (with the reason), fails on a raw colour in one of ours (one exception, named: a person's avatar hue), and
    holds that every page loads the tokens first.
- **The Omnibuilder UI framework, taken as a copy** (`ui/vendor/omnibuilder-ui/0.1.0/`, served at
  `/ui/vendor/omnibuilder-ui/0.1.0/`): release 0.1.0 of `@omnibuilder/ui`, the UI foundation OWF, the MDE runtime and
  the MDE Workbench will share, copied by version with its own check (`verify.mjs`). It carries the version only so far.
  A test (`apps/testSampleApp/test/unit/ui-framework.test.mjs`) holds the copy unchanged and that bpmn-web imports no
  other product (nothing of MDE).
- **Fewer settings to write** (docs/docs/settings.md, *Site profiles* and *Fewer to write*; runtime/siteSettings.ts):
  - `SITE_PROFILE` = `production`, `development`, `try`, `demo` or `catalog`: the settings each kind of site needs, unless
    `.env` sets them (a try site: from some 25 lines to about 10). The catalog app is `SITE_PROFILE=catalog`.
  - One setting for several: `AUTH` (`on`, `off`, `off-insecure`), `SIGNUP` (`off`, `open`, `verify`), `EMAIL` (`off`,
    `log`, `send`), `SCRIPT_SANDBOX` (`off`, `on`, `with-services`), `DATABASE` (a `mongodb://` address and `memory`
    too) and `SMTP_URL` (the mail server and account; the password stays `SMTP_PASSWORD`).
  - Worked out: `NODE_ENV=production` from `APP_ENV=production`; `HTTPS` from `SSL_CERT_PATH` and `SSL_KEY_PATH`;
    `SECURE_COOKIES` from an `https://` `SITE_URL` on a production or test server.
  - The names they replace are still read until 4.0 (schema `x-replaced-by`): the start says which ones `.env` sets; the
    Settings page shows each, read only, beside its new name, and saving the new name takes the old line out.
- **A site's models as a catalog** (`/catalog.json`, format bpmn-server-catalog): another server's `CATALOG_URL` reads it.
  `CATALOG_URL` is now a try site's catalog too: its from-catalog reads the catalog's `catalog.json`.
- **The catalog's Try, for a visitor of a try site (GUEST_ACCESS=viewer):** `/model/from-catalog` saves nothing; the
  editor opens the catalog's model unsaved (`/model/edit/<name>?from=catalog`), and its Save asks them to sign in. A
  designer signed in still takes it into the site, its tests too.
- **The editor's Save, refused for a visitor (a try site, GUEST_ACCESS=viewer):** the model is kept in the browser and
  they are asked to create an account or sign in (signed in, not verified: to verify their email); back at the editor,
  their change is there, unsaved, to save. `/login`, `/signup` and `/account/verify-code` take `?next=` an editor's page.
- **Sign-up verifies the email address by a code** (SIGNUP_VERIFY_EMAIL=true): the email has a 6-digit code to type on
  `/account/verify-code`, lasting 15 minutes and tried 5 times at most (kept hashed, never as it is), and its link as
  before; "Send a new code" replaces it. Verified, the visitor is back where they were (an editor, at its unsaved model).
- **A site's home page (ui-shell.json `welcome`):** what the site is for (a title, paragraphs, points, links: the other
  site's too), shown at a visitor's first visit and each visit after until they tick "Don't remind me next time" (kept in
  the browser); "About this site" opens it again. `#welcome` in the shell.
- **The policies' services read the decision's context** (specs round 15): a service an assignment, security or
  notification policy's cell calls reads `currentContext()` (bpmn-server), kind `dmn`, with the policy and the task's
  item or the instance it was asked about.
- **API v3: `GET /instances/stuck-joins`** (`?name=<model>`): the running instances held at a join nothing can reach any more, each with its waiting joins and since when, as bpmn-server's `engine.stuckJoins` finds them (#313). Read across cases, so the service key and administrators only (`ADMIN_REQUIRED` otherwise); within the user's tenant; not paged.
### Added
- **Catalog page: the policies, each a page of its own.** A row of the policies across the top, and a model's policy
  chips, open it: what it says it is (its comment above `Policy:`), the models that attach it, its rules, its tests run on
  the server (each scenario passed or not, and why), its kept versions and its files. `GET /ui/data/catalog` lists the
  policies; `GET /ui/data/catalog/policy/:name`, `GET /ui/data/catalog/policy-history/:name[/:version]`. A catalog site
  (apps/catalog) keeps a version of each policy a release changes, in `policies/.history/<name>/`.
### Changed
- **Catalog page, History tab: the model's kept versions, not git commits.** It lists the versions the engine keeps
  (`.history/<name>/`, the model editor's History tab's), newest first, each with when, who kept it and a link to the
  model as it was (`GET /ui/data/catalog/history/:name/:version`). A catalog site (apps/catalog) keeps one each time a
  release changes a model, by `catalog <release>`. It read the models folder's git, which a catalog site's copy has not.
### Fixed
- **The catalog's files (`/ui/data/catalog/file/`) answered 404 on the catalog app**, whose models are in `.served/`: a
  file in a dot folder was refused. The catalog's Try took nothing from it. A model's "Try it" is "Modify and run in Try".
- **Catalog page: no description, category or tags for the catalog repository's models.** It read them only from the
  model (its documentation, `owf:category`, `owf:keywords`); the catalog repository keeps them in each process's page,
  the front matter of `<name>.md` (`description`, `category`, `tags`). A model's own still win.
- **Messages page, Retry:** an entry given up stays in its case until Retry or Discard (the engine's outbox took it out
  at its next pass, and Retry said it would be delivered when nothing was left to send); Retry of a discarded one says why
  there is nothing to retry.
Found by the documentation review of 2026-12-21:
- **The guides shipped in `ai/` link the published docs**: `npm run build:guide` (scripts/copy-ai-guides.mjs) makes
  their relative links (`../handoffs.md`) the site's, since only three pages are beside them in the package.
- **`engines` says Node.js 20.11** (`import.meta.dirname`).
- **`/llms.txt`'s links to pages beside the guide keep their folder**: a link in docs/ai/building-workflows.md to
  `chat-assistants.md` pointed at `…/chat-assistants/` instead of `…/ai/chat-assistants/`.
- **The archive script works** (`node dist/scripts/archive <daysToArchive> <daysToCleanArchive>`): it archived by the
  second number instead of the first, did not wait for the archive or the clean-up before it exited, and read the
  archive collection's name from the wrong place.
- **A refused request for an action link answers `400`** (or `403 GROUP_REFUSED`) with its own code (`BAD_OPERATION`,
  `BAD_USER`, `BAD_GROUPS`, `BAD_EXPIRY`): API v3 answered `500 TASK_FAILED` for each. Its `ADDON_OFF` message no
  longer suggests an `app-config.json` that turns every other add-on off.
- **Settings texts**: `ITSM_HOST` says that unset, any origin may call; `ADMIN_API_KEY` says what it opens; others
  name the pages as they are now (Analytics, Administration ▸ Connectors) and API v3.
- **The documentation was reviewed and corrected** (2026-12-21): tutorials use `init --sample`, the add-on pages say
  `addOns` is the whole list, the API reference is regenerated, and a page for upgrading from 3.8 to 3.9 is added.

### Changed
Decided after the documentation review of 2026-12-21:
- **`addOns` in app-config.json adds to the defaults** (spec `addons-named-add`): a name turns that add-on on, `-name`
  turns a default off, `[]` is the defaults. It was the whole list. A list that leaves out a default leaves it on, and
  the server warns at start; Settings ▸ Add-ons writes the new form.
- **No CORS unless `ITSM_HOST` is set**: unset, no other origin may call the server from a browser; before, any could.
- **A task assigned to someone else answers 403 `NOT_ASSIGNEE`** in the task APIs (see bpmn-server).
- **A page's `panels` switches apply**: `false` takes the panel out of the page's blocks, and `caseList.columns` and
  `items.columns` are the columns shown until the person chooses their own. Both were read and ignored.

## Release 3.9.2 (2026-12-17)
3.9.2 includes 3.8.2 (2026-12-17, released from its own branch), below.
### Changed
- **The model editor offers a sequence flow's `take` script** (Scripts), now that bpmn-server runs it (#313).
- **A conditional event's properties show the field it waits on** (`camunda:variableName`, *Checked when this field changes*), and no longer say conditional events are not supported.

## Release 3.8.2 (2026-12-17)
With bpmn-server 3.8.2 (an upgraded instance takes its model's diagram, #312); no change of its own.

## Release 3.9.1 (2026-12-16)
3.9.1 includes 3.8.1 (2026-12-16, released from its own branch), below.
### Added
- **Sign in with Google** (`GOOGLE_CLIENT_ID`): the sign-in and sign-up pages offer Google's button; the server checks Google's ID token itself (Google's keys, the client id, expiry, a verified email) and signs in the account linked to that Google account, else the one with its email (then linked), else a new one with `SIGNUP_GROUPS` (none with `DISABLE_SIGNUP`). Unset, nothing changes. For try.omniworkflow.com.
- **`GUEST_ACCESS=viewer`**: a visitor not signed in sees what a designer sees and changes and runs nothing; anything but looking asks them to sign in (a form to the sign-in page, a script `401 SIGN_IN`). `/ui/data/me` says `viewer: true`.
### Changed
- **The pages work without the catalog's file** (`ui/page/data/catalog.json`, made by `scripts/generate.mjs`, not in the repository): Cases and Instance Details no longer ask for it (they show the server's cases), and the Catalog, the Editor and the page designer start with an empty catalog. Before, its 404 broke the page: the Cases and page-designer UI tests failed wherever the file had not been made, on CI too.
- **A page by its own address** (`/ui/page/<name>`) is the page its JSON names (Cases, Instance Details, the Editor
  opened the Catalog before); the page list's Instance Details opens the newest case.
- **One Simulate and one Timeline on every page** (Catalog, Editor, Cases, Instance Details): Simulate as the Task
  List's Case tab has it (⟲ ◀ Play ▶, a slider, where the replay is; speed and the other options under it), the Timeline
  the case page's own component (`/modeler/timeline.js`); the pages' copy of the timeline removed.
- **A case's page has no Playground** (3.9, every application): the Playground is a designer's, from Design (`/dashboard/playground?instance=<id>` still takes a case).
- **Performance is called Analytics** (the menus, the page, the shell): how long work takes, by process. Its address
  (`/dashboard/performance`), its JSON and API v3's `/performance/*`, and `PERFORMANCE_GROUPS` keep their names.


## Release 3.8.1 (2026-12-16)
With bpmn-server 3.8.1 (the model check reads every diagram page, #311); no change of its own.

## Release 3.8.0 (2026-12-11)
3.8.0 includes 3.7.6 (2026-12-09, released from its own branch), below.
### Added
- **Notification policies: the `started` event**, asked once the case's own start event is done (its data and who
  started it known). A task past its due date stays the policies' rules language's (`1 day after <due date>`).
  A notification table without an `event` input answers every event, so it is now asked when a case starts too: add
  an `event` input (`not("started")`) to keep it as it was.
- **A model's security policies are checked** (docs/docs/add-ons/security.md): `security-policy-not-found`, `-invalid`
  (not COLLECT, a `$(...)` cell), `-output` (not an action, or a value it doesn't take), `-input`, `-task` (not a user
  task of the process).
- **API v3: a case's data, and conditions** (the service key and administrators): `POST /instances/{id}/data` changes
  a case's data without completing a task, its conditional events checked; `POST /conditions/evaluate` starts each
  process whose conditional start holds for the data. The test step `@update :i` with a table of fields.
- **`checkTimeoutSec` in the browser test's config** (`bpmn-web-e2e`, `e2e.config.json`): how long a `@check` waits for the case to get there before it fails; the default stays 10 s.
- **One tree control** (`ui/tree.js`): levels opened and closed, the selected node and its branch shown, which branches
  are open kept, the keyboard. Settings' areas are a tree: each group, its areas, an area's sections.
- **A block's size in the designer**: width, height or fit its contents, whether people may resize it; on the page a
  block's bottom edge resizes its height. **Moving blocks scrolls** the designer. **A click on a diagram's element**
  of a server case shows its details and what happened to it.
- **A split tab holds blocks**, each filled by a panel and the same as a page's block: its own bar and controls
  (`{ "panel", "controls" }`), the same designer dialog. **An empty block** (no panel yet) is kept as a container.
- **A tab split into panels**: in a page file a tab may be a group, `{ "panels": [..], "dir": "column" }`, its panels
  side by side (or one above the other); the designer's tab dialog splits a tab to any side. Tabs are labelled by
  their panels' titles.
- **A block's bar and controls, set by the designer**: each block's title bar, Auto-hide, Minimize, Maximize and Close
  on or off (a page file's `controls: { bar, autoHide, max, min, close: false }`), obeyed by the page. The designer
  shows each block's bar and tabs as the page does; a block dropped onto another swaps them.
- **The page designer, focused** (`/ui/page/design.html?page=<name>`, administrators): opened in a tab of its own from
  the page list, the customizer or View ▾; the page's blocks as blocks, fitting the window; an empty cell clicked adds
  a block, a block dragged moves, its corner sizes it; a block clicked shows what is inside it and its commands,
  one at a time (Choose its panel, Split into 2 horizontally or vertically, Make it tabs, Remove the block), a panel
  asked for after a split or a new tab; Save for everyone, Discard, Preview ↗, Product layout.
- **`/ui/page/` lists the pages, for administrators**: every page of the workspace (title, name, kind, where its layout
  comes from), Open and Design; others get the page builder as before.
- **To do and Start…, small panels any page may have** (`myTasks`, `processStart`: ui/page/widgets.js): the person's
  tasks (assigned to them, offered to them: taken when opened, recently done) and the processes they may start; a task's
  form opens in place; `GET /ui/tasks/data/mine`. Added to a page with the designer.
- **Analytics as a page of blocks** (`/ui/page/analytics.html`): its filters, cases, steps, people and groups as panels
  (`analyticsFilters`, `analyticsCases`, `analyticsSteps`, `analyticsPeople`), the same report and figures as
  Dashboard ▸ Analytics, the filters on the address; designable in the page customizer.
- **The page customizer** (administrators, `/ui/page/page-customizer.html`): every page, live; design any in place, take
  one back to the product's layout, make a new page from one (the application's own, `?page=<name>`), delete it.
  `GET /ui/page/data/pages` lists the pages and where their layouts come from; the designer's `PUT /ui/page/<name>.json`
  makes a new page given its kind (`skin`); `DELETE` deletes an application's own page.
- **The pages' Cases and Instance Details on the server's cases** (`/ui/page/index.html?skin=cases`,
  `?skin=instance#case=<id>`): the cases the person may see, the chosen one read through API v3 (its information,
  data, steps with what happened and why, its diagram, Simulate on it, its timeline); a waiting task's Action:
  Complete… (its form as a pop-up) when it is the person's, Assign…; `GET /ui/tasks/data/tasks/:id`, a task's form and
  instructions as the person sees them.
- **API v3: who has a task.** `POST /api/v3/tasks/{id}/assign`: a person (`{ assignee }`), or groups or people offered
  it with no one holding it (`{ assignee: null, candidateGroups, candidateUsers }`); `POST /api/v3/tasks/{id}/release`:
  no one has it. The case's security policy decides; a request saying no one, or not names, is refused (400,
  `BAD_ASSIGNMENT`); someone with no part in the task gets 404.
- **One assignment** (`ui/assign.js`): the Task List's Assign to… choices (you, people, groups, teams), in its menu there
  and as a pop-up over any page (Assign to me, Assign, Release); `GET /ui/tasks/data/directory` gives a page whom a task
  may go to; the Task List's assign route also offers a task to people (`candidateUsers`).
- **One dynamic form for a task** (`ui/form.js`, `ui/form.css`): its fields as API v3 gives them, drawn as the server's
  own form draws them (a list or a lookup filled by `formLookup.js`, an enum, a date, text; the fields' rules as the
  inputs' attributes; read only when not the person's), checked before it is sent, completed as the person; in place
  (the Task List's Task tab, where it replaces the simpler form) or as a pop-up over any page (`openFormPopup`).
  `formLookup.js` wires a form drawn after the page loaded (`window.owfFormLookup.start(root)`).
- **The page designer** (administrators): a page's layout of blocks, each holding a panel by its canonical name
  (`ui/page/panels.json`), saved for everyone as the application's `pages/<name>.page.json`: `PUT /ui/page/<name>.json`
  (only known panels, each once, inside the grid, no two blocks over each other: 400 otherwise), `DELETE` takes the page
  back to the product's layout; `GET /ui/page/data/me` says whether the reader may design. In the page: View ▾ → Design
  this page… (add a panel as a block or a tab, move, size, tabs or side by side, remove, swap by dragging; Save, Discard).
- **Shared Model View shell in the Catalog** (3.9, `ui/model-view.js`): the Catalog now presents Scenarios, Report and History through a reusable model/run layout; a selected catalog simulation is normalized as JSON for its items, rationale, timeline, data and optional logs. The existing case-view route remains available for compatibility.
- **Taking a model** (3.9, `/ui/data/catalog/take/<name>`, views/takeModel.pug): Download (its package for an install
  you have, or a new install), Install (`npx @omniworkflow/owf init`, the older `npx bpmn-server init` too; where its
  files go; how to run it), Contribute (a new model, or a change to this one: a pull request by GitHub's upload page on
  `CATALOG_REPO_URL`, default github.com/omniWorkflow/catalog). The catalog's Download, Install and Contribute open it; a
  try site's model editor (`CATALOG_SITE_URL`) has Install and Add to catalog. `ui-shell.json` `"menu": false`: a guest
  has no menu (one signs in at `/login`, typed). The shell and the catalog fit a phone: one column, the chips a row to
  swipe.
- **The Model catalog: one Simulate, and the editor's tabs** (3.9). A scenario's run is shown as a case's page shows one
  (`/ui/data/catalog/run/<id>`, kept in memory a while, never in the database): the same Simulate with its popups, a step's
  details on a click, its items and logs, read-only; the catalog's own path player is gone. Under the diagram, as the model
  editor's dock: Scenarios (each to Simulate, and the files), Report (the editor's report, `/ui/data/catalog/report/<name>`),
  History (the commits that changed the model or its tests, when the models folder is a git repository, linked on GitHub:
  `/ui/data/catalog/history/<name>`). The BPMN features it uses, at the bottom. A model's policies (`owf:policy`: `policies/<Name>.rules`)
  are listed, a filter by name, their files and tests among its files; Simulate runs with them. A run opened to be played
  (`?simulate`) plays by itself with Show details and Show close-up on, the step being played kept in view, for that page
  alone (what the browser remembers for other pages is unchanged). A site with only the new pages
  (`ui-shell.json` `classic: false`) opens its root on the shell (`/ui/`; `/?owf` for today's first page).
- **The Model catalog: Simulate, Download, Try, a filter by feature; guests** (3.9). Simulate runs a scenario in an engine
  of its own (in memory, its services stubbed by the scenario, nothing kept, one at a time) and plays its path on the
  diagram (`POST /ui/data/catalog/simulate`); Download gives the model as an OWF package (`/ui/data/catalog/package/<name>`)
  or a file (`/ui/data/catalog/file/<file>`); Try opens it on the try site (`TRY_URL`), which takes it from the catalog
  (`CATALOG_SITE_URL`, `/model/from-catalog`); each model's BPMN features, a filter. `GUEST_ACCESS=true`: a visitor not signed
  in is a guest, who reaches the shell's catalog only; the rest asks them to sign in. An administrator's menu has all of
  OWF's places, whatever ui-shell.json's `places` says.
- **The Model catalog in the shell** (3.9, `ui/pages/catalog.js`, `GET /ui/data/catalog`, `/ui/data/catalog/diagram/<name>`): every
  model, read only, by category; a search of the name, description, keywords and category; the categories and keywords as
  filters; a model's diagram, description, keywords, test scenarios and files. Under Design for designers; ui-shell.json's
  `home` may name a page of the shell's (`#catalog`), and `places` limits OWF's places in the menu (a catalog site:
  `["catalog"]`). The framed classic catalog is no longer in the menu.
- **The 3.9 shell, `/ui/`, and its Design Workbench's Lifecycle and Testing views** (`routes/ui.ts`, `ui/`; docs/design/ui-3.9.md): plain
  pages drawn from JSON (`GET /ui/data/me`, `/ui/data/workbench`, `POST /ui/data/workbench/run`; each page's sample file,
  `/ui/?fixture`). The Workbench: the artifacts as a tree; Lifecycle each artifact's steps from its check, its tests and its description (a matrix or a board); Testing every test under its artifact with its last result, run
  by node or one at a time. `testing/suite.ts`: the tests listed and run in one place; the Design dashboard's Run uses it. **Administration** (`#admin`, `GET /ui/data/admin`, `POST /ui/data/admin/action`): the cases by status, failed steps run again, hung ones invoked again, the outbox's failures sent again or discarded, locks released, users and connectors. **Tasks** (`/ui/tasks/`): the Tasklist prototype on the person's tasks, with their forms, instructions and cases (`GET /ui/tasks/data/tasklist.json`), completing, claiming, assigning and starting on the server. **Cases** (`#cases`, `GET /ui/data/cases`): the cases the person may see, filtered as the Tasklist's tasks (status, search, process, when started, mine, test runs, order; `?process=`, `?mine=1` on the server), its list as the Tasklist's (columns chosen, sorted by a heading, resized, auto-hide; only the list scrolls), the chosen one's page beside it at its whole height; the case page draws no menu bar when this server frames it. Settings, Performance and the Playground framed in the shell (`#frame?to=`), without their own menu bar.
- **Navigation in the shell:** a case opened from Administration or the Workbench opens inside the shell (its menu kept); the case page and the case summary show no way back of their own when framed, and by themselves go back to the page before when there is one, else (a site with the shell) to Cases or to the person's tasks, not to the dashboards.
- **`READ_ONLY_EXCEPT_GROUP`** (3.9): with `READ_ONLY=true`, that group's members, signed in to the pages, may change the processes and the setup (a public demo's developers); checked again after the sessions (`readOnlyAfterSignIn`), so the person is known; the pages' and `/me`'s environment is the person's (`environmentFor`).
- **The Task List by the application's scope** (3.9, `ui-shell.json`'s `scope`: its label, the case data fields that place a task, the application's route that lists the scopes as a tree): each waiting task's place from its case's data; the page reads the tree with the person's session, then its queue (*Project work*), filter (a tree), column and grouping (*By part*) are the application's. An application's section named Work, Design or Operations adds its pages to OWF's.
- **The Playground:** Tab picks the completion shown (as Enter); a scenario kept as written shows its start data (its `@start` table, read for it); a case's save points: a field followed through them, step by step, where it changed marked; a save point with no step of the case is *Save point n*. `UI_SHELL` is in the settings' schema.
- **An application's place in the shell** (3.9, `ui-shell.json` in its folder, or `UI_SHELL`): its brand, home, account and sign-out, its sections of pages (framed, each to whom its `groups` or `may` name), and `classic: false` for the new pages only. The shell opens on the application's home, else the Workbench for a designer, else Tasks; Design shows to designers only.
- **Workload** (3.9, `GET /api/v3/workload?user=|group=`, routes/api/workload.ts): a person's or a team's open tasks, claimed and offered, by due band, the oldest waiting, the weekly trend, a team's by member; no effort. Who may ask: `IUserManager.mayViewWorkload`, else the delegate's, else themselves, their groups, administrators.
- **The Playground as a debugger** (3.9): with a case chosen, the element selected on the diagram is the focus: its last step chosen, *This step* shows its status, input, output, assignment and times (`GET /dashboard/playground/case/:id` gives each step's detail and the flows taken); a flow: taken or not, at which step.
- **The Playground shows data as a table with a tree** (`modeler/src/playground/DataTree.js`, 3.9): the working copy by default (Name, Value, Type; an object's or a list's names under it, opened and closed; a click on a name inserts its path; a run's changes marked), *JSON* to edit it; and **a case's record** under it (`GET /dashboard/playground/case/:id/record`, designers): its save points (each step's data; *Use its data*), its outbox (pending, and how each went) and its inbox.
- **A save point's data is read as the case's on the instance page** (`InstanceOperations.page`): where the security policy lets a person read only some of a case's data, its save points' copies were shown whole.
- **The Playground's box completes** (`modeler/src/playground/PlaygroundEditor.js`, 3.9): CodeMirror, as the properties panel's code fields: `this` (the step's fields), `data` (the working copy's names now, at any depth, with their values, and the model's form fields and outputs), `instance`, `input`, `output`, `log()`, `appServices.` (the services); FEEL the data's names bare; Ctrl+Space asks, Ctrl+Enter runs, Alt+↑ Alt+↓ the history. Under the box, *You can use*: each name, a click inserts it; the same on the Playground's own page.
- **The Playground, a tab of the Modeler** (`modeler/src/playground`, 3.9): beside Problems, Report, Test and History; the selected flow's condition or script task's script used in one click, its data a working copy on the left (each run goes on from the one before; Back to its data; the case never changed), its value and its impact (what it changes) either way, no kind to choose, `log()`, `alert()`, `debug()` and `console.log()` shown under the result; a history of what was run (‹ ›, Alt+↑ Alt+↓; the last 50 for the model, kept by the browser); tried on one of this model's test scenarios (its last run's case as it ran, or its start data), one of its recent cases, or data (`GET /dashboard/playground/cases`, `/dashboard/playground/case/:id`), nothing changed. Not in the menus. Its page, `/dashboard/playground` (designers), from the case page: try an expression or a script on data given, or on a
  case and one of its steps, without changing anything (bpmn-server's `evaluateInPlayground`); the case is read as its page
  reads it. The case page links to it, for the case and each step. docs/scripting.md.
- **Settings: the areas on the side of every page, All settings, and settings that are one thing** (`routes/integration.ts`):
  every Settings page lists the areas by group (this environment's each with its settings set of all, *4/12*) with a search;
  **All settings** (`/dashboard/settings/all`, `?q=`) shows every .env setting under its area, with filters (All, Set in .env,
  Not the default, Secrets, Restart to apply). A setting not set says its default (*3000 (default)*, *off (default)*).
  **Database**, **HTTPS** and **Security policies** are one row each (`COMPOSITES`): a kind, then only what it needs, saved as
  their variables (`compositeFields`; HTTPS on without its files, SQLite without a file, are refused). An add-on's page opens
  with its brief, shows its manifest's `details` in parts (Policies; Item sync: a message, not a table), its own settings
  (saved through Add-ons here, back to its page) and the model attributes it reads. `RULES_POLL_SECONDS` and
  `HUNG_AFTER_MINUTES` have their defaults (60, 10) in the schema.
- **The instance page: each item opens to what happened to it and why** (`testing/rationale.ts`, `itemStories`): the
  Rationale's rows under the item they are of, in order: the operation that acted on it (who completed a task, with what
  data; the process started), its start, waits and end, the decisions made there (the flow a gateway took and why, a flow's
  condition with the values it read, a join waiting), and a task's output; the page's filters narrow them. The Rationale is
  no longer a section of its own (its steps stay on the page, for Simulate; API v3's `/instances/{id}/rationale` and the
  editor's Test tab are as they were; a step now says its `itemId`).
- **The instance page's Timeline, across or down** (`modeler/src/instance/timeline.js`): **Vertical**, each step and each of
  the policies' marks in time order under its day, who had it and how long it waited and was worked on, a click saying
  its step, following the page's filter; the browser keeps the choice.
### Fixed
- The Task List could not read its tasks at all when one was offered to a group the model names
  (`camunda:candidateGroups="staff"`): the group came as text, the page wanted a list ("groups.some is not a function").
  Its data sends candidate groups and users as lists.
- **A model laid out with sub-processes draws them open, their steps inside** (3.9, `layoutModel`: a model saved
  without a diagram, through API v3 or the editor): a sub-process, a transaction or an ad-hoc sub-process. Their steps
  were drawn over the process's own, at the same places.
- **The Task List's Project tab on a server** (`ui/tasks/tasklist.js`): with the application's tree of scopes (ui-shell.json's
  `scope`, HRDemo's projects and their parts) the tab, the Project dropdown and a task's breadcrumb failed: they read the
  Project Work prototype's store, which a server has not. They read the application's tree; a part's breadcrumb is top
  first; the prototype's store is not asked for (it was a 404). `#target=<projectId>/<partId>` opens the list on a part.
- **Test all paths and a field with choices** (`modeler/src/testing/TestPanel.js`): a value a condition makes up to be false (`not Error1` for `== 'Error1'`) is no longer tried in a field with choices, which the form refuses since its choices are checked; the field's own choices cover it (the Error events model: 8 of 43 runs failed).
- **Who may do what with a case, on a side-by-side host** (`routes/caseAccess.ts`): with no user manager listing its users, the people asked about are the application's resources (`appServices.resources()`, as the policies see them), not no one (roadmap 3.8, fix 6).
- **A task offered to one group or user saved as text** (`"legal"`) was named by its letters on the case's timeline
  (`l, e, g, a, l`); it is the name (`routes/caseTimeline.ts`).
- **Every .env setting is under This environment** on the Settings page (`routes/integration.ts`, `arrangeAreas`): a
  Project area (Connectors, Model Options, Policies, AI Agents, Messaging, Action links) keeps what it is and what it has,
  and links to where its settings are. New areas of This environment: **Models and connectors here** (the form and model
  checks, the catalogs, the hosts connectors may call), **Add-ons here** (each add-on's manifest settings under its name;
  one another area has, `AI_ACCESS`, not repeated) and **Advanced** (the engine's timing, locks, traces, paths, limits).
  Settings no area showed are shown: `SERVE`, `SITE_NAME`, `NODE_ENV`, `HOST` (Environment), `REQUIRE_AUTHENTICATION`,
  `ALLOW_INSECURE_NO_AUTH`, `ITSM_HOST`, `SECURITY_POLICY` (Security), `PYTHON_CMD` (What runs), `CONNECTORS_KEY` (Keys).
  `DISABLE_ADMIN`, `DISABLE_DESIGN`, `READ_ONLY` and `ENFORCE_SECURITY` are shown on Security with their values, read
  only: changed in .env only. A setting may be `readonly`, and have a `section`.
- **The editor reads Camunda 8's FEEL in a condition** (`properties/code/CodeEntry.jsx`): a JavaScript condition or
  expression with a leading `=` (`=legalApproved and financeApproved`) is no longer marked as not compiling; its hint says
  it is read as FEEL, as the engine reads it.
- **The catalog page, first piece** (`/catalog`, views/catalog.pug): the models read-only, the Workbench's model browser in
  its catalog view: the list and its search, the diagram, Download; the model's documentation and its test scenarios (its
  `.feature`, each scenario by name) under the diagram; Run the tests (each scenario passed or not), and Simulate, which opens
  its case's page; its history (each saved version: when, who, its file); no new model, no editing. Next: Run in try, search
  by keyword.
- **The `owf:` descriptor is a file of its own,** `modeler/src/owf.json` (the editor loads it; the same types, now each with
  its description), published at its namespace, `http://omniworkflow.com/schema/owf/1.0`, by `scripts/owf-schema.mjs`.
- **API v3's check is the editor's Problems** (`runtime/modelLint.ts`): `POST /models/{name}/verify` and `PUT /models/{name}`
  add the editor's modeling rules (bpmnlint, its configuration and the team's changes in `bpmnlint.json`) to bpmn-server's
  checks, coded `bpmnlint/<rule>`; an agent sees what the editor shows (`fake-join` and the rest). A save is still refused
  only for bpmn-server's errors. `bpmnlint` is a dependency now (it was the editor's build only), and the package ships
  `modeler/src/lint/bpmnlintrc.json`.
- **A process in lanes is laid out in them** (routes/layout.ts): a model saved or imported without a diagram had its lanes
  left undrawn (bpmn-auto-layout draws none); now each lane is a band, its elements in it, the pool around them (a
  `collaboration` and `participant` added when the model has none), flows between lanes drawn at right angles around
  the other elements, their labels apart.
- **A model tested before it is saved** (API v3 `POST /models/{name}/test`): `model`, its BPMN XML, with the tests; the
  run reads it in place of the saved model, and `models` ({ name: XML }) in place of others it calls. Only that run sees
  them (bpmn-server's `withDraftModels`); nothing is saved, and a saved model of the same name is untouched. The
  engine call `runFeature` takes them as a third argument.
- **AI links on an open site** (routes/aiAccess.ts, `visitorOf`): with sign-in off (`REQUIRE_AUTHENTICATION=false`, a
  public trial), `/ai/key` gives each visitor a link as a visitor of their own (`visitor-<hex>`, one per browser session,
  group `DESIGNER`), at the design level at most, where before it sent them to a sign-in page there was none of; the menu
  shows **AI Agent** without an account; Revoke ends that visitor's links only.
- **Policies in API v3** (routes/api/policies.ts; docs/docs/api-v3.md, Policies and their tests): `GET /policies` lists the
  `.rules` policies and the decision tables (assignment, security, notification) together, each with its kind and the models
  using it (`?kind=` one kind); `GET /policies/{name}` reads one with its tests and problems; `PUT` saves it and its tests
  (`{ text, feature? }`, or `{ xml, tests? }` for a decision table; with `base`, `409 POLICY_CHANGED` over someone else's
  change); `POST .../check`, `POST .../test`; `DELETE`, refused while a model uses it (`409 POLICY_IN_USE`, naming the
  models) unless `force=true`. Read and checked by anyone the door lets in, changed by design (an AI link at the design
  level); `404 POLICIES_OFF` with the Policies add-on off. In the OpenAPI document. `attachingModels` takes the attribute
  (`assignmentPolicy`, `securityPolicy`, `notificationPolicy`) to find a decision table's models.
### Changed
- **Dependencies:** `mongodb` ~7.9 (was ~7.7) and `mongoose` ^9.13.3 (was ^9.8.0); `cross-spawn` 7.1.2 in the lockfiles (root and docs).
- **Settings: not offered** (they still work in `.env`): `DISABLE_SIGNUP`, `SIGNUP_VERIFY_EMAIL`, `SIGNUP_GROUPS`,
  `ALLOW_INSECURE_NO_AUTH`, `API_SERVICE_TENANT_ID`, `API_SERVICE_MODELS_OWNER` (`NOT_OFFERED`). `ENFORCE_SECURITY` is part of the
  Security policies row (read only when it is `false`). The list of other areas at the foot of an area's page gave way to the side.
- **Settings, reorganised** (docs/docs/integration-settings.md): **Project** and **This environment**; **Open →** on each card.
  *Your application's account* (the API service user, its values marked "(default)" until set) is this environment's.
  **Model Options** holds Forms and checks (Models and forms before) and Labels: `/dashboard/settings/models` and `/labels`
  lead there. **Policies** links to Design ▸ Policies instead of listing them, says how notifications go out (the delegate's
  `notify`, or kept, not sent), and no longer offers `SECURITY_POLICY` or the email settings (both still work in `.env`).
  **Item sync** says where it sends: a webhook, a connector or a queue, saved to the contract's `itemSync.to`
  (`POST /dashboard/settings/itemsync/destination`, an administrator's). **Email** is this environment's, with a mail
  server of its own and **Send a test email** (`POST /dashboard/settings/email/test`). The contract card's AI prompt moved to
  AI Agent ▸ Integrate, linked from its top; its Pages section says they are the application's own pages.
- **AI Agent page in sections** (docs/docs/add-ons/ai.md): Help (how to use OWF), Work, Design, Integrate (the integration
  prompt, and the OWF pages an application shows) and Install, one tab each (`/ai/key?for=<section>`; `?level=` still
  works). A section's link is offered only at a level `AI_ACCESS` allows.
### Added
- **Conditional events run** (bpmn-server 3.9): the model editor no longer warns that they are not supported.
- **Pages as JSON** (3.9, `/ui/page/<name>`, docs/design/pages.md): the agreed prototype's pages as one codebase
  (`ui/page/owf.js`) on the server's data, each page a JSON file (`ui/page/pages/<name>.page.json`) naming its skin:
  `catalog` (filters, a model, its diagram, Scenarios run apart with Simulate, the timeline and the items, Report,
  History), `editor` (the model editor in place with its properties, the View menu, Scenarios as a Test panel with
  coverage, the Playground), `cases` (the cases, the chosen one beside them) and `case-viewer` (one case). An
  application changes a page by its own `pages/<name>.page.json` (`PAGES_DIR`), or adds its own. `GET
  /ui/page/data/case/:id`: a case as API v3 lets the person read it (`instanceView`, as the pug case page gathers it).
  The catalog's run as JSON has each item's story. Fixed: Simulate refused (500) every tagged scenario but a file's
  last (a scenario's tags were left to the one before it).
- **A mail server of its own**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` (runtime/mailer.ts). Sign-up and account emails and
  the delegate's `sendEmail` go through one mailer; with no `SMTP_HOST`, Gmail as before.
### Fixed
- **The menu on a phone:** the menu bar folds away on a narrow screen, and there was no button to open it; the bar now
  has one (☰), and the menu opens below the logo, one item a line. **The sign-in page with sign-in off** (`REQUIRE_AUTHENTICATION=false`) sends to the Workbench, instead of a
  form with nothing to sign in to (an old bookmark).
- The descriptions of `API_SERVICE_USER_NAME` and `API_SERVICE_USER_GROUPS` were swapped.
- Saving the roles' permissions came back to the Security page, which no longer shows them: it returns to Roles.
### Changed
- **Settings, simpler to read**: each card has a short title (Application contract, Application code, Connectors, OWF API,
  ...), a one-line statement of what it is, and what is set up as its main text; the page's intro is one line (where settings
  are saved: on hover). Each area's page opens with a plain statement. The contract card's sections (APIs, pages, models, roles,
  the AI prompt, how it connects) are folded, one line each until opened; its steps show their name, status, what they found and
  what is next (what each proves: on hover). The add-ons' card lines are rewritten the same way.
- **Settings, plainer still**: card lines in "your application" terms ("How your application calls OWF."), status as label: value
  ("Sign-in: required", "Scripts: not sandboxed", "Service key: set"); the Interaction endpoints add-on is shown as **Action
  links** (its name, `endpoints`, and its API, `/api/v3/endpoints`, are as they were).
- **Messaging on the engine's outbox, on every store** (docs/docs/add-ons/messaging.md): what a case sends is kept in the case and
  delivered after its save; a message or signal no model takes goes to the application's `issueMessage`/`issueSignal`
  (bpmn-server). The add-on keeps the inbox, applied once by the key the case it changes keeps (no transaction), in the outbox's
  pass, and the delivery adapters item sync uses. It no longer routes messages itself (app-contract.json `messages`, a connector of
  the message's name: routes in Settings are for a later release), and no longer needs MongoDB on a replica set; its own outbox
  (`wf_outbox`), dispatcher and save triggers are gone.
- **The Policies' notifications go through the outbox**: kept in the case's outbox in its step (from the timer pass, under the
  case's lock), told through the application's `notify` after the save, kept in `wf_notifications` with how it went (sent;
  failed, and told again later). The Rationale says "sent after the case is saved".
- **Item sync's snapshots go through the outbox**: kept in the case as it saves, delivered after the save; one older than a
  snapshot already sent for the item is `superseded`, not sent (`wf_itemsync_sent`); a task cancelled with its case is sent as
  `terminated`.
- **Dashboard ▸ Messages is every administrator's**: the outbox is the engine's; the inbox is shown with the Messaging add-on.
- **Settings, by subject**: the overview groups the server's areas with the add-ons that go with them (The application;
  Resources and access; Modeling), an add-on's card tagged as one; it was the server's areas, then all the add-ons. The
  groups: `SETTINGS_GROUPS` in routes/integration.ts; an add-on not named there is under Other add-ons.
- **The add-ons are bpmn-web's** (moved from bpmn-server; docs/design/add-ons.md, the decision of 2026-12-01): `src/addons/`, exported from bpmn-web's entry, given to the engine by `webConfiguration` (`addOns`: those `app-config.json` names, every one without it; `addOnManifests`). An engine started in its own process from that configuration gets them too.

### Changed (breaking)
- **Policies: one add-on and one kind of policy** (docs/docs/add-ons/policies.md, docs/design/work-rules-syntax.md). Assignment, Notifications, Access Control and the work rules are parts of one add-on, `policies` (`src/addons/policies/`, one `addon.json`); `assignment`, `notification`, `security` and `rules` in `app-config.json` mean it, and `enabledAddOns()` / `addOnManifests()` list `policies`, not the three. `policyAddOns()` is `[policiesAddOn]`; the parts are still exported (`assignmentAddOn`, ..., `policyParts()`). The decision tables of before (`owf:assignmentPolicy`, `owf:notificationPolicy`, `owf:securityPolicy` in `assignment/`, `notification/`, `security/`) still work.
- **A model's `<Model name>.rules` is no longer read** (the work rules' first form, never released): a policy is `policies/<Name>.rules`, attached with `owf:policy`.

### Added
- **Policies** (`owf:policy` on a user task or a process; `policies/<Name>.rules`): a policy never names its task. Events: a task's (created, assigned, claimed, released, reassigned, completed, cancelled), a case's (started, ended, cancelled, with an error, hung: a step in status start for `HUNG_AFTER_MINUTES`), a delay after any event, before due, times of the calendar (the last or first working day of the month, every weekday, every working day), `until <event>`; `set dueDate to`, `set priority to`; requests (`someone asks to see / claim / complete / assign / restart`) answered with `allow` / `deny` (deny wins; a denial is a 403 `POLICY_DENIED` naming the rule; see rules narrow the case list's query). Timers in `wf_rule_timers`, always for an item: `itemId`, `timeDue`, `policyId`, `ruleId`, `cancelEvent`, `action`; deleted when they fire or an event in `cancelEvent` happens; a rule changed since drops its timer. Every decision, timer set, fired, dropped or cancelled, and denial is written to the case's Rationale with the policy, the rule and why (who qualified, who did not and why, how one was chosen); with no execution running, under the case's lock. Model checks `policy-unknown`, `rules-problem`. Tested on their own (`<Name>.rules.feature`: `a task with`, requests, `can see`, `the Rationale says`, `N timers are waiting`). `pollTimers`, `pollHung`, `pendingTimers`, `requestAnswer`, `seeQueryOfRules`, `testRules`, `testRulesFolder`. Settings `RULES_POLL_SECONDS`, `HUNG_AFTER_MINUTES`.
- **The policy language** (docs/design/policy-language.md, docs/docs/add-ons/policies.md): every element of a policy marked by what it is: keywords, connectives, `<constructs>` from the vocabulary, `${data.x}` / `${actors.x}` / `${task.x}` / `${user}` variables or any `${…}` JavaScript expression run in the sandbox, `@properties`, `'concepts'` (`- 'term' : meaning`), `"values"`; anything else an error on its line with the nearest construct. `Scope:`, `if` / `else if` / `else`, typed resources, `or to … if there is none`, `until`. The vocabulary (`notation.ts`, `vocabulary.ts`): OWF's and the Policies add-on's, and the application's from `app-contract.json` (`vocabulary`: properties, predicates with the service that answers them, case fields). The Design page's View and the policy's page show it without the marks; the policy's page has a palette of the vocabulary and checks the policy as it is typed (`GET /model/rules-policy-vocabulary`, `POST /model/rules-policy/<Name>/check`). A policy in the first plain sentences still compiles, with a warning.
- **The properties panel shows a form field's Show if** (`owf:showIf`, a field shown only when its condition holds): a text field to read and edit it; before, the panel had none. The Policies list is marked with its value (as the panel's read-only values are).
- **Performance** (Dashboard ▸ Performance, docs/design/scheduling-performance.md §4): how long cases and their steps take over the last 7, 30, 90 or 365 days, all models or one, one step type or all (user tasks, service tasks …: the steps only), test runs left out unless asked for. Cases by model: started, finished, stopped, running, the case duration (median · 90%), finished per day or week. Steps: done, waiting, working and total (median · 90%), where the time goes, open now and the oldest, on time (of those with a due date), escalated. Waiting and working from each case's history, as its timeline reads it. Computed in the server from the cases in the range (at most 5,000, said when more), on MongoDB or SQLite; nothing stored. For administrators, designers and the groups `PERFORMANCE_GROUPS` names (the menu shows it to them); the same figures as JSON at `/dashboard/performance/data` and API v3's `GET /performance/processes`, `/performance/steps` (`type`), `/performance/people` (`days`, `model`, `tests`). Each person's and group's figures (tasks done, working time, open; a group's tasks offered and how long they waited) with `PERFORMANCE_BY_PERSON`. `routes/performance.ts`.
- **A case's timeline** on its instance page (docs/design/case-timeline.md §3): a lane per step (or per person), each task waiting while offered then worked on, a segment per person who had it (from the history's verbs), other steps by their span; the policies' timers, reminders, notifications and escalations as marks, each with its line and why; a now line while the case runs; Fit, zoom; a bar's click lists its step (started, offered, claimed, escalated, ended) with its waiting and working time; it follows the page's filter, as the items and the Rationale do. Read from the items, the history and `wf_notifications`; nothing stored. Simulate says each change's time (`3 of 13: Mon 5 Jan 09:00 · …`).
- **A case's history speaks in verbs** (docs/design/case-timeline.md §2): each line a policy writes to the case's log starts with a verb from a fixed list (`RATIONALE_VERBS`): `assigned: bob`, `offered: HR`, `claimed: dora`, `reassigned: …, by mgr`, `escalated: carol`, `reminded: bob`, `notified: HR`, `timer set: Sat 10 Jan 2026 09:00`, `timer fired`, `denied: complete, sam`, `failed: …`, `hung`; `actionVerb(action)` reads it. Before, the lines were free text (`is claimed by dora`, `timer set for …`); those of saved cases stay, and the case summary reads both. Lines written when no run is going go through `engine.appendDecisions`.
- **A policy as JSON** (docs/design/policy-json.md): `GET /model/rules-policy/<Name>/compiled`, `compiledPolicy(set)`: the compiled rules as versioned plain data (`schema: owf.policy/1`): each definition with its `form` (condition, resource, qualifier, value, table), each rule with its `kind` (work, access), its event (`on`), conditions and actions, a branch or a second event a rule of its own; `ok` and the problems. The text stays the only thing stored and edited.
- **The policies' directory is `resources()`** (was `people()`, never released): the application's `appServices.resources()` gives the people (or other resources) a policy may qualify; a policy test's step is `Given the resources:`. `people()` and `the people:` are no longer read.
- **A lookup that fails is not "no one"** (docs/design/policy-architecture.md §2): when the directory's `resources()`, `managerOf` or a term's service throws (`LookupFailed`), a rule that needs it is not decided (no branch acts), an action is not done and its `or to … if there is none` is not used, and a request is denied (`could not decide`); the Rationale says what failed. Before, a failure read as no one. Tests: `Given the directory is down`, `Given the service "X" is down`.
- **`findResources`** (policy-architecture.md §3): an application with many resources answers `appServices.findResources({ terms, preferences, case, task, at })` with who may qualify and the terms its own query applied; OWF checks the other terms on each, then ranks and chooses; the Rationale says `found by the application: N candidates, by …`. Without it, `resources()` as before. Test: `Given the application finds resources by "groups", …`.
- **A rule, kept simple** (policy-language.md §2): `on <event>[, <event>]`, `if … and …` (or none), `then <action>`, `and <action>`, `else if`, `else`; keywords in any case. Two kinds by the event: work (an event or a time) and access (a request, answered with allow or deny). Several events make a rule for each. Of before, an error saying what to write: `When` (write `on`), `Scope:` (not written: where the policy is attached says it), `And` as a condition of its own (write `if … and …`). testSampleApp's policies, the docs and the editor's menus follow.
- **A definition says what it is** (policy-language.md §2): `when …` a condition of the case, `the …` a resource (a lookup giving who), `a resource whose …` a qualifier (a test each candidate passes); a value as it is. A resource is used with `the`, a qualifier with `a` (`to a 'qualified technician'`, `the 'approver' exists`); each use is checked against what the concept is, an error saying what to write. A definition without its lead word is an error on its line, with the word it needs. A condition reading a candidate's term (`@skills includes …`) is an error pointing to `@skills-of …` or a qualifier. The editor's completion offers the three lead words after a definition's colon, and then what each may hold.
- **`in [ … ]`**: one of a list, `${data.department} in ["Sales", "HR"]`, `${user} in [${actors.assignee}, ${actors.candidate}]`; `not in`. The case list's query follows a see rule written so.
- **`Then ?`** in a policy's test: not a check; the checks that hold there are proposed (`proposals`), in steps the tests know, each holding when kept; the policy's page shows them with **Keep these**, which puts them in place of the `?` and runs the scenario again. A new scenario (+ Scenario) starts with `Then ?`.
- **Resource terms** (`@`): what a resource is or has, in a concept (`@groups includes "Technicians" and @skills includes ${data.skill}`) or of someone, a lookup, one element written with its hyphen and shown "groups of" (`@groups-of ${user} includes "HR"`, `@manager-of ${actors.requestor}`; the spaced form reads the same); the properties and predicates of before are one: each term answered by the directory's field (`resources()`), the application's service (`appServices.<service>(resource, value)`), or requested by a designer. An application's `predicates` in `app-contract.json` are read as terms its service answers. `tokens.ts`: the tokenizer, browser-safe.
- **The vocabulary as a tree** (`GET /model/rules-policy-vocabulary?policy=`: `tree`, `actors`): Events, Times, Actions, Choosing one, Resources (from the directory, from the application, requested, typed), Case data (each field by who gives it, and the case's **Actors**: OWF's `initiator`, `assignee`, `candidate` and each `owf:actor` of the models that attach the policy, with the step that designates it). The models that attach a policy give it their case fields (form fields, data objects, `data.x` in expressions); a `${data.x}` none of them knows is a warning on its line. **New term…** (`POST /model/rules-policy-vocabulary/term`) adds a resource term or a case field to `policies/vocabulary.json`: a term is then a service for the application to implement, *requested* in the tree until it has one, and the Contract card lists the services a model's policies need.
- **The policy editor, one view** (`/model/rules-policy/<Name>`, `modeler/src/policy/editor.js`, built to `public/modeler/policy.js`): CodeMirror, editing the reader's view: each marked element shown without its marks, styled, one piece the cursor steps over; **Source** shows the marks. What may come next is offered from the grammar (`complete.ts`, `POST /model/rules-policy/<Name>/complete`: `{ text, offset }` → `{ options, partial }`): as you type, with Ctrl+Space, **+ at the cursor**, and the **+** of each line for its next step (a branch's own `Then`; an assignment's selection and fallback on its next line); a choice that leaves more to say opens the next menu. Problems on their line, in the gutter and listed. The starter policy is in the language. Its tests: a two-column table, a row each (the feature, its Background, each scenario, editable in place, or As one file) beside what it saw: **Run** one or **Run all** (`POST /model/rules-policy/<Name>/test` takes `scenario`: that one, an outline's each example; `testRules({ only })`); its checks, each `Then` step held or not and what was found (`checks`); what happened, each step with its time, its rule's number and name, and why (`steps`). A timer keeps what its time was counted from (`basis`: `5 days after the case started (…)`), said in the Rationale and in a test.
- **Policies on the Design page**: each policy with what it decides, its rules, errors and warnings, its tests and their last run (Run), the models that attach it and where; View lays the policy out to read with its problems by line; New policy opens its editor. The decision tables of before 3.8 under their own heading. `routes/policyView.ts`.
- **The editor's Policies entry** (a user task's User assignment group, a process's Policies group): attach, detach, reorder, open or make a policy; the old per-type selectors only where a model still names a decision table. A policy's page, `/model/rules-policy/<Name>`: the policy and its tests as text, Save (its problems by line), Test (its scenarios). `GET /model/policies?kind=rules`.

### Added
- **`MONGO_DB_URL=memory` is a one-node replica set** (`MongoMemoryReplSet`), so it has transactions (for a save trigger an add-on registers; the messaging and item sync add-ons need none since the outbox is the engine's).
- **Interaction endpoints** (the endpoints add-on, off until named in `app-config.json`; *tests written, not run yet*): `/e/<token>` does one operation without a sign-in (start, complete a task, deliver a message or a signal, trigger an event), as the person named; GET changes nothing, an unknown, expired or revoked token is a 404; `POST/GET /api/v3/endpoints` and `DELETE /api/v3/endpoints/{id}` with the service key. **Messages** page (Dashboard, administrators): the outbox and the inbox, retry and discard. Settings `OUTBOX_MAX_ATTEMPTS`, `OUTBOX_POLL_SECONDS`, `INBOX_RACE_MINUTES`, `OUTBOX_WEBHOOK_SECRET`, `ENDPOINT_LINK_DAYS`, `ENDPOINT_BODY_KB`.
- **A correlation id for every request**: the caller's `traceparent` or `X-Correlation-Id`, else one made here (a malformed one is replaced). It is the answer's `X-Correlation-Id` header, an API v3 error's `error.correlationId`, and a `correlationId` field on each `API_TRACE` line, and the contract card's evidence says which request made its probes. What the request calls carries it on (connectors, and the engine launched separately): see bpmn-server. `routes/middleware/correlation.ts`.
- **`@call` in Gherkin tests**: `@call service:<name> as :<answer>` calls one service on its own, with no model and no case (a method of the application's services, or a connector's operation `hr/listEmployees`), as the user of `@login`; the input is a table or a JSON doc string, and `@check :answer ok is true`, `output.x`, `error.code` read what came back. Also in the model editor's Test tab (as a scenario kept as written).
- **The integration as steps** (Settings → Contract): a list of seven steps at the top of the card, each with a status (proved, failed, waiting, later, to do), what it needs, a **Test** button and the evidence of its last run: where the application is (it answers at its address), its API (the OpenAPI document is read, through a redirect: operations, how it is secured, a health address), the key OWF sends (a call without the key is refused, a call with it accepted; an open application or an unset key is said), the key the application sends (what its handoff or token call named is shown: the user, groups, page; waiting until it calls), its screens (a person it handed over opened a page) the services the models need (read again each time: modelling may be unfinished) and **a case, end to end**: a model and a person are chosen and the same API calls the application makes are made (a token for the person with the service key, start the model, read its status, find it in their cases and tasks); a stranger with no groups is tried and said if they read it (cases are open to read unless a security policy limits them). It starts a real case and leaves it for an administrator to delete. `POST /dashboard/settings/contract/step`; evidence is kept in memory. `routes/integrationSteps.ts`.
- **Rename a group the models use to the application's role** (Roles card of an integrated application: `HR` to `HR Administrator`, `POST /dashboard/admin/roles/rename`): the models' lanes and candidate groups follow, the policies that name it are listed to change by hand.
- **The contract card asks for the application to integrate** (Settings → Contract, administrators): its name and the address of its OpenAPI document. The document's path is written to `app-contract.json` as an API of that name, its host to `.env` as `<NAME>_URL` (and applies at once); the card then says `no connector made` and offers Make connector. `POST /dashboard/settings/contract/application`. The form shows what is saved (the API's name and address), takes an address typed without `http://`, and has no example address that looks like a value. *Make connector* has **Its document needs a key** (a header and a key, for an application that does not serve its document with no credential): the document is read with it and it is kept as the connector's key. Each API's row has a **Delete** (the connector and its key), back to the card.

### Changed
- The contract card asks for the application to integrate also when the application has no `app-contract.json` yet (a new one made by `init --minimal`): saving makes the file.
- The AI guide's Part 1 lists the checks to run before saying the services work (the document open and with `operationId`s, the path whole and the host only, the key refused/accepted and a missing key loud, one connector, the application's role names), and no longer suggests start-up code that makes the connector.
- The contract card's prompt for the AI agent reads the guide from the host's `node_modules/bpmn-web/ai/` (where every host has it), not from a `guide/` folder a host made by `init` does not have.
- **The Roles card of an integrated application** (its contract declares an API) is titled App roles: no Remove button, and a removal is refused (the roles are the application's); the groups used but not listed are under Add. Any other server is as it was.
- **The contract card's roles are the application's**: the section is "App roles"; a role of the contract can not be removed there (the form only adds, for the groups the models chosen give work to).
- **`documentation` in API v3 and the process guide is what an element is**: for a start event and a user task, the text before `## Instructions` and `## Confirmation`; documentation without those headings is returned as before.
### Added
- **The pages show instructions and confirmation** (docs/docs/documentation.md): a task's form and a start form show the element's Instructions above them, and the page after a start or a completion shows its Confirmation once. Markdown is made into HTML that the case's values can't change (`routes/markdown.ts`: everything escaped first; links http, https and mailto only).
- **A handoff may name the application's own stylesheet** (`stylesheet`, an http or https address on the same site as `returnTo`; `BPMNClient3.handoffs` options too): the page loads it after its own `embed.css`, so a task's or start form looks like the application. A task's page for a person names the task and the case (its label) and no longer shows the item's id and the case's data table.
- **The pages an application hands a person to look like pages**: no OWF header bar, and a stylesheet of their own (`embed.css`: a label above each field, the instructions in a callout, a clear button); the body has the classes `framed embed` for a host's own styles. Before, the start form's fields ran together on one line.
- **Form fields with `owf:showIf`** (docs/docs/form-fields.md): a task's form and a startable process's give only the fields that are there for the data the person may read, each with its `showIf`; the model's element description gives all. The model editor keeps `owf:showIf` on a form field.
- **Documentation, instructions and confirmation** (docs/docs/documentation.md): API v3 gives `instructions` (and the general `documentation`) with `GET /processes/startable` and `GET /tasks/{id}`, filled in from the data the person may read, and the `confirmation` in the answer of `POST /processes/{name}/start` and `POST /tasks/{id}/complete`, as Markdown; a part the model did not write is absent, and a failed call has none. `GET /models/{name}/elements/{id}` gives the three as written.
- **The console's `sv <service> [JSON input] [user]`** takes the user the service runs as (empty: `SYSTEM`); connector calls carry that user in
  `X-OWF-On-Behalf-Of` (docs/docs/connectors.md, *Who each request is for*).
- **The console's `sv <service> [JSON input]`** calls one of the application's services on its own (no model, no case) and prints its answer,
  or its error and the code, and the time; exit 1 on a failure. The integration guide's Part 1 has the agent try each service this way
  before running the models (docs/docs/ai/integrating-an-application.md).
- **The console's `spw` says what it did, and `lu`/`spw` know an application's own users** (docs/docs/advanced.md):
  `spw` prints `Password set for <user>.`, and for a user that does not exist it exits 1 (it exited 0). In an
  application that manages its own users (`start({ userManager })`, as the HR demo does) `lu` and `spw` say so instead
  of reading bpmn-web's own, empty, store (`spw` exits 1). `UserService.setPassword` answers whether there was such a
  user. Test: `apps/testSampleApp/test/web/console-users.test.mjs` (SQLite, MongoDB, and the HR demo).
- **A new server makes its administrator, with a password nobody can guess** (docs/docs/setup.md): `admin`, with
  `ADMIN_PASSWORD` when it is set, else a password made up and printed once where the server runs (nothing is
  written to `.env`), and `ADMIN_EMAIL` (`admin@example.com` unset). There is no admin/admin, and no page asks for the
  administrator: **removed** are the first-run page (`/setup`), its setup token (`firstRun.ts`) and the redirect
  that led every page to it. A server whose users were all removed makes `admin` again the next time it starts. The
  tutorials' `user1` and `manager1` are added on Dashboard > Administration. `ADMIN_EMAIL` and `APP_CONTRACT` are in
  the settings schema. **Compatibility:** `GET` and `POST /setup` are gone. Test:
  `apps/testSampleApp/test/unit/app-hosting.test.mjs`.
- **Simulate shows a close-up** (docs/docs/modeler.md, docs/docs/execution.md): a small card beside the element a
  change is about, zoomed in from it: a user task's form, empty as it starts and filled in as it is done; a gateway's
  conditions as they are evaluated and which held, with a join's flows arriving; a flow's condition; a service's
  input and output; a message sent or received; a timer's clock; an error or escalation raised or caught; who began the process
  and who a task is given to and who did it, as avatars (also a badge on the element); and each notification, after the fact:
  whom it told, what it said, how it went. **Show
  close-up** (on by default, remembered in the browser) turns it off; Play stays longer on a card; nothing moves for
  less motion. It reads only what the model and the run already hold, and adds no data to the engine or the APIs
  (`modeler/src/simulation/stage.js`, in the editor's Test tab and on the instance page).
- **An HR demo made by `init --hrdemo` signs people in for real**: its welcome page lists the accounts and their
  password, and the one-click "Sign in as" buttons are off, because its `.env` has `HR_DEMO_SIGN_IN_AS=false`
  (`apps/hrdemo/.env.example`); the public demo, with it unset, keeps them. `npm start` no longer prints the SQLite
  experimental or DEP0190 warnings.

- **Notifications on the pages** (docs/docs/notification-policies.md): an instance's page lists its notifications
  (whom, the message, delivered or not); the **Notifications** page (`/dashboard/notifications`, in the menu for
  everyone) lists them across the instances: an administrator's all of them, filtered by whom, process and status;
  anyone else's, those to them or their groups. Test: `apps/testSampleApp/test/web/notifications.test.mjs`.
- The HR demo keeps the notifications it is sent in its own database (`apps/hrdemo/server/notifications.js`, table
  `notifications`), not the console; its Workflow menu has Notifications.
- **Form rules** (docs/docs/form-rules.md): a task's completion that breaks its form's rules is refused, 400
  `FORM_INVALID` with `details` (API v3, the task API) or a 400 page that says why (the drawn task form). The drawn
  task form carries the rules as its inputs' attributes (`routes/formAttributes.ts`); a task's form shows the case's values,
  and a read-only drop-down is disabled. `FORM_RULES=false` turns the checks off. Test:
  `apps/testSampleApp/test/web/form-rules.test.mjs`.


### Changed
-->
### Deprecated
- `REQUIRE_AUTHENTICATION`, `ALLOW_INSECURE_NO_AUTH`, `DISABLE_SIGNUP`, `SIGNUP_VERIFY_EMAIL`, `EMAIL_ENABLE`,
  `SCRIPT_SANDBOX_SERVICES`, `MONGO_DB_URL`, `MONGO_DB_NAME`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`,
  `SECURE_COOKIES`, `HTTPS`, `DEMO_MODE`, `CONNECTORS_KEY` and `CATALOG_SITE_URL` (this release's, now `CATALOG_URL`):
  still read until 4.0, each with what replaces it.

### Removed
- `OPENSHIFT_NODEJS_IP` and `OPENSHIFT_NODEJS_PORT`: the server listens on all addresses, at `PORT`.

## [Unreleased]
### Changed
- **Pages: the layout logic is in one module, `ui/page/layout.js`, apart from the DOM** (docs/design/pages-decisions.md B58): where a block goes, what is over what, splitting, moving, swapping, a person's places and boundaries, undo and redo, as plain functions on the page's JSON, tested alone. The pages and the designer behave as before.
- **Simulate no longer uses orange or red for what is not an error** (docs/docs/modeler.md): an element that still waits is violet
  (dashed, it was orange), a branch not taken is grey (it was red), and gateways and timers are teal (they were brown). Errors keep red.
- **The service account a key acts as has defaults: `integration`, in `SYSTEM`.** `API_SERVICE_USER_NAME` and `API_SERVICE_USER_GROUPS` are no longer needed in `.env`: they were the one setting the API could not start without. Set them to use another account. A person's token never read them.
- **The samples' `.env.example` is made from the settings schema** (`npm run features`, and `--check` in the gate): the commented settings between two marker lines, so it can not drift. `SERVE`, `DEMO_MODE` and the service account are no longer written into a new `.env` (`init`) or an example.
### Added
- **`GET /api/v3/instances/{id}/diagram`** (docs/docs/api-v3.md): the model's picture of a case, `{ id, name, svg }`, each element carrying its
  `data-element-id` (the `elementId` of the case's items and of the Rationale's events), so an application can mark what ran and
  play the Rationale on it in its own page. The model's own colours, never a run's; no script, event handler, `javascript:` address or
  foreignObject in it. For whoever sees the case fully (a summary or none: the 404 of no such case). `BPMNClient3.instances.diagram(id)`.
  Test: `apps/testSampleApp/test/web/instance-diagram.test.mjs`.
- **A handoff to a case** (docs/docs/handoffs.md): `POST /api/v3/handoffs` takes `page: { type: 'instance', id }`, and the link opens
  `/owf/instance/<id>`, the instance page for an end user, for a frame of the application: the diagram and Simulate (with its
  close-ups), the Rationale and the items; **no logs, no tokens, no actions on items, no model report**, and its data (the case's, each
  item's, each step's) only as the case's security policy lets that person read it. A case seen as a line is that line. The page may be
  framed by the origin of the handoff's `returnTo` only (`frame-ancestors`); with none it is not framed. Test:
  `apps/testSampleApp/test/web/embed-instance.test.mjs`.
- **`bpmn-web-e2e`: the browser test of an integrated application** (docs/docs/e2e.md): replays the models' `.feature` scenarios in a
  real browser through the application's own pages, as ordinary people, and writes its evidence (a log, a screenshot after each step,
  the servers' log). Everything about the application is in `e2e.config.json`. A scenario that stubs services is not called a failure
  when the real ones answer differently, and a step with no browser mapping is not run. Tests: `test/unit/e2e-feature.test.mjs`,
  `test/ui/e2e-runner.test.mjs`.
- **The contract card chooses the models to implement and gives the prompt for an AI agent** (docs/docs/app-contract.md): the
  contract's new `models` (`{ name, forms }`, `forms` being `application` or `owf`), ticked on the Settings contract card by an
  administrator (`POST /dashboard/settings/contract/models`), and a prompt to copy to the agent integrating the application,
  made from the contract and this server's address. The card shows what each model needs (connector operations, groups, own
  forms, services) and what the contract lacks for the ones chosen, and ticks the roles to integrate
  (`POST /dashboard/settings/contract/roles`) two prompts for the agent (Part 1, the services; Part 2, the screens: the guide is now in those two parts), and the flows to replay in a browser: the scenarios of the chosen models'
  `.feature` files, ticked and saved as the contract's `tests` (`POST /dashboard/settings/contract/tests`). A path in the contract's `apis` is joined to the host `.env` gives
  (`<ID>_URL`), so no address or port is written in the contract; the card says `set HR_URL in .env` until it is set. Tests: `integration-contract.test.mjs`.
- **The application's contract on the Settings page** (`/dashboard/settings/contract`, the first card): who the application is
  and what it publishes in `app-contract.json`: its APIs, each with the connector made from it and how that stands (no
  connector made, no key, not tested, connected, last test failed, off), its pages, roles and functions, what is wrong with the
  file, and how the application and this server reach each other (the API it calls and whether the service key is set, the
  address links begin with, who signs people in). An administrator's **Make connector** button (for an API with none: its document is read from
  the address the contract gives) and **Test** button on each API come back to the card. `contractCard` is exported. Test:
  `apps/testSampleApp/test/web/integration-contract.test.mjs`.
- **Handoffs** (docs/docs/handoffs.md): an application that runs OWF beside it sends a person to one of OWF's pages with no
  second sign-in. Its back end asks for a handoff (`POST /api/v3/handoffs`, the service key: a person, their groups, a task,
  where to go when done); the person's browser opens the link, which is spent by its first visit (a minute, at most 5), and
  gets the task's form with no menu (`/owf/task/<id>`), or a process's start form (`/owf/start/<process>`: the page is
  `{ type: 'start', process, startNodeId }`, and `returnTo` gets `?instance=`), through a short session that opens that page, its
  choices and its submit and nothing else. The task is completed, or the process started, as that person through API v3's
  operations, then they go to `returnTo`. The
  groups SYSTEM, ADMIN and DESIGNER are refused, as for a token. `hrdemo2` (the HR application on its own) and
  `sampleApp2` (OWF beside it), in the `owf-integration-demo` repository, are the working example. Tests: `apps/testSampleApp/test/web/embed-handoff.test.mjs`, `embed-start.test.mjs`.

### Fixed
- **A case opened by its address** (`/ui/page/case-viewer?case=<id>`, as HRDemo's task and workload screens and the
  docs link to it) shows that case: the page read the case only after `#`.
- **A save from the Test tab keeps the tags the `.feature` had** (`@integration` on a scenario, the feature's own tags and
  description): the tab does not send them back, and they were dropped, so a scenario that calls the outside ran with the others.
- **A model opened by its file's name (`<name>.bpmn`) is the model `<name>`**: `/model/edit/<name>.bpmn` goes to
  `/model/edit/<name>`, and its tests are `<name>.feature`, never `<name>.bpmn.feature` (a stub for a process that does not exist).
  A save under `<name>.bpmn` (a tab opened before) is refused (409, reload the editor), so it cannot write over `<name>`'s tests.
- **Messaging: an entry left `sending` (or, in the inbox, `processing`) by a restart is taken again**: taking one holds it
  for a lease (its `nextAt` five minutes ahead), and the dispatcher takes those whose lease is over; it took only `pending`
  and `failed`, so a server that stopped mid-send left the entry behind for good.
- **The Policies' assignment says it replaces the built-in narrowing of reads** (`context.replacesNarrowing`, bpmn-server's
  `pre-query` fix): what each user sees with the Policies on is as before.
- **/api2's document gives its own version**, `2 (frozen at 3.6)`, not one that read as the server's.
- **A term the application answers, compared (`@creditLimit >= ${data.amount}`)**: in a policy's tests, or with no
  application service, the resource's own attribute is compared; it was matched for equality, so no one qualified.
- **Turning one add-on on or off no longer turns on those that are off until named** (Messaging, Interaction endpoints,
  Item sync): with no `app-config.json`, the others kept are those on by default, not every add-on.
- **The Policies add-on's timer pass stops with its server** (a shutdown step): it went on every minute against a closed
  store; and a pass that fails is logged, not thrown (`logger.error` throws, which made it an unhandled rejection).
- **The editor's options are escaped in the page**: a `<` in an add-on's description (the policy notation's `<assign>`)
  ended the `<script>` that holds them early; it is written `\u003c`.

## Release 3.7.6 (2026-12-09)
### Added
- **Export and import of several models at once** (docs/docs/export-import.md): tick processes, decisions and policies on the
  export page, review what each needs (the models it calls, its decisions and policies, notification templates, the
  connectors it names, its tests and diagram, and the cases its tests made (`test-cases/`, which the model guide's
  examples link to; each an option); what is missing is said) and download one `.zip` with a `manifest.json` of
  checksums, or one file alone. A connector never carries its key; security policies and connectors are an
  administrator's. The import reads a `.bpmn` at once, as before, and a `.zip` or a `.dmn` after a preview (new, the same,
  different, refused): you take what you choose, and replace only what you tick. Refused: names that leave the folder or
  are not a package's, damaged, encrypted or oversize archives (500 files, 10 MB a file, 50 MB), files that do not match
  the manifest, a newer package version, and, for a designer, security policies and connectors. `zip` and `unzip` of
  `routes/zip.ts`, `planExport` and `previewImport` are exported. Test: `apps/testSampleApp/test/web/model-package.test.mjs`.

### Fixed
- **bpmn-web declares its license**: `license: MIT` in `package.json` and a `LICENSE` file, as bpmn-server, bpmn-client and
  bpmn-mcp have. Up to 3.7.5, npm showed it as having none.

## Release 3.7.5 (2026-11-25)
### Added
- **Every cell of that table is a tick**, the server's own rows (`PUBLIC`, `User`, `SYSTEM`) and the User column
  included. A role the contract does not mention keeps the server's default for its name; one it mentions decides
  for itself, so a role can be given Administrator or have it taken away. A save that would leave no role an
  administrator is refused, so the page cannot lock its own administrator out.
- Fixed: a tick in the **User** column, and any tick on `PUBLIC`, `User` or `SYSTEM`, was dropped on save without
  saying so — `user` was not a permission the save knew, and only the application's roles were written.
- `REQUIRE_AUTHENTICATION`, `ALLOW_INSECURE_NO_AUTH` and `SECURITY_POLICY` are no longer offered as settings on the
  Security page either; the Roles page and its messages name `app-contract.json`, not the retired `roles.json`.
- **What each role is allowed to do, on the Security area**: a row for each role — `PUBLIC` (not signed in), `User`
  (anyone signed in), `SYSTEM` (the server itself), then the application's own — and a column for each permission
  (User, Designer, Administrator). An administrator ticks an application's row and it is saved to its
  `app-contract.json`, taking effect at once; the pages and APIs honour it through the same helpers as before, so
  every route inherits it. A role the server matches on by name keeps what it has, whatever is sent.
- `DISABLE_ADMIN`, `DISABLE_DESIGN`, `READ_ONLY` and `ENFORCE_SECURITY` are no longer offered as settings on that
  page: each empties a column for every role, which the table now says, and they stay settable in `.env`.
- **A Security area on the Settings page** (`/dashboard/settings/secure`), answering the three questions apart: who
  may reach this server, what each of them may do, and what its models are allowed to run. It gathers the settings
  that were spread over the other areas and the fifteen that were only in `.env` and never shown — among them
  `REQUIRE_AUTHENTICATION`, `DISABLE_ADMIN`, `DISABLE_DESIGN`, `SECURITY_POLICY`, `AI_ACCESS` and the sign-up and
  session settings. Its card says the effective configuration in plain words and warns about a combination that is
  not safe, such as no sign-in with administration on, where anyone reaching the server administers it.
- **An area's card shows what it has**, in a few words: the summary was worked out and passed to the page but never
  drawn.
- **The Roles editor writes the application's contract** (`app-contract.json`), where roles belong since 3.7.5,
  instead of the models folder's `roles.json`; it still edits a `roles.json` for an application whose roles are
  there. An application whose contract comes from its delegate's `describe()` has no file to write, so the
  Administration page lists its roles and says where to change them instead of offering Add and Remove.
- **A task list answers its form key**: `GET /api/v3/tasks` gives each task `form.formKey` where its model names the
  application's own page, so an application's own list opens that
  page itself instead of owf's task page (docs/design/form-keys.md, flow A). The HR demo's To do panel does, and its
  **Assign Employee** start event uses HR's own assignment form (`apps/hrdemo/src/pages/AssignmentForm.jsx`).
- **Form keys** (docs/design/form-keys.md): a user task or a start event may name the application's own page with
  `camunda:formKey`, and owf sends the person there instead of drawing the task's fields. The key is the page's
  address (a path on the same host, or a full URL). owf adds identifiers only — a task's `?instance=&item=`, a start
  event's `?process=&start=`, with `returnTo` — and the page reads and completes the task through API v3 as the
  person, so no case data travels in an address. A blank key falls back to the task's
  fields. The start page lists every start event a user may start, each with its own form or a link to the
  application's page. Tests: `test/web/form-keys.test.mjs`, bpmn-server's `test/form-keys.test.mjs`.
- **AI Agent is a menu item of its own**, for everyone signed in, while the AI Agents add-on is on; it was in the
  account menu. An application that signs people in itself (a host user manager) gets the links too: `/ai/key` works
  under its sign-in, and API v3 takes the link (`Bearer bpt_…`) before the application's credentials. API v3's
  `/me` says `may.aiLink`. The HR demo has the item, and its Settings item is for administrators and designers only.
  Tests: `test/web/ai-key.test.mjs`, `test/web/host-user-manager.test.mjs`, the HR demo's `src/workflowAccess.test.mjs`.
- **More examples of what to ask an AI agent** (`/ai/key`): five or six for each level, one click to put one in the
  box, which can now be edited before copying. Test: `test/web/ai-key.test.mjs`.
- **The environment's band says what runs differently here** (docs/docs/environments.md): beside Test (or the
  label) and read-only, **Timers off** (`TIMERS`), **Service tasks off** (`SERVICE_TASKS`) and **Scripts in a sandbox**
  (`SCRIPT_SANDBOX`), as set or as `DEMO_MODE` says; the editors' badge too. A restriction alone shows the band. API
  v3's `/me` says them (`environment.restrictions`). Test: `test/web/environment.test.mjs`.
- **The Forms and display, and Modeling tools add-ons in the editor and the pages:** the form fields' list and lookup
  entries are the Forms add-on's editor module (`modeler/src/addons/forms/`); the Test tab is loaded, and the Test and
  History tabs shown, only with Modeling tools on (with it off, `modelHistory` is false). Test: `test/web/add-ons.test.mjs`.
- **The editor takes the add-ons' parts only when they are on** (`modeler/src/addons/`): the Policies add-on's
  (the Assignment group, a start event's who may start, the process's policies) and the Labels add-on's (the Label
  group) are bpmn-js modules the modeler loads for the add-ons the page names; the model report marks an off add-on's
  attributes as its, off, and shows none of its policy tables. The preview of the panel's fields is
  `properties/preview.js`. The menus offer Notifications, and the Settings page the Policies cards, only with the
  Policies add-on on (`addOnOn(name)` in the views).
- **The Integration page is the Settings page** (`/dashboard/settings`; `/dashboard/integration` and its pages
  redirect), with an **Add-ons** section (docs/docs/integration-settings.md): each add-on, on or off, what it is and the
  models using it; an administrator turns them on and off, saved to `app-config.json` (`appConfig`), applied when the
  server restarts. Test: `test/web/integration.test.mjs`.
- **The Integration page, simpler** (docs/docs/integration-settings.md): an overview of the integration points, each
  in a line or two with what needs setting up, opening its own page (`/dashboard/integration/<point>`) with its main
  settings first and the rest under More settings; the delegate's functions and methods folded.
- **The services' names read from the delegate's source when the server starts** (`runtime/serviceNames.ts`): the
  configuration's `delegateFile` (default `delegates/appDelegate.ts`), for the editor and the model checks where the
  engine runs elsewhere or not at all, and `/llms.txt`. `services.json`, `npm run services` and `servicesFile` are gone
  (a `servicesFile` setting is no longer read; the start says so); `bpmn-web-services` prints the names it finds.
- **The services in `delegates/`:** the sample applications and the HR demo keep `appServices.ts` and
  `testServices.ts` with the delegate (they were in `connectors/`, the folder of the editor's element templates).
  The engine doesn't look for them by path; an application that keeps them elsewhere goes on working. The HR demo's
  element templates for the removed `add` and `echo` services are gone too.
- **Columns shown, hidden and moved** (docs/docs/list-columns.md): a list's own columns (Process, Case, Started...)
  can be hidden, shown again and moved (← →) with the columns added; the lists name them alike (Pending Tasks as My
  work: Task with its own label, Case, Process, Waiting; its Label and CaseId columns are gone, Case id is offered).
  Test: `apps/testSampleApp/test/ui/list-columns.test.mjs`.
- HR demo: Workbench in the sidebar opens the Workbench again after an instance was opened from it (the frame's src
  was unchanged, so nothing happened).
- **The lists as each person wants them** (docs/docs/list-columns.md): the Workbench's Instances and Pending Tasks
  and My work have an **Add columns** picker: for each model in the list, the values its label names and its form fields by their labels, or any other field of the cases' data
  (`data.amount`); their headings sort the list; the filter bar offers the data columns too, and more than / less
  than. The view is in the URL (bookmark, share) and remembered for the session (`routes/listView.ts`). API v3's
  `GET /instances` and `GET /tasks` take `columns`, `sort` and `order` (each item answers `columns`), and the filter's
  `op` takes `gt` and `lt`. A column shows what the person may read of the case; with security policies, sorting and
  filtering on data no label reads are refused (`SORT_REFUSED`, `FILTER_REFUSED`). Tests:
  `apps/testSampleApp/test/web/list-columns.test.mjs`, `security-policies.test.mjs`.
- **The application's contract on the web:** API v3's `GET /application` answers it, `/llms.txt` links it, and the
  editor completes its functions (with their descriptions). The HR demo has one
  (`apps/hrdemo/app-contract.json`), and its unused sample services are gone.
- **Red is for errors only:** names, ids and values shown as code are no longer Bootstrap's pink-red; the docs pages' tables, a connector's DELETE operations and a model history's removed or earlier values are no longer red.
- Simulate's **Show details** says what an item is at the change shown (started, done, waits; a flow: taken), not
  its status at the run's end: an activity that ended later no longer reads *done* where it starts. The end reads
  *End of the run*, not *Done*.
- **Simulate moves** (the Test tab, an instance's page): a flow taken draws itself as a token travels it, an element
  that starts glows, one that ends flashes, a waiting one's dashes crawl, each number pops in; Back redraws without
  moving; none for less motion (`modeler/src/simulation`). Test: `apps/testSampleApp/test/ui/instance-filters.test.mjs`.
- A connector's page has **Outside production**: answers from the real API, its document's examples, or a sandbox,
  where APP_ENV is development or test (docs/docs/connectors.md#outside-production).
- **The case lists read only what a security policy could show** (API v3's instances, the Workbench): narrowed in the
  database (`CaseAccess.seeQuery`), then the policy decides each case. Fewer cases read, the same ones shown.
- **A process explained** (docs/docs/process-guide.md): `/guide/<process>`, **How this process goes**, for the people
  who work in it (whoever may start it or works in it): its description and diagram, its steps (who does each, what
  each form asks, where it goes next), its rules, and its examples, the scenarios of its tests in plain words, each
  with the case it made. API v3: `GET /processes/{name}/guide`. Linked from My Work and from each case's page. Test:
  `apps/testSampleApp/test/web/guide.test.mjs`.
- **Test cases** (docs/docs/environments.md#test-cases): tests run in development and test only. A scenario's run is
  an ordinary case, listed with the others and marked **test**; nothing filters test runs out any more (API v3's
  instances and tasks say `test: true`). Each scenario's last case is also saved as a file with the models,
  `test-cases/<model>/<scenario>.json`. Production (`APP_ENV=production`) refuses every test run (403 `TESTS_OFF`) and
  shows those files: **Test cases** (`/test-cases`), each on the instance page, read-only, marked *changed since* when
  the model changed after it ran. The Notifications page lists test runs' notifications with the others, marked.
  Test: `apps/testSampleApp/test/web/test-cases.test.mjs`.
- **The environment on every page** (docs/docs/environments.md): `APP_ENV` takes `development`, `test` or
  `production`, shown as a band above the menu bar (Development blue, Test amber) and a badge in the editors;
  `APP_ENV_LABEL` names it otherwise (`Staging`, `Public demo`). API v3's `/me` says it (`environment`). Unset
  `APP_ENV` shows nothing, as before. Test: `apps/testSampleApp/test/web/environment.test.mjs`.
- **Read-only servers** (`READ_ONLY=true`, docs/docs/environments.md#read-only): people start cases and complete tasks;
  changes to the models, decision tables, policies, tests, roles, connectors, settings and bpmn-web's users are refused
  with 403 `READ_ONLY`, through the pages and every API (`runtime/readOnly.ts`, one guard in front of every route).
  The editors' Save is off. For a public demo, such as the HR demo's.
- **The Integration page** (docs/docs/integration-settings.md): Dashboard ▸ Integration (`/dashboard/integration`),
  for administrators and designers. One section per integration point (the application's delegate and its functions,
  connectors, roles and policies, notifications, the API the application calls, forms and scripts, AI agents): what is
  in place, and its settings from the settings schema. An administrator changes every setting, a designer the
  design-side ones (`FORM_RULES`, `ELEMENT_TEMPLATES`, `VERIFY_MODELS_ON_IMPORT`, `MODEL_HISTORY`). A change is checked
  against the schema and written to the server's `.env` (the one before kept as `.env.bak`); it applies on restart.
  Secrets are never shown; a setting the environment or the application's `hostSettings` gives is not changed there.
  `envFile` (`start()`, `WorkflowApplication`) names the `.env` it writes. In the menu and the HR demo's Workflow menu.
  Test: `apps/testSampleApp/test/web/integration.test.mjs`.
- **Lists and lookups in forms** (docs/docs/form-lookups.md): the drawn forms show a field with `<owf:list>` as a
  drop-down and one with `<owf:lookup>` as a search box (`public/javascripts/formLookup.js`); the key is the value,
  its label is sent as `<id>Display`. API v3:
  - `POST /tasks/{id}/choices/{field}` and `POST /processes/{name}/choices/{field}`, with `{ text, data }`: the
    choices, as the user. The source is the model's, called by the engine. A filter reads `data` (the form's values),
    then the case's data. Errors: 404 `NO_CHOICES`, 400 `BAD_TEXT`, 502 `CHOICES_FAILED`.
  - A form's fields say `list` or `lookup`: `{ source, key, display, filter }`.
  - The model editor: each form field's **Choices** (List, Lookup), its source and attributes
    (`modeler/src/properties/FormChoicesEntries.jsx`). The editor's descriptors define `owf:List` and `owf:Lookup`;
    without them, saving a model in the editor dropped its lists and lookups.
  - Tests: `apps/testSampleApp/test/web/form-choices.test.mjs`; in a browser, `test/ui/form-lookups.test.mjs` (the
    drop-down, the search as one types, the label saved, the task's form; the editor). The HR demo's Leave
    Application asks for a Department (a list) and who covers (a lookup).
- **API v3's Task says what decided who works on it:** `assignedBy`, its assignment policy and rule (`{ policy,
  rule }`), or who reassigned it (`{ userName }`); absent when nothing did (PR #286's question).
- **Security policies**, a first slice (docs/design/security-policies.md, `routes/caseAccess.ts`), when an application
  has `policies/security/` (or `SECURITY_POLICY=default`): API v3's instance list and one instance, its Rationale,
  restart and start events, and its task list, one task, claim and complete ask the case's policy, as do the
  Workbench's Instances and Pending Tasks, the instance page and the task form. A case not seen is left out (one
  asked for is the same 404 as an unknown one); its data is what the policy lets the person read (a task's own form
  fields always); a refused action is a 403 `POLICY_DENIED` naming the rule; a task the person may not complete is
  not listed, nor theirs to claim. Off, nothing changes. The HR demo's Leave Application has one (`LeaveCases`).
- **In place of PR #281's `.env` columns** (`INSTANCE_COLUMNS`, `TASK_COLUMNS`: not added) **and PR #286's
  proposals:** a case's label says what its values are, and the lists' filter by label finds any value it shows; #281's
  safe reading and display of values is kept in `engine/LabelTemplate.ts`. Whether named values also become columns is
  open until the labels are tried. Roles and assignment policies are kept with the models (see bpmn-server's changelog).
- **Roles on the Administration page** (docs/docs/assignment-policies.md#roles): `roles.json`'s roles, each with
  where it is used and its users; add and remove; the names lanes and policies use that it doesn't list, to add.
- **Assignment policies in the editor** (docs/docs/assignment-policies.md): a user task's **Assignment policy**, in
  User assignment, chosen from the models folder's `policies/assignment/`; Open and New policy; a preview with the Test tab's
  scenario. `/model/policy/<name>` edits a policy in the decision editor, with its tests; `GET /model/policies`,
  `POST /model/policy/<name>/preview`. The decision editor's Test tab asks its own page's tests.
- **Labels in API v3** (docs/docs/labels.md#in-api-v3, `routes/api/labels.ts`): tasks answer `label`,
  `labelValues`, `caseLabel` and `caseLabelValues`; instances `label` and `labelValues` (and their items, on
  `GET /instances/{id}`). `GET /tasks` and `GET /instances` take the filter by label (`field`, `op`, `value`,
  `search`; `model` on `/tasks`); a wrong `op` is a 400 `BAD_FILTER`. Fields added only: nothing removed or renamed.
  `/api` and `/api2` are unchanged.
- **The filter bar** finds what a label shows: a plain `${data.caseId}` is a field (*caseId*), a model with no case
  label offers *caseId*, and Field *Any* with a value looks in every field (it was ignored).
- **The Label group's preview** (`properties/LabelGroup.jsx`): under each label, the label filled in from the Test
  tab's scenario (its last run, else its start data). The Test tab offers its data with `labelPreview()` and fires
  `testPanel.changed` when it is drawn.
- **Labels in the pages** (docs/docs/labels.md): the Instances list's Case column, the Pending Tasks table's Label
  column, My work (under each task's name), and the instance page (the case's label; each element's under its
  name), filled in from each case's model when shown.
- **Filters by label** on the Workbench's Instances and Pending Tasks sections (each its own) and on My work: a model; a named value of the
  cases' labels that contains, or is, a value; or search everything. A database query on the values' data paths,
  kept in the URL (`?field=Car&op=contains&value=porsche`) (`routes/labelFilter.ts`, `includes/labelFilter.pug`).
- **My work:** a Case column with each task's case's label; a task's own label under its name.
- **The model editor's Label group:** *Case label* on the process, *Label* and *Label once done* on any element of
  the diagram; a template checked as it is typed (`camunda:label`, `camunda:endLabel` declared in the editor's
  descriptor).
- **The Design dashboard finds the models that use a feature**: beside the search, **Any feature** lists the features
  the models use (user tasks, timers, connectors, forms, ...: docs/features.yaml's `xml` markers), with how many models
  use each; one chosen, only those models are listed, each with the elements where, a link that opens the model at the
  element. The editor opens at an element named in its address: `/model/edit/<model>#element=<id>`.
- **A workflow page framed by a page of the same site leaves out its menu bar** (an application's own layout around
  the workflow pages: `apps/hrdemo`), as the browser says it is framed (`Sec-Fetch-Dest: iframe`, `Sec-Fetch-Site:
  same-origin`; on HTTPS and localhost). The body has the class `framed`, a hook for the application's styles; the
  model and decision editors keep their actions. Opened by itself, or framed by another site, a page is as before.
- **`API_RATE_LIMIT`**: calls a minute one address may make to the APIs (`/api`, `/api2`, `/api/v3`, the
  administration APIs); over it, `429` (`RATE_LIMITED`, with `RateLimit` headers). Unset, no limit, as before.
- **An application's own sign-in: `start({ userManager })`.** An application that signs people in itself gives
  bpmn-web its user manager (`IUserManager`: `init(app)` for its sessions and `req.user`, `setup(app)` for `/login` and
  `/logout`, optional `apiUser(req)` for its API credential). bpmn-web then keeps no users, sessions or credentials of
  its own: the pages take the application's person; API v3 takes the application's credential, and refuses a change
  posted from another site with its cookie (`CROSS_SITE`, by the browser's `Sec-Fetch-Site` and `Origin`;
  `crossSiteWrite` is exported for the application's own routes); `POST`/`DELETE /api/v3/tokens` (`TOKENS_ELSEWHERE`)
  and `/ai/key` are refused; Administration and `/api/v3/users` (`USERS_ELSEWHERE`) say the application manages the
  users; no first-run page. bpmn-web's own sign-in is its default user manager (`UserManager`), unchanged.
  `docs/design/host-users.md`; `apps/hrdemo` is an application with its own.
- **The task API starts processes, and gives each task its form** (`/api2/tasks`, with `API_ACTING_USER_KEY` and `x-acting-user`): `POST /api2/tasks/start/:name` starts a process as the acting user, at a start event they may use (its lane or candidates), and answers their first task; `GET /api2/tasks/:id` answers `form: { fields, formKey }`, each field with its options and validation. An application no longer needs `/api` to start a process for one of its users.
- **API v3 begins: user tokens** (`/api/v3`). With the service key, an application's back end asks for a token for one of its users (`POST /api/v3/tokens`); each call with `Authorization: Bearer <token>` acts as that user, with their groups and the security rules. Tokens expire (15 minutes by default), are revoked per user (`DELETE /api/v3/tokens`), are kept hashed in `wf_tokens`, and can not have `SYSTEM`, `ADMIN` or `DESIGNER`. `GET /api/v3/me` says who a call acts as. A user's processes and tasks on v3: what they may start (with the start forms), starting as them, their tasks a page at a time (`cursor`), one with its form, claim, complete; the same operations as `/api2/tasks`. Instances on v3: those a user may see (a page at a time), one with its items, its Rationale by step, a start event, a restart; deleting (administrators), messages and signals (the system). Models and their tests on v3: list, read, save (checked; laid out without a diagram), check, an element's details, the `.feature`, run it, rename, delete; the same operations as `/api2`'s. v3's OpenAPI document at `/api/v3/openapi.json` (no credential needed), checked against the routes.
- **A link for an AI agent** (`/ai/key`, in the menu under your name): an API token that acts as its person, at the level they choose among those they have: **Work** (processes, tasks, instances), **Design** (and models and their tests), **Administer** (and the settings, read with secrets masked, and their checks; it changes nothing). It reaches no more than its level nor its person; it is not a key of `/api` or `/api2`. Kept as its hash in `wf_tokens`, masked in the request log; it expires (30 minutes, `AI_KEY_TTL_GROUPS` by group, an Administer link 10 at most) and goes when its person revokes their links or signs out. `AI_ACCESS` says which levels a server offers. The users on the API, for an administrator (never an AI link): `GET`, `POST /api/v3/users`, `PUT /users/{name}/groups`, `POST /users/{name}/password`, `DELETE /users/{name}`; changing a user's groups or deleting them ends their tokens. The settings on the API: `GET /api/v3/settings`, `/settings/schema`, `POST /settings/checks/{name}`.
- `/llms.txt` and the guide for agents advise a lane for each role, named as its user group.
- **SQLite for a whole application**: `DATABASE=sqlite:<file>` in `.env` keeps instances, models, locks, users and
  sessions in one SQLite file (Node 22.5 or later), with no database server. Unset, MongoDB at `MONGO_DB_URL`, as before.
- **The settings checked at start** against the settings schema: a value of the wrong kind (`PORT=abc`), and a name in
  `.env` close to a setting's (`SESSON_SECRET: not a setting; SESSION_SECRET?`), a `[config]` line each. Nothing stops
  the server for them; an application's own names are not reported.
- The Settings page's tables are made from the settings schema (`npm run features`), so the two can not drift; some
  descriptions in the schema now say what the page said.
- `npm run test:web:sqlite` in testSampleApp runs the web tests with each app on a SQLite file of its own.

### Changed
- **`SECRETS_KEY`** in place of `CONNECTORS_KEY` (bpmn-server): the Settings page's Connectors area, its messages,
  the schema (`CONNECTORS_KEY` kept as its old name, a secret) and the `.env` examples. Rename it in `.env`, keeping its
  value.
- **The policies' folders are the add-ons' own** (bpmn-server): the editor's policy lists, the decision editor and
  the Design page read and save `assignment/`, `notification/` and `security/` of the models folder; one from before
  3.7.5 (`policies/<kind>/`) is moved there first. The HR demo's are moved.
- **The policies' three add-ons on the pages**: the Settings page has Assignment, Notifications and Access Control, each its
  own area and card (`/dashboard/settings/policies` leads to Assignment), and **Roles**, the server's area; the roles are
  on Administration whichever add-ons are on. Notifications (the menu, the page) are the Notifications add-on's; each
  kind of policy's pages, and its rows on Design, its add-on's. `addOnOn('policies')`, for an application's own pages,
  is any of the three.
- **The Settings page, by add-on** (was Integration): the server's areas (the application, connectors, the API,
  models, forms and scripts, AI agents), then one area for each add-on, with the settings its manifest declares
  (`addon.json` `settings`) and whether it is on, turned on or off on its card (`POST /dashboard/settings/add-ons/<name>`). Roles and policies and Notifications are the Policies add-on's area
  (`/dashboard/settings/notifications` leads there); `MODEL_HISTORY` is the Modeling tools add-on's; Forms, scripts and
  the model editor is now *Models, forms and scripts* (`/dashboard/settings/models`). READ_ONLY refuses the page's
  changes at `/dashboard/settings/...` too (it refused only `/dashboard/integration/...`).
- **Security policies are asked by the API** (bpmn-server's `pre-query`, `pre-action`): claiming, completing, assigning,
  restarting and firing a start event are refused there, not in the routes; `CaseAccess` is the Policies add-on's,
  `routes/caseAccess.ts` re-exports it and keeps the user directory (`accessDirectory`).
- **With the Policies add-on off**, the Design page has no Policies, Administration no Roles, the guide no policies;
  their pages and calls (`/model/policy/...`, `/model/security-policy/...`, `/model/notification-policy/...`,
  `/model/policies`, `/dashboard/notifications`, `/dashboard/admin/roles`) answer 404. Tests:
  `test/web/add-ons.test.mjs`, the editor's `test/ui/modeler-add-ons.test.mjs`.
- **Security policies decide a list's cases several at once** (16; `CaseAccess.decideAll`), so an application's
  `decisionContext` hook that waits waits for several cases together; the task list stops deciding once its page is
  full. Measured in docs/docs/performance.md#security-policies.
- **The workflow pages ask API v3's operations** (the Workbench, the task and assign forms, the instance page, the
  task list), as the person signed in: the operations decide who sees and does what, and the pages hold no security
  rules of their own (`routes/workflow.ts`). The Workbench lists instances a page at a time (50, *Older instances*);
  its Case Id column is gone (a list carries no case data). The task and assign forms no longer show case data a
  security policy hides from the person. API v3: an administrator may open, complete and claim any waiting task, and
  force any other waiting item, as the pages always allowed. Test: `apps/testSampleApp/test/web/pages-through-api.test.mjs`.
- **Lists read less.** `/api/v3/instances` filters, sorts and cuts its page in the database, reading only the fields
  it shows; the task lists (`/api/v3/tasks`, `/api2/tasks`, My work) read the tasks without their instances' data. The
  answers are as before. The HR demo's To do panel no longer reads the tasks every 30 seconds and on each return to the
  window: on the page's load, its Refresh button, and a task completed in the workflow pages.
- **The host changes nothing of the engine's but by asking it** (docs/design/engine-isolation.md): Administration
  releases locks, sets, tests and removes a connector's key through engine calls; claiming a task (`/api/v3`,
  `/api2/tasks`) takes the engine's claim; the model editor, the APIs and the catalog save, rename and delete models
  through model access (`server.models`: the files, then the engine told); the console uses the engine calls for locks,
  connector keys and tests, and deleting instances. The host needs no `CONNECTORS_KEY`. The console still runs in the
  host's process; moving it onto the API is left for later.
- **The log and the pages keep secrets in:** the MongoDB address is logged with its password as `***`; an operation's
  error in the workflow pages is its message, escaped, with the menu (the stack goes to the server's log, no longer to
  the browser), and the page no longer answers twice after it. A mongoose connection error is logged, and no longer
  stops the server (mongoose is only the old test sets' move and the health check now).
- **My work and the start page use API v3's operations in the server's process**, as the person API v3 would take
  (`pageClient.ts`), instead of calling the server's own address with a token held in the session. They work with
  `HTTPS=true` (the call to `http://127.0.0.1` failed there), and a person's groups changed apply at once (the token
  kept them for an hour). No token is made for the pages any more.
- **Users and sessions are kept on the engine's document store** (MongoDB, SQLite or memory), not through mongoose and
  connect-mongo. On MongoDB they stay where they were: users in `users`, in the database `MONGO_DB_URL` names (as
  mongoose had them), sessions in `sessions` in connect-mongo's shape, so nobody is signed out by the upgrade. The
  `User` model keeps its calls (`find`, `findOne`, `findById`, `countDocuments`, `create`, `updateOne`, `deleteOne`,
  `save`, `comparePassword`, `.lean()`, `.sort()`, `.collation()`); code that used other mongoose features on it needs
  changing. mongoose is still connected on MongoDB, for the test sets moved to files from before 3.5 and `/healthz`.
- Signing out no longer answers twice (`ERR_HTTP_HEADERS_SENT` in the log).
- One user per email on every store (MongoDB had a unique index; `save()` now checks), with the same error (code 11000).
- `start({ setupOnly })` (an application's `npm run setup`) with `MONGO_DB_URL=memory` says there is nothing to prepare
  and stops, instead of starting a database in memory that is gone when it stops.
- **`POST /api/v3/rules/{name}`**: a decision table of the models folder evaluated with `{ data }`, as a business rule task
  does, by anyone the door lets in (a user's token, an AI link, the service key). `404 RULE_NOT_FOUND`, `400 BAD_DATA`,
  `422 RULE_FAILED`. On `/api` and `/api2` it stays an administrator's (`PUT /admin/api/rules/invoke`).
- **API v3's reference** (`docs/docs/api-v3.md`): every operation, its parameters, body, answers and shapes, made from the
  API's OpenAPI document by `npm run api-docs`. The tutorial and the guide for integrating an application use API v3: a
  token for each of the application's users.
- `@start ... is refused` in a model's tests: holds when the start fails (a listener or script throws, the engine
  refuses), as `@invoke ... is refused` does for an item.

- **`/api` acts as its service account** (`API_SERVICE_USER_NAME`, `API_SERVICE_USER_GROUPS`, which `init` sets), as `/api2`
  does: a user a call names (`userName`, `options.userName`; bpmn-client's `userId`) is ignored, and the answer has a
  `Warning` header saying so. Before, `/api` acted as whatever user it was sent, with no security rules, so anyone with
  `API_KEY` could act as anyone. **To upgrade:** start processes for a user with the task API
  (`POST /api2/tasks/start/:name`, `API_ACTING_USER_KEY`, `x-acting-user`); or set `API_IMPERSONATION=true` to keep the
  old behavior while you move (it goes at 4.0). A server without a service account answers 500 on `/api`, naming the
  settings to set.
- **`/api` (v1) and `/api2` (v2) are deprecated**, frozen until they go (v1 at 4.0): fixes only, through the operations they share with the API (`/api/v3`). Their answers carry `Deprecation: true` and `Link: <…/api/v3/openapi.json>; rel="successor-version"`; the server logs each of their routes once, when first called, to see who still uses them. `/api/openapi.json` is new (made from its routes), and both documents mark every operation deprecated.
- The API's key checks and users are decided in one place (`routes/api/door.ts`), and `/api`, `/api2` and the
  administration APIs share their operations (`routes/api/operations.ts`): no change to their URLs or answers.
- In the repository, the applications are under `apps/`: `apps/testSampleApp` (bpmn-web's tests, `npm test` here runs
  them) and `apps/sampleApp`. The published package is unchanged.
- **A server's API settings and state are its own** (docs/design/multi-app-tenants.md §8, for 3.8's workspaces): the
  keys, the service account and impersonation are read through the request's server (`start({ hostSettings })`,
  `envHostSettings` by default: `.env`'s values when asked, as before, so a change still holds from the next call);
  the first-run setup token is kept per server; the workflow pages reach their own server through the request, not a
  module-level one. `configuredApiUser` and `tokenUser` take the settings, `.env`'s by default.
- **The pages apply the security rules one way.** My work and the start page (API v3's operations) follow
  `ENFORCE_SECURITY` as every other page does; before, they kept the rules on while the task forms and the instance
  page turned them off with `ENFORCE_SECURITY=false`. API v3 keeps them on for its clients, as before.
- **The Test tab says more of what it knows** (from a review of the tab):
  - **Saved, Saving…, Not saved [Retry]** by the scenario's name; a failed save stays said until one succeeds (it was
    a status line the next message overwrote).
  - **The result line:** how many checks, and the failed ones listed with what was found; a run with no checks is
    *○ Ran: nothing checked*, not *✓ Passed* (○ in the list too); when and how it ran, in sight; *the scenario
    changed since* and *the model changed since*.
  - **Record leads** on a scenario with no steps; **Run** is off while a recording is on (it dropped the recording).
  - **Debug** says a kept run's debugging is that run only.
  - **Keyboard and screen readers:** the scenario list by Tab and Enter; a check's shield says passed, failed or not
    checked, and an empty shield is not checked (it was the passed one in blue); the list resizer shows its focus.
- **Assigning a task asks the case's security policy** (its `assign` action): the pages' Assign form,
  `/api/engine/assign` and `/api2/engine/assign` answer 403 `POLICY_DENIED` with the rule when a rule denies it;
  taking a task oneself asks `claim`; without a rule, today's rule holds. The HR demo's `LeaveCases`: HR may reassign;
  whoever asked may not give their own leave's approval away.
- **The Report says bpmn-server's own settings and policies:** `label`, `endLabel`, `assignmentPolicy` and
  `securityPolicy` lines; a user task's assignment policy table and a process's security policy table (the one it
  names, else the application's default, else the built-in one, said), as a business rule task's decision table is
  shown. `/model/decisions` also returns the policies (`policies: { assignment, security, securityOn }`).
- **The Test tab's Open instance** opens in one tab, used again by the next one, not a new tab each time.
- **The instance page opens with every item**, not filtered to the user tasks: the Rationale's steps showed one row
  of several. A filter you choose still narrows it.
- **The instance page:** the Rationale comes first, above the items, open, each step one line (it opens to its rows);
  a click on a section's heading (Rationale, Model report, Instance logs) opens or closes it, as its button does.
  **Simulate** replaces Show animation: the editor's Test tab's, the same frames, controls and colours
  (`modeler/src/simulation/simulation.js`, used by both; the page's is `public/modeler/instance.js`).
- **The decision editor shows an input column's calculation under its name** when they differ (a table's own
  variable, `employeeManager`: `appServices.managerOf(actors.initiator)`); dmn-js alone shows the name only.
- **HR demo: a leave goes to the employee's own manager** (`LeaveApproval`: `appServices.managerOf(actors.initiator)`,
  from HR's records; the Manager group for someone with no manager), and its notification to whoever it is assigned to.
- **Policies chosen from lists:** a process's (or its pool's) Security and Notification policy, and a user task's
  own, are lists of the models folder's policies with Open and New, as the assignment policy is; security and
  notification policies open in the decision editor (`/model/security-policy/<name>`,
  `/model/notification-policy/<name>`, with their tests), a new one from a table of their kind's inputs and outputs.
  `GET /model/policies?kind=security|notification`.
- **Design's Policies: every policy opens in the decision editor.** A security policy's name links to it (it was
  plain text), and notification policies are listed too, each with its tests and the models that name it.
- **A new build reaches the browser.** `public/` is cached for a year; the instance page loaded `/modeler/report.js`,
  `/modeler/instance.js` (and every page its scripts and stylesheets) by a URL without its build, so a browser kept
  running an old one (the Report's form fields as lines, not their table). Every page's own scripts and stylesheets
  now go through `asset()`, their URL carrying the file's build time.
- **The Test tab: who acts.** A recorded scenario's start and steps have a User and a Role: who acts there and in the
  steps after, written as Gherkin's `user:<name> @login [with role of "<role>"]`; with a role, only a task offered to
  them is theirs (`completeTest`, `POST /model/test/invoke` take `user`, `role`). A step that fails says why in its
  box, and can be kept as a refused step (`@invoke ... is refused`), which Run checks still is.
- **The Test tab: checks of an assignment and a notification.** A waiting task shows whom it is assigned or offered
  to, and a *notified* row of What happened offers its check: `:instance last element:<e> candidateGroups is [...]`,
  `:instance notified [...] [with template "t"] [at element:<e>]` (Gherkin's runner reads both). Add as a check is a
  small icon (`+✓`), as Copy check is (`⧉`); a step's data is collapsed, its JSON when opened; New is one button (Start at chooses a task by
  itself).
- **The Problems tab, and the Report, say *Model is validated: no problems found*** (it was *No problems found*).
- **An actor on a start event too** (Who can start, Actor): the user who starts the process there. An actor is the
  name for the user who completes a user task or starts the process; nowhere else.
- **The instance page:** its actors under Instance data; the Access section (was Assignment and access) only says who
  may do what, for designers and administrators while security policies are on, and no longer repeats each task's
  assignment (the Rationale says it). A form in a diagram's popup: its headings left, a field's id and type unbroken.
- **Element templates are a preview, off by default** (`ELEMENT_TEMPLATES=on` shows them): the model editor leaves
  out the Template chooser, `GET /model/templates` offers none, and the Design page doesn't list them. To be finished
  (docs/design/roadmap.md): what they set shown in the editor, the `owf:` attributes, their documentation.
- **The instance page, plainer:** Assignment and access says each task in a line (*Offered to Manager by policy
  LeaveApproval, rule 2*; *Assigned to user1 by the task itself*), then claims, reassignments and who completed it;
  those with no access are not listed (API v3's `/access` still lists everyone). A diagram element's popup leaves out
  its outgoing flows (the Model report keeps them). Simulate's details start with the item: `#12 Approve · done`. A
  form's fields in the Model report: its labels as text, not code.
- **A user task's own security policy in the editor** (User assignment, Security policy), beside the process's
  (Policies: select the process, or its pool when it is drawn in one). A policy's and a label's preview say which data they are with: *with the data of "A long leave" (its
  start data)*.
- **Notification policies:** API v3's `GET /instances/{id}/notifications` (whoever sees the instance fully): what its
  policies notified, kept, delivered or not. `NOTIFICATIONS=record` in the settings. The model editor: a process's
  **Policies** group (its security policy and its notification policy) and a user task's notification policy in User
  assignment; the Model report says them.
- **Actor** on a user task in the model editor's User assignment group (`owf:actor`): who completes it is that actor
  of the instance, `actors.approver` in every expression. The Model report says it. The HR demo's Leave Application
  names its approver, and its security policy `LeaveCases` reads the actors.
- **The model editor writes OmniWorkflow's attributes as `owf:`** (an `owf` moddle descriptor): labels, the
  assignment policy, exceptions as errors, the security policy. A model saved with them as `camunda:` opens with them
  moved to `owf:`, says so, and is saved so. The HR demo's models use `owf:`.
- **Assignment and access, under the Rationale on the instance page:** each user task, after the fact: who it was
  offered to, its assignee, what decided it (a policy's rule, or who reassigned it), its assignment as the log tells it,
  who completed it. While security policies are on, for designers and administrators: who may see the case and its
  data, restart it, and claim, complete and assign each waiting task, the case's policy asked for each person (the
  user directory) and role. API v3: `GET /instances/{id}/access` (an administrator's own token, or the service key).
  An application's user manager may have `listUsers()`, to name its people; the HR demo's does.
- **An assignment policy's editor preview** reads what the task will: the one decision context.
- **A diagram element's popup on the instance page says what the Model report says of it** (its section: settings,
  form, policies, flows), then what this run did with it (`#3 ended`, `#15 waits`); any part of a shape opens it.
- **The Report shows an element's form as a table:** a field a row (Field, Type, Label, Default, Options, Other), not a
  `formField` line for each field and each of its values; an empty `camunda:properties`'s generated id is left out.
- **Design shows the policies:** each assignment policy (to its editor, its tests) and security policy (the default
  said), with the models that name it; the overview counts them.
- **Simulate's Show details**, in the Test tab and on the instance page: each change with what the Rationale says of
  it (who completed it and with what data, a flow's condition and the values it read, a gateway's choice); remembered
  in the browser.
- **A route can stay out of the request log** (`res.locals.quiet = true`); the HR demo's reload check, asked every
  1.5s by each page, is.

### Fixed
- **A case seen as a summary opens as a summary**, not "This task or case is not there, or not yours to open": its
  name, status, and the tasks you completed in it, none of its data (a security policy's `see: summary`). For example
  a manager who approved a leave, which is no longer offered to them, from Recently completed. Test:
  `test/web/case-summary.test.mjs`.
- **An application's own engine calls** (#294): `start({ engineCalls })` adds them to bpmn-web's own (the Test tab's),
  where bpmn-web used to replace whatever calls an application gave. A host route asks for one by name
  (`web.bpmnServer.engine.call('app.x', ...)`), and it runs in the engine, under its lock, so a route can again change
  an instance (`ENGINE_ONLY` otherwise). Test: `test/web/engine-calls.test.mjs`.
- **The instance page showed a run's colours on its diagram:** the editor saved the model's picture with the Test tab's
  marks of the run it showed (a task still waiting, orange). The editor now saves the picture without them, and the
  instance page leaves them out of a picture saved before.
- **The instance page's items** had no header over the name, so every column from Started on sat under the wrong
  one.
- **The Test tab:**
  - **Debugging a kept run no longer rewrites the scenario.** Restarting a step and running it again saved the run's
    steps as the scenario's, without their data, so the next Run could take another path.
  - **A check after a step the scenario doesn't have no longer stops every save** ("Scenarios not saved: the check
    after … names no step"). It is saved as a check at the end; one naming its step by the element's name is saved by
    its id. Converting an older `.tests.json` still leaves such a file as it is.
  - `GET` and `PUT /model/scenarios/:process` refuse a model name that isn't one (400), as the `/feature` routes do.
  - Unused code removed (`checkExpectations`, a simulation branch of the diagram marks, a request wrapper).
- **Signing in goes back to the page that asked for it**, and only to it: the page is kept where a page that needs a
  person sends them to `/login` (`rememberPage`), not on every page asked for while signed out. An application's own
  sign-in or welcome page (apps/hrdemo's `/hr/login`), or a page such as `/forgot`, was kept too, and signing in then
  went back there: to the sign-in form, signed in, as if it hung.
- **A sequence flow with no condition shows its Condition group as empty again** in the editor's panel: the Language
  (JavaScript, the default) counted as a value; it counts only when it is not the default (FEEL).
- **The Test tab's Run is offered for a scenario with no steps** (a start, then what is expected checked: a process that
  runs to its end by itself, or stops at its first wait); it was greyed out until steps were recorded.

### Fixed
- **A sequence flow with no condition shows its Condition group as empty again** in the editor's panel: the Language
  (JavaScript, the default) counted as a value; it counts only when it is not the default (FEEL).
- **The editor's History tab: a version's row wider than its list scrolls in it** (`.history-list`), no longer under
  the comparison beside it, where its buttons (Delete, Restore, View) could not be clicked. Seen with Linux's wider fonts.

### Removed
- **`/user`, a second copy of the workflow pages** (`routes/endUser.ts`, the `user/` views): nothing linked to it. Its
  addresses go to the same page of the one set (`/user/tasks` to `/tasks`, a form posted to `/user/invokeItem` sent on
  to `/invokeItem` with 307), so an old link still works.

## Release 3.6.0 (2026-11-10)
### Removed
- **Guest access**: `GUEST_ACCESS`, `GUEST_SAVE`, `GUESTS_PATH`, `GUEST_MAX_MODELS` and `GUEST_RATE_LIMIT` are gone, and only signed-in
  users use a server. **An account made on a server with guests no longer has models of its own.** Before upgrading such a server,
  delete its guest users (group `GUEST`): a kept session would otherwise sign one in as a designer of the shared models.

### Added
- **`/llms.txt`**: where an AI agent given only the site's address starts: the site's facts (its API and OpenAPI
  document, whether design is on, the services, connectors and user groups a model can use), its own guide
  (`AI_GUIDE`, default `settings/ai-guide.md`), then BPMN Server's guide for agents, shipped in the package.
- **The test environment's services**: `/llms.txt` says which environment a site is (`APP_ENV`); the sample
  application has `connectors/testServices.ts`, `TestServices`, the same service names with nothing sent or recorded,
  used when `APP_ENV=test` (`npm test` runs as the test environment). Its `notify` service is now `notifyUsers`, whom
  to tell given as `users` and `groups`.
- **`API_TRACE`**: every API call and its answer, one JSON line each, secrets masked: what a client, an AI agent, did.
- **`has ... items ... for me`** in a `.feature`: only the items the user of `@login` may take, to check who may do what
  (an employee can not approve); `@invoke ... is refused` holds when the user can not do it.
- **Models and their tests over the API**, for a client that builds workflows (an AI agent, a script), with the API
  key: `GET`/`PUT /api2/models/:name` (created or changed from XML, checked first, refused with its errors), `POST
  .../verify`, `GET`/`PUT .../feature`, `POST .../test` (each scenario's result, the failing step and why),
  `GET /api2/instances/:id/rationale`; `GET /api2/openapi.json`, without a key, describes them. See
  `docs/docs/ai/building-workflows.md`.
- **Gherkin tests**: a model's tests as a `.feature` file, run whole in the engine (`POST /model/test/feature`), with `@login`, `@start`,
  `@find`, `@invoke`, `@check`, `@wait`, `@stub` and `@script`. A stub replaces a service or a timer for its own scenario's instances.
  The Test tab and the decision editor read and write them, and `*.tests.json` files are converted when the server starts. The Mocha scenarios are now `<model>.engine.feature`. See `docs/docs/testing.md`.
- **The engine in its own process**: `npm run engine`, then `ENGINE_AT` and `ENGINE_KEY` on the host, with the delegate, services, timers and tests in the engine. See `docs/docs/architecture.md`.
- **Every flow has its Condition field**, open, in the editor; a default flow's says a condition there is not used.
- **`DISABLE_DESIGN` also removes the test calls from the engine**, so `ENGINE_KEY` can't run a test's scripts on a production engine. Set it on the engine too.
- A service a test stubbed stays uncalled if its instance outlives the test or the engine, and in what it calls: the instance keeps `flags.stubbed`.
- **Settings**, a page in the docs: what goes in `.env`, what in `settings/config.ts`, and every setting.
- A Gherkin script that never finishes fails its step after a second, with or without the sandbox. With design on in production and no sandbox, the server warns at start.
- **The first start asks for the administrator**, with a setup token the server prints: there is no admin/admin any more. `/setup` makes the administrator, and the tutorials' sample users if asked. `ADMIN_PASSWORD` still makes admin at setup, as Docker and the install script do.
- **bpmn-mcp with every application**: `npx bpmn-server init` installs it and writes `.mcp.json`. See `packages/bpmn-mcp/CHANGELOG.md`.
- **An HR application in the sample application**, embedded and called through a connector, to show application integration.
- **Edit as text**, in the Test tab: a model's whole `.feature` file, comments and all. What does not read as Gherkin is not saved, and it says which line; a file changed since it was opened is not overwritten. A run no longer rewrites the file.
- **A scenario's last run is its test instance**, tagged `{ process, scenario, run }` in the database: there is no `.runs/` folder any more, and an old one can be deleted; earlier runs show as not run. A decision's test has no instance: its runs stay with the page that ran them.
- The Test tab's coverage is under the scenarios. "No problems found" and Rules show with the Problems tab only.
- The web app launches its server (`BPMNServer.launch`), so it handles data, not running executions. **`ENGINE_AT=none`** runs it with no engine: everything but running and testing a model works, and those say an engine is needed. **`npm run services`** scans the application's source, running none of it, and keeps its services' names in `services.json`, for the editor and the model checks.
- **The Design dashboard's models** show each model's description, its saved versions and its **coverage** by its scenarios; the coverage is saved with the runs, on their test instances, and says when the model has changed since. **Run** on the dashboard now keeps each scenario's run, as the Test tab does.
- **What happened**, under each step of the Test tab's timeline: that step's part of the Rationale, as the engine
  logged it, with Add as a check on an item it changed and on the instance's status; a step no step of the scenario
  asked for (a timer the server fired) has a row of its own. A scenario written in Gherkin lists its run's steps under
  its text, with Copy check. The Test tab no longer has a separate Rationale. The instance page's Rationale is split
  by the same steps, each opening to its rows. See `docs/docs/modeler.md`.
- **Coverage** in the Test tab shows one percentage beside its heading: nodes and flows together, as the Design
  dashboard counts them.
- **Restore as copy**, in the History tab: a saved version becomes a new model, opened in its own tab; the model and its unsaved changes stay.
- The Properties panel shows a **conditional event's condition**, saying that bpmn-server does not run the event, and a condition can be added to a flow out of an **event-based gateway**, as the engine evaluates it.
- **The task API**, `/api2/tasks`: an application lists, claims and completes tasks for its users, whom it authenticates itself. Off
  unless `API_ACTING_USER_KEY` is set; that key opens no other route. Existing routes are unchanged.
- **Coverage**, in the Test tab: how many of the model's nodes and flows the scenarios' last runs have reached; on the diagram, and what is left.
- **Test all paths**, in the Test tab: tries the model's paths on real runs, with each form's choices and the values in its conditions, and saves a scenario for each that reaches something new, marked as generated until reviewed. **Fill**, on an element not reached: records a new scenario with that element as its goal.
- The Test tab can complete a **receive task**: a run stopped there, as *Also waiting, not a step here*, and could not go on.
- The Test tab's scenario list can be resized: drag the handle beside it, or use the arrow keys. The width is remembered.
- The editor's **Condition** follows its **Language**, which now offers FEEL: a FEEL condition is no longer marked as not compiling.
- `GET /api/definitions/load/<model>`: a model's BPMN XML with the runtime key, and with administration off. **Anyone
  with `API_KEY` can now read your models' logic, including their scripts;** changing models stays under `/admin/api`.
- **The start page** (`/dashboard/start/<model>`): Run on a model with several start events a user can start, or
  a start form, asks first: each start event with its form, as My work shows them. It started at once, with no
  data, at whichever start event was drawn first.
- **The instance page's Rationale:** the run as the log tells it, in order: each item's start, waits and end
  (completed by whom, a branch arriving at a join), each flow taken, and each decision with its why (a condition
  with the values it read, what a gateway chose, what a join waits for), with the time from the start. Closed at
  first.
- **Filters on the instance page:** a type of element and an element of that type, for the items, the Rationale
  and the logs (the lines that name it). At first: the user tasks.

- **A task by itself in the Test tab:** Test this task (the task selected on the diagram), or Start at → A task
  by itself: the scenario runs that task alone with the data given as its input;
  its run, Debug and checks as any other.
- **Connectors list:** each connector's key with a link to set or change it (its page's key form), and Delete,
  whose confirmation names the models that use it.
- **History tab: View, Restore, Delete.** View shows one version without comparing: its diagram in the main area,
  over the editor, and its report in the tab. Restore loads a saved version into the editor, unsaved; Save keeps
  it as the newest version, and no version is removed. Delete removes one version (`DELETE
  /model/history/<model>/<version>`); the others keep their numbers.
- **History tab:** a comparison's marked diagram opens in the main area, over the editor, instead of in the tab.

### Changed
- **The Test tab is one screen**: the Design and Runs sections are gone. A scenario has **Run** and **Record** (it was
  Start, then Start the process, Execute); its result in one line; its steps with their results; one list of checks.
  A recording closes by itself at the end. Simulate, Debug and Delete are
  by the result, Simulate and Debug each with a panel of its own; Inspect this run has the data, items, decisions and
  log. New has *The whole process* and *The task selected* (was Test this task); Clear all is **Delete all runs**, Duplicate
  and Delete are under **⋯**.
- **Add as a check**, in the Test tab, on each item and each value of the run shown: a check that it is as it is there, under its step,
  where the run waits (after the last step done, or at the start), else at the end. A check can be **at the start**
  (`"at": "start"`): once the process has started, before any step.
- **Which check failed**, in the Test tab: after a run, each check's shield under its step is green or red, and a failed check
  says what was found. A scenario result's checks also carry `check`, and a node check's `actual` is always how many times it ran.
- The Test tab's **Rationale**: the same table as the instance page, from the same code (was a plain list of the engine's decisions).
  The steps are closer together.
- A scenario in the Test tab keeps **only its last run**, and each new run deletes the instance of the one before (was the latest
  20, whose older instances were never deleted). The scenarios are a plain list, without runs under them.
- The Test tab's instances (`test-...`) are no longer in the lists of instances and tasks, or in My work; they open by their id.
- **Full window** in the editor's panel: the Problems, Report, Test and History tabs over the whole page; Esc comes back.
- **A setting for each thing `DEMO_MODE` did**: `SCRIPT_SANDBOX`, `SCRIPT_SANDBOX_SERVICES`, `TIMERS` and `SERVICE_TASKS`.
  `DEMO_MODE=true` only gives those not set their demo values, as before. `SCRIPT_SANDBOX=true` alone: scripts in a sandbox,
  their calls to `appServices` and `appUtils` run, and timers and service tasks as always.
  The Test tab's Evaluate runs in the sandbox whenever scripts do.
- **Download** in the editor: the model being edited, as a `.bpmn` file.
- **`SIGNUP_VERIFY_EMAIL`, `SIGNUP_GROUPS`, `SITE_URL`**: signing up can send a verification email and give groups once verified. Sign-up no longer answers twice when
  a user name is taken, and links in emails no longer always say `http://`.
- **The Docker image** is built from the npm release, as users install it (`npx bpmn-server init`), not from a git
  clone: one version per image, no `.env` inside, production mode. `up.cmd` and `up.sh` also make a random `ADMIN_PASSWORD`
  and print it; `PORT` in `.env` picks the host's port. The database volume is now `database`: see `docker/README.md`
  to bring data over. `docker/image/test.mjs` tests the image.
- The model and decision editors have the pages' menu: Workbench, Dashboard (My work, Design, Administration),
  the user's menu and About.
- The instance page numbers items by their seq, from 1: the items table, the Rationale and the diagram's numbers
  agree (the diagram counted its items, which differed once seqs had gaps); the replay finds each element's
  number by its seq. Decision entries in the logs keep their lines.

### Fixed
- **After starting a process or completing a task, a user goes back to My work**, where their next task is; only
  administrators and designers go to the instance's page. Users who are neither were sent to the Workbench (after a
  task) or to the instance's page (after a start from My work).
- **The Rationale named an event by another element's item** when a seq was another element's (a test instance's
  items): it now takes the item of the element logged.
- **Signing in lands a user on My work**, and administrators and designers on the Workbench. A user's Workbench no
  longer asks for the diagram preview, a designer's route, which answered 403 on every visit.
- **Signing in goes on to the page it interrupted**: the session made at sign-in had dropped where it was going, so
  everyone landed on the Workbench.
- **The sign-in no longer writes the password to the log.**
- **A task form's own fields were saved as the task's data**: `_csrf` and `returnTo` are left out now.
- **A user name has one rule wherever a user is added** (Administration's Add user, signing up, the first start,
  `UserService.addUser`): 2 to 64 letters, digits or `. _ @ -`, taken without the spaces around it; a name that
  differs from another only in case is refused (`User1` beside `user1`). Add user also checks the email and the
  password (4 characters or more) on the server, and keeps no empty group. Users made before keep their names.
- **`bpmn-web-services`**, a command: the services scan (`services.json`) for an application, which had no way to run it.
- **Export left a model's tests out**: the export page lists each model's `.feature` files, and Download all (.zip) includes them.
- **The Test tab's scenarios were not saved while a check was being added** ("Scenarios not saved: 500"): a check with no element,
  path or status yet could not be written to the `.feature`, and the whole save failed. A check is written once it is filled in.
- **Security:** a model's name in a URL could climb out of the models folder (`/model/edit/..%2Fx`, `/execute/..%2Fx`, `POST /api/engine/start/..%2Fx`), so a user could read or start a `.bpmn` file outside it. Every such route now answers 400.
- The menu with sign-in off (`REQUIRE_AUTHENTICATION=false`): every page has the same places, and none offers Sign in,
  Create account or a Sign out. It depended on the page: the dashboards, the docs and the model list showed Sign in
  and no places, the home and instance pages a "system" user. The menu goes by who is signed in (`account`,
  `signInOff`), not by the `user` a page passes.
- The editors' logo comes from the application; it was loaded from another site, and broken without it.
- `/model/list` has a title of its own, not "bpmn-server Workbench Demo WF2".
- History tab, View: the version's report shows in the tab. The tab's rule hiding the Report tab's panel
  (`.dock-report`) hid it too.
- The same menu bar on every page. The Workbench's sections (Models, Pending tasks, Instances) and the docs' pages
  (API, Examples, ReadMe) were added to the bar, and the model list showed the Workbench's sections, which it does not
  have: they are now links in the Workbench's and the docs' own pages. `/model/editNoProp` had no menu.
- Pages for "not found", "not allowed" and a failure have the menu; they were bare text. Scripts still get the plain
  text: only a browser opening a page gets the page.
- `/account` with sign-in off said Error 500; it now says there is no account, and so do the pages under it. `/user`
  and `/user/home` with sign-in off no longer fail.
- `/account/verify` said Error 500 when the email could not be sent; it now says so on the account page. Without
  `SMTP_USER` and `SMTP_PASSWORD` the mail server is not tried.
- The model list's Execute links went to `/wf/...`, which does not exist; its Select link had nothing to go to and is gone.

## Release 3.5.2 (2026-11-04)
### Added
- **One menu on every page** (`views/includes/menu.pug`): Workbench first, then Dashboard: My work for end users;
  for designers and administrators a drop-down with My work, Design and Administration. The user (My account,
  Sign out) on the right. The model and decision editors carry the same places in their header. It replaces
  the three menus the pages had (the dashboards', the Workbench's and the other pages').
- **The console from the command line:** `npm run cli -- cod asana` runs one command, its words answering its
  questions, and quits (a yes/no question it does not answer is yes).
- **Connectors** (needs bpmn-server with connectors): Administration → Connectors (`/dashboard/admin/connectors`)
  adds REST APIs from a catalog (`catalog/connectors/api-catalog.json`, or `CONNECTOR_CATALOG_URL`) or from an
  OpenAPI document, and sets each one's name, base URL, groups, timeout, retries, key (write-only), operations;
  tests, refreshes and deletes it (listing the models that use it). The Admin dashboard has a Connectors card;
  the console has `co`, `coa`, `cok`, `coe`, `cot`, `cor`, `cod`, `coc`; setup makes the index.
- **The connector wizard** in the model editor: a service or send task's *Calls → Connector* opens a window over
  the editor: the operation found by a search, its inputs (required ones from the data of the same name, enums
  offered), and the parts of the answer to keep, each with a check box and a data name. Done writes it as one
  undoable step; Cancel changes nothing. The Service group shows a summary with what is wrong, and
  **Edit connector…**. `GET /model/connectors` lists the connectors a designer may use.
- **Decision tests:** the decision editor's Test tab, as the model editor's: inputs, checks on outputs or on the
  rules matched, runs kept, **Use as checks**. `/model/decision/:name/tests`.
- **Design dashboard:** each model's and decision's tests with the last run's result (and why it failed); Run for
  one, **Run all tests**.
- **The instance page's model report** is the model editor's Report (of the instance's own model), in place of
  the older model documentation table.
- **History:** the compared versions' diagram, marked + added, M changed or moved, − removed.
- **Failed tasks:** the instance page says **failed at** the task and why, and **Retry** (administrators) runs
  its work again. The editor's **Exceptions raise a BPMN error** on service, send and script tasks.
- **History tab** in the model editor: every save of the model with when and by whom, and the editor's model;
  two compared by their report text (the lines changed, under their element and process) and their layout (the
  elements moved or resized, and how); **Purge history**. `MODEL_HISTORY=false` keeps no versions and removes the tab. `GET /model/history/:name`, `GET /model/history/:name/:version`, `DELETE /model/history/:name`.

- **The Report holds the whole model:** Globals (messages, signals, errors, escalations, with what uses each),
  Pools and lanes (pools, lanes with their elements, message flows), annotations and associations, connectors,
  and any setting it has no words of its own for as `key: value`. `report.text(definitions)` gives it as an
  indented text outline, which History compares. A test checks that every value of every sample model is in it.
- `npm run upgrade:running -- [--dry-run] [--json] [model ...]`: moves running instances onto their model's
  saved source (bpmn-server's `engine.upgradeRunning`); no names = every model with running instances. Exit
  code 1 when a model is refused or an instance is stranded, busy or failed. The existing
  `upgradeInstances.ts` (afterNode style) is unchanged.
- `npm run verify:models [--json] [model ...]`: checks the models saved in the database (not files) with
  `verifyModel`; exit code 1 when any has errors.
- `POST /admin/api/definitions/verify` `{ name }` or `{ source }`: the same check over the API, nothing saved.
- `VERIFY_MODELS_ON_IMPORT=warn|enforce|off` (default `warn`) for the model import and save APIs
  (`/admin/api/definitions/import`, `/admin/api/model/save`, `/admin/api2/model/import`): `warn` saves and logs
  the issues, `enforce` saves nothing and answers `{ errors, issues }`: on the import APIs with 200, like
  their other failures (bpmn-client rejects with that body and no HTTP status), on `model/save` with 422. The model editor's own saves are not
  checked: a model being drawn is allowed to be incomplete.
- Engine settings from the environment: `LOCK_RETRY_DELAY_MS`, `LOCK_MAX_TRIES`, `LOCK_STALE_AFTER_MS`,
  `ENGINE_SHUTDOWN_TIMEOUT_MS` and `MONGO_DB_NAME` (the database, when `MONGO_DB_URL` names none). Settings
  passed to `start({ config })` still win.
- `start({ routes })` (`WorkflowApplication.routes`): the application's own routes, mounted before bpmn-web's.
  Routes added after `start()` could not be reached: the APIs answer unknown paths with a JSON 404 and the UI
  router at `/` sends any request without a session to `/login`. `apiKeyAuth` is exported for them.
- `DISABLE_DESIGN=true`: model design off in the web pages for everyone, administrators included (no model
  editor, design dashboard, catalog or model test runs), for a server whose models arrive only through the admin
  REST APIs from a review or release process elsewhere. The admin APIs stay on.
- `DISABLE_SIGNUP=true`: no self-registration; `/signup` answers 404 and the pages drop their sign-up links.
  Administrators add accounts from the admin dashboard or `npm run cli`.
- `npm run setup` makes the first user, admin, with the password `ADMIN_PASSWORD` when it is set (else
  `admin`). The repository's `deploy/install.sh` installs a server in one line with a generated one.

### Fixed
- `start()` added the user admin (password admin, group ADMIN) on every start to any database without a user
  named `admin`, including one whose users have other names. It is now added only to a database with no users.

### Changed
- **The Test tabs' tests are files** beside what they test: `<model>.tests.json` (the scenario file format) and
  `<decision>.dmn.tests.json`; their runs in `.runs/<model>.runs.json`. They were in MongoDB (`wf_test_scenarios`): setup moves
  each set there to its file once (the collection is left as it was). The backup has them with the models
  folder's files. `npm run lint:models` skips dot folders (`.history`, `.runs`).
- The dashboards make no MongoDB calls: they work on MongoDB, SQLite and the in-memory store. The backup is
  format 2, plain JSON from each store, with the connectors (their keys encrypted).
- The editors' scripts and styles are loaded with their build's time in the URL, so a new build is used at the
  next reload.

### Fixed
- The Problems tab no longer reports a connector as a Camunda setting with no effect.

## Release 3.5.1 (2026-11-02)
### Added
- `GET /api/definitions/list`: the models' names with the runtime key (`API_KEY`), as `/api2/model/list`
  already was. A client lists models with administration off (`DISABLE_ADMIN=true`); changing models stays
  under `/admin/api`.
- `GUEST_ACCESS`: a banner tells a guest that their models are kept for this browser, with a link to download
  them.

### Changed
- `GUEST_ACCESS`: setup makes no admin user (a public demo has no account with a known password).

## Release 3.5.0 — New model editor, applications on start() (2026-11-02)
bpmn-server, bpmn-web and bpmn-client are now one repository (bpmnServer/bpmn-server) and are released
together, with the same version.

### Upgrading from 3.1
- What changes for the models (bpmn-server 3.5): see bpmn-server's change log, Upgrading from 3.2, and
  [What's new in 3.x](https://bpmnserver.github.io/docs/whats-new-3).
- If you ran bpmn-web itself as the demo application: below.

### Changed: bpmn-web is the web host, an application starts it
**Breaking** for anyone who ran bpmn-web itself as the demo application:
- bpmn-web no longer bundles a sample application (`src/sample-app`, its models, element templates and the
  `INSTALL_*` copies are gone). The sample application is what `npx bpmn-server init` creates; with more models
  and the tests, it is bpmnServer4's `testSampleApp`.
- `npm start` in bpmn-web runs it on its defaults (models in `./processes`, `WebAppDelegate`, no element
  templates); `npm run setup` is `start({ setupOnly: true })`; the console and the archive, describe and upgrade
  scripts use the default configuration. `ELEMENT_TEMPLATES_PATH` is not read: an application passes
  `elementTemplatesPath` to `start()`.
- bpmn-web's tests moved to `testSampleApp/test`, where they run against the sample application.

### Applications
- `start({ config, appDelegate, api, ui, elementTemplatesPath, setupOnly, console })` starts bpmn-web for an
  application: the configuration from bpmn-web's defaults and the application's settings, the database prepared
  (indexes, the first user), the web server listening; `webConfiguration()` and `setup()` for hosts that compose
  their own. A missing models folder is created.
- `WebAppDelegate`: the generic part of an application's delegate (startup housekeeping, notification emails);
  applications extend it.
- `MONGO_DB_URL=memory`: a MongoDB in the process (the application's mongodb-memory-server), to try bpmn-web
  without a database server; what it holds is gone when the process stops.
- The console (start processes, list and complete tasks, locks, hung items, users and passwords) is
  `src/console.ts`, published with the package: `start({ console: true })` runs it on the application's
  server (an application's `npm run cli`).
- `UserService` is exported (an application's scripts add users with it).

### Dashboards
- `/dashboard` (every user): tasks assigned to me, tasks available to me, the tasks I completed most recently,
  and every process I can start, at each start event, with its form. `/dashboard/design` (designers): each
  model with what the checks find, its test scenarios, recently changed models, the decisions and the element
  templates. `/dashboard/admin` (administrators): instances by status, the server, locks and hung items (as the
  console's `ck` and `re`), users, and a backup to download.
- The model catalog (`/dashboard/catalog`, designers): browse a catalog (`CATALOG_URL`, a web address or a
  folder) of models with their diagrams, contents, services and problems, and import one (a file that does not
  match its checksum is refused). It is not offered for now (the Catalog menu entry and the Design dashboard's
  "Browse the catalog" button are hidden) until it is fixed; `/dashboard/catalog` still answers.

### Model editor
- A model drop-down opens another model (asking first when there are unsaved changes); an element drop-down
  lists every element by name and follows the selection. The properties panel opens the groups that have
  values; a field's help shows when it is hovered or in use; above the panel, the selected element's behaviour
  (when it starts, when it completes).
- The Report is the model as an outline, as its XML reads: each element in flow order as `type: id, name` with
  its settings, the data objects it loads and its problems, its boundary events and outgoing flows under it.
- Test tab: New, Run all, Clear all; a scenario's Design (start form, steps, checks) and Runs (each kept run
  with Simulate, Debug, its instance, its steps, result and checks). Checks at the end or after a step: a node
  (how many times, in what status), a data value, the instance's status. Simulate goes one change at a time
  (Step, Back, Play); Debug shows the variables as a table that can be changed, and restarts at a step done
  (the engine's restart with rewind). The engine's reasons for each decision are shown with a run.
- Modeling rules: each rule says what it checks under its name in the Rules dialog, and for one off by default,
  why.

### Security
- nodemailer ^10.3.1 (9.1.1 had two high and ten moderate advisories).

### Fixed
- In the npm workspace: browser libraries and bpmn-server's README are looked up as Node does (node_modules
  here, else in a parent folder); `/rules/invoke` answers the decision's file name on Windows too.
- The package root is cleaned up: tests in `test/`; the broken Dockerfiles and docker-compose (the repository's
  `docker/` replaces them), IIS and Debian packaging, `src/examples` and old copies removed.

### Package exports
- `repository`: bpmnServer/bpmn-server, folder `packages/bpmn-web`.
- `runScenario` and `checkScenarios` (with the `Scenario`, `ScenarioStep` and `Check` types): the model editor's
  Test tab scenarios, run on any server (an application's tests run them from files, in memory).
- The `bpmn-source` condition gives the TypeScript source (`src/index.ts`) instead of the build, for running
  from the source under tsx (bpmnServer4's `npm run dev`); `./package.json` is exported.

### Command line
- `npm run cli` starts the console (`src/scripts/cli.ts`); there was no script for it. `npm run setup`, which the
  README names, runs `src/scripts/setup.ts`.
- The console reads its input with one reader: commands piped in no longer hang after the first, and the end of
  the input quits.

### Modeling rules (bpmnlint)
- The Problems list adds bpmnlint's modeling rules, checked in the browser as the model is edited: implicit
  splits, fake joins, superfluous gateways, duplicate flows, missing labels and others. Each names its rule,
  linked to the rule's documentation, and leads to its element like bpmn-server's issues.
- The configuration (`modeler/src/lint/bpmnlintrc.json`) starts from bpmnlint's recommended rules, turns off the
  ones verifyModel already checks and the inclusive gateway rule (bpmn-server runs them), makes warnings of what
  bpmn-server runs but is likely a mistake, and turns off missing labels (bpmn-server needs no names; the
  Rules dialog turns the rule on).
- The team chooses the rules: a finding's **Turn off** button, or the **Rules** dialog (under the diagram), sets
  any rule's level (off, information, warning, error) for every designer. Saved in `bpmnlint.json` in the models
  folder (GET and PUT `/model/lint-rules`, designers only).
- `npm run lint:models [folder]` checks a folder's models (`DEFINITIONS_PATH`, else `processes/`) with the same
  rules and the team's changes.

### Decisions (DMN)
- A decision editor (dmn-js): `/model/decision/<name>` opens `<name>.dmn.xml` of the models folder on its
  table (or a new one, named for the file) and saves it there. Designers only.
- Business rule tasks: the Decision field lists the decision files; below it, what the named decision reads and
  gives (hit policy, rules, inputs, outputs), and a button that opens it, or creates it when it is not there.
  Result variable and result mapping (`camunda:mapDecisionResult`) are bpmn-server fields now, not Camunda
  settings listed as not run. The result variable is a data field scripts complete.
- The Report shows each business rule task's decision table and where its result is saved.
- Problems: the decision checks of bpmn-server's verifyModel (not named, not found, invalid, result not saved)
  lead to their fields. They need bpmn-server 3.5 or later.
- `PUT /admin/api/rules/invoke` and `/admin/api2/rules/invoke` evaluate a decision: `{ decision, data }` →
  `{ decision, file, result }`. They answered "not supported"; they need bpmn-server 3.5 and say so on an earlier one.
- Sample: Business Rules works — its decision reference, input parameters (`$data.creditScore`) and the loan
  approval table's cells (FEEL) are fixed, and the result is saved in `data.loan`.

- The model editor is rebuilt from source (`modeler/`, built with esbuild) on current bpmn-js and properties
  panel, in place of the hand-edited 7.4 MB bundle.
- The properties panel shows what bpmn-server runs. Camunda engine settings it does not run (asynchronous
  continuations, job execution, external tasks, connectors, field injection, extension properties) are gone;
  user assignment, who can start, service names and script tasks have bpmn-server's own fields and help.
- Curated fields, each with what it means when the process runs: a flow's condition is one JavaScript
  expression; a multi-instance task offers its collection only; forms are a form key and form fields (fields
  can be started on a task that has none); business rule tasks name their decision table; call activities
  name the model they start. Process settings bpmn-server only stores (candidate starters, history time to
  live, tasklist) are no longer offered.
- Camunda settings bpmn-server does not run (asynchronous continuations, Java classes and listeners, external
  tasks, connectors, field injection, loop cardinality, completion conditions, conditional events, ...) are
  listed under Problems when a model has them, so nobody expects them to work.
- Scripts on events: one list for execution and task listeners, with the events bpmn-server fires
  (enter, start, wait, end, assign, validate, take, ...).
- The panel sits beside the diagram, can be resized and hidden, and remembers both; the editor fills the
  window and opens with the diagram in view, clear of the palette. Ctrl+S saves.
- Problems: bpmn-server checks the model as it is edited (`POST /model/verify`, `verifyModel`). Issues are
  listed under the diagram, their elements outlined and badged, their fields marked in the properties panel;
  clicking an issue selects the element and opens the field (scripts, expressions, conditions, timers,
  service names, called processes).
- Administrators set a user's groups on the user's page (Admin, Edit). The page saved to the signed-in
  administrator instead and ignored the groups, and its password and delete forms acted on the administrator;
  it now edits only the user shown. Your own profile shows your groups read-only.
- Designers: users in the `DESIGNER` group (bpmn-server's USER_ROLE.DESIGNER) work on models like
  administrators do: list, create, import, edit, check, save, rename and delete them, with the model actions
  on the home page. Administration (users, resetting data) stays with `ADMIN` and `SYSTEM`.
- Nothing in a model file is hidden: settings bpmn-server does not run are not offered for new work, but
  when a model has one the panel shows it (Camunda's group, or read-only under Other attributes) and Problems
  says it has no effect. Script tasks and event scripts show their format, conditions their language, gateways
  their default flow, and conditions on any flow are shown. A test opens every model file in the repository
  and checks that each value it sets can be read in the panel (`READABLE_MODELS_EXTRA` adds another folder).
- The editor lays out a model that has no diagram information when it is opened (as import does); the file
  is saved with the layout only when the designer saves it.
- A catalog of the panel's properties (`modeler/PROPERTIES.md`): by element, the file attribute and what
  bpmn-server does with it. Writing it found that scripts on sequence flows and `transformOutput` scripts never
  run, and that process scripts see the execution (`instance.data`): the panel no longer offers those, shows
  existing ones flagged, and says so; `test/web/script-events.test.mjs` runs every offered event.
- A process that fails while running (a script or expression throws, a task is completed twice) is answered
  with a page naming the error and what bpmn-server's checks find in the model, with a link to the model for
  designers (status 422, or 409 for a task no longer waiting; JSON for API-style requests), instead of an
  error 500. The editor's Problems list leads loop collections and service references to their fields.
- A task made from a template lists the template's hidden values (the service it calls, ...) read-only.
- Problems and Report are tabs under the diagram, in a dock that can be resized and hidden (remembered per
  browser). The Report is the whole process as one document, from the model being edited: its elements in
  flow order (sub-processes inside their parent), with their documentation, how bpmn-server reads them (the
  engine's description, as on the instance page's Model documentation) and their problems, then the
  conditions. Clicking an element selects it in the diagram; Print saves the report as PDF. The model check
  (`POST /model/verify`) returns the engine's descriptions with the issues.
- Scripts and expressions are code fields (script tasks, scripts on events, conditions, loop collections):
  highlighted, checked as they are typed the way bpmn-server compiles them (a script as a function body, an
  expression as `return (...)` with an optional leading `$`), and completing the names a script can use: the
  model's data fields, the item (the execution in process scripts), the instance and the application's services
  (`GET /model/services`). Typed code is written when typing pauses and when the field is left.
- Test tab (beside Problems and Report): test scenarios per model, run step by step. Start starts the process with
  the scenario's start data and shows the user tasks and events that wait as the next steps, each with its data
  (prefilled from the scenario, else from the form fields) and the instance page's button (Execute, Force);
  running a step shows what waits next, until nothing waits. The data chooses the branches; which step is run
  first chooses between elements that wait together. The steps run are saved as the scenario's, so Run and
  Run all repeat them on a new instance without stopping; Simulate plays a run on the diagram
  (blue started, green done, orange still waiting; pause, continue, step), numbered. Each scenario keeps its runs
  (the latest 20) with their instances, so the last run is shown when it is opened, and earlier ones can be opened. What is expected at the end is optional: status, data values, elements
  passed and not passed. The result shows the checks, the data and the log, and the path is marked on the
  diagram. Scenarios are kept per model in the application's database (`wf_test_scenarios`); runs are real
  instances with ids starting `test-`.
- Data objects: a data object shows its field in the instance data (`data.client`) and the elements that load
  it; scripts complete `data.client`; the Report lists the data objects and what loads them. The sample
  application loads `client` (`appDelegate.loadDataObject`). Loading needs bpmn-server with data object support.
- Element templates: configured tasks from the application's `elementTemplatesPath` (Camunda 7 template
  format), chosen under Template in the properties panel. Templates are checked against what bpmn-server runs;
  ones that set anything else are left out with the reason (`GET /model/templates`). The sample offers Add
  two numbers, Echo, Manager approval and Review by requester.
- `MODELER=classic` keeps the previous editor.

### Web host and workflow application (#1)
- Separate reusable web-host integration from the example workflow application.
- Move application-specific configuration and workflow behavior behind explicit boundaries.
- Keep the web package focused on adapting HTTP requests to engine operations.

## Release 2.3.6
-	Fix issue with svg not reflecting instance svg
## Release 2.3.1
- Release to match bpmn-server Release 2.3.1
- added Workflow animation in InstanceDetails page
- added Show Tokens in InstanceDetails page
- Modified configuration.ts to support 
	saveLogs
	saveSource
	MongoDB collections names

## Release 2.2.19
- Release to match bpmn-server Release 2.2.19
- Fixed bug #244 
- Fixed bugs in ending flow #242
## Release 2.2.18
- Release to match bpmn-server Release 2.2.18
- Show itemKey in display
## Release 2.2.13
- Change configuration to match new Release
## Release 2.2.4
- Fix api dataStore/findInstances(query,projection)
## Release 2.2.3
- Clean up UI for security 
- Improve UI for model docs
- Moved test processes to separate folder 'src/test/processes'
- Added test scenarios
## Release 2.1.10 
- Minor change to Modeler UI: allow resizable property panel from the left side
- Added more test sceanrio
- Moved docs to github.io
## Release 2.1.5 -- 2024-03
- Added engine.startEvent to API
### Enhanced cli
- support double quotes, so parameters like: `name "Buy Used Car" ` can now work
- support backspace on input

## Release 2.1.0 -- 2024-03
- Added engine.restart

## Release 2.0.1 -- 2024-02
- Moved webApp as a separate Repo (this repo)
- New Folder structure
- src to include typescripts only, dist to include js
- Repo to include src only
- Moved routes,scripts,views under src
- Moved configuration.ts , appDelegate, appSercies under src/WorkflowApp
- .env : added port #
- .env : expanded for security
- New Installation procedure
- Use npm run setup (twice)
- cli: use npm run cli
- New API is called by api2
- UI: instance details , added Model docs
- UI: invoke item form now supports Date type
- app.ts: remove security, email to UserService class


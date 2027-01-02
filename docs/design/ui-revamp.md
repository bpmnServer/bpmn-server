# OWF's UI revamp: one app, one menu

Status: proposed, 2027-01-02.

## Why

OWF shows three UIs on top of one another: about 45 server-drawn pug pages with their own menus (`menu.pug`,
`editorMenu.pug`), the 3.9 shell at `/ui/` (its left menu framing pug pages), and the framework host app at `/ui/app/`
(Tasks, Cases, Catalog, Welcome). Moving between them changes the menu, the look and the way back. Patching the seams
(framing, hiding one menu inside another) keeps all three. The revamp keeps one.

## The decisions (2027-01-02)

1. **One UI: the @omnibuilder/ui host app.** Every OWF page is a plugin of it, in OWF's flavor; OWF's server answers
   the host API. Nothing of OWF's is drawn outside it, so there is one menu, one account menu, one look.
2. **All of OWF at once**: every page is done before it goes to a site.
3. **The editors keep their engine, not their page.** bpmn-js, the properties panel and OWF's modules (Problems,
   Report, Test, History, Playground, the policy and decision editors) stay; they gain a `mount(element, context)`
   entry. What surrounds them (header, actions, the dock's bar) is drawn with the framework's widgets.
4. **An old page is deleted as soon as its plugin does its job.** At the end, the pug pages, `/ui/` and `/ui/page/`
   are gone (except the pages an application hands a person to: below).
5. The patch of 2027-01-02 (framing the editors in `/ui/`) was dropped.

## The one menu

The host app's `app` layout: the brand, this menu, the account menu. Each entry is a page of a plugin; an entry a person
may not use is not shown.

| Section | Entries | Who |
|---|---|---|
| **Work** | Tasks · Cases · Start a case | signed in |
| **Design** | Models (models, policies, decisions: new, rename, delete, import, export; opening one opens its editor) · Testing · Catalog (only a site with its own catalog) | designers |
| **Insights** | Analytics | designers, administrators, PERFORMANCE_GROUPS |
| **Operations** | Administration (server, cases, locks, hung items) · Users and roles · Connectors · Messages · Notifications · Settings | administrators (Notifications: each person's own) |
| **Help** | Documentation · AI agent | signed in |
| *Account menu* | Profile · Connections · About · Guide · Sign out (the framework's, 0.16.0) | signed in |

Signed out, the framework's sign-in page: a password, Google, create an account, forgot the password; a try site's
visitor looks around as a guest.

## Pages → plugins

| Plugin | Its pages | Replaces |
|---|---|---|
| `tasks` (exists) | Tasks: mine, offered, done; claim, assign, release; the task's form in the page | `/ui/tasks/`, `/dashboard`, `/tasks`, `/invokeItem`, `/assign` |
| `cases` (exists) | Cases; the case page (diagram, timeline, data and actors, rationale, items, access, notifications, logs); Start a case (its start form) | `/ui/#cases`, `/instanceDetails`, `/dashboard/start`, `/execute*`, `/run`, `/guide/:p` |
| `models` | Models (the tree of models, policies, decisions; lifecycle; new, rename, delete, import, export); Testing | `/ui/#workbench`, `/dashboard/design`, `/model/list|new|rename|delete|import|export`, `/test-cases` |
| `model-editor` | a model in the bpmn-js editor (mounted), its dock | `/model/edit|add` |
| `policy-editor` | a rules policy; assignment, security, notification policies and decisions (DMN, mounted) | `/model/rules-policy`, `/model/policy`, `/model/*-policy`, `/model/decision` |
| `catalog` (exists) | the catalog | `/ui/#catalog`, `/catalog`, `/dashboard/catalog` |
| `analytics` | cases, steps, people | `/dashboard/performance` |
| `operations` | Administration, Users and roles, Connectors (and one connector), Messages, Notifications | `/ui/#admin`, `/dashboard/admin*`, `/admin`, `/account/edit`, `/dashboard/messages`, `/dashboard/notifications` |
| `settings` | Settings: each area as a `settingsTab` (project; this environment; add-ons) | `/dashboard/settings*` |
| `help` | Documentation; AI agent | `/docs*`, `/ai/key` |
| `welcome` (exists) | a site's home text | `/ui/#welcome` |

**Stay as they are** (not OWF's UI: an application hands a person to them, in its own look): `/owf/task|start|instance`
(handoffs), `/e/:token` (endpoints). Their pages lose the menu they never show.

## What the server adds

- **Account** (host API 0.16.0): `sign-in/password`, `sign-in/google`, `sign-out`, `account` (GET, PUT name),
  `connections` (Google linked), `about` (OWF's version, its add-ons, its settings masked, the models folder). Sign-up,
  the e-mail code and the password reset are added to the framework's sign-in page (framework 0.17.0).
- **Domain services**, each over what API v3's operations already do (routes/api/*.ts), with the session's person:
  `processes` (exists: models, cases, tasks, start, complete; adds claim, assign, release, a case's details, a start
  form, a task's form), `design` (models, policies, decisions: read, save, new, rename, delete, check, test, import,
  export; the workbench's tree and runs), `operations` (the admin's acts, users and roles, connectors, messages,
  notifications, settings, analytics). The framework's host-api.md names `design` and `operations` as domain services
  as it names `processes`.

## The order of the work

1. **Framework 0.17.0**: sign-up, code, reset in the sign-in page; `design` and `operations` named; OWF vendors it.
2. **OWF's server**: the account addresses; the three services.
3. **Work**: Tasks (with claim, assign, release, the form), Cases and the case page, Start a case.
4. **Design**: Models and Testing; the model editor mounted; the policy and decision editors.
5. **Operations, Insights, Help**: Administration, Users, Connectors, Messages, Notifications, Settings, Analytics,
   Documentation, AI agent.
6. **Removal**: each old page as its plugin is done (and its tests moved to the plugin's); at the end the pug layout
   and menus, `/ui/` (shell.js, pages/, tasks/), `/ui/page/`. `/` opens the host app.
7. **Sites**: the flavors of the sample app, Try and the catalog; then Try and the catalog go live.

Every step keeps `npm test` passing: a page's tests move to its plugin when it moves.

## Open

- The Tasklist prototype (`/ui/tasks/`: panels, saved views, collaboration): its features go into the Tasks plugin, or
  only what the pug pages do today (claim, assign, release, complete, start).
- The page designer (`/ui/page/`: pages as JSON, customised by administrators): kept as the framework's page model
  (`pagePanel`), or removed.

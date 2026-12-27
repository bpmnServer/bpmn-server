# The Settings page

![The Settings page: the server's own areas, then each add-on, on or off](images/settings-page.png)

**Dashboard ▸ Settings** (`/dashboard/settings`) is
where administrators and designers set up the server, and turn the add-ons on and off. It opens on an overview in
two groups: **Project**, what is the same in every environment, the add-ons among it, then **This environment**, this
server only (its `.env`). Every `.env` setting is under This environment: a Project area keeps what it is and
what it has, and says where its settings are (*This environment › Add-ons here →*). Each card says in a line or two what is in place (*Sign-in: required*, *Sends to: webhook
https://…*, *Notifications: kept, not sent*), whether an add-on is on, and *restart to apply* when a saved change waits
for a restart; **Open →** opens its area's page (`/dashboard/settings/<area>`): what is in place, its main settings, and
the rest under **More settings**. Saving comes back to that page.

**Every page has the areas on its side**: **Overview**, **All settings**, then each group's areas, an add-on's with
whether it is on, and This environment's each with how many of its settings are set (*4/12*: set in `.env` or outside it,
of all); a dot when a saved change waits for a restart. A search box above them (*Find a setting*) opens All settings with
it. **All settings** (`/dashboard/settings/all`, `?q=` to search) shows every setting of this environment on one page, under
the area it belongs to (an add-on's as *Add-ons here › Policies*), with what to show: **All**, **Set in .env**, **Not the
default**, **Secrets**, **Restart to apply**, and a search of their names, labels and what they do. Saved as on each area's page.

A setting not set says what it is then: *3000 (default)*, *off (default)*; one set says where from (*.env*, *set outside .env*,
*the application*). **Some settings are one thing**, several `.env` variables in one row (routes/integration.ts, `COMPOSITES`):

- **Database** (`DATABASE`, `MONGO_DB_URL`, `MONGO_DB_NAME`): MongoDB (its address and database name), SQLite (its file:
  `DATABASE=sqlite:<file>`) or Memory (`MONGO_DB_URL=memory`); only what the kind needs is shown, and the others are left as they are.
- **HTTPS** (`HTTPS`, `SSL_CERT_PATH`, `SSL_KEY_PATH`): off, or on with its certificate and key files (on without both is refused).
- **Security policies** (`SECURITY_POLICY`, `ENFORCE_SECURITY`): the models' policies (`security/`, the default), the built-in
  default policy (`default`), or none (`off`). The security rules off (`ENFORCE_SECURITY=false`) is shown, read only: it takes a
  right from everyone, so it is set in `.env` only.

**Not offered** (they still work in `.env`; [Settings](settings.md) lists every one): sign-up's three (`DISABLE_SIGNUP`,
`SIGNUP_VERIFY_EMAIL`, `SIGNUP_GROUPS`), `ALLOW_INSECURE_NO_AUTH`, and the service account's `API_SERVICE_TENANT_ID` and
`API_SERVICE_MODELS_OWNER`.

**Project**

| Area | Shows | Settings |
|---|---|---|
| **Application contract** (`contract`) | What the application publishes in `app-contract.json` and how it stands here: see [The contract card](#the-contract-card) below. Without a contract it says so | none |
| **Application code** (`application`) | The delegate's class, its functions (`appServices`) and methods (folded), who signs people in | none |
| **Connectors** (`connectors`) | Each connector: enabled or not, its key (last 4 characters), the models that call it | none: the hosts connectors may call and the catalog are on **Models and connectors here**. A connector's own key is set on its page in **Administration ▸ Connectors** ([Connectors](connectors.md)); `SECRETS_KEY`, which encrypts it, is on **Keys** |
| **Roles and permissions** (`roles`) | The roles (the application's `app-contract.json`), and **what each role is allowed to do**: a table with a row for each role (`PUBLIC`, not signed in; `User`, anyone signed in; `SYSTEM`, the server itself; then the application's own) and a column for each permission (User, Designer, Administrator). Every cell is a tick, saved to `app-contract.json` by an administrator: a role the contract does not mention keeps the server's default for its name, one it mentions decides for itself either way. A save that would leave no role an administrator is refused. `DISABLE_ADMIN`, `DISABLE_DESIGN`, `READ_ONLY` and `ENFORCE_SECURITY` take a right from everyone, which the table says | none |
| **Model Options** (`modeling`, add-on) | The editor's options; **Forms and checks** (`/dashboard/settings/models` leads here); **Labels**, with its own on/off (`/dashboard/settings/labels` leads here) | none: its options are on **Add-ons here**, the form and model checks and the catalog on **Models and connectors here** |
| **Policies** (`policies`, add-on) | A link to **Design ▸ Policies**, where the policies are written, tested and attached; how their notifications go out: **sent** through the application's `notify` (its delegate), or **kept, not sent** (no `notify`, or `NOTIFICATIONS=record`); OWF does not email for a policy | on its page too (saved through **Add-ons here**); `SECURITY_POLICY` on **Sign-in and security** |
| **AI Agents** (`ai`, add-on) | Who may give an AI agent a link, and the AI Agent page (`/ai/key`) | none: `AI_GUIDE` on **Add-ons here**, `AI_ACCESS` on **Sign-in and security** |
| **Messaging**, **Action links** (`messaging`, `endpoints`, add-ons) | Incoming messages and their delivery; links that start a process or complete a task | none: on **Add-ons here** |
| **Item sync** (`itemsync`, add-on) | **Sends to**: where the tasks go, a webhook (`https://…`), a connector (`<connector>/<operation>`) or a queue, saved to the contract's `itemSync.to` by an administrator (empty: nothing is sent); it warns when none is set, or Messaging is off | none |

**This environment**

| Area | Shows | Settings (main first) |
|---|---|---|
| **Environment**, **Database** | What this server is (`APP_ENV`), its address, what it serves, and where it keeps its data | `APP_ENV`, `SITE_URL`; `APP_ENV_LABEL`, `PORT`, **HTTPS** (one row: `HTTPS` and its certificate), `SERVE`, `SITE_NAME`, `NODE_ENV`, `HOST`; **Database** (one row: its kind, then what it needs) |
| **Sign-in and security** (`secure`) | Sign-in, sessions, self-registration and AI access, in plain words (*Sign-in: required*, *Self-registration: on*, what is turned off), with a warning for a combination that is not safe (no sign-in with administration on; sign-in with no session secret). What each role may do is on **Roles and permissions** | `SESSION_SECRET`; `SECURE_COOKIES`, `AUTH_RATE_LIMIT`, `ADMIN_PASSWORD`, `AI_ACCESS`, `AI_KEY_TTL_GROUPS`, `REQUIRE_AUTHENTICATION`, `ITSM_HOST` (the browser origin allowed to call, CORS), **Security policies** (one row: `SECURITY_POLICY`, and `ENFORCE_SECURITY` read only); `DISABLE_ADMIN`, `DISABLE_DESIGN` and `READ_ONLY` shown read only (*in .env only*) |
| **Keys** (`keys`) | The keys this server holds | `API_KEY`, `SECRETS_KEY`; `ADMIN_API_KEY`, `API_ACTING_USER_KEY`, `API_IMPERSONATION`, `API_RATE_LIMIT`, `ENGINE_KEY`, `CONNECTORS_KEY` (`SECRETS_KEY`'s name before 3.7.5) |
| **Your application's account** (`api`) | The account your application's calls act as, when no user is named: its name and groups, "(default)" until set | `API_SERVICE_USER_NAME`, `API_SERVICE_USER_GROUPS` |
| **What runs here** (`runs`) | Timers, service tasks, scripts, and where the engine is | `TIMERS`, `SERVICE_TASKS`, `SCRIPT_SANDBOX`; `SCRIPT_SANDBOX_SERVICES`, `DEMO_MODE`, `ENGINE_AT`, `PYTHON_CMD` |
| **Email** (`email`) | Sign-up and account emails, and the delegate's `sendEmail`: the mail server (`SMTP_HOST`; none: Gmail), and **Send a test email** (to you, or `ADMIN_EMAIL`), which says why when it is not sent | `EMAIL_ENABLE`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`; `SMTP_SECURE`, `EMAIL_LOG`, `ADMIN_EMAIL` |
| **Models and connectors here** (`models-env`) | This environment's settings for models and connectors | `FORM_RULES`, `VERIFY_MODELS_ON_IMPORT` (designers too); `CATALOG_URL`, `CONNECTOR_CATALOG_URL`, `CONNECTORS_ALLOW_HOSTS` |
| **Add-ons here** (`addons-env`) | Each add-on's settings, under its name (its manifest's; kept while it is off): Model Options, Policies, AI Agents, Messaging, Action links. A setting another area of this environment has is not repeated (`AI_ACCESS`: Sign-in and security) | `MODEL_TESTS`, `MODEL_HISTORY`, `ELEMENT_TEMPLATES`, `EXTENDED_FORMS`; `NOTIFICATIONS`, `RULES_POLL_SECONDS`, `HUNG_AFTER_MINUTES`; `AI_GUIDE`; the outbox's and inbox's; `ENDPOINT_LINK_DAYS`, `ENDPOINT_BODY_KB` |
| **Advanced** (`advanced`) | What most servers leave as it is | the engine's timing (`ENGINE_TIMEOUT_MS`, `ENGINE_SHUTDOWN_TIMEOUT_MS`, `ENGINE_LISTEN`, `ENGINE_PORT`), `SERVER_ID` and the locks', `API_TRACE`, `API_TRACE_MAX`, `ENABLE_PROFILER`, `BODY_LIMIT`, `PERFORMANCE_GROUPS`, `PERFORMANCE_BY_PERSON` (who sees **Analytics**), `DEFINITIONS_PATH`, `DOCS_PATH`, `APP_CONTRACT`, `MODELER`, `RESTART_ON_EXIT`, `BPMN_ENV_FILE` |

An add-on's settings are the ones its manifest declares (`addon.json`, `settings`: each a `.env` name, its label,
`editor: "designer"` when a designer changes it too, `main` to show it first), shown on **Add-ons here** under its title and on its own page (*Its settings, in this environment*, saved through Add-ons here); its card says what it is in a few
words (`brief`) and links to its doc page (`docs`, opened in a new tab). Its page opens with that line and, when the manifest
has `details`, shows it in parts instead of one paragraph: each a heading (`head`) and a `text`, a `list`, a `note` or
`code` (Policies: When, If, Then, Who gets it, Why afterwards, Where they live; Item sync: what it is, a message, not a table or a
call; what is sent, to where, your table, set up). It ends with **What it reads in a model**, the manifest's `attributes`. An application's own add-on gets an area the
same way. An add-on's area says whether it is on and which models use it, and its settings are kept while it is off.

## The contract card

**Application contract** (`/dashboard/settings/contract`) shows what the application publishes in `app-contract.json`
([The application's contract](app-contract.md)) and how it stands here:

- **The integration, step by step**: seven steps, each with a status (*proved*, *failed*, *waiting*, *later*, *to do*)
  and what it needs; the first three have a **Test** button whose evidence stays on the card until the server restarts.
    1. *Where the application is*: it answers at its address.
    2. *Its API*: the OpenAPI document is read, even through a redirect: how many operations, how it is secured, a health
       address.
    3. *The key OWF sends*: a call without the key must be refused, one with it accepted; an application that answers
       anyone, or has no key set, is said.
    4. *The key the application sends*: not tested from here. What its handoff or token call named (the user, groups and
       page) is shown when it calls; until then the step is *waiting*.
    5. *Its screens*: a person the application handed over opened a page.
    6. *The services the models need*: the models chosen, against what the contract declares, read again each time.
    7. *A case, end to end*: a model and a person are chosen, and this server is called as the application calls it: a
       token for the person with the service key, then they start the model, read its status, find it in their cases and
       see their waiting tasks, and a stranger with no groups is tried (the stranger reading it is a note: cases are open
       to read unless a security policy limits them). It starts a real case and leaves it, for an administrator to
       delete in Instances.
- **Its APIs**, each with the connector made from it (*no connector made*, *no key*, *not tested*, *connected*, *last
  test failed*, *off*). For an administrator, **Make connector** when there is none (it reads the API's document from the
  address the contract gives) and **Test**, which runs the connector's test.
- Its **pages**, **roles** and **functions**.
- **The models to implement**: a tick box and who draws the forms, for each model of this server, with what each needs
  (its connector operations, groups, own forms and services, and what the contract lacks for it); saved to the
  contract's `models` by an administrator.
- **The flows to prove in a browser**: the scenarios of the chosen models' `.feature` files, ticked; saved to the
  contract's `tests`, which the agent replays.
- **The roles to integrate**: the contract's roles and the groups the chosen models give work to, ticked. A model need not
  be integrated whole, but work given to a role not ticked is not seen in the application.
- At the top, **Build the integration with an AI agent →**, which opens **AI Agent ▸ Integrate**
  (`/ai/key?for=integrate`): the prompt for what you tick, and the OWF pages your application shows (My to-do, Start,
  Task, Case, Notifications, Analytics); see [AI Agents](add-ons/ai.md).
- What is wrong with the file, and **how it connects**: the API the application calls and whether the service key is
  set, the address links this server sends begin with, who signs people in.

## Add-ons on and off

Each add-on's card ([Add-ons](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/add-ons.md)) says whether it is on and which models use it, and has its
switch: an administrator turns it on or off there (**Turn off** / **Turn on**), or in its area; designers see them.

- **Saved to `app-config.json`**, the application's, beside its `.env` (`appConfig` in the configuration names another).
  The switches write it for you, as what differs from the defaults. Its other settings are kept.
- **`addOns` changes the defaults.** A name turns that add-on on as well as those on by default; `-name` turns a default
  one off: `{ "addOns": ["endpoints", "-labels"] }` turns Action links on and Labels off, and leaves Policies, Model
  Options, Extended Forms and AI Agents on. `[]` is the defaults. A name that is not an add-on is reported in the log
  and left out.
- **Before 3.9.3 `addOns` was the whole list**: one it did not name was off. A file written then that leaves out a
  default is read the new way (that add-on is on), and the log says so at start: add `-name` for each to keep it off.
- **No `app-config.json`, or no `addOns` in it:** the add-ons on by default are on (Policies, Labels, Model Options,
  Extended Forms, AI Agents); Messaging, Action links and Item sync are off.
- **`assignment`, `notification`, `security` and `rules`**, names from before 3.8, each mean `policies`.
- **It applies when the server restarts.** Until then the add-on shows how the server runs, marked *restart to apply*.
- **A model that uses an add-on that's off** keeps its attributes; the engine ignores them, and the model's checks
  say so (`add-on-off`).

| Add-on | Name | On by default | What it is |
|---|---|---|---|
| [**Policies**](add-ons/policies.md) | `policies` | yes | Who does each task, by when, who is told, who may see and do what: the policy language (`policies/*.rules`, `owf:policy`) and its parts, [Assignment](add-ons/assignment.md) (assignee, candidates, lanes, assignment policies, the actors), [Notifications](add-ons/notification.md) and [Access Control](add-ons/security.md) |
| [**Labels**](add-ons/labels.md) | `labels` | yes | What each case and task is called (`owf:label`, `owf:endLabel`), and their values as the lists' columns. Off: a case is shown as `<model> #<caseId>`, a task by its name |
| [**Model Options**](add-ons/modeling.md) | `modeling` | yes | The editor's Test tab, History tab (each save kept as a version) and element templates |
| [**Extended Forms**](add-ons/forms.md) | `forms` | yes | A form field's choices from a source: a drop-down (`owf:list`) or a search (`owf:lookup`); switched in Model Options |
| [**AI Agents**](add-ons/ai.md) | `ai` | yes | A person's link for their AI agent |
| [**Messaging**](add-ons/messaging.md) | `messaging` | no | The inbox for what comes in, and the delivery adapters (a webhook, a connector, a queue) |
| [**Action links**](add-ons/endpoints.md) | `endpoints` | no | Secret addresses that start a process, complete a task or deliver a message, without sign-in |
| [**Item sync**](add-ons/item-sync.md) | `itemsync` | no | Each task's changes sent to your application's database; needs Messaging |

The add-ons are bpmn-web's: an application that [embeds `bpmn-server` alone](embedding.md#the-add-ons) has none of
them unless it gives them to its configuration.

## Who changes what

- **Administrators** change every setting.
- **Designers** change the design-side settings, marked *designers too*: `FORM_RULES`, `VERIFY_MODELS_ON_IMPORT`,
  and Model Options' `MODEL_TESTS`, `MODEL_HISTORY`, `ELEMENT_TEMPLATES` and `EXTENDED_FORMS`. They see the other settings but cannot change them, and a form posted
  with one is refused.
- **Everyone else** can't open the page.

## How a change is saved

- A change is written to the server's `.env`. The file as it was before is kept as `.env.bak`. Other lines and
  comments are left as they are.
- **It applies when the server restarts.** Until then the page shows the running value, marked *restart to apply*.
  An administrator can restart from Administration when a supervisor (Docker, pm2, systemd) restarts the server.
- Each value is checked against the settings schema: a number, `true` or `false`, one of its choices, a minimum length.
  If any value is wrong, nothing is saved, and the page says why.
- An empty field removes the setting from `.env`, so its default applies.
- **A secret** (a key, a password) is never shown, only whether it is set. You can type a new value, have a random key
  generated, or remove it. Leaving the field empty keeps it.
- **A setting the environment gives** (Docker, systemd, the shell) wins over `.env`, so the page shows it and doesn't
  change it: change it where it is set.
- **An application that gives its own API settings** (`hostSettings`) keeps them: the API section shows them and
  doesn't change them.
- **With a separate engine** (`ENGINE_AT`), the page writes the host's `.env`. Copy the change to the engine's `.env`
  too, as [Settings](settings.md) says.

An application can name the `.env` the page writes: `envFile` in `start()` or the `WorkflowApplication`. By default it
is the `.env` of the folder the server runs in.

## Related

- [Settings: `.env` and configuration](settings.md): every setting.
- [Connectors](connectors.md), [Assignment policies](assignment-policies.md), [Security](security.md),
  [Notification policies](notification-policies.md).
- [Architecture: Add-ons](architecture.md#add-ons): how an add-on plugs into the engine.

## What moved

`/dashboard/integration` (before 3.7.5) leads to this page. Before 3.8, Assignment, Notifications and Access Control
were add-ons and areas of their own, and Models and forms an area: their addresses lead to **Policies** and **Model
Options**, and Extended Forms is switched in Model Options.
- [Custom delegates](delegates.md): the application's code.

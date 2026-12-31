# Settings: `.env` and configuration

An application has two places for settings. One rule decides which:

| | `.env` | `settings/config.ts` |
|---|---|---|
| **Holds** | What differs per machine, and secrets | How the application behaves, everywhere |
| **In Git** | Never. `.env.example` lists what can go in it | Yes |
| **Examples** | Database address, port, keys, `DISABLE_ADMIN` | Models folder, timer settings, components |
| **Changes need** | A restart | A restart, and usually a release |

**Ask: would this be different on another machine, or would it be a problem if someone read it?** If so, it goes in `.env`. Otherwise it goes in `settings/config.ts`. Your code stays in `delegates/` (`connectors/` holds the element templates).

**Which one wins:**

1. A real environment variable wins over the same name in `.env`.
2. A value in `settings/config.ts` wins over bpmn-web's defaults, including defaults that come from `.env`, such as `MODEL_HISTORY`. So a setting belongs in one place only.

**Which environment a server is** (`APP_ENV`), shown on every page, and **read-only servers** (`READ_ONLY`): [Environments](environments.md).

**Administrators and designers can change many of them in the browser:** [the Settings page](integration-settings.md) (Dashboard ▸ Settings) writes them to `.env`.

**With a separate engine,** give the host and the engine the same `.env`. Only the settings marked *engine* below have to be on the engine, but sharing one file keeps them in step. `ENGINE_AT` is only read by the host.

## Site profiles

`SITE_PROFILE` says what kind of site a server is, and gives the settings its kind needs. A setting in `.env` wins over its
profile's value, so a site sets only where it differs. The start says which profile it took (`[config] SITE_PROFILE=try`), and
the Settings page says, for each value it gave, *the profile (try)*.

| Profile | The site | It sets |
|---|---|---|
| `production` | A production server: sign-in and the security rules on, no model design or test runs, no sign-up | `APP_ENV=production` `AUTH=on` `ENFORCE_SECURITY=true` `DISABLE_DESIGN=true` `SIGNUP=off` |
| `development` | A developer's own server: email written to a file, not sent (sign-in stays on: AUTH=off to have none) | `APP_ENV=development` `EMAIL=log` |
| `try` | A try site: visitors look at and change models; saving asks them to sign up (a code sent to their email) or sign in; scripts in a sandbox | `APP_ENV=test` `APP_ENV_LABEL=Public trial` `AUTH=on` `ENFORCE_SECURITY=true` `GUEST_ACCESS=viewer` `SIGNUP=verify` `SIGNUP_GROUPS=DESIGNER` `EMAIL=send` `SCRIPT_SANDBOX=on` |
| `demo` | A public demo: people sign in and use it, nobody changes it; no sign-up; scripts in a sandbox | `APP_ENV=test` `APP_ENV_LABEL=Public demo` `AUTH=on` `ENFORCE_SECURITY=true` `READ_ONLY=true` `SIGNUP=off` `SCRIPT_SANDBOX=on` |
| `catalog` | A catalog site: anyone reads the models; nothing runs (no timers, no service tasks), nothing changes, no administration | `APP_ENV=production` `GUEST_ACCESS=true` `READ_ONLY=true` `DISABLE_ADMIN=true` `SIGNUP=off` `TIMERS=false` `SERVICE_TASKS=false` `SCRIPT_SANDBOX=on` |

A try site, for example, needs only its address, its database, its keys, its mail and its catalog:

```sh
SITE_PROFILE=try
SITE_URL=https://try.example.com
DATABASE=mongodb://localhost:27017/try
SESSION_SECRET=…
API_KEY=…
SMTP_URL=smtps://sender%40example.com@smtp.gmail.com:465
SMTP_PASSWORD=…
EMAIL_FROM=sender@example.com
CATALOG_URL=https://catalog.omniworkflow.com
```

## Fewer to write

Some settings are worked out, or stand for several:

- **`DATABASE`** is the database of every kind: `mongodb://…/<name>`, `sqlite:<file>` or `memory` (was `MONGO_DB_URL` and `MONGO_DB_NAME`).
- **`AUTH`** (`on`, `off`, `off-insecure`), **`SIGNUP`** (`off`, `open`, `verify`), **`EMAIL`** (`off`, `log`, `send`) and **`SCRIPT_SANDBOX`** (`off`, `on`, `with-services`) each stand for two settings.
- **`SMTP_URL`** is the mail server and account in one (`smtps://<account>@<host>:465`); the password stays `SMTP_PASSWORD`, a secret.
- **`NODE_ENV=production`** follows from `APP_ENV=production`; **`HTTPS`** from `SSL_CERT_PATH` and `SSL_KEY_PATH`, both set; **`SECURE_COOKIES`** from an `https://` `SITE_URL` on a production or test server.

The names they replace are still read until 4.0: the start says which ones a site's `.env` still sets, and the Settings page shows
each, read only, beside its new name; saving the new name takes the old line out. A new name set wins over its old one.
[Old names](#old-names-read-until-40) lists them.

## Everything `.env` can hold

All are optional unless marked. Made from bpmn-web's settings schema
([settings.schema.json](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-web/settings/settings.schema.json))
by `npm run features`: edit the schema, not these tables.

### The server

| Setting | Means |
|---|---|
| `SITE_PROFILE` | The kind of site this is, which gives its settings their values for it: `production` (sign-in and the security rules on; no model design, test runs or sign-up), `development` (no sign-in; email written to a file), `try` (visitors look and change; saving asks them to sign up, with a code sent to their email, or sign in; scripts in a sandbox), `demo` (people sign in and use it; nobody changes it), `catalog` (anyone reads the models; nothing runs or changes). A setting set in `.env` wins over its profile's value. Unset: no profile, each setting its default. See [Settings](settings.md#site-profiles) |
| `APP_ENV` | The environment: `development`, `test` or `production`. The pages show it as a band (Development blue, Test amber), and API v3's `/me` says it. `test` also makes the sample applications use their test services (`delegates/testServices.ts`: the same names, nothing sent or recorded); `/llms.txt` says which. Unset: not declared, as before 3.7.2 (no band; the real services). See [Environments](environments.md) |
| `APP_ENV_LABEL` | What the environment's band says instead of its name, in any environment: `Staging`, `Public demo`. Shown in production too |
| `BODY_LIMIT` | The largest request. Default `50mb` |
| `DOCS_PATH` | The folder of the docs pages the server shows |
| `ITSM_HOST` | The origin allowed to call the server from a browser on another site (CORS), e.g. `https://itsm.example.com`. Unset, none may: only pages of this site call it (before 3.9.3, unset allowed any origin) |
| `NODE_ENV` | `production` stops the server from starting with unsafe settings: see [Security](security.md). Unset: `production` when `APP_ENV` is |
| `PORT` | The web server's port. Default `3000` |
| `RESTART_ON_EXIT` | `true`: something restarts this process when it exits |
| `SERVE` | `both`, `api` (the REST APIs only) or `ui` (the web pages only) |
| `SITE_NAME` | The site's name in the emails it sends (sign-up, password). Default `bpmn-server` |
| `SITE_URL` | This server's address as people reach it (`https://...`): the links it sends begin with it, and a handoff link is made on it |
| `SSL_CERT_PATH` | With `HTTPS=true`: the certificate file |
| `SSL_KEY_PATH` | With `HTTPS=true`: the certificate's private key file |
| `UI_SHELL` | The application's place in the new shell (/ui/): a JSON file of its brand, home, sections of pages and whether today's pages are offered (`classic`). Unset, `ui-shell.json` in the application's folder; none there, the shell is OWF's alone |
| `UI_FLAVOR` | The flavor of the Omnibuilder UI host app at /ui/app/ (its layout, brand, home, menu and the plugins it turns on): a JSON file. Unset, `ui-flavor.json` in the application's folder; none there, OWF's default (the app layout, no plugins) |
| `UI_HOME` | Where the site's address opens on a site of the new pages only (ui-shell.json: classic false): a page of this site, such as `/ui/app/` (the host app). Unset, `/ui/` (the shell) |
| `UI_PLUGINS` | The folder of the plugins the host app at /ui/app/ may load, one folder each (its plugin.json and its entry), served at /ui/app/host/plugins/<id>/. Unset, `ui-plugins/` in the application's folder. OWF's own plugins (such as the model catalog, `catalog`) are there too; a site's folder of the same id is served in its place |
| `UI_HOST_DATA` | Where the host API keeps each plugin's settings, storage and secrets (one JSON file per plugin and kind). Unset, `data/ui-host/` in the application's folder |
| `GUEST_ACCESS` | A visitor not signed in: `true` (a catalog site): the model catalog only; `designer`: a designer, who makes, changes and runs models (administration and settings still ask to sign in); `viewer` (a try site with Google sign-in): sees what a designer sees and runs models (simulations, scenarios, tests) but saves nothing, and is asked to sign in to save a model or start a case. Unset: everyone signs in |
| `TRY_URL` | A catalog site's try site (https://…): a model's Try opens it there, which takes the model from this catalog. Unset: no Try |
| `CATALOG_REPO_URL` | The catalog's repository on GitHub (https://github.com/<owner>/<repo>): Contribute opens a pull request there by GitHub's upload page. Unset: Contribute says how without a link |
| `PAGES_DIR` | The application's pages (/ui/page, docs/design/pages.md): a folder of <name>.page.json files, each changing the product's page of that name (merged by panel) or a page of the application's own. Unset, `pages` in the application's folder; none there, the product's pages as they are |

### The database *(host and engine)*

| Setting | Means |
|---|---|
| `DATABASE` | The database: `mongodb://<host>:27017/<name>` (MongoDB), `sqlite:<file>` (everything, instances, models, users and sessions, in one SQLite file, such as `sqlite:./data/bpmn.sqlite`: no database server; Node 22.13 or later, 22.5 to 22.12 with --experimental-sqlite), or `memory` (MongoDB in memory, to try without one: nothing kept after a restart). **Required.** Replaces `MONGO_DB_URL` and `MONGO_DB_NAME` |
| `DEFINITIONS_PATH` | The models folder, in place of the one in `settings/config.ts`. Used for tests and separate deployments |

### The engine

| Setting | On | Means |
|---|---|---|
| `ENGINE_AT` | Host | The engine's address. Unset or `local`: in this process. `none`: no engine |
| `ENGINE_KEY` | Both | **A secret.** Required for a separate engine |
| `ENGINE_LISTEN` | Engine | A separate engine: the address it listens on. Default `127.0.0.1` |
| `ENGINE_PORT` | Engine | A separate engine: the port it listens on. Default `3001` |
| `ENGINE_SHUTDOWN_TIMEOUT_MS` | Both | How long running executions get to finish on shutdown. Default `10000` |
| `ENGINE_TIMEOUT_MS` | Host | How long to wait for an answer. Default and most `300000`, five minutes. The call isn't tried again: the engine may still be running it |
| `LOCK_MAX_TRIES` | Both | Instance locks: how many tries before giving up |
| `LOCK_RETRY_DELAY_MS` | Both | Instance locks: the time between tries to take a lock, in milliseconds |
| `LOCK_STALE_AFTER_MS` | Both | Instance locks: the age, in milliseconds, at which a lock is taken over (its holder presumed gone) |
| `PYTHON_CMD` | Engine | The command that runs Python scripts. Default `python` |
| `SCRIPT_SANDBOX` | Engine | Scripts in a sandbox, for a server others put models on: `off` (the default), `on` (in a sandbox, without the application's services) or `with-services` (in a sandbox, calling the application's services). `true` and `false`, its values before, are read too. Replaces `SCRIPT_SANDBOX_SERVICES` |
| `SERVER_ID` | Both | This process's name in the locks it takes |
| `SERVICE_TASKS` | Engine | `false` stops service tasks from running: for a test server |
| `TIMERS` | Engine | `false` stops timers from firing: for a test server |

### Signing in and access

| Setting | Means |
|---|---|
| `ADMIN_EMAIL` | The email address of the `admin` user a server with no users creates. Unset, `admin@example.com`. A server that has users already is not changed |
| `ADMIN_PASSWORD` | **A secret.** Set, a server with no users creates the user `admin` with it. Unset, it creates `admin` with a password it makes up and prints once where the server runs: [The first start](setup.md#the-first-start). A server that has users already is not changed |
| `AI_ACCESS` | The levels of AI links (`/ai/key`) this server offers: `off`, or some of `work`, `design`, `administer`, comma separated. Unset: all. A person is offered only the levels their rights allow. See [Chatting with your server](ai/chat-assistants.md) |
| `AI_GUIDE` | A Markdown file: this site's own guide for AI agents, in its `/llms.txt`. Default `settings/ai-guide.md` |
| `AI_KEY_TTL_GROUPS` | How long a user's link for an AI agent (`/ai/key`) lasts, in minutes, by group: `{"ADMIN":10,"staff":60}`. A user in several of the groups gets the shortest; in none, 30 minutes. See [Chatting with your server](ai/chat-assistants.md) |
| `AUTH` | Signing in to the pages: `on` (the default), `off` (no sign-in: whoever opens a page is an administrator, for development; refused in production) or `off-insecure` (off in production too). Replaces `REQUIRE_AUTHENTICATION` and `ALLOW_INSECURE_NO_AUTH` |
| `AUTH_RATE_LIMIT` | Sign-in attempts allowed in the rate window. Default `50` |
| `DISABLE_ADMIN` | `true`: no administration pages or `/admin` APIs |
| `DISABLE_DESIGN` | `true`: no model editor or test runs, and **no test calls on the engine**. Set it on both for production |
| `ENFORCE_SECURITY` | On unless set to `false` (`init` writes `true`). `false` turns the security rules off on the pages (API v3 keeps them): for development only |
| `NOTIFICATIONS` | Notification policies (docs/design/notification-policies.md): `record` keeps every notification in wf_notifications without delivering it (the application's notify is not called), for a test or staging server; unset, they are delivered (a test run's are only kept) |
| `RULES_POLL_SECONDS` | How often the policies' timers are checked, in seconds (docs/design/work-rules-syntax.md): a rule's time (2 days after it was created, before due, month end) fires at most this late |
| `HUNG_AFTER_MINUTES` | A step started and not finished (status start) this many minutes ago is hung: the policies' `When the case is hung` rules are told, once, and its Rationale says so |
| `PERFORMANCE_BY_PERSON` | Analytics (Dashboard ▸ Analytics, API v3 `/performance/people`) shows each person's figures (tasks done, working time, open) and each group's (tasks offered, how long they waited): `true` to turn on. Default off |
| `PERFORMANCE_GROUPS` | Groups, comma separated, who see Performance besides administrators and designers (the page and API v3 `/performance`) |
| `SECURITY_POLICY` | Security policies (docs/design/security-policies.md): unset, they are on when the models folder has `security/`; `default` turns them on with the built-in default policy; `off` turns them off |
| `SESSION_SECRET` | **A secret, required in production.** Secures sessions and CSRF tokens |
| `SIGNUP` | Signing up: `off` (no self-registration), `open` (an account at once) or `verify` (a 6-digit code sent to the address: the account gets its groups, `SIGNUP_GROUPS`, once it is typed in). Replaces `DISABLE_SIGNUP` and `SIGNUP_VERIFY_EMAIL`. Unset: open |
| `SIGNUP_GROUPS` | The groups a new account gets, comma separated (with `SIGNUP_VERIFY_EMAIL`, once verified) |
| `GOOGLE_CLIENT_ID` | Sign in with Google: the OAuth client id (Google Cloud, a Web application client whose authorized JavaScript origins name this site). The sign-in and sign-up pages then offer Google's button; an account with that email is signed in, or one is made with `SIGNUP_GROUPS` (none with `DISABLE_SIGNUP`). Unset: no Google sign-in |
| `READ_ONLY` | `true`: people use the server but can't change it. They start cases and complete tasks; the models, decision tables, policies, tests, roles, connectors, settings and users can't be changed, through a page or an API. For a public demo. See [Environments](environments.md#read-only) |
| `READ_ONLY_EXCEPT_GROUP` | With READ_ONLY=true: the group whose members may change the processes and the setup all the same (a public demo's developers, with an account no page lists). Unset: no one |

### REST APIs

| Setting | Means |
|---|---|
| `ADMIN_API_KEY` | **A secret.** Opens the administration API (`/admin/api`, `/admin/api2`) as an administrator with no security rules: it can also change models |
| `API_ACTING_USER_KEY` | **A secret.** Turns on `/api2/tasks`. Must differ from `API_KEY` |
| `API_IMPERSONATION` | `true`: `/api` acts as the user a call names (`userName`, or `options.userName`), with no security rules, as before 3.7. For integrations that need time to move to API v3 (`/api/v3`); goes at 4.0. Default off: the name is ignored, and the answer's `Warning` header says so |
| `API_KEY` | **A secret, required in production.** Runs processes |
| `API_RATE_LIMIT` | Calls a minute one address may make to the APIs (`/api`, `/api2`, `/api/v3`, the administration APIs); over it, `429`. Unset, no limit |
| `API_SERVICE_MODELS_OWNER` | Your application's account: the owner of the models it saves |
| `API_SERVICE_TENANT_ID` | Your application's account: its tenant |
| `API_SERVICE_USER_GROUPS` | The groups of that account, comma separated: what your application may do. Default SYSTEM (everything) |
| `API_SERVICE_USER_NAME` | The name your application's calls are recorded under, when it calls with the service key and not for one of its users. Default integration |
| `OUTBOX_MAX_ATTEMPTS` | The messaging add-on: how many times a message is delivered before it is given up (dead, kept with its error). Default `8` |
| `OUTBOX_POLL_SECONDS` | The messaging add-on: how often the outbox and the inbox look for work, in seconds. Default `5` |
| `INBOX_RACE_MINUTES` | The messaging add-on: how long a message that arrives before its receiver is waiting is tried again, in minutes. Default `10` |
| `OUTBOX_WEBHOOK_SECRET` | The messaging add-on: the secret that signs the webhooks it sends (`X-OWF-Signature`, an HMAC-SHA256 of the body). **A secret**; a route's own `<NAME>_SECRET` is read first |
| `ENDPOINT_LINK_DAYS` | The endpoints add-on: how many days a link to a person (a start, a completion) lasts unless asked otherwise. Default `14` |
| `ENDPOINT_BODY_KB` | The endpoints add-on: the largest request an endpoint takes, in KB. Default `256` |

### Models and connectors

| Setting | Means |
|---|---|
| `APP_CONTRACT` | The application's contract file: its roles, functions and pages. Unset, `app-contract.json` in the application's folder |
| `ELEMENT_TEMPLATES` | `on` offers the application's element templates (configured tasks) in the model editor and lists them on the Design page. Off by default: a preview, to be finished (docs/design/roadmap.md) |
| `CATALOG_URL` | The model catalog: an OWF catalog site (https://catalog.omniworkflow.com, the default), another server's address, or a folder with a `catalog.json`. Design ▸ Catalog browses and imports its models; set, this site is a try site: the catalog's "Modify and run in Try" opens a model here, and the model editor has Install and Add to catalog. Was `CATALOG_SITE_URL` for a try site |
| `CONNECTORS_ALLOW_HOSTS` | A comma list of the hosts connectors may call |
| `SECRETS_KEY` | **A secret.** Encrypts the secrets the server stores: each connector's own key (entered on Administration ▸ Connectors). Not a connector's credential. Required to give a connector a key, and keep it: backups need the same one. Before 3.7.5: `CONNECTORS_KEY`, still read |
| `CONNECTOR_CATALOG_URL` | The connector catalog to offer |
| `MODEL_HISTORY` | `false` keeps no saved versions of models |
| `MODEL_TESTS` | `false`: the model editor has no Test tab (a model's scenarios, run in the engine) |
| `EXTENDED_FORMS` | `false`: a form field's choices from a source (`owf:list`, `owf:lookup`) are not offered; the fields are plain ones |
| `FORM_RULES` | `false`: a form's rules (a field's type, its constraints, a list's choices) are not checked when a task is completed |
| `VERIFY_MODELS_ON_IMPORT` | `warn`, `enforce` or `off`, for models saved through the APIs |

### Email

| Setting | Means |
|---|---|
| `EMAIL` | Email: `off` (none sent: the default), `log` (none sent; each written to `emails.log`, or the file `EMAIL_LOG` names) or `send` (sent through the mail server, `SMTP_URL`, or Gmail). Replaces `EMAIL_ENABLE` |
| `EMAIL_FROM` | The address emails come from |
| `EMAIL_LOG` | The file `EMAIL=log` writes each message to, instead of `emails.log` |
| `SMTP_PASSWORD` | The mail account's password. A secret |
| `SMTP_URL` | The mail server and account: `smtp://<account>@<host>:587` (STARTTLS), or `smtps://<account>@<host>:465` (TLS from the start); an `@` in the account written `%40`. The password is `SMTP_PASSWORD`, never in it. Replaces `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` and `SMTP_USER`. Unset: Gmail, with `SMTP_USER` |

### Diagnostics

| Setting | Means |
|---|---|
| `API_TRACE` | A file: every API call (`/api`, `/api2`) and its answer, one JSON line each (when, how long, method, path, status, the kind of credential, the bodies cut at `API_TRACE_MAX` characters, default 4000, with passwords, keys and tokens masked). To see what a client, an AI agent, did. Off by default |
| `API_TRACE_MAX` | With API_TRACE: the most characters of a request or answer body kept. Default `4000` |
| `ENABLE_PROFILER` | `true` turns on the database profiler for queries |
| `MODELER` | `classic` uses the old model editor |

### Clients of the server

`bpmn-mcp` and `bpmn-client`'s command line read their own `.env`, from the folder they start in. An application's `.env` already works for them: they read `PORT`, `API_KEY` and `ADMIN_API_KEY` (above), and these.

| Setting | Means |
|---|---|
| `BPMN_ENV_FILE` | `bpmn-mcp` only: another file to read in place of `.env` |
| `HOST` | Where the server is. `HOST` defaults to `localhost` for `bpmn-mcp` |

### Old names, read until 4.0

A server still reads these, and says at its start which of them its `.env` sets and what replaces each. A new name set wins over its old one.

| Setting | Now | Means |
|---|---|---|
| `ALLOW_INSECURE_NO_AUTH` | `AUTH` | `true` allows `REQUIRE_AUTHENTICATION=false` in production |
| `REQUIRE_AUTHENTICATION` | `AUTH` | On unless set to `false` (`init` writes `true`). `false`: no sign-in on the pages, whoever reaches them is an administrator: for development only |
| `CATALOG_SITE_URL` | `CATALOG_URL` | A try site's catalog (https://…): the catalog it takes models from; its model editor then has Install and Add to catalog. Unset: neither |
| `MONGO_DB_NAME` | `DATABASE` | The database's name, when the URL has none |
| `MONGO_DB_URL` | `DATABASE` | The MongoDB database, or `memory` to try without one |
| `EMAIL_ENABLE` | `EMAIL` | true: this server sends email. Otherwise none is sent (EMAIL_LOG can still write them to a file) |
| `SCRIPT_SANDBOX_SERVICES` | `SCRIPT_SANDBOX` | With `SCRIPT_SANDBOX=true`: `true` lets sandboxed scripts call the application's services |
| `CONNECTORS_KEY` | `SECRETS_KEY` | **A secret.** `SECRETS_KEY`'s name before 3.7.5: still read when `SECRETS_KEY` is not set, with a warning to rename it |
| `DISABLE_SIGNUP` | `SIGNUP` | `true`: no self-registration |
| `SIGNUP_VERIFY_EMAIL` | `SIGNUP` | `true`: sign-up sends a verification email, and the account gets its groups only once it is verified |
| `DEMO_MODE` | `SITE_PROFILE` | `true` gives `TIMERS`, `SERVICE_TASKS`, `SCRIPT_SANDBOX` and `SCRIPT_SANDBOX_SERVICES` their public demo values, unless they are set |
| `SECURE_COOKIES` | `SITE_URL` | Cookies only over HTTPS, when something in front of the server handles it. Unset: on when `SITE_URL` is `https://` and `APP_ENV` is `production` or `test` |
| `SMTP_HOST` | `SMTP_URL` | The mail server, such as smtp.office365.com. Unset: Gmail, with SMTP_USER and SMTP_PASSWORD |
| `SMTP_PORT` | `SMTP_URL` | The mail server's port: 587 (STARTTLS) or 465 (TLS). Default 587 |
| `SMTP_SECURE` | `SMTP_URL` | TLS from the start (port 465). Unset: on for port 465, else STARTTLS |
| `SMTP_USER` | `SMTP_URL` | The mail account's user name |
| `HTTPS` | `SSL_CERT_PATH` | `true`: this server serves HTTPS itself, with `SSL_CERT_PATH` and `SSL_KEY_PATH` (not needed behind a proxy that does). Unset: on when `SSL_CERT_PATH` and `SSL_KEY_PATH` are both set |

## What `settings/config.ts` can hold

Anything in [Options](configuration.md#options), such as `definitionsPath`, `timers` and the server's components. Leave out what you don't change.

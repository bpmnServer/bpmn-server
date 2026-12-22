# Architecture

OmniWorkflow has three layers: a **host** that people and other systems talk to, an **engine** that runs processes, and a **core** of model and data handling that both of them use. The host and the engine can share a process or run apart, and the application's code always stays with the engine.

The host is the door: it signs people in, serves the pages, runs the **API** that every call goes through, and asks
the engine for every change to the engine's data ([Parts](#parts)). Moving the API beside the engine, and one host for
several tenants, are planned ([Planned: tenants](#planned-tenants)).

The engine runs the flow and nothing else. What is built on it, such as who works on each task, labels and form
lists, is an **add-on**, turned on when it's needed ([Add-ons](#add-ons)).

The **workflow pages and security** are one part of their own (the dashed box): sign-in, users and groups, and the
pages people work in. bpmn-web has a set, a skeleton to start from; your own application can be that part instead,
with the same server behind it, or inside it (a user manager: [Your application with the server inside](#your-application-with-the-server-inside)).
The **model editor** is a separate application, for designers.

## Parts

Every part has one owner, may use only what it lists, and runs in one zone and one process. There are two processes:
**A**, the host (bpmn-web), and **B**, the engine, with the application's code. In development and test they are one
process; with `ENGINE_AT` and `ENGINE_KEY` the engine runs in a process of its own ([Ways to run it](#ways-to-run-it)).

| # | Part | Owner | Uses | Must not use | Zone | Process |
|---|---|---|---|---|---|---|
| 1 | **Data store** | The operator runs it (MongoDB, SQLite); OmniWorkflow owns its interface | nothing | anything above it | Store | B |
| 2 | **Engine** | OmniWorkflow | the data store, through its interface; it calls 4 and 5 | add-ons, the API, the pages | Engine | B |
| 3 | **Add-ons' code** | Each add-on's author (OmniWorkflow for the eight bpmn-web ships); the admin turns it on (`app-config.json`) | the engine's events and registrations | other add-ons, the data store directly | Engine | B |
| 4 | **Delegates and services** | The app developer | the engine's execution | the data store directly, add-ons | Engine | B |
| 5 | **Scripts, conditions, policies and decisions (DMN)** | The modeler: they are part of the models | their context only (item, data, services) | anything else | Engine | B |
| 6 | **Models, read only** | OmniWorkflow owns the reader; the modeler owns the models | the models folder | writing anything (saves go through the API) | Host | A |
| 7 | **Instances, read only** | OmniWorkflow owns the reader; the engine owns the instances | the data store, a read-only view | writing anything | Host | A |
| 8 | **API** | OmniWorkflow | the engine, 6, 7; it fires `pre-query` and `pre-action` | the engine's internals | Host | A |
| 9 | **Model editor** | OmniWorkflow; each add-on owns its modules | the API, the add-ons' editor modules and manifests | the engine | Browser | A (served) |
| 10 | **Pages** | OmniWorkflow; each add-on owns its pages; the app developer owns custom pages | the API | the engine, the data store | Browser | A (served) |

**A is the door.** It signs the user in, serves the pages and the editor, and runs the API (8) with its readers (6, 7):
they read the store and the models folder from the host. Everything else of the engine's (instances, locks, the models'
index, connector keys and tests) A changes only by asking B ([Isolation](#isolation)).

**One writer for each kind of data.** Instances are written by the engine only. Models, with their policies and
decisions, by the modeler, through the API. `app-config.json` and the settings by the admin.

**An owner's code runs in its zone only.** The app developer's code (4) and the modeler's (5) run in the engine zone,
beside the engine. That code isn't OmniWorkflow's, so it is what isolation has to separate. Separating it from the
engine is planned work, apart from the add-ons.

**No part reaches into another's.** An add-on doesn't change the engine. A delegate doesn't write the store. A page
doesn't call the engine. A policy narrows a query in the API, before anything is returned: a page gets only what the
user may see.

**Security is two events, in the API.** Before a query of instances, items or start events the API fires
**`pre-query`** (`{ kind, user, query }`, kind: `instances`, `items` or `startEvents`; models are not narrowed by it). A
listener adds conditions, all of them ANDed with the built-in narrowing (the tasks offered to the user); a listener may
instead say who sees what in that narrowing's place (`replacesNarrowing`). An administrator's queries are not narrowed.
Before every action the API asks the user's one check for it (`canStart`, `canInvoke`, `canAssign`, `canRestart`,
`canFireEvent`, `canModifyModel`, `canDeleteModel`), which fires **`pre-action`** (`{ action, user, item }`); a listener
may refuse. A listener that fails refuses. With no listener (Policies off) the built-in rules apply: an admin, the
task's assignee or candidates.

**A tells B who is calling.** With the engine apart, A passes the user with each call, and each call carries the engine's
key (`ENGINE_KEY`, the `x-engine-key` header): B answers no call without it.

```mermaid
flowchart LR
  subgraph Internet["Internet"]
    People["Users<br/>browsers, mobile apps"]
    Others["Applications<br/>bpmn-client, bpmn-mcp"]
  end

  subgraph UIZone["Workflow pages and security: bpmn-web's, or your application's"]
    Sec["Sign-in, users, groups, sessions"]
    Pages["My work, task forms,<br/>start forms, instance page"]
    Sec --> Pages
  end

  subgraph Core["OmniWorkflow: secure"]
    subgraph HostZone["Host (A): the door"]
      REST["REST APIs"]
      Admin["Administration"]
      API["BPMNAPI<br/>each call as a user;<br/>pre-query, pre-action"]
      REST --> API
      Admin --> API
    end
    subgraph EngineZone["Engine (B): secure and isolated<br/>(ENGINE_AT, ENGINE_KEY)"]
      Engine["Engine<br/>executions, timers, decisions"]
      Code["Your code<br/>delegate, services, model scripts"]
      AddOns["Add-ons (app-config.json)<br/>Policies, Labels, Model Options, Extended Forms, AI Agents,<br/>Messaging, Action links, Item sync"]
      Engine --> Code
      AddOns -. "register for its events" .-> Engine
    end
  end

  subgraph DataZone["Data"]
    Store[("Workflow store")]
    Models["Models folder"]
  end

  subgraph EditorZone["Model editor: a separate application, for designers"]
    Editor["Editor, tests, history"]
  end

  People --> Sec
  Others -- "API keys" --> REST
  Pages == "as the signed-in user" ==> API
  API == "each change, with its user (ENGINE_KEY)" ==> Engine
  API -. "reads" .-> Store
  Engine --> Store
  Engine --> Models
  Editor -- "tested models, through Git" --> Models

  classDef outside fill:#f1f5f9,stroke:#64748b,stroke-width:1px
  classDef replace fill:#e0f2fe,stroke:#0369a1,stroke-width:2px,stroke-dasharray:6 4
  classDef private fill:#fef9c3,stroke:#a16207,stroke-width:2px
  classDef inner fill:#fffbeb,stroke:#a16207,stroke-width:1px
  classDef data fill:#ecfdf5,stroke:#047857,stroke-width:1px
  classDef design fill:#f5f3ff,stroke:#6d28d9,stroke-width:1px
  class Internet outside
  class UIZone replace
  class Core private
  class HostZone,EngineZone inner
  class DataZone data
  class EditorZone design
```

bpmn-web's pages call `BPMNAPI` in the host's process; your application's pages call the REST APIs. Either way, each
call acts as the signed-in user. In development the host and the engine are one process, with the same calls between
them. What changes when your application replaces the box: [From the skeleton to your application](#from-the-skeleton-to-your-application).

### Planned: tenants

*Planned, not built* (held past 3.8: [roadmap](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/roadmap-3.8.md)).
The design moves the API (8) and its readers (6, 7) into B, and makes A a router shared by every tenant, holding nothing
of a tenant's:

- **Routing:** A would find the tenant from the call's path, and sign the call to that tenant's B with its key.
- **Users:** A would own the login (one login reaching several tenants); each B its roles.
- **Processes:** one B for each tenant; later, a pool of B's, each tenant isolated inside.
- **Per tenant:** each tenant's custom pages and its `app-config.json` its own, in its B; A asking B which add-ons are
  on, for the menus and the editor.
- **Calls with no user:** A routing webhooks and incoming messages to the tenant's B like any call; a B with nothing to
  do stopping, and a wake-up starting it again when a timer is due.

Today there is one engine for every user; a user's `tenantId`, when it has one (the service account's is
`API_SERVICE_TENANT_ID`), narrows the cases and tasks they see.

## Who does what

| Part | Does | Doesn't |
|---|---|---|
| **Host** (`bpmn-web`), A | Serves the pages, the model editor and the REST doors. Signs users in. Runs the API: every read, narrowed by the policies (`pre-query`), and every action, checked (`pre-action`), each passed with its user to the engine. | Hold your code; run a process, a timer, a decision or a test. It asks the engine. |
| **Engine**, B | Runs processes, timers, decisions and tests. Holds your delegate and services, and the add-ons' engine parts. | Face users. Nothing but its host should reach it. |
| **Core** (`bpmn-server`) | Reads models, checks them, and stores data, for both of the above. | Depend on the web application. |
| **Add-ons** | What is built on the engine: who works on each task, labels, form lists, the editor's Test and History tabs. Each brings its engine part, its editor part and its pages. | Be called by the engine. An add-on registers for what it needs, and depends on no other add-on. |

Calls between the host and the engine carry JSON, in the same process or between processes. So code behaves the same in both setups, and a test that passes against one is testing the same calls as the other.

## Isolation

Each zone of the diagram trusts the one inside it, and only that one:

| Boundary | What crosses it | What guards it |
|---|---|---|
| Internet → host | Pages, the model editor, REST calls | Sign-in and sessions (bpmn-web's, or your application's through its user manager), CSRF, API keys and tokens, rate limits; every call then acts as a user, with that user's rights |
| Host → engine | Every call, with the user it is for: the reads and the writes of the engine's data (starting, completing, assigning, tests, locks, the models' index, connector keys and tests) | A private address (`ENGINE_AT`) and a key (`ENGINE_KEY`); nothing else reaches the engine. The API's checks (`pre-query`, `pre-action`) have decided what that user may see and do |
| Engine → your systems | What your services and connectors call | Your code, and the connectors' keys, which only the engine holds |

The engine runs your code: delegates, services, and the scripts in models. Kept in a process of its own, a script that loops or a
service that crashes stops the engine, not the pages. When it restarts, the waiting tasks and the timers are in the
store as they were; a step it was in the middle of is recovered from **Administration** (see
[Hung tasks](advanced.md#hung-tasks)).

The API runs in the host ([Parts](#parts)): the host reads instances, tasks and locks through
a read-only view of the store, and the models through model access,
which works on the models folder's files alone: it writes a model's files and a connector's file, and then tells the
engine, which keeps its own index of the models. Everything else of the engine's (instances, locks, that index, the
connectors' keys and tests) the host changes only by asking the engine; a write past it throws `ENGINE_ONLY`. The
host keeps its own users, sessions and API tokens. See
[engine-isolation.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/engine-isolation.md).

An application with its own operations on an instance (its bookkeeping, not a BPMN action) gives them to the engine
as **engine calls**, `start({ engineCalls: (server) => ({ 'app.x': async (...args) => ... }) })`, added to bpmn-web's
own. They run in the engine, under its lock; a host route asks for one by name, `web.bpmnServer.engine.call('app.x',
...)`. With the engine elsewhere, the same calls go to its `startEngineService(server, { calls })`.

The engine can also run as a user of its own, or in a container of its own, with only its private address open: what the
separation makes possible, not what a default install does.

## Add-ons

The engine runs BPMN and nothing else. Everything built on it is an add-on, and an add-on that's off isn't loaded: the
engine, the editor and the pages show none of it.

bpmn-web ships eight: **Policies** (with its parts Assignment, Notifications and Access Control), **Labels**, **Model
Options**, **Extended Forms**, **AI Agents**, **Messaging**, **Action links** and **Item sync**. What each is, its name
and whether it is on by default: [Add-ons on and off](integration-settings.md#add-ons-on-and-off).

**Which are on:** the application's `app-config.json`, set by the switches on the [Settings](integration-settings.md)
page. Its `addOns` changes the defaults: a name turns that add-on on as well, `-name` turns a default one off. With
no file (or no `addOns`), the five on by default are on, and Messaging, Action links and Item sync are off. A change applies when the
server restarts.

**How an add-on plugs in.** The engine never calls an add-on, and imports nothing of one. An add-on registers, as
the server starts:

- **for the engine's own events** (`start`, `assign`, `wait`, `end`, `process.end`, and the API's `pre-query`,
  `pre-action`), as any listener does. The Policies add-on decides who works on a task on `start`, through the engine's
  one step for it (`assign`), notifies on `assign`, and decides what a user may see and do on `pre-query` and
  `pre-action`;
- **where the engine has no event**, in the server's registrations: model checks, the names expressions read
  (`actors`), a form field's rules and choices.

An add-on depends on the engine only, never on another add-on's code (Item sync delivers through Messaging's adapters,
so it needs Messaging on). **The engine has no add-ons: the host houses them, and the
engine calls back** (3.8). Each has three parts: what the engine calls back (`bpmn-web/src/addons/<name>`, reaching the
engine only through the `bpmn-server` package), its editor part, a bpmn-js module (`bpmn-web/modeler/src/addons/<name>`),
and its pages. The host gives its add-ons to the engine it runs (`webConfiguration`); `bpmn-server` alone runs BPMN with
none ([Embedding: the add-ons](embedding.md#the-add-ons)).

**A model that uses an add-on that's off** keeps what it says. The engine ignores it, the model's checks warn
(`add-on-off`), and the model report shows it read-only. Each add-on's manifest (`addon.json`: the attributes and
elements it reads) is read whether it is on or off, so this works without loading the add-on.

**Isolation is the same.** The add-ons' engine parts run in the engine, with your code. See
[add-ons.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/add-ons.md).

## Why the door is on the host

The REST APIs are a public door, so they are where the other doors are guarded: sign-in, keys, rate limits, in one
place: the host. Behind it, every change is passed on, with its user, to the engine, and the host returns the answer.

*Planned:* the API itself, what a call may read and do, moving beside the engine, with a tenant's data and its
policies, so that the host holds none of them and one host serves every tenant ([Planned: tenants](#planned-tenants)).

The engine stays private because it runs code a model brings with it: only the host reaches it, never the internet.
And the public address is the host's: the engine can be restarted, moved or replaced behind it.

An application that embeds the engine (`BPMNServer.create`) has no HTTP API at all: it calls `BPMNAPI` in its own process.

## The UI and the API

The host has four doors, and they meet at one API:

| Door | Used by | Reaches the engine through |
|---|---|---|
| Pages: My work, task forms, the instance page | Browsers | API v3's operations (My work, starting a process), else `BPMNAPI`; as the signed-in user |
| The model editor's routes (`/model/...`) | The model editor in the browser | The core, for models, checks and history; `BPMNAPI` for runs and tests |
| REST: `/api/v3` | Other applications, your pages, AI agents | `BPMNAPI`, as the user a token (or your application's own credential) stands for, or as the service account (`API_KEY`) |
| REST: `/api`, `/api2`, `/api2/tasks` (frozen) | Older applications | `BPMNAPI`, as the key's service account or as the acting user |

The pages are becoming clients of API v3 like any other: My work and starting a process use its operations, in the
host's process, as the person API v3 would take; the other pages still call `BPMNAPI` directly. One contract to secure and to test,
and, once every page is on it, a UI that can run apart from the host. [API v3](api-v3.md) has the contract.

## From the skeleton to your application

bpmn-web is where an application starts, not necessarily where it ends. What your application does with each part:

| Part of bpmn-web | In your application |
|---|---|
| Sign-in, users and groups, the setup page | **Replaced** by your own: your sign-in, your user directory, your roles. The engine needs only each call's user and groups (`IUserInfo`); bpmn-web takes them from your user manager when it runs inside your application |
| My work, task forms, the start form, the instance page | **Replaced** by your pages, which call the REST APIs (or `BPMNAPI`, embedded). bpmn-web's are working examples to copy from |
| The engine, `BPMNAPI`, your delegate and services | **Kept**: this is what runs your processes |
| REST APIs | **Kept**, behind your application, on a private network |
| Administration | **Kept**, for your administrators, on the private network |
| Model editor, tests, Design dashboard | **Kept** as a stand-alone application for designers: a design server, whose tested models reach production through Git |

### Your application in control

Your application is the dashed box: it signs its users in and serves its own pages, and the rest of the diagram runs
on a private network behind it, with design off (`DISABLE_DESIGN=true`): the REST APIs, Administration and the engine.
In detail:

```mermaid
flowchart LR
  subgraph Internet["Internet: your users"]
    People["Browsers, mobile apps"]
  end

  subgraph AppZone["Your application: the public door"]
    AppGuard["Your sign-in, your users,<br/>your security"]
    AppPages["Your pages and forms<br/>task lists, requests"]
    AppGuard --> AppPages
  end

  subgraph Private["Private network: only your application and your staff reach it"]
    subgraph HostZone["bpmn-web in production: REST APIs and Administration (DISABLE_DESIGN=true)"]
      REST["API v3 (/api/v3)<br/>a token per user, or your credential<br/>API_KEY: the service account"]
      Admin["Administration<br/>for your administrators"]
      API["BPMNAPI<br/>each call as a user"]
      REST --> API
      Admin --> API
    end
    subgraph EngineZone["Engine process (ENGINE_AT, ENGINE_KEY)"]
      Engine["Engine<br/>executions, timers, decisions"]
      Code["Your code<br/>delegate, services, model scripts"]
      Engine --> Code
    end
  end

  subgraph DesignZone["Design server: bpmn-web, stand-alone, for designers"]
    Editor["Model editor, tests,<br/>Design dashboard"]
  end

  subgraph DataZone["Data"]
    Store[("Workflow store")]
    Models["Models folder"]
    AppDb[("Your database<br/>your users, your records")]
  end

  Git["Git<br/>models, tests, services"]

  People --> AppGuard
  AppPages == "server to server: start, list tasks,<br/>complete as a user, deliver messages" ==> REST
  AppGuard --> AppDb
  API == "writes" ==> Engine
  API -. "reads" .-> Store
  Engine --> Store
  Engine --> Models
  Code --> AppDb
  Editor -- "tested models" --> Git
  Git -- "released" --> Models

  classDef outside fill:#f1f5f9,stroke:#64748b,stroke-width:1px
  classDef data fill:#ecfdf5,stroke:#047857,stroke-width:1px
  classDef private fill:#fef9c3,stroke:#a16207,stroke-width:2px
  classDef public fill:#e0f2fe,stroke:#0369a1,stroke-width:2px
  classDef inner fill:#fffbeb,stroke:#a16207,stroke-width:1px
  classDef design fill:#f5f3ff,stroke:#6d28d9,stroke-width:1px
  class Internet outside
  class AppZone public
  class Private private
  class HostZone,EngineZone inner
  class DataZone data
  class DesignZone design
```

- OmniWorkflow signs nobody in here: it trusts the user your application names, because your application holds its
  keys. Keep the keys on your application's server, and bpmn-web where only your application and your staff reach it.
- Your application starts a process **for** one of its users, and lists, claims and completes their tasks, through
  [API v3](api-v3.md): a token for each user (`POST /api/v3/tokens` with the service key), so every call acts as that
  person under the models' rules. The user is the case's initiator, and each task comes with its form. The service key
  alone acts as the service account, for system work. [Integrate an existing application](integrate.md) has the steps.
  `/api` and `/api2/tasks` still work and are frozen.
- Designers work on a design server of their own. A model reaches production as a file, tested, through Git: see
  [Release](tutorial/release.md).

### Your application with the server inside

Your application and bpmn-web are one server: bpmn-web runs in your application's process, with your routes and pages
mounted in it, and **your application signs people in**. bpmn-web keeps no users, sessions or credentials of its own:
it takes the person from your application's **user manager**. Your pages show the workflow pages (My work, the
Workbench, the model editor, Administration) in your own layout, and your models call your application's API through a
connector. `apps/hrdemo` is this setup: an HR application with the server in it.

```mermaid
flowchart LR
  subgraph Internet["Internet: your users"]
    People["Browsers, phones"]
  end

  subgraph AppProcess["One server: your application, with bpmn-web in it"]
    subgraph AppZone["Your application"]
      UM["Your user manager<br/>sign-in, users, roles, sessions"]
      AppPages["Your pages, your layout<br/>the workflow pages inside it,<br/>a To do panel"]
      AppApi["Your REST API<br/>your records"]
    end
    subgraph HostZone["bpmn-web"]
      WfPages["Workflow pages<br/>My work, task forms, Workbench,<br/>model editor, Administration"]
      V3["API v3<br/>as the person your user manager names"]
      API["BPMNAPI<br/>each call as a user"]
      WfPages --> V3
      V3 --> API
    end
    subgraph EngineZone["Engine"]
      Engine["Engine<br/>executions, timers, decisions"]
      Code["Your code, connectors"]
      Engine --> Code
    end
  end

  subgraph DataZone["Data"]
    AppDb[("Your database<br/>users, sessions, records")]
    Store[("Workflow store")]
    Models["Models folder"]
  end

  People --> UM
  UM -- "req.user, its session" --> WfPages
  UM -- "apiUser" --> V3
  AppPages -- "tasks, as the person" --> V3
  UM --> AppDb
  API == "writes" ==> Engine
  Engine --> Store
  Engine --> Models
  Code -- "connector, its own key" --> AppApi

  classDef outside fill:#f1f5f9,stroke:#64748b,stroke-width:1px
  classDef data fill:#ecfdf5,stroke:#047857,stroke-width:1px
  classDef public fill:#e0f2fe,stroke:#0369a1,stroke-width:2px
  classDef inner fill:#fffbeb,stroke:#a16207,stroke-width:1px
  class Internet outside
  class AppProcess,AppZone public
  class HostZone,EngineZone inner
  class DataZone data
```

**Who signs people in: your user manager.** bpmn-web asks one thing of your application, an `IUserManager` given to
`start({ userManager })` (`packages/bpmn-web/src/userAccess/IUserManager.ts`):

| Method | It does | When |
|---|---|---|
| `init(app)` | your sessions, and on each request `req.user` (the person: `userName`, `userGroups`) and `req.isAuthenticated()` | First, before bpmn-web's middleware |
| `setup(app)` | `/login` and `/logout`, your own pages or sending people to them | After bpmn-web's middleware, before its routes |
| `apiUser(req)` (optional) | who a call to API v3 is from, by your own credential (your session, your token), or `null` | Each call to `/api/v3` |
| `listUsers()` (optional) | your people and their groups, for "who may" on the instance page and in API v3 | When a page or a call asks who may |
| `mayViewWorkload(asker, of)` (optional) | whether `asker` may see a person's or a team's workload (`GET /api/v3/workload`): `true`, `false`, or nothing to say | Each workload call |

- **Your roles become groups.** The groups `req.user` carries are what the models name: a lane, a task's candidate
  groups, `ADMIN` and `DESIGNER` for administering and designing. The HR demo's roles give `Employee`, `Manager`,
  `HR` and `ADMIN`.
- **Your application issues the credentials.** API v3 takes the person your `apiUser` names, and bpmn-web issues no
  tokens of its own: `POST /api/v3/tokens` and `POST /api/v3/handoffs` answer `409 TOKENS_ELSEWHERE`. The exception is a person's link for their AI agent (`/ai/key`):
  your sign-in says who they are, bpmn-web issues the link, and API v3 takes it. The service key (`API_KEY`) stays,
  for server-to-server calls. Signing out of your application signs out of the workflow pages too: they have no
  session of their own.
- **Calls with your session cookie are checked for another site.** When the credential `apiUser` reads is a cookie, API
  v3 refuses a call that changes something from another site (`403 CROSS_SITE`, by the browser's `Sec-Fetch-Site` and
  `Origin`). Your own routes under `/api` are not checked by bpmn-web: check them the same way (bpmn-web exports
  `crossSiteWrite`), and keep the session cookie `SameSite=Lax` or `Strict`.
- **bpmn-web manages no users.** No setup page at the first start, no sign-up; Administration and `/api/v3/users` say
  your application manages them. bpmn-web's own sign-in is its default user manager, unchanged.
- **The engine is unchanged.** It needs only each call's `IUserInfo`: task assignment is by name and group, checked
  against that person. Finding people (a group's members, an email) is your application's, in its delegate.

**Your pages and the workflow pages, one site.** Your routes are mounted in bpmn-web's server (`start({ routes })`),
before its own, so your pages, your API and the workflow pages share one address and one sign-in:

- The workflow pages open inside your layout, in a frame of the same site: framed so, a page leaves out its own menu
  bar (the browser says it is framed, on HTTPS and localhost; its body has the class `framed`). The HR demo's sidebar
  has a Workflow section, and `/hr/workflow/<page>` shows bpmn-web's `<page>`.
- Your pages call API v3 with the person's session: the HR demo's **To do** panel lists their tasks (assigned to them,
  available to them, recently done) on every page, and opens a task's form.
- A task or a start event can name one of your pages instead of its fields: its form key is the page's address
  (`camunda:formKey="/forms/assignment"`, a path on the same host or a full URL). OWF sends the person there with
  identifiers only (`?instance=&item=`, or `?process=&start=`, and `returnTo`), and your page reads and completes the
  task through API v3: [Your own forms](integration/integration-guide.md#a9-your-own-forms-optional).

**Your models call your application.** A connector, made from your API's OpenAPI document, is how a model reaches your
records: the HR demo's `hr` connector (Assign Employee reads an employee and creates an assignment). It calls with a
key of its own (`HR_SERVICE_KEY`, kept encrypted with `SECRETS_KEY`); your API takes that key or a signed-in
person, and nothing else.

The design: [host-users.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/host-users.md).

### Embedded

Your application holds the engine in its own process, with no HTTP between them: your pages call `BPMNAPI`.

```mermaid
flowchart LR
  subgraph Internet["Internet: your users"]
    People["Browsers, mobile apps"]
  end

  subgraph AppZone["Your application's process: the public door, and the engine in it"]
    AppGuard["Your sign-in, your users,<br/>your security"]
    AppPages["Your pages and forms"]
    API["BPMNAPI<br/>each call as a user (SecureUser)"]
    Engine["Engine<br/>executions, timers, decisions"]
    Code["Your code<br/>delegate, services, model scripts"]
    AppGuard --> AppPages
    AppPages -- "in-process calls" --> API
    API --> Engine
    Engine --> Code
  end

  subgraph DataZone["Data"]
    Store[("Workflow store<br/>MongoDB, SQLite or memory")]
    Models["Models folder"]
    AppDb[("Your database")]
  end

  People --> AppGuard
  API -. "reads" .-> Store
  Engine --> Store
  Engine --> Models
  Code --> AppDb
  AppGuard --> AppDb

  classDef outside fill:#f1f5f9,stroke:#64748b,stroke-width:1px
  classDef data fill:#ecfdf5,stroke:#047857,stroke-width:1px
  classDef public fill:#e0f2fe,stroke:#0369a1,stroke-width:2px
  class Internet outside
  class AppZone public
  class DataZone data
```

The simplest, and the least isolated: a model's scripts run in your web application's process. `bpmn-server` alone has no
add-ons, so assignees, candidates, lanes, policies and labels do nothing until you give it bpmn-web's: see
[Embedding the engine](embedding.md#the-add-ons).

### The four setups, side by side

[Integration, step by step](integration/integration-guide.md) calls the second *inside your server* (its section A)
and the third *remote* (section B); [Embedding the engine](embedding.md) is the fourth.

| | Public door | Who signs users in | Workflow pages | Model code runs |
|---|---|---|---|---|
| bpmn-web's pages and security | bpmn-web | bpmn-web | bpmn-web's | In the engine's process, private |
| Your application with the server inside | Your application, bpmn-web in its server | Your application (its user manager) | bpmn-web's in your layout, and yours | In the engine's process |
| Your application in control | Your application | Your application | Yours, through the REST APIs | In the engine's process, private, behind bpmn-web |
| Embedded | Your application | Your application | Yours, through `BPMNAPI` | In your application's process |

## Ways to run it

| Setup | Host | Address | Engine | Set with |
|---|---|---|---|---|
| **Development and test** | 1 | 1 | 1, in the host's process | Nothing: this is the default |
| **Production** | 1 | 1 | 1, in its own process | `ENGINE_AT`, `ENGINE_KEY` |
| **Design only** | 1 | 1 | None | `ENGINE_AT=none` |

[Installation](setup.md#ways-to-run-it) has the settings for each one.

Your application can also embed the engine with no host at all, using `new BPMNServer(...)` or `BPMNServer.create(...)`: see [Embedding the engine](embedding.md).

## Users

By default only signed-in users use a server. `GUEST_ACCESS` lets a visitor who is not signed in see the model catalog
(`true`), or design (`designer`) or look as a designer does (`viewer`); `REQUIRE_AUTHENTICATION=false` turns sign-in off
for development, and whoever reaches the pages is then an administrator ([Settings](settings.md)). Each person has an account, and their groups decide what they can do: see
[Security](security.md). The accounts are bpmn-web's own (its default user manager), or your application's when it
signs people in ([Your application with the server inside](#your-application-with-the-server-inside)).

## Tests

Every test runs in the engine, including one started from the model editor. The host passes the test to the engine and shows the results, so a test runs your real delegate and services the way a real process does.

Tests are Gherkin `.feature` files beside their models. A scenario's last run is its test instance in the database, tagged with its process and scenario. See [Testing and debugging models](testing.md).

## Where things are kept

| What | Where |
|---|---|
| Models, decisions, their tests and version history | Files in the models folder (`DEFINITIONS_PATH`) |
| Which add-ons are on | The application's `app-config.json` |
| The policies | The models folder's `policies/<Name>.rules` (with their `.rules.feature` tests), `common.rules` and `policies/vocabulary.json`; the decision tables of before in its `assignment`, `security`, `notification` folders |
| Connectors | Files in the models folder's `connectors` folder (`connectors/<id>.connector.json`); their keys, encrypted, in the workflow store |
| Instances, tasks, locks and test runs | The workflow store |
| Users and sessions | bpmn-web's: the workflow store, beside the instances (MongoDB, SQLite or memory). Your application's, with its user manager: your database |
| Your business records | Your own database. A process keeps an identifier and calls your services |

## Packages

| Package | Is |
|---|---|
| `bpmn-server` | The engine and core: its events and registration points, no add-ons |
| `bpmn-web` | The host, and the add-ons (`src/addons/`): what the engine calls back, their editor parts and pages |
| `bpmn-client` | A REST client, for another Node.js application |
| `bpmn-mcp` | Connects AI clients to a running server over MCP. `npx bpmn-server init` installs it |

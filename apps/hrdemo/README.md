# HR demo

The HR application of a professional services firm (employees, departments, clients, projects, assignments,
performance reviews) with BPMN Server (owf) installed in it: one server has the HR pages and API, and the workflows that
call them. The HR data is fictional and in memory: every start begins from `server/data.js` again.

```
npm install
npm start          # builds the HR pages, then http://localhost:3100
```

Open http://localhost:3100: the demo's home page explains it and lists its accounts (password `demo1234`).

| Address | What |
|---|---|
| `/hr/welcome` | the home page (where `/` and `/hr/` go before signing in); `/hr/login` signs in |
| `/hr/` | the HR pages: Dashboard, Employees, Performance Reviews, Clients, Projects, Assignments; Users and My Account |
| `/hr/analytics` | how the workflows are doing, for HR Administrators and Managers (below) |
| `/hr/workflow/...` | BPMN Server's pages in the HR layout: the Workbench, My Work, Design, Administration, Integration |
| `/` (signed in) | BPMN Server's pages on their own |
| `/api/hr/...` | the HR REST API; `/api/hr/openapi.json` describes it |

The HR pages show owf's pages too: the sidebar's **Workflow** section (Workbench, My Work, Design, Administration, Integration) opens
them in the HR layout, at `/hr/workflow/<owf address>` (`src/pages/Workflow.jsx`), with owf's own menu
bar hidden. Moving inside them keeps the address in step, so a refresh or a link opens the same page.

Each shows only to whoever may open it, as BPMN Server says (`/api/v3/me`): the Workbench to administrators and
designers, Design and the model editors to designers, Administration to administrators (here the HR Administrator,
group ADMIN), Integration (the settings of the connector, the policies, notifications, the API) to both. Everyone has My Work and their tasks. An address they may not open goes to My Work
(`mayOpenWorkflow`, `src/auth.jsx`); BPMN Server refuses those pages to them anyway.

The environment (`APP_ENV`, `APP_ENV_LABEL` in `.env`) shows in the sidebar, as BPMN Server's pages show it. For a public
demo, `READ_ONLY=true`: visitors start cases and complete tasks, but the processes, the settings, the users and their
passwords stay as they are (docs/docs/environments.md).

The notification policy `LeaveNotices` tells the approver and the employee. The workflows hand each notification to
the delegate's `notify`, which keeps it in the HR application's own database: table `notifications` of `data/hr.sqlite`
(`server/notifications.js`). BPMN Server keeps its own record of every one, delivered or not: **Notifications**, under
Workflow, lists those to you (all of them for an administrator), and a case's page lists its own.

The models (`workflow/processes/`) call the HR API through the connector `hr`, made from `/api/hr/openapi.json` and
pointed at this server at every start, with the key `HR_SERVICE_KEY`. Assign Employee's assignment shows on the HR
pages.

## OrangeHRM

The HR demo can also read the employees of an [OrangeHRM](https://www.orangehrm.com/) 5 server, such as the one the
OrangeHRM sample runs with Docker (`C:/mde/ws/orangeHRM`, http://localhost:8080, 40 sample employees). OrangeHRM's API
takes OAuth2 tokens that expire after 30 minutes, and each refresh replaces the refresh token; a connector holds one
fixed key. So the HR application keeps the tokens and refreshes them (`server/orangehrm.js`), and the workflows call
it through the connector `orangehrm` with a key of their own, as they call the HR API:

- `GET /api/orangehrm/employees?search=&limit=&offset=` and `GET /api/orangehrm/employees/{empNumber}`: the employees,
  flat (name, job title, department, status, supervisors). A person signed in to the HR application, or the key
  `ORANGEHRM_SERVICE_KEY` (header `x-orangehrm-key`); its document, `/api/orangehrm/openapi.json`, is open.
- The model **OrangeHRM Employee** looks one up by its employee number; one OrangeHRM does not have ends at
  *Not in OrangeHRM*. Its scenarios need OrangeHRM, so `npm test` skips them (`@integration`); *Run all* in the model
  editor runs them.

To set it up: authorize an OAuth client in OrangeHRM with the sample's `oauth-callback.mjs` (its README), which writes
the tokens to the sample's `.env`; then in this `.env`:

```
ORANGEHRM_ENV_FILE=C:/mde/ws/orangeHRM/.env    # the file with the OAuth client and its tokens
ORANGEHRM_SERVICE_KEY=<a key of your own>       # the key the workflows call /api/orangehrm with
#ORANGEHRM_URL=http://localhost:8080            # OrangeHRM's address
```

A refresh writes the new tokens back to that file, so the sample's scripts and the HR demo share them. Without these
settings there is no `orangehrm` connector, and `/api/orangehrm` says it is not set up. When OWF's connectors learn to
refresh OAuth2 tokens themselves, the connector can call OrangeHRM directly.

## Resource Planning (OR-Tools)

`/hr/planning` (under Work; Managers and HR), from `C:/bp/or-tools/design.md`: who does how many hours of the open work,
on which days. The work is the workflows' open steps (their case's project and part) with their **estimates**; the people
are HR's, with their **skills** and **working calendars** (holidays, part-time, absences). *Generate Plan* asks the
OR-Tools service (Minimum Cost Flow) for a plan: the hours by person and day, what could not be placed, the solver's
status; nothing is kept until *Approve and Apply*, which writes the assignments; a replan moves the unlocked ones and
keeps the locked; a plan made before the assignments changed is refused (plan again). A step's BPMN assignee is not
changed by it: allocation is not permission.

- The tables are JSON (a prototype): the seeds in `server/planning/` (skills, employee skills, calendars and absences,
  estimates, assignments), the working copy in `data/planning/` (made from the seeds the first time; `PLANNING_DATA` names
  another folder). Edit the estimates or calendars there and plan again.
- The solver: `PLANNING_URL` (default `http://127.0.0.1:8095`), the Python service in `C:/bp/or-tools/solver`
  (`.venv/Scripts/python solver/service.py`). Not running: a simple built-in planner stands in, and the page says so.
- Tested: `server/planning/*.test.mjs` (the planner, with the built-in solver); the solver's own acceptance tests in
  `C:/bp/or-tools/solver/test_solve.py`.

## Its models

HR's own: Leave Application, Assign Employee, employee-onboarding, Scope Approval, Deliver Work Package; and the hr
connector's samples (List Employees, Retrieve Employee, get Employee), GitHub repository and OrangeHRM Employee (above). The generic samples (Hello,
Buy Used Car, Business Rules) are the sample application's (apps/testSampleApp), not here.

## HRDemo on a public server, with its developer

As demo.omniworkflow.com runs it: `READ_ONLY=true` (visitors start cases and complete tasks; the models, the settings,
the users stay as they are) and `READ_ONLY_EXCEPT_GROUP=DEVELOPER` with `HR_DEVELOPER_USER` and `HR_DEVELOPER_PASSWORD` in
`.env`: an account made at start (its password brought in line with `.env` each time), never on the home page, that
administers and designs, and may change the models, the settings and the dashboards like a developer of the application.
Keep its name and password in the server's `.env` only.

## The new design (OWF's 3.9 shell)

http://localhost:3100/ui/ (after signing in): the HR pages and OWF's new ones in one menu, the HR pages without their
own sidebar; only the new pages (`ui-shell.json`: `classic: false`). People (Dashboard, Employees, Reviews), Projects
(Projects, Clients, Assignments), then Work (OWF's new Tasks and Cases, and HR's Workload and Analytics), Design (the
Workbench, Testing: designers) and Operations (Administration: administrators). Edit `ui-shell.json` to change it.
Signing in lands there, and an HR page opened by itself (a bookmark, an old link) opens inside it, so the menu and the
way back are the same everywhere.
The Task List there is by project too (`scope`: from each case's `projectId` and `partId`, the tree from
`/api/hr/scopes`): a *Project work* queue, a Project filter (the breakdown as a tree), a Project column, *By part*.

## Project work

From the Project Work prototype (bpmn-internal `prototypes/project-work`), with the real server: a project's **breakdown**
(its parts), the **resources** that do its work (people, teams, groups) and who is **responsible** for each role on each
part. All of it is the HR application's (`server/projectWork.js`, in memory with the rest); the workflows ask it.

- **On a project's page** (`/hr/projects/PRJ-001`), *Project work*: the breakdown on the left; for the part chosen, who is
  responsible for each role (Business Owner, Project Manager, Delivery Team, Reviewer), *set here* or *inherited from* a
  part above or the project; one set lower overrides it, and one may apply to its own part only (Go-live's Business
  Owner). *Start work* starts a process on that part; the teams on the project, their lead, members and responsibilities.
- **The processes:** *Scope Approval* (the Business Owner approves, the Project Manager plans) and *Deliver Work Package*
  (the Delivery Team designs, builds and tests, in any order; the Reviewer reviews, a rework goes back to the team; the
  Business Owner accepts). Each step names its role (`role`, an input parameter); the assignment policy **ProjectRole**
  (`assignment/ProjectRole.dmn.xml`) asks the HR application who is responsible for it on the case's part
  (`appServices.responsibleFor(projectId, partId, role)`): a person is the step's assignee; a team is offered it as the
  workflow group `team:<id>`, which its members have (`server/userManager.js`); a group, the group; no one, any manager.
  The prototype's ad hoc sub-process is a parallel split here: the ad hoc sub-process's completion is for a later release.
- **Try:** as `sarah.chen`, Projects › Core Banking › *Web front end* › Start *Deliver Work Package*; as `lisa.wang` (the Web
  Team's lead) Design, Build and Test are in her To do, offered to her team (`priya.sharma` too); then the Review is
  `maria.garcia`'s, and the acceptance `sarah.chen`'s. The project's people (`james.morgan`, `maria.garcia`,
  `lisa.wang`, `priya.sharma`) are made at start when missing, with the demo's password.
- `GET /api/hr/projects/:id/work`, `/api/hr/projects/:id/responsible?part=&role=`, `/api/hr/teams`; tested by
  `server/projectWork.test.mjs` and the two processes' `.feature` files.

**Workload** (`/hr/workload`, under Workflow; HR Administrators and Managers): all teams at once (a row each, with the
totals; a row opens that team), or one team's or one person's open work, from
BPMN Server's `GET /api/v3/workload`: open, claimed, not claimed, by due band, waiting longest, started and completed by
week, a team's by member; in tasks (the workflows know no effort). The Project work card shows each team's count. Who
may see whose: the HR application's user manager (`mayViewWorkload`: Managers and HR, anyone's).

## Analytics

**Analytics** (`/hr/analytics`, under Workflow in the sidebar) is the HR application's own page about its workflows,
for HR Administrators and Managers: the cases, how many are running, how long a case takes from start to done, the cases
by process, those started each of the last 14 days, the leave requests approved, rejected and open, and the tasks
waiting, the longest first. It asks BPMN Server's API for the cases this person may see (`/api/v3/instances`, and each
running or leave case's details for its waiting tasks and its outcome), and counts them itself (`src/analytics.js`,
tested by `src/analytics.test.mjs`): the workflow server answers cases, the application decides what to count. Test
runs are not counted.

## Signing in: the HR application's

The HR application has its own users, sessions and sign-in page (`/hr/login`); BPMN Server keeps none, and takes the
person the HR application signed in (`server/userManager.js`, bpmn-web's `IUserManager`: `start({ userManager })`).

- Its users and sessions are in `data/hr.sqlite` (`HR_DATA`); passwords hashed. HR Administrators manage them on the
  Users page; everyone changes their own password on My Account.
- A role gives the workflow groups: HR Administrator `Employee`, `HR`, `ADMIN`; Manager `Employee`, `Manager`; Employee
  `Employee` (Leave Application's lanes are these groups).
- The workflow API (`/api/v3`) takes the HR session too (`apiUser`): BPMN Server issues no tokens or AI links here.
- The first start makes the demo's accounts, `admin`, `sarah.chen`, `michael.brown` and `david.kim`, with the password
  `HR_DEMO_PASSWORD` (default `demo1234`). The home page (`/hr/welcome`, where `/` goes before signing in) shows them;
  `HR_DEMO_ACCOUNTS=false` hides them.

## The folder

| | |
|---|---|
| `index.ts` | starts the server: BPMN Server, with the HR application's sign-in, API and pages in it |
| `server/` | the HR application: `routes.js` (its API and the connector), `userManager.js` and `users.js` (its sign-in, users and sessions), `data.js`, `pages.js`, `openapi.json` |
| `src/`, `index.html`, `vite.config.js` | the HR pages (React), built into `dist` |
| `data/` | the HR users and sessions (`hr.sqlite`); not in git |
| `workflow/` | everything of the workflows: `processes/` (the models and their tests), `settings/config.ts`, `delegates/` (the delegate, its services and variables), `connectors/` (the element templates), `test/` (runs the models' tests) |
| `.env` | the settings: `PORT` (3100), the database (`MONGO_DB_URL`, `mongodb://localhost:27017/hrdemo`), the keys |

## Commands

- `npm start`: build the HR pages and start the server.
- `npm run setup`: the settings step by step, then prepare the database.
- `npm test`: the models' tests, in memory (the `hr` connector answers them from its own answers: `APP_ENV=test`), then
  the HR server's sign-in tests (`npm run test:server`: with `READ_ONLY=true`, no user or password changed).
- `npm run dev`: the HR application on its own, nothing else needed: http://localhost:5173/hr/, the pages (changes shown
  as they are saved) and the HR API. With `HR_API=http://localhost:3100`, the API of the running server instead, with
  the data the workflows see.
- `npm run hr`: the HR application alone, without BPMN Server, on `HR_PORT` (default 3101).
- `npm run cli`, `npm run mcp`, `npm run verify`: the console, the MCP server, a check of the models.
- `npm run demo:video`: records a read-only My Work and Leave Application process-guide walkthrough to `scripts/out/`.

BPMN Server comes from this repository's packages (`file:../../packages/...`), so it runs the code as built here
(`npm run build` at the root). This application is separate from `apps/sampleApp`: it shares no code or data with it.

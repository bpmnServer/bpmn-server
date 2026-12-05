# The 3.9 product UI: how it is built

Status: **agreed 2026-12-04, being built** on branch `3.9`. The specification is the OWF Product User Interface
Specification (three environments, seven primary pages); the prototype is bpmn-internal `prototypes/product/`.

## How

- **One shell beside today's pages**, at `/ui/` (bpmn-web `routes/ui.ts`, files in `packages/bpmn-web/ui/`): plain HTML,
  CSS and ES modules, no framework, no build, as the prototypes are. The menu has the three environments; a place not
  in the shell yet opens today's page (marked ↗). Today's pages stay as they are until their page here replaces them.
- **A page in three steps**: (1) the page and a sample file, `ui/fixtures/<page>.json`, reviewed (`/ui/?fixture`);
  (2) that shape becomes the server's answer, `GET /ui/data/<page>`, as the person signed in may read it (a thin layer
  over what the API and the dashboards already do); (3) the page reads the server. The sample stays: browser tests and
  screenshots use it, and a test checks the two have the same shape.
- **OWF's own pages first** (design, testing, operations); the business users' (Tasks, Cases, Analytics) later. *Performance* is called **Analytics** (2026-12-04).

## The Design Workbench: one tree, its views

The application's artifacts as a tree (processes, policies, decisions, connectors, application integration: APIs,
roles, pages), and views of them over the same tree: **Testing**, **Lifecycle**, **Documentation**, **Reviews**. The
node chosen is the scope: what is shown, and what is run. The menu's *Testing* is the Workbench in its Testing view
(`#workbench?view=testing`): no second page. The tree's counts are the view's (failed tests in Testing).

**Testing** (built): every model's scenarios, decisions' tests and rules policies' tests (`testing/suite.ts`, which the
Design dashboard's Run uses too), each under its artifact with its last result; Run (a node's or one test), Why (the
failure, its case), the runs kept with the version and environment.

**Lifecycle** (built, the Workbench's first view): each artifact's design, develop, test, document and review, worked out
from what exists: a model's check (its problems: Design; those about services, connectors and scripts: Develop), its
tests, its description; a policy's problems and tests; a decision's tests. A matrix (artifacts by step) or a board
(not started, in progress, needs attention, done); a step's evidence and where to work on it. Review is "not started"
until Reviews is built.

**Reviews: held (decided 2026-12-04).** Not a store of OWF's own: the MDE Workbench (mde/tools) has review sessions
(`work/reviews/<id>.json`: a scope, a baseline and a target git commit, each file's status and note), git as the
version history, diffs and annotations; OWF would read and write those, its tree choosing the scope, and a model's
documentation as markdown beside it so a reviewer reads it. Open when it is taken up: a scope of files (MDE's are
folders), the application folder as the MDE root, `work/reviews/` (the service) or `work/current/reviews/` (the method).

## Administration

**Built** (`#admin`, administrators): is the running system well, and what to do when not. The server, the cases by
status, the steps that failed (run again), those left started (invoke again), the outbox's failures (send again,
discard), the instance locks (release), the users and connectors; logs, the console and restarting stay on today's page.
`GET /ui/data/admin`, `POST /ui/data/admin/action`, `fixtures/admin.json`.

## Tasks

**Built** from the Tasklist prototype (`ui/tasks/`, framed in the shell as Tasks): its page as it is, reading
`/ui/tasks/data/tasklist.json` (the person's waiting and completed tasks, each with its form, instructions and case, in
the sample's shape; `fixtures/tasklist.json` with `?fixture`), and sending what is done there to the server
(`serverSync`): completed with its form, claimed, released, assigned, a process started; then reading the tasks again.
As the person, through API v3's operations. Not yet the server's: views saved (localStorage), the collaboration
(sharing, comments, attachments), a case's labels and instructions per process.

## Cases

**Built** (`#cases`): the filters across the top, as the Tasklist's (the status as chips; a search, the process, when it
started, my cases, test runs; kept in the address), the cases the person may see as a list as the Tasklist's: its
columns chosen (case, process, status, started, ended, took, id), sorted by a heading, resized by its edge, folded to a
rail while a case is read (auto-hide); only the list scrolls (a page at a time; the status, the process and mine asked
of the server, the rest the page's), the one chosen on the right: its 3.8 page (`/instanceDetails`),
framed at its whole height (the page scrolls, not the frame), with its diagram, timeline and rationale, data, tasks and actions. `GET /ui/data/cases`, `fixtures/cases.json`.
The case page now draws no menu bar when this server frames it, as the others.

## Today's pages in the shell

**Settings** and the places not rebuilt yet (Analytics, the Playground, the model catalog, notifications)
open **framed in the shell** (`#frame?to=/dashboard/settings`, `pages/frame.js`): a page of this server framed by it draws
no menu bar of its own (userAccess/pages.ts), so the shell's menu stays; where it goes inside is kept in the address,
and *Open by itself* leaves the shell. Only this server's paths are framed. A place is rebuilt in the shell when it
needs to be; until then it is today's page.

## Not yet

The old-style policies (assignment, security, notification decision tables) are not in the tree; connectors and the
application's APIs have no tests here yet; a run's evidence (screenshots, commit) is the version and environment only.

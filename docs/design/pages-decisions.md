# The pages: decisions made while prototyping

Every UI decision the product owner made in the catalog prototype (bpmn-internal `prototypes/catalog`, 38 commits,
2026-12-05 to 2026-12-07), as it finally stands. Where a later decision replaced an earlier one, only the later is here
(the earlier noted). Each line: an id, the decision, the prototype commit. All **agreed**; none has an automated test
yet. The product's pages (`packages/bpmn-web/ui/page/`) are the prototype's code, byte-identical (2026-12-07), so each
holds there; a change to the pages is checked against this list (bpmn-internal `work/prototyping.md`).

New decisions are added here as they are made.

## The task list (Tasks): its decisions (agreed first, 2026-12-03 to 2026-12-05)

The Tasklist prototype (bpmn-internal `prototypes/tasklist`, 34 commits) as the product has it: `packages/bpmn-web/ui/tasks/`
(`tasklist.js`, `collaboration.js`), the shell's **Tasks**, on the person's tasks from the server (a2e17c3f), what is done
there sent back (completed, claimed, released, assigned, started) and read again; `?fixture` its sample. Gathered from the
prototype's README and commits and the product's since (2026-12-07). Not yet a page of blocks: its own panels and
layout, until the open question of layers is settled.

### Views and filters

| Id | Decision | Commit |
|---|---|---|
| T1 | **Views** are whole pages, named, in the toolbar's **View** list (Default, Ralph's Custom, Friday Tasks); a view holds its filter, sort, columns and layout; Default can not be deleted | 4a21e2a, a799d5d |
| T2 | Views and filters are one thing: the **work queues** are filters (All open, Assigned to me, Unassigned, Completed, Recently completed; Collaboration: Shared with me, Bookmarked, Following, Mentions); refine, then save | 5870d01, a799d5d, 7f71754 |
| T3 | **One Filters panel**: Search, Process, Group, Priority, Overdue only; **More ▾**: Task name, business labels and case data (one field list, as the dashboard's: an operator and a value, as many as added), Due and Started between dates; collapsed, chips with ×; **Reset** clears the search and criteria (the queue stays); **⤢ Full screen** | 16a84fa, e63d5d2, ef39964, 7f71754 |
| T4 | A changed filter changes the view: "(changed)", Save, Save as new, Revert; with the filters hidden, the list says what they are | 5870d01 |
| T5 | **View editor** (New view, Edit view, beside the View list): name, filter, sort, columns in order, panels; shows at once; Cancel puts it back; opens on the left while a view is made or edited | 6e7e211, 9e746b5 |
| T6 | **View options ▾**: Save, Save as new…, Revert, Customize…, New view…, Show the guide, **Theme** (Light or Dark, the person's, not the view's) | f7432ba |
| T7 | **Share a view** (person, group or team: read only, under Shared with me, Save as new keeps a copy); **watch a view**: New, Changed (with what), Left (greyed, why), **Changed only (N)** as a filter beside Overdue only (off, saying why, when not watched); Mark all as seen; Tell me: each time, daily, not | 9438219, 4f07e70, 6c75790 |
| T8 | The view's share icon in the Filters (a view shares its filters); in the toolbar only when the view hides them | 4f07e70 |

### The task list and the board

| Id | Decision | Commit |
|---|---|---|
| T9 | **Columns ▾**; a heading's click **sorts** (▲ ▼; priority highest first); headings dragged to move, their edges to resize (double-click: default width); order, widths and sort are the view's | 16a84fa, 7a43a50, 7c458b4 |
| T10 | **Tick boxes** (and one for all shown): a bar with how many, **Assign to me**, **Assign to…**, **Unassign**, **Clear**; a task the action does not fit is skipped, the message says how many | 7c458b4 |
| T11 | **☰ List \| ▦ Board** (the view keeps which): lanes **by state**, **by priority**, **by who has it** (a card dragged claims, unassigns, assigns, sets the priority; says what it can not); **by step** (cards stay: the model moves a case); the board gives the column more room | 926a134 |
| T12 | Project work: a **Project** tab beside Filters (the breakdown as a tree, open and late tasks per part), a Project work queue, the list grouped by part, a task's place as links, Start asks for the part; by the application's scope (ui-shell.json) on a server | c5cb9b1, 2ce53c3, 5cc3b22a, 2b72f379 |

### The task

| Id | Decision | Commit |
|---|---|---|
| T13 | **Task panel**: its labels; one **collaboration icon** by the title (Bookmark, Follow, Share…, Copy link; ★ bookmarked, ● followed); assigned to, candidates, shared with, status, followers, due, priority; **Assign to me**, **Unassign** | 116d682, 7c458b4 |
| T14 | **Assign to…**: a person (has it) or a group or team (offered: unassigned until one of them claims it), from the directory | 7c458b4 |
| T15 | Four tabs: **Task** (instructions; **Attachments**, the task's selected pages or images on a dark stage, ‹ 1 of 2 ›; **the form**; **Complete**, with "Then open the next task"), **Case**, **Discussion** (task's and case's comments; `@id` mentions), **Attachments** (task's and case's files and links) | 8878676, 0899acf, aff7d39, aae59d5 |
| T16 | **The form**: completing without what it requires is refused, field by field; a confirmation after; a task shared with you can be read, discussed, attached to, never completed (the form locked); not yours: "Assign the task to yourself to fill in its form" | 4a21e2a, 0899acf |
| T17 | **Case tab**: the case (its own collaboration icon); the diagram with its path (done green, waiting amber); **Simulate**, boxed and titled (Play, step, slider), no list of steps; the **timeline** (the case page's, one everywhere: Fit, zoom, Vertical or Horizontal, by step or person), an entry moving the replay; the **documentation** (the process's, a step's on a click) | 8878676, ef47f15, 80be950, f46762c3 |
| T18 | **‹ ›** on each task: the one before and after in the list; autofocus taken off (too confusing) | c8510d3, 93a594c |

### The other panels and the page

| Id | Decision | Commit |
|---|---|---|
| T19 | **Start…**: the processes the person may start (Start makes the case and its first task, theirs, opened) and those that start by themselves (a message, a timer); opens collapsed with how many | c8510d3, 9e03354 |
| T20 | **Case details**: the case's status and data; under it **Item details**: the task's item, what happened and why, what the model says (as the case page's items) | f7432ba |
| T21 | **Panels**: dragged by their headers (onto a panel, to a column's bottom, between columns for a new one, to the top); ⇄ across the top, ⇅ back (back where it was); auto-hide; **Focus view** (Esc, ⤡, double-click); Hide (Customize brings it back); each panel's **⋮** menu; resize handles between columns (arrow keys; double-click: defaults); all of it the view's (Focus view not saved); View options › Panels with ✓ | 8628cae, eefbbec, 7a43a50, f7432ba, c8510d3, e9f83d8 |
| T22 | **Collaboration** is its own component (`collaboration.js`), outside the engine and apart from assignment, by entity reference `{ type, id }`: Assignee, Candidate (assignment); Shared with (view, discuss, never complete), Follower, Bookmark | 0899acf |
| T23 | **The guide** on the first visit (step by step; ← →, Next, Back; Esc or Skip); a narrow screen stacks the panels in order | c8510d3 |

### To do (agreed 2026-12-07): forms and assignment, one each, on every page

| Id | Decision | Commit |
|---|---|---|
| T24 | *Built 2026-12-07 (ui/form.js): in the task list's Task tab, and as a pop-up (openFormPopup); a page's items wire to it once the pages read the server's cases.* **One dynamic form, `taskForm`**, on API v3 (`GET /tasks/:id`: its fields, show-if applied for the person; `POST /tasks/:id/choices/:field`: lookups; `POST /tasks/:id/complete`), its fields' rules the server's full form's (`invokeItem.pug`: types, validation, lists and lookups, `owf:showIf`; the application's own form when the model names one). In the task list **in place** (the Task tab; the simplified form there, select and text only, replaced); anywhere else (an item invoked, a case's waiting step) **in place as a pop-up** over the page | — |
| T25 | *Built 2026-12-07: API v3 assign and release; ui/assign.js (the Task List's choices, its menu and a pop-up on any page). A page's items wire to it once the pages read the server's cases.* **One assignment pop-up**: the task list's Assign to… (Assign to me, a person, a group or team, Release), used in the task list, the case list and the items; on API v3, which lacks assign, offer and release (the task list sends them to `/ui/tasks/data/tasks/:id/assign` today): to add, checked by the assignment policy; a fixture in their shape until then | — |

## Analytics: its decisions (as built 2026-12-01, gathered 2026-12-07)

Dashboard ▸ Analytics (`/dashboard/performance`, `views/dashboards/performance.pug`, `routes/performance.ts`; commits
8baaf2e3, 59a0d533). Its figures as JSON: `/dashboard/performance/data` (the same report), API v3 `/performance/processes`,
`/steps`, `/people`.

| Id | Decision | Commit |
|---|---|---|
| A1 | **How long cases and their steps take**: the cases that ended in the range, and those running now. A task waits while offered and no one has it, then is worked on. Median, and 90% (nine in ten took no longer) | 8baaf2e3 |
| A2 | **Filters**: Range (last 7, 30, 90 days, last year; 30 at first), Model (all, or one), Step type (all, or user tasks, service tasks…: the steps only, the cases stay), **Include test runs** (left out unless asked); a change shows at once | 8baaf2e3, 59a0d533 |
| A3 | Beside the filters: the range's days, how many cases, "the newest N only" when the range had more (at most 5,000), when it was computed | 8baaf2e3 |
| A4 | **Cases**, by model: Started, Finished, Stopped, Running; case duration (median · 90%); **finished by day or week** as small bars (each its day and count); a model's name picks that model | 8baaf2e3 |
| A5 | **Steps** (or "User tasks of <model>"): model (when all), step (its id and type on hover), Done, Waiting, Working and Total (median · 90%), **where the time goes** (a bar: waiting grey, working blue, by medians), Open, Oldest open, **On time** (red under 80%), Escalated | 8baaf2e3 |
| A6 | **People and groups** (only when PERFORMANCE_BY_PERSON is on): a person, the tasks theirs at the end, their working time, theirs open; a group, the tasks offered to it, how long they waited before someone took one, offered to it now | 59a0d533 |
| A7 | Waiting and working from each case's history, as the case timeline reads it; computed in the server from the cases in the range on each request, nothing stored | 8baaf2e3 |
| A8 | **For administrators and designers**, and the groups PERFORMANCE_GROUPS names (the page, its menu entry, the API); empty tables say why ("No case ended in the range, and none is running") | 8baaf2e3, 59a0d533 |
| A9 | *Built 2026-12-07: `/ui/page/analytics.html` (analytics.js), the same figures as the server's page for the same filters (on the address), designable; Dashboard ▸ Analytics still the server's page until the menu is moved.* Analytics as blocks, its panels by canonical names: `analyticsFilters`, `analyticsCases`, `analyticsSteps`, `analyticsPeople` (shown only when per person is on: B27); its data the same report (`/dashboard/performance/data`); its markup as the page's; designable in the customizer | — |

## Open: layers (2026-12-07, the product owner's thinking; nothing decided)

Three layers, perhaps: **the layout** (blocks, panels: where things are), **the view** on top of it (the filter: what is
asked), and **the data** (the results of the filter). The results acted on as **static** (a set taken as it was) or
**dynamic** (the filter run again); and **the results of a filter taken to another page, another layout**. Separating
them is useful, but confusing without all the data: to wait and see. Raised by the task list joining the blocks (its saved
views hold filter, sort, columns and the panel layout together). Until it is settled the task list keeps its views as they
are.

## A page is blocks (2026-12-07)

| Id | Decision | Commit |
|---|---|---|
| B1 | **A page is a set of blocks; each block holds one panel** (its canonical name, panels.json): `{ "columns": 12, "blocks": [ { "panel": "caseList", "x": 0, "y": 2, "w": 5, "h": 7 } ] }`, on a 12-column grid, a row as tall as its tallest block. No nesting. The page JSON (`pages/<name>.page.json`, an application's over it) is the layout; `blocks.js` draws it | 2026-12-07 |
| B2 | Each block has a slim title bar: its panel's title and its … menu (nothing over the panel's content); *the header's exception dropped (B10)* | 2026-12-07 |
| B3 | *Built: B26.* A layout designer: administrators only; places any panel in any page's blocks; saves the page as the application's `pages/<name>.page.json` | 2026-12-07 |
| B6 | **A block may hold several panels, as tabs**: `{ "panels": ["scenarios", "report", "history"], ... }`; the page says which is open (the Catalog: its `tab` on the address, as before) | 2026-12-07 |
| B7 | The Catalog page as blocks (pages/catalog.page.json): pageHeader, modelFilters, modelList down the side, modelSummary, modelDiagram, and Scenarios, Report, History as tabs | 2026-12-07 |
| B8 | The Editor as blocks (pages/editor.page.json): pageHeader (with its toolbar: the process, Save, Discard), modelFilters, modelList down the side, modelSummary (its fields), modeler (with modelProperties inside it), and Scenarios (the Test panel, the Playground), Report, History as tabs. All four pages are blocks now | 2026-12-07 |
| B9 | *Replaced by B17 (smooth).* **A block is resized by its right edge** (any page, anyone): it snaps to the grid's columns, the blocks beside it give or take the same columns; kept for that person in the browser over the page's layout; View ▾'s Reset all panels clears it. The Cases list resizable again (K3) | 2026-12-07 |
| B10 | **Every block has a title bar**: ▾ and its title, its … menu; header blocks too (the page header is no block: B20) (B2's exception and B5's dropped). **A click on the title bar hides the panel** (the bar stays, ▸); **a click again shows it**. Kept per person; View ▾ marks it hidden | 2026-12-07 |
| B11 | **No heading repeated inside a block**: in a block, Diagram Actions without its label, the timeline and the items without their own fold, the information and data cards without their headings, the case's diagram without "Process diagram" (its Show tokens kept); the title bar says what it is. Inside the Scenarios panel (the Catalog's and the editor's runs) they keep them | 2026-12-07 |
| B12 | **A hidden block by itself in its stack** (a list down the side: blocks beside it, and nothing else in its columns over their whole height) **folds sideways**: an upright strip with its title, its room given to the blocks beside it; a click on it shows it again. Others fold to their title bar: the timeline, beside the list but in a stack with the case's other panels, folds to its bar. (Fixed: the first rule looked at the block's own rows only, and folded the timeline sideways, collapsing its columns) | 2026-12-07 |
| B13 | **A block may show its panels together**, side by side under one title bar (their titles joined): `"panels": [...], "together": true`. Instance information and Instance data are one block (Cases, Instance Details) | 2026-12-07 |
| B14 | The block's title bar thinner (no padding above or below it) | 2026-12-07 |
| B15 | *Replaced by B17: a person keeps the boundary, not block sizes.* **A person's block sizes are kept by the block's panels** (`caseList`, `instanceInfo+instanceData`), never by its place in the page's list; a size that no longer fits (outside the grid, or over another block) is dropped, the page's layout used. A folded block cannot be resized. (Fixed: sizes kept by place moved the wrong blocks once the Cases layout changed) | 2026-12-07 |
| B16 | `runFilter`'s title is **Items Filter** (its name unchanged) | 2026-12-07 |
| B17 | **Resizing is smooth**: a block's right edge drags the boundary there, following the pointer pixel by pixel (between a tenth and nine tenths of the page); the columns left of it share that width, those right of it the rest; blocks keep their columns. Kept per person exactly where let go; Reset all panels clears it. Replaces B9's snapping to columns and B15's per-block sizes (the list jumped a column at a time: jittery) | 2026-12-07 |
| B18 | The case's diagram without **Show tokens** (its heading line gone with it) | 2026-12-07 |
| B19 | **A block's title bar: a double click maximizes it; maximized, a click on its bar puts it back** (Esc too); otherwise a click hides or shows it. A maximized block keeps its title bar along its top | 2026-12-07 |
| B20 | **The page header is not a panel**: the page's own (its title, View ▾), above its blocks, no title bar, nothing to hide or move; not in panels.json nor in a page's blocks | 2026-12-07 |
| B21 | **A block's title bar carries its panel's count** (Case list 326, Model list 104, Items 16), kept up to date as the search narrows the list; the counts inside the panels gone ("326 cases", "Processes 104") | 2026-12-07 |
| B22 | **The chosen case is highlighted** in the case list: a blue row with a bar at its left | 2026-12-07 |
| B23 | **A block is moved by dragging its title bar onto another block: the two swap places** (each takes the other's place and size: the page stays whole, nothing over anything); the one dragged faint, the one under it outlined. Kept per person as every block's place, by its panels; a kept layout that is not the page's very blocks, or that would put a block over another, is dropped (the page's own used). Reset all panels clears it. For everyone: the designer (B3) | 2026-12-07 |
| B24 | **One logic for a run on every page**: on the Catalog (a scenario chosen) and the Editor (a scenario's Run view) the run's panels are blocks of their own under Scenarios, the same as on Cases and Instance Details: Instance information · Instance data, Diagram Actions, Items Filter, Timeline, Items; the Scenarios panel keeps the list (the editor's Test panel its views). A block whose panel has nothing to show (no run chosen) is not drawn | 2026-12-07 |
| B25 | **The Editor's look back** (lost with the blocks): a grey working area, each block a white card on it | 2026-12-07 |
| B26 | **The page designer** (administrators): View ▾ → Design this page… opens a bar over the live page: + Add panel (every panel of the registry, as a new block at the bottom or a tab of the chosen block; one on the page already is not offered: a panel is on a page once; one the page's code does not draw yet is said so); for the chosen block (a click on it) ◀ ▶ ▲ ▼, its width and height, as tabs or side by side, take a panel out, remove; a block dragged onto another swaps with it. Every change checked first (inside the grid, none over another; else said, not done); the page drawn live. Save for everyone writes the application's `pages/<name>.page.json` (the server checks it again); Discard; Product layout takes the application's layout away; JSON shows it. While designing, a person's own places and widths are set aside | 2026-12-07 |
| B27 | **Panels are conditional, and so are the controls inside them** (the product owner, 2026-12-07). A panel is shown only where it is relevant (today: a run's panels only when a run is open; a case's when a case is chosen); a control inside a panel only when it applies (today: Complete when the task is the person's, Assign to me when they may claim it, Playground where there is a case to open there, Design this page for administrators). To do: say these conditions in one place, not each in its code: a panel's in the registry (`panels.json`: what it needs, a case, a run, a task, a role) and a block's in the page's JSON (`"when"`, for a designer to set); a control's as its action's availability (the Workbench design's rules: whether an action applies, whether the person may), asked of the server where it decides (who may claim, assign, complete) | 2026-12-07 |
| B28 | **Cases and Instance Details read the server's cases**, as the person may see them (`GET /ui/data/cases`; one, `GET /ui/page/data/case/:id`: its information, data, steps with their stories, its own diagram; API v3 underneath), in the pages' shape: the panels unchanged. Instance Details opens one by `#case=<id>`. The recorded runs only where no server answers. A waiting user task's **Action**: **Complete…** when it is the person's (the form's pop-up, its real form and instructions: `GET /ui/tasks/data/tasks/:id`), **Assign…** (the assignment's pop-up); the case read again after. The Playground link only for a recorded run (it can not open a server case yet). To do (B27): Assign… only where the person may (today the server refuses, saying why) | 2026-12-07 |
| B29 | **The page customizer** (administrators, `/ui/page/page-customizer.html`): every page of the workspace (the product's and the application's own, `GET /ui/page/data/pages`: its kind, where its layout comes from, its blocks), each live in a frame (columns, height, which shown: kept by the browser); per page **Design** (the page with its designer started, in place: `?design=1`), Open, **Product layout** (the application's layout taken away), **Delete page** (an own page), JSON; **New page…**: a name, a title, based on a page (its kind and blocks), made as the application's own page (`PUT` with its `skin`), opened by `?page=<name>` (a kind may have several pages). Replaces the first customizer (the skins' switches in frames) | 2026-12-07 |
| B30 | A panel with nothing to show (no case chosen, no run open) is not drawn, its block left out (it said "No panel … on this page", as for a panel the page has no code for); while designing it is a placeholder, to be placed like any block | 2026-12-07 |
| B31 | **Every page of the workspace in the customizer, the Task List and Analytics too** (the product owner: both important pages): a page with a place of its own (`"url"` in its page file: `pages/tasks.page.json`, `pages/analytics.page.json`) is listed, live, opened (its address, `/ui/page/<name>`, takes one there), its Design off ("its own layout, not blocks yet"). Analytics as blocks: done (A9). To do: the Task List as blocks once the layers question is settled | 2026-12-07 |
| B32 | **Read, or edit, by privilege** (the product owner, 2026-12-07): a policy's or a decision's page shows it read (as the policy prototype reads a policy: styled, its marks hidden; or its source) to everyone who may see it, and its editor only to those who may change it (designers, administrators): B27's conditional controls. To build, with the policies' and decisions' list and detail pages (their decision list first) | 2026-12-07 |
| B33 | *Built 2026-12-07: ui/page/widgets.js (WIDGETS, spread into every page's panels: Catalog, Editor, Cases, Instance, Analytics), widgets.css; `GET /ui/tasks/data/mine` (mine, offered, done, starts). An offered task is taken (assigned to the person) and its form opened; after acting the page is told (`owf:work`: Cases reads its cases again). Tried signed in: Start leave-request, its first task's form opened, completed, Recently done; every block hidden and shown, no overlaps.* **Two small panels for any page** (the product owner, 2026-12-07): **To do** (`myTasks`: HRDemo's right-hand panel, TaskPanel.jsx: Assigned to me, Available to me, Recently done; a task opened in place: its form's pop-up, or the assignment's to take it; a done one opens its case; read again after acting, no polling) and **Start…** (`processStart`: the processes the person may start, Start makes the case and opens its first task's form when it is theirs; those that start by themselves shown). The first shared panels: one module every page's code includes (the way to any panel on any page) | 2026-12-07 |
| B34 | *Built 2026-12-07.* **One Simulate and one Timeline on every page** (the product owner, 2026-12-07: the Task List's Case tab is the better display; make them all the same). Simulate as the Task List has it: its head (Replays the case on the diagram, one step at a time), ⟲ ◀ Play (Pause, Replay) ▶, a slider for where the replay is, "n of N: the step"; the pages' speed, Auto-start, Show details and Show close-up kept under it, the Playground link in its head. The Timeline the case page's component (`/modeler/timeline.js`, `OWF.drawTimeline`): a server case's from the server (`data/case/:id` timeline), a recorded run's from its items; the pages' own copy of it removed | 2026-12-07 |
| B35 | *Built 2026-12-07: ui/page/design.html (design.js, design.css); Design in the page list, the customizer and View ▾ opens it in a new tab. Tried signed in: Cases opened from the list in a new tab, fitting the window (and a smaller one); Case list sized narrower, To do added in the freed cell, moved, refused over Instance head, saved (the file as shown).* **The designer, focused: one thing at a time** (the product owner, 2026-12-07). (1) Select a page, then Design (the page list `/ui/page/`, the customizer, View ▾). (2) It opens in a new browser tab (`design.html?page=<name>`). (3) The page's blocks shown as blocks, not the live page, made to fit the window. (4) Add a block (an empty cell), remove a block, move a block (drag; its corner: its size). (5) A block clicked: a pop-up saying what panel is inside it (its panels: add, take out, as tabs or side by side; remove the block). (6) The whole page focused and clean: one bar (the page, Save, Discard, Preview ↗, Product layout), the blocks under it, nothing else. The page's own panels: those its code draws (read from the page itself) | 2026-12-07 |
| B36 | *Built 2026-12-07 (design.js). Tried signed in: Timeline split horizontally (To do in the right half), a one-row block split vertically (a row made, Start… below), Instance head made 3 tabs (each a panel), a tab taken out, saved; the live page draws it.* **A block's pop-up, its choices** (the product owner, 2026-12-07; B35's (5) and (6) as they now read). A block clicked: what panel is inside it (changed by choosing another); **Split into 2 horizontally** (two blocks side by side, left \| right); **Split into 2 vertically** (two blocks, one above the other: a row made for it where the block is one row high); **Make it tabs (# of tabs)**: the number of tabs, **each tab a panel** (its panel chosen per tab); remove the block. **One command at a time** (the product owner, 2026-12-07: "split will split, then I pick the panel; make it tabs"): the pop-up is the block's name and a list of commands (Choose its panel…, Split into 2 horizontally, Split into 2 vertically, Make it tabs / + Add a tab, − Remove the last tab, Remove the block); a command does one thing, then, where a panel is needed, the free panels alone to pick from (or Later). Each acts at once, asking nothing first (the product owner, 2026-12-07: the pop-up "did nothing" when Split only asked for the new half's panel): the new half or the new tab is there, empty (shown so), its panel chosen after; the page is not saved while one is empty. Tabs by − and + | 2026-12-07 |
| B37 | *Built 2026-12-07 (design.js, pages.ts layoutOf, blocks.js, panels.js). Tried signed in: Analytics filters dropped onto Steps (swapped), Cases made tabs with To do (the tabs shown), a block's bar off and another's Maximize, Minimize and Close off, saved; the live page with no bar there, and no Maximize, Close, fold or double-click maximize on the other.* **The designer shows each block as the page does, and sets its controls** (the product owner, 2026-12-07): (1) a block's tabs shown as tabs; (2) its panel bar shown (its title, its controls); (3) its options, per block, Bar and controls…: the title bar, Auto-hide, Minimize (a click on the bar folds it), Maximize (a double click), Close, each on or off (the page file keeps those off: `controls: { bar, autoHide, max, min, close: false }`), the live page obeying them (no button, no click, View ▾ cannot close it). And **moving**: a block dropped on an empty place moves; dropped onto another block, the two change places (what is inside them; their places kept), since a full page has no empty place | 2026-12-07 |
| B38 | *Built 2026-12-07 (design.js). Tried signed in: the dialog with Steps shown, its list with ✓ Steps first, changed to To do; split to each side; Maximize switched off in the dialog.* **A block's dialog, all in one** (the product owner, 2026-12-07): its panel shown as it is now (not "Choose its panel"; its list with the current one first, ticked); the bar and controls switched in the same dialog; **Split by side**: the new half on the Top, Left, Right or Bottom (replacing horizontally / vertically), the block's panel kept on the other side | 2026-12-07 |
| B39 | *Built 2026-12-07.* **The page list's links, each where it says** (the product owner, 2026-12-07: "the page list to give me the new editor; verify the links"): Design opens the designer (design.html) in a new tab; Open (and the page's title) opens the page by its own address, `/ui/page/<name>`, which now chooses its kind from the page's JSON served in it (Cases, Instance Details and the Editor opened the Catalog before: the shell had no place for the JSON, and the page read its kind only from ?skin=); Instance Details opens the newest case. Each link followed signed in | 2026-12-07 |
| B40 | *Built 2026-12-07 (design.js). Tried signed in: three tabs made, tab 2's dialog from the strip, moved left, back to the block, tab 3 from the block's list, taken out to the right (its own block), a tab removed, saved.* **In the designer, the block and each of its tabs edited apart** (the product owner, 2026-12-07: "we have 3 panels, parent and 2 children; need to edit each"): a tab clicked in the block's strip (or in the block's list of its tabs) opens that tab's own dialog: its panel, its place among the tabs (move left, right), take it out into a block of its own (top, left, right, bottom), remove it; ‹ back to the block. The block's dialog: its tabs (each opening its own), add a tab, split, its bar and controls (the block's one bar, for all its tabs), remove the block | 2026-12-07 |
| B41 | *Built 2026-12-07 (pages.ts, blocks.js, design.js). Tried signed in: a tab split to the right, its new panel picked, a down-split refused for a side-by-side tab, saved; the live page drawing the tab's two panels side by side, its label their titles.* **A tab split into panels** (the product owner, 2026-12-07: "inside the child tab, let me split it into panels"): a tab's dialog has Split this tab, a new panel on the top, left, right or bottom; the tab then holds a group, `{ "panels": [a, b], "dir": "column" }` (side by side unless column), each of its panels changed or taken out (one left: the tab is that panel again). A group is one way: side by side, or one above the other. Tabs are labelled by their panels' titles. **The designer draws what a tab holds** (the product owner, same day: "it does not let me insert a panel inside a tab; it says so, but not really": only the tab's label showed it): the shown tab's panels drawn as boxes inside the block, side by side or one above the other, each clicked to change it; a tab clicked in the strip is the one shown; the block's size in its bar. **A panel already on the page can be picked** (the product owner, same day: it "did not work": the run's panels, Instance information and data, Items…, belong to one scenario, and could not be put under it, the list offering only the free panels): the list offers the free panels, then those on the page; one picked is moved (out of its block or tab, an emptied one going). Tried: the Model catalog's Scenarios tab split down, Instance information then Items moved into it, saved; the live page drawing them under the scenarios | 2026-12-07 |
| B42 | *Built 2026-12-08.* **An empty place is a container** (the product owner, 2026-12-07: "allow me to have an empty panel as a container"): a block, a tab or a block of a split tab with no panel yet (`""`) is kept when saved (it was refused); the designer offers An empty container for a new block and Leave it empty when picking; drawn as any block ("why treat it differently?": not set apart); the live page keeps its room, nothing in it | 2026-12-08 |
| B43 | *Built 2026-12-08 (pages.ts, blocks.js, panels.js, design.js). Tried signed in: the Model catalog's Scenarios tab split with Instance data; both drawn as blocks in the designer (bar, controls); Scenarios' block clicked: its dialog as a page block's; its Close off; saved; the live page giving each block in the tab its own bar, Scenarios' without Close.* **A page is made of blocks; a block is filled by a panel; a split tab holds blocks** (the product owner, 2026-12-08, as said before: "page is made of blocks, a block is filled by a panel"; "panels inside tabs are treated differently! why?"): splitting a tab makes blocks inside it, each filled by one panel and the same as a page's block: its bar and controls (`{ "panel": .., "controls": {..} }`, or just the panel's name), drawn so in the designer, the same dialog (its panel, split, bar and controls, take it out into a block of the page, remove), and on the live page its own bar obeying its controls. Not a new layout model (proposed and refused: nested panels) | 2026-12-08 |
| B44 | *Built 2026-12-08 (design.js). Tried signed in: Cases narrowed to 4 columns, Steps (12 wide) dragged into the gap: fitted to 8×1; People and groups dropped onto an empty container: it filled it.* **A block dragged into an empty space fits it; dropped onto an empty container, fills it** (the product owner, 2026-12-08: "can I drag another panel into an empty space"): where the block does not fit, it takes the empty space under the pointer (as wide and high as that space, up to its own size), the outline showing it while dragging; onto an empty container, its panel goes in and its own place is left | 2026-12-08 |
| B45 | *Built 2026-12-08 (design.js). Tried signed in: a block split side by side and one above the other, a tab split side by side; the new block empty, its panel asked.* **Split into 2: side by side, or one above the other** (the product owner, 2026-12-08: "since we are dealing with blocks now, split into 2 horizontally, 2 vertically instead of top, bottom, left, right"; B38's four sides undone for splitting): a block, a block in a tab and a tab are split into 2, the panel kept in the first (left or top), the second an empty container (its panel asked; or a panel dragged into it). Take it out keeps its four sides: there the side says where the block goes | 2026-12-08 |
| B46 | *Built 2026-12-08 (pages.ts, blocks.js, design.js). Tried signed in: the Model catalog's Scenarios tab split side by side (Instance data), then Instance data split one above the other (Items); saved; the live page: Scenarios beside Instance data over Items, each with its bar.* **A block can always be split, inside a tab too** (the product owner, 2026-12-08: "vertical split does nothing": "Not done: this tab's blocks are side by side"): a block in a split tab split the other way is itself split into 2 blocks (`{ "panels": [a, b], "dir": "column" }` in place of it), to any depth; the same way, the new block beside it. A split block left with one block is that block again | 2026-12-08 |
| B47 | *Built 2026-12-08 (design.js). Tried signed in: the cursors; a bottom edge dragged down a row (12×2), a right edge in two columns (10×1).* **A block sized by its edges** (the product owner, 2026-12-08: "very difficult to get the resize cursor": a 14px corner): its whole right edge sizes its width, its whole bottom edge its height (each about 10px, its resize cursor, lit on hover); the corner, larger, both | 2026-12-08 |
| B48 | *Built 2026-12-08 (design.js, analytics.js). Tried signed in: two changes undone by Ctrl+Z (the page as it was), one redone by Ctrl+Y; Save as analytics-copy, "Analytics copy": designed in its place, the original unchanged, opened by its address headed with its own title.* **Undo, redo, Save as** (the product owner, 2026-12-08: "give me Ctrl+Z, and Save as"): every change undone by Ctrl+Z (or ↶), redone by Ctrl+Y or Ctrl+Shift+Z (or ↷), Discard too; Save as… saves the layout as a new page of the application's own (its name, its title; its kind and place kept), then designs it. Analytics' heading is its page's title, as the others' (B39) | 2026-12-08 |
| B49 | *Built 2026-12-08 (pages.ts, blocks.js, design.js). Tried signed in: the divider dragged (the room shared 1.47 : 0.53); a tab's block dropped on the other (they changed places); a page block (Timeline) dropped on a tab's block (changed places); a tab's block dragged to an empty place (a block of the page); saved.* **A tab's blocks sized and dragged as the page's** (the product owner, 2026-12-08: "resizing of tab blocks is not happening"; "drag and drop inside a tab block does not work"): a divider between two blocks of a split tab shares the room between them (`sizes`, a weight each, kept when they differ; the live page's columns or rows so); a tab's block dragged onto another block (of a tab, or of the page holding one panel) changes places with it, onto an empty place becomes a block of the page; a page block dragged onto a tab's block changes places with it. A tab's blocks lie above the block's edges | 2026-12-08 |
| B50 | *Built 2026-12-08 (blocks.js, panels.js, design.js). Tried signed in: Timeline (a page block) dropped onto an empty container in a tab: put in it, its block gone; saved; on the live page a tab's block widened by its right edge (433:433 to 233:633), kept after a reload.* **A tab's blocks are the page's blocks in every way** (the product owner, 2026-12-08: "why are you treating blocks inside tabs differently: not able to resize in design or live, not able to drag into them"; each block feature had been built for the page's grid only): on the live page a tab's block side by side is resized by its right edge as a page block is, each person's sizes kept by the browser (Reset all panels forgets them); a block dropped onto an empty container in a tab fills it, its own place gone, as on the page | 2026-12-08 |
| B51 | *Built 2026-12-08 (catalog.js). Tried signed in: Submit clicked on a server case's diagram on Cases and on Instance Details: its details and what happened to it.* **A click on a diagram's element: its details, as before** (the product owner, 2026-12-08): a server case's page had none (its model's XML was not read, and only a recorded run's items were looked at); now, for a case or a run, the element's name, kind, description, condition, and in this case or run each of its items: number, status, when, by whom, assigned to whom, and its story (the Rationale: who acted with what, what happened, the decisions) | 2026-12-08 |
| B52 | *Built 2026-12-08 (design.js). Tried signed in, a short window: the blocks scrollable; a block held at the bottom edge while dragged: they scrolled to the end; dropped there.* **Moving blocks scrolls** (the product owner, 2026-12-08: "moving panels should allow me to scroll as well"): the designer's blocks scroll when they are more than the window (a row at least 60px, so a tab's blocks have room), and while a block, a tab's block or a divider is dragged near their top or bottom, they scroll, the drag following | 2026-12-08 |
| B5 | Instance Details as blocks (pages/case-viewer.page.json): instanceHead, diagram, instanceInfo and instanceData side by side, diagramActions, runFilter, timeline, items. A block holding a header (its type, Header) has no title bar | 2026-12-07 |
| B4 | The Cases page first: its 11 panels as blocks (pageHeader, caseFilters, caseList, instanceHead, instanceInfo, instanceData, diagram, diagramActions, runFilter, timeline, items). The list's width is its block's width (resized by its edge: B9) | 2026-12-07 |

## Every panel (common controls, 2026-12-07)

| Id | Decision | Commit |
|---|---|---|
| P1 | Every panel of every page has the same controls, in one **… menu** top right (faint until pointed at; P7): **Hide/Show**, **Maximize/Restore**, **Close**, and side by side or stacked for a panel beside another. One module (`panels.js`) adds them to whatever the page draws | 2026-12-07 |
| P2 | **Auto-hide**, as VS Code's side bar: the panel becomes a strip with its title (upright for a side panel, whose room goes back to the page); **a click** on the strip opens it over the page, a click elsewhere or Esc folds it again; **Keep open** ends it. Nothing opens on pointing at it: the hover behaviour is gone everywhere (the pins' and the Cases list's code and styles removed) | 2026-12-07 |
| P3 | **Maximize**: the panel fills the window; ⤡ or Esc puts it back | 2026-12-07 |
| P4 | **Close**: the panel goes; **Panels ▾** (bottom right) lists the page's panels to show or close, how hidden ones open, Show the hidden ones, Reset all panels | 2026-12-07 |
| P5 | **⇄**: the catalog's list and process, the cases' list and Instance Details: side by side or stacked; the editor's panels: stacked or side by side. Each panel's state and each split's way remembered by the browser. Replaces the 📌 pins (C5–C8) and the Cases list's Auto-hide (K3's ⇤, K8) | 2026-12-07 |
| P7 | The controls are **one … menu** per panel, not icons; a panel with a table has its **Columns** in it (each on or off, the fixed ones greyed; the items' Default columns and widths), in place of the table's own Columns ▾ | 2026-12-07 |
| P8 | **Canonical panel names**, one per panel on every page, in a page's JSON, in View ▾ (beside its title) and in the saved layout: the registry `ui/page/panels.json` (its title, its type from the Workbench design, what it shows). OWF's names kept as they were (`modelFilters`, `modelList`, `modelSummary`, `modelDiagram`, `modelFeatures`, `modeler`, `scenarios`, `report`, `history`, `caseList`, `instanceHead`, `instanceInfo`, `instanceData`, `diagram`, `simulate`, `runFilter`, `timeline`, `items`, `shellPage`, `frame`); added: `pageHeader`, `modelProperties`, `playground`, `caseFilters`. Blocks (containers, not panels, not in View ▾): `modelView`, `modelTabs`, `instanceView`. No other names | 2026-12-07 |
| P9 | **Diagram Actions** (`diagramActions`, replacing `simulate`): one panel with Simulate (its controls, speed, Auto-start, details, close-up) and the **Playground** where there is a case or run to open there (Cases, Instance Details, the Catalog's runs; not in the editor, where the Playground is its own panel). The diagram's top keeps only ⌖ Show tokens: Simulate and Playground removed from it (K5 changed) | 2026-12-07 |
| P6 | **View ▾** in every page's top line lists all its panels, each on or off (ticked: shown; unticked: closed), marked hidden or maximized; Keep them all open (the auto-hidden ones); Reset all panels. The editor's View menu holds the same list in place of its own four switches (its layout options kept). With the header itself hidden or closed, View ▾ is at the bottom right. The editor's Properties is a panel too (⇄: beside or below) | 2026-12-07 |

The panels: Header, Filters, Processes, The process, Summary, Diagram; the editor's Summary, Model editor, Scenarios/Report/History;
the Cases' Filters, Cases, Instance Details, Process diagram; a run's Information and data, Timeline, Items.

## One codebase, its skins

| Id | Decision | Commit |
|---|---|---|
| G1 | One page, one codebase (`catalog.js`); a skin is a set of switches: Catalog, Editor, Cases, Instance Details | 78f5f9b, e6aa03d |
| G2 | The skin and single switches are chosen on the address (`?skin=cases`, `?skin=editor&workbench=0`); no skin switcher or Switches menu on the page (both tried, then removed) | 85bcdf1 |
| G3 | The browser remembers each person's choices: pins, the list's width, columns (shown, order, widths), the editor's layout, Simulate's speed and Auto-start | several |
| G4 | *Under review (2026-12-07):* the switches mix positioning and function; the Workbench UI design (blocks, panels, bindings, actions) is to replace them | — |

## The Catalog page (the Model View)

| Id | Decision | Commit |
|---|---|---|
| C1 | The one catalog's processes as the Model View: a process's business objects, its diagram, its runs, Report (from its XML), History | 4aad622 |
| C2 | One **Topic** filter (the first industry, subject and tag chips dropped) | 223d13d |
| C3 | A **BPMN feature** filter: tasks, gateways, events, transaction, multi-instance, lanes, forms, policies… (a stand-in, read from the XML) | 427bf98 |
| C4 | The search narrows the list only, a moment after the last key; it keeps its focus and the open process (the whole page is not redrawn) | 2939aa0 |
| C5 | *Superseded by P1–P5 (2026-12-07).* The process list auto-hides: it slides out from a strip on the left; 📌 pins it; its width dragged by its edge; both remembered | c300d8a |
| C6 | *Superseded by P1–P5 (2026-12-07).* The filters show on hover, or while searching | c300d8a |
| C7 | *Superseded by P1–P5 (2026-12-07).* The header is a panel of its own, auto-hiding to a strip along the top that opens on hover; 📌 pins it | 9dc6ad3 |
| C8 | *Superseded by P1–P5 (2026-12-07).* The summary is a panel of its own, auto-hiding to one line (title, topic, business objects); open on hover and while editing in it | 368bdd5 |
| C9 | The diagram is a picture (an SVG OWF draws when the data is made), read only: no bpmn-js, no move cursor; a click on a step shows its details | b9723e0 |
| C10 | The diagram fits a resizable panel, with − Fit + | 223d13d |
| C11 | Scenarios listed, each with its ✓ (its recorded run) | 223d13d |
| C12 | A run ends on its finished picture; no step line under Simulate | 223d13d |
| C13 | No scrollbar on the tabs | fc99205 |

## A run (a scenario's case), as the case page shows one

| Id | Decision | Commit |
|---|---|---|
| R1 | A scenario's run as the case page shows a case: its timeline, its information and data, its items with their Rationale (what happened and why) | fc99205 |
| R2 | The case page's filter on a run: a type, then an element of it; the timeline and the items narrow to them | 660a259 |
| R3 | The instance's information and data at the top of a run's details; they fold | 19b70e0, 78f5f9b |
| R4 | The case's label (the Labels add-on) in its information and in Instance Details' top line | 7840e6f |
| R5 | The timeline as the case page's: its range and length, an axis by the hour with the days, bars by whom (waiting, working, another step), diamonds for instant steps, durations, the end (or now) line, the policies' timers, the legend; Horizontal / Vertical, By step / By person, Fit + −; a made-up clock (a scenario runs in milliseconds) | 5ee80c5 |
| R6 | The run marked and numbered on the diagram | b9723e0 |

### The items table

| Id | Decision | Commit |
|---|---|---|
| I1 | All the case page's columns: Seq #, Element, Name (with its key and label), Started, Ended, Status (with its error), Type, User, Assignee, Candidate users, Candidate groups, Due date, Follow-up date, Priority | 129e5f4 |
| I2 | Columns ▾ beside the table shows or hides each, and says how many are shown; the hidden ones are remembered (so a new column shows) | db918d3, fd19938, 129e5f4 |
| I3 | A header's edge resizes its column, as the tasklist's: dividers, a wider edge that lights up | db918d3, fd19938 |
| I4 | Columns move by dragging a header; remembered | 7840e6f |

## Simulate

| Id | Decision | Commit |
|---|---|---|
| S1 | Show details (the Rationale of each change) and Show close-up (a card beside the step played), as OWF's Simulate; both on by default | adf23e1 |
| S2 | The close-up shows a step's form filled in as the scenario did: each field typed in, a check box ticked | 77fcbd5 |
| S3 | Play stays on a step long enough to read its close-up, its form typed in first | 30b6629 |
| S4 | *Off by default since 2026-12-07 (a scenario chosen waits for Play until Auto-start is ticked).* Auto-start (a scenario chosen plays at once, or waits for Play) and the speed (« ½× to 3× », pauses and typing), remembered | d6e0ed2 |

## The Editor page (`?skin=editor`)

| Id | Decision | Commit |
|---|---|---|
| E1 | Editing is the Editor skin of the same page (first tried at its own address, `edit.html`, which now forwards) | c61d05c, 78f5f9b |
| E2 | The summary as fields (title, purpose, topic, tags, business objects); the model editor in place of the picture; an element's name and description edited on a click; Save (kept, and the view page shows it), Discard | c61d05c |
| E3 | The properties panel beside the model editor: bpmn-io's, Camunda's properties, OWF's `owf:` schema (built once into `vendor/modeler-panel.js` from bpmnServer4's own packages) | 94830c4 |
| E4 | *Its Panels switches replaced by P6's list; the process list's place (side panel or drop-down) is the layout's now (B8) (2026-12-07).* A View menu, as the tasklist's: the panels shown (filters, summary, properties, the tabs), the process list as a side panel or a drop-down, the properties beside or below the editor; Reset layout; remembered. The header is not an option | 61b1716, d9aaba1, d241d42 |
| E5 | A toolbar with the process, Save and Discard | 61b1716 |
| E6 | The top line (title, Editing, the view page, View) always shown, kept at the top | d241d42 |
| E7 | *Superseded by the blocks (B1, B8): a panel's place is the page's layout, the designer's to change (2026-12-07).* Panels moved by their ⠿ grip (summary, editor, the tabs; one dragged onto another goes there); remembered | d9aaba1 |
| E8 | A workbench's look (`workbench` switch) | e6aa03d |
| E9 | A scenario's Run as the Catalog shows it (Simulate with details and close-up on the editor's canvas, the filter, timeline, information and data, items) beside its Gherkin; the run panel shared by both skins | 3912505 |
| E10 | Scenarios are the model editor's **Test** panel: Run all, + New, Text (the whole file); coverage (nodes and flows tested, reached but not passed, not run; Show on diagram; Not reached, with Fill; Explore); a scenario's summary, Run and Debug, and its views: Run, Checks, Inspect (data, items, log), Gherkin. (Replaced the first list with its Gherkin beside it, 56794af) | 9f93b08 |
| E11 | The **Playground** (the editor's Debug, ⏯): Start, Step, Continue (to the next task), Stop, Restart; what waits now, with its form; the variables changed by hand; the steps done, each "Restart here"; a log; the diagram marked as it goes | 729879b |
| E12 | The Playground opens an existing case where it waits (its steps so far done; an ended one all done); the Cases page's Playground opens its case there | 67bd277 |

## The Cases page (`?skin=cases`)

| Id | Decision | Commit |
|---|---|---|
| K1 | As the shell's Cases page: the cases in a list, the chosen one's Instance Details beside it (Master-Detail) | ef388d6 |
| K2 | The filter panel: status chips, Start a case…, Search, Process, Started, My cases, Test runs | 602d037 |
| K3 | The list's columns chosen (Columns ▾), sorted by a heading, resized by its edge (the table's width with them); the list's width dragged; ⇤ Auto-hide | ef388d6, 602d037 |
| K4 | A resize's last click is not taken for a sort | a53495a |
| K9 | The Cases page's header has no "Master-Detail" pattern label | 2026-12-07 |
| K5 | *Simulate and Playground moved to Diagram Actions (P9).* Instance Details' head and the Process diagram panel: Show tokens, Simulate, Playground | 602d037 |
| K6 | Its layout as fixed in the product (copied back to the prototype) | 3b2d1d2 |
| K7 | The list's columns move by dragging a heading (before or after the one dropped on, by its half), as the items' table; the order remembered, kept when a column is shown or hidden (one shown again goes at the end); a drop is not taken for a sort | 2026-12-07 |
| K8 | *Superseded by P1–P5 the same day.* Auto-hidden, the list opens **on a click** on its strip (by default) and stays open while read; a click outside it, Esc, or choosing a case closes it. Or **on hover**, as before: "Opens on click / hover ▾" beside Auto-hide, remembered | 2026-12-07 |

## The Instance Details page (`?skin=instance#p=<process>&run=<scenario>`)

| Id | Decision | Commit |
|---|---|---|
| N1 | One instance, the whole page, no catalog around it | 9eb4bcf |

## Still to become real (the API layer)

The prototype reads files: `data/catalog.json` (processes, runs, history), `data/diagrams/<name>.svg`, `data/owf.json`
(the `owf:` schema, static). By the agreed process the UI calls the API; the server has `/ui/data/catalog`,
`/ui/data/catalog/run/:id`, `/ui/data/catalog/report/:name`, `/ui/data/catalog/diagram/:name` in another shape. Run,
Fill, Explore, Debug and the Playground walk recorded runs; Save keeps edits in the browser.

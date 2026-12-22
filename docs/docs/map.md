# Site map

Every page of these docs, as the menu has them. Generated from `mkdocs.yml` by `npm run map`.

## Get Started

- [Overview](index.md): OmniWorkflow runs business processes.
- [Try it online](first-workflow.md): Two sites run OmniWorkflow with nothing to install.
- [Build an application](build.md): Your own application on OmniWorkflow, with your models, users and services.
- [Integrate an existing application](integrate.md): Your application keeps its own UI, users and data, and OmniWorkflow runs its processes, on a private network behind it: Your application in control.
- [Embed the engine](embedding.md): Run processes from your own Node.js code, with no web application.
- **With an AI agent**
  - [Building workflows with an AI agent](ai/building-workflows.md): On a server, start with its /llms.txt (for example https://try.omniworkflow.com/llms.txt): what that site has (its API, services, connectors, user groups), its own rules, then…
  - [Integrating an application (for an AI agent)](ai/integrating-an-application.md): You are given two folders and asked to make them work together: the application (a business application: its users, its data, its pages, its API) and the OWF host (a bpmn-web…
  - [Chatting with your server](ai/chat-assistants.md): Your users can build and test workflows by chatting with an AI assistant (ChatGPT, Claude, ...) that works on your OmniWorkflow for them: it reads the site's guide, writes the…
- **What's new**
  - [Upgrade from 3.8 to 3.9](upgrade-3.9.md): For an application on bpmn-server and bpmn-web 3.8.
  - [Upgrade from 3.7 to 3.8](upgrade-3.8.md): For an application on bpmn-server and bpmn-web 3.7.5 or 3.7.6.
  - [Upgrade from 3.6 to 3.7.5](upgrade-3.7.md): For an application on bpmn-server and bpmn-web 3.6 (tested from 3.6.1).
  - [What's new in 3.6](whats-new-3.6.md): bpmn-server 3.6 separates the host from the engine, removes guest access and moves every test to Gherkin.
  - [What's new in 3.5](whats-new-3.5.md): bpmn-server 3.5 adds REST API connectors, SQLite storage, decisions (DMN) as the standard describes them, a new model editor with tests for models and decisions, and npx…
  - [Upgrade to 3.x](whats-new-3.md): bpmn-server 3 is a modernized engine: an ES module on current Node.js and MongoDB drivers, embeddable in a larger application, with a runtime API kept apart from model…

## Tutorials

- **Part 1: Modeling — straight BPMN**
  - [1. Build a Workflow](tutorial/start.md): These tutorials are for developers building a production workflow.
  - [2. Roles and Assignment](tutorial/roles.md): Encode assignment and authorization so the requester receives their own request, managers may decide, HR can repair rejected records, and unrelated users cannot see or complete…
  - [3. Forms and Data](tutorial/forms.md): Define the form contract and validate it in the process before the request reaches a manager.
  - [4. Decisions and Paths](tutorial/paths.md): Each of the manager's choices leads somewhere: approved requests are recorded, rejected ones are not, and a request that needs more information goes back to the employee.
  - [5. Deadlines](tutorial/deadlines.md): A request nobody decides on is not forgotten.
- **Part 2: Adding Logic — JavaScript and FEEL**
  - [6. Calling Services](tutorial/services.md): An approved request is recorded in HR's system.
  - [7. Testing Every Path](tutorial/tutorial-testing.md): Prove every path before each release: approved, wrong dates, rejected, information required, HR's system refusing the record, and reminders.
  - [8. Review Before Release](tutorial/review.md): Before release, validate the model, review the generated behavior with process owners, and run an end-to-end acceptance check using representative user identities.
- **Calling OmniWorkflow from your application**
  - [Start here](tutorial/calling-owf.md): These tutorials start where Tutorial 1 to Tutorial 8 end: you have the leave request, modeled, with its services and its tests, in the sample application (npx bpmn-server init…
  - [9. Execute from Node.js](tutorial/tutorial-script.md): The same leave request, from a script: start it as user1, fill in the request, and approve it as manager1.
  - [10. Integrate an Existing Application](tutorial/tutorial-integrate.md): Your company already has an HR application, with its own users and pages.
  - [11. Connect External Services](tutorial/tutorial-connectors.md): A process often needs another system: check a balance, create a ticket, wait for a payment.
  - [12. Release](tutorial/release.md): Deploy the workflow for real users, with the application and server configured safely, and keep the same checks running for every later change.

## Concepts

- [Architecture](architecture.md): OmniWorkflow has three layers: a host that people and other systems talk to, an engine that runs processes, and a core of model and data handling that both of them use.
- [How a workflow runs](execution.md): The engine follows the diagram.
- [Workflow data](data.md): A case's state lives in the store, which is why a process can run for days or months and across several servers.
- [Finding instances](data_find.md): server.dataStore.find reads a page of instances, or of their items, from the store: a filter chooses them, a sort orders them, and a cursor walks through them a page at a time.
- [Data objects](data-objects.md): A data object in the diagram stands for data the process works on: a client, an order, a policy.
- [Who may do what](security.md): The engine (bpmn-server) does not sign anyone in: the calling application authenticates the user and tells the engine who it is.
- [Environments and read-only servers](environments.md): APP_ENV in .env says which environment a server is: development, test or production.

## Modeling

- [The model editor](modeler.md): bpmn-web's model editor is bpmn-js with a properties panel that offers what bpmn-server runs, checks the model as it is edited, and runs it, step by step, before it is saved…
- [Exporting and importing models](export-import.md): Move models between servers: choose several at once, and what each needs comes with them in one .zip, or take one file alone.
- [Checking models](verify.md): verifyModel checks a BPMN model the way bpmn-server loads and runs it, without running it.
- [Testing and debugging](testing.md): A model is ready when it passes three kinds of checks:
- [Scripts and expressions](scripting.md): BPMN-Server provides scripting throughout the workflow.
- [Decisions (DMN)](decisions.md): A business rule task evaluates a DMN decision: a decision table (or a literal expression) kept in its own file, next to the models.
- [Labels](labels.md): A case is known by what identifies it: Car: Porsche 911 · Buyer: staff, not only by its case id.
- [Documentation, instructions and confirmation](documentation.md): A model's documentation says three things to the people who work with it:
- [Showing a field only when it has something to show](form-fields.md): A form shows the fields its task needs.
- [A model's own case ID](case-id.md): A case is known by its id (data.caseId): the label Leave #LV-2026-0007, the lists' caseId column, a search.
- [Form rules](form-rules.md): The engine checks a task's form rules when the task is completed.
- [Lists and lookups in forms](form-lookups.md): A form field can offer choices from your application: a drop-down of departments, or a search for an employee.
- [A process explained](process-guide.md): Every process has a guide for the people who work in it: How this process goes, at /guide/<process>.
- [Timers](timers.md): Every timer is saved with its case, so when the server restarts the timers go on where they were.
- [Conditional events](conditional-events.md): A conditional event waits until a condition on the case's data becomes true.
- [Pages](pages.md): OWF's pages for an application's people: the model catalog, the model editor, the cases, one case and analytics.
- **BPMN by example**
  - [Overview](examples.md): Each page here takes one BPMN element or pattern: what it does in OmniWorkflow, the model's XML for it, and what the engine does when it runs.
  - [Service task](examples/serviceTask.md): A service task is a step the process does by itself, with no person involved.
  - [Script task](examples/scriptTask.md): A script task runs a small piece of JavaScript on the case's data, with no person and no outside call.
  - [Business rule task](examples/Business Rules.md): A business rule task runs a DMN decision table: the model asks a question, and the table answers it from the case's data.
  - [Conditional flow](examples/conditionalFlow.md): A sequence flow can carry a condition, so the path is taken only when the condition is true.
  - [Script listeners](examples/scriptEvents.md): Any element can carry listeners: small scripts the engine runs just before the element starts and just after it ends.
  - [Gateways](examples/gateways.md): A gateway splits a process into branches, or brings branches back together.
  - [Event-based gateway](examples/ebg.md): An event-based gateway waits for whichever of its events happens first.
  - [Link events](examples/link-events.md): A link event connects two parts of one diagram without a sequence flow drawn between them: a large model's next page, or a loop back that would cross the whole drawing.
  - [Multiple start events](examples/multiStartEvent.md): A process can have more than one start event, so the same model can be entered in different ways: a person starting it, a message arriving, a timer firing.
  - [Input fields](examples/inputFields.md): A user task can carry a form: the fields the person fills in to complete it.
  - [Boundary events](examples/boundary-events.md): A boundary event sits on the edge of an activity and waits while the activity does:
  - [Messages](examples/msg-throw-catch.md): Two separate processes can talk to each other with messages.
  - [Signals](examples/signal-throw-catch.md): A message goes to one receiver.
  - [Errors and escalations](examples/error_events.md): When a step cannot do its work, the model should say what happens next.
  - [Call activity](examples/callProcess.md): A call activity runs another process as a step.
  - [Multi-instance (loops)](examples/loop.md): Any task, or a sub-process, can be multi-instance: it runs once for each value of a collection, one after the other (isSequential="true") or all at once (parallel, the default).
  - [Subprocess](examples/subProcess.md): A subprocess groups steps inside a process.
  - [Transactions](examples/transactions.md): A transaction is a subprocess whose steps belong together: either they all stand, or the ones that already finished are undone.
  - [Ad-hoc subprocess](examples/adHoc.md): Ad-Hoc subprocess allow you to choose the activity you like to invoke: - On start of subprocess, every activity with no incoming flow starts, in a wait state; one with an…
- **Try a feature**
  - [Overview](walkthroughs.md): Each page here is a short walkthrough of one feature: what to set up, what to do, and what you should see.
  - [Load a client through a data object](walkthroughs/load-client-data.md): A data object connected to an element is loaded by the application when the element runs, and kept in the case's data.
  - [Use ${...} expressions](walkthroughs/model-expressions.md): Model Start → Needs approval?
  - [Retry a failed task](walkthroughs/retry-task.md): A task whose work throws stays in the case with status error, for an administrator to run again.
  - [Review with Report and History](walkthroughs/report-and-history.md): Open Leave Application in the sample application (npx bpmn-server init owf-app --sample), or model Start → Review (user task) → End in a local one.
  - [Revise a model with running cases](walkthroughs/revise-running-model.md): With SAVE_SOURCE=true (in the application's .env, before it starts), each case keeps the model it started with, so a corrected model does not reach the cases already running.
  - [Keep a waiting case in SQLite](walkthroughs/sqlite-resume.md): A SQLite file needs no database server: cases, models, locks, users and sessions are kept in it.

## Integration

- [Integration, step by step](integration/integration-guide.md): Two ways to put OmniWorkflow in an application: inside your server (bpmn-web runs in your Node.js server, with your routes, and your application signs people in), or remote…
- [Handoffs: a person sent to one page of OWF](handoffs.md): An application that runs OWF beside it signs its people in and keeps their sessions.
- [The browser test of an integrated application](e2e.md): bpmn-web-e2e replays the flows in your models' .feature files (the tests npm test already runs in the engine) in a real browser, through the application's own pages, as…
- [Integrating your application](customization.md): OmniWorkflow's engine, bpmn-server, can run inside your application, and bpmn-web adds the pages, the model editor, the HTTP APIs and the add-ons around it, as a server of its…
- [Calling it from your application (C#, Python, curl)](integration-examples.md): Any application that can make HTTP calls can run workflows: C#, Java, Python, Go, PHP, Ruby, or Node.js.
- [Connectors (REST APIs)](connectors.md): A service task can call a connector instead of a service.
- [The application's contract](app-contract.md): An application tells OmniWorkflow what its workflows may use of it in one file, app-contract.json, in its folder (the folder it runs in; the configuration's appContract names…
- [Custom delegates](delegates.md): The app delegate is your application's code that the engine calls: the services service tasks call, and hooks on what the engine does.
- [Custom persistence](persistence.md): Where instances, models and everything else are kept, and how to change it.
- [Invoking workflows](invokation.md): People who work on cases need a user interface: one to choose a workflow to start, and to see their outstanding and recent tasks.
- [The engine's API](api-summary.md): What an application calls when it holds the engine itself.
- **bpmn-client**
  - [Installing it](bpmn-client.md): A small Node.js package for calling a running OmniWorkflow server from another application: it starts processes, lists and completes tasks, and reads cases, each call acting as…
  - [The client API](client-api.md): An application calls a running server over API v3 (/api/v3), from any language.
- [Example: Buy Used Car, three ways](examples/buy-used-car.md): One small process, run three ways: in the web application, from code in the engine's own process, and from another application over the API.

## Add-ons

- **Policies**
  - [Policies](add-ons/policies.md): A policy says how work is performed: who does a task, by when, who is told, what happens when it is late, and who may see and do what.
  - [Assignment](add-ons/assignment.md): Assignment decides who works on each task, and who may start a process.
  - [Assignment policies](assignment-policies.md): A user task can say who works on it by naming an assignment policy: a decision table, kept with the models, whose first matching rule assigns the task when it starts.
  - [Notifications](add-ons/notification.md): Notifications tell people what happens to their work.
  - [Notification policies](notification-policies.md): A process can say who is told what, and when, by naming a notification policy: a decision table, kept with the models, whose every matching rule sends a notification.
  - [Access Control](add-ons/security.md): Access Control decides who may see a case and what they may do in it.
- [Labels](add-ons/labels.md): The Labels add-on names each case and task from its data: a case Client: acme · Order: 1234, a task Approve 90.
- [Model Options](add-ons/modeling.md): The Model Options add-on decides what the model editor offers, each part switched on or off on its own.
- [Extended Forms](add-ons/forms.md): The Extended Forms add-on gives a form field its choices from a source, as the form is filled.
- [AI Agents](add-ons/ai.md): The AI Agents add-on lets a person give their AI agent a link to this site: the agent then works as them.
- [Messaging](add-ons/messaging.md): Every OWF server has an outbox: what a case sends (a message to another case, a signal, a notification, an item's snapshot) is kept in the case itself, saved with its state in…
- [Action links](add-ons/endpoints.md): Called interaction endpoints in the design and the API (/api/v3/endpoints).
- [Item sync](add-ons/item-sync.md): An application may want its user tasks in its own relational database, to list, join and report on them as it likes.

## Operate

- [Installation](setup.md): init creates, by default (--minimal), a one-model Hello application, with no application's code in it: processes/Hello.bpmn and its tests (Hello.feature), src/appDelegate.ts…
- [Configuring the engine](configuration.md): An application that creates the engine itself gives it a Configuration: where the models are, where the cases are stored, how timers behave, and which components to use.
- [Docker](docker.md): Install the OmniWorkflow distribution with Docker.
- [The web application](bpmn-web.md): bpmn-web is the web host for bpmn-server: it provides the Workbench, task lists, model and decision editors, administration pages, and REST APIs.
- [The Settings page](integration-settings.md): Dashboard ▸ Settings (/dashboard/settings) is where administrators and designers set up the server, and turn the add-ons on and off.
- [Lists, columns and filters](list-columns.md): Each person chooses what the lists show.
- [Performance and test coverage](performance.md): This page gives the speed, load and memory figures from OmniWorkflow's own test suites, the effect of the database indexes, and how much of the code the tests run.
- [Advanced topics](advanced.md): A command after --, with the answers to its questions, runs just that and quits: for scripts, and for a server (on one made by the installer, owf cli ...
- [Frequently asked questions](faq/index.md): Have the task write what it produces into the case's data under a name of your choosing, and let later tasks read that name.

## Reference

- [Features](features.md): What bpmn-server, bpmn-web and bpmn-client do, area by area, each with where it is documented, its code and its tests.
- [Specs](specs.md): The rules the engine follows, one behaviour each, and the tests that verify them.
- [Settings (.env)](settings.md): An application has two places for settings.
- [API v3](api-v3.md): Every call acts as one user: a user's token (Authorization: Bearer), or the service key (x-api-key) for the service account.
- [Engine and client classes](api/readme.md): bpmn-server
- [Contributing](Development.md): bpmn-server, bpmn-client, bpmn-web, the docs and the sample application are one repository, bpmnServer/bpmn-server; npm workspaces link the packages to each other, so a change…

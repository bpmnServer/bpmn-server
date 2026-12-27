# bpmn-web: the web application

`bpmn-web` is the web host for `bpmn-server`: it provides My work, Design, Administration, model and decision editors,
administration pages, and REST APIs. Your application supplies the models, settings, users, and app delegate.

Set it up with [Installation](setup.md); what the editors offer is on
[the model editor](modeler.md) and [the Settings page](integration-settings.md).

## The menu

Every page has the same menu: **Dashboard**, and the logo goes to the welcome page. The site's address (`/`) is the
**welcome page**, for everyone, signed in or not: the application's own `welcome.md` (in its folder, beside
`ui-shell.json`; Markdown with headings, lists, bold, code and http(s) links), or OWF's own words when there is none,
then where to go: **Design**, **Administration** and **My work** as the person's role allows, **Sign in** for a
visitor. `bpmn-server init` writes a `welcome.md` to edit. Signing in takes a person to their home, and `/home` is that
address: **Design** for a designer, **Administration** for an administrator who does not design, **My work** for
everyone else (the Workbench that was at `/` is retired in 3.9). For a designer or an administrator, Dashboard is a drop-down: **My work**
(their tasks and processes), **Design** (designers: the models, decisions and policies as tabs, their tests; a model
renamed, deleted or exported from there), **Analytics** (administrators, designers and the groups `PERFORMANCE_GROUPS`
names), **Administration** (administrators; under it **Notifications**, with the Policies add-on, and **Messages**) and
**Settings**. Everyone else has **My work**, **Notifications** and, when
they may, **Analytics** in the menu itself. **AI Agent** (`/ai/key`) is there for everyone signed in, with the AI Agents
add-on. On the right: the user (My account, Sign out) and About. The model and
decision editors show the same places in their header. A page's own links (Design's tabs, the docs' pages)
are in the page, not in the menu, and pages that only say something (not found, not allowed, an error) have the menu too.

## Create an application

The steps are in [Installation](setup.md); in short: you need Node.js 20.11 or later. MongoDB is the default production database, but SQLite and in-memory development setups
are also supported.

Create an application with the setup wizard:

```sh
npx bpmn-server init owf-app      # creates the application and asks for its settings
cd owf-app
npm start
```

For a quick local run without MongoDB:

```sh
npx bpmn-server init owf-app --memory
cd owf-app
npm start
```

For an existing application, run `npx bpmn-server setup` to review or change its settings. Use `--profile production`
or `--profile development`, and `--yes` to accept the profile's values without prompts. See [Installation](setup.md)
for the full setup flow and production checklist.

The application's `.env` holds machine-specific values and secrets. A typical production configuration includes:

```env
PORT=3000
MONGO_DB_URL=mongodb://localhost:27017/owf-app
API_KEY=...                      # generated; callers of the REST APIs send it
```

Open http://localhost:3000 and sign in as `admin`, with the password the server printed when it first started
(`ADMIN_PASSWORD` in `.env` chooses it instead) ([The first start](setup.md#the-first-start)).

## The current interface

Design is a designer's starting point: the models, decisions and policies, and the model editor from there:

![bpmn-web's model editor](tutorial/design/editor.png)

The model editor's **Test** tab runs model scenarios without sending real notifications or calling real external
systems:

![bpmn-web Test tab](tutorial/design/tests.png)

`init` creates a one-model Hello application, with the app delegate and settings
(`--sample`: the sample application, a few models and the services they call). The repository,
[bpmnServer/bpmn-server](https://github.com/bpmnServer/bpmn-server), has it as `sampleApp`, and the working
application with more models and the tests as `testSampleApp`: see [Installation](setup.md).

## Docker installation
bpmn-web and MongoDB in two containers. Docker is all you need, and two files. On Linux or macOS:

```sh
mkdir bpmn-web && cd bpmn-web
curl -O https://raw.githubusercontent.com/bpmnServer/bpmn-server/main/docker/docker-compose.yml
curl -O https://raw.githubusercontent.com/bpmnServer/bpmn-server/main/docker/up.sh
sh up.sh
```

On Windows (PowerShell):

```powershell
mkdir bpmn-web; cd bpmn-web
curl.exe -O https://raw.githubusercontent.com/bpmnServer/bpmn-server/main/docker/docker-compose.yml
curl.exe -O https://raw.githubusercontent.com/bpmnServer/bpmn-server/main/docker/up.cmd
.\up.cmd
```

Open http://localhost:3000 and sign in as `admin`. The first start creates `.env` next to `docker-compose.yml`
with random keys and the password, and prints the password; see [Docker](docker.md).

## Command-line interface

bpmnServer provide some basic functionalities using CLI. In the application's folder run `npm run cli`; in a
Docker installation it runs in the container: `sh owf cli`, `.\owf.cmd cli` on Windows, or
`docker compose exec server npm run cli` (see [Docker](docker.md#the-console-cli)).

```sh
npm run cli


server started..
Commands:
        q       to quit
        s       start process
        lo      list outstanding items
        li      list items
        l       list instances for a process
        di      display Instance information
        i       Invoke Task
        sgl     Signal Task
        msg     Message Task
        se      Start Event
        rs      Restart an Instance
        d       delete instnaces
        lm      List of Models
        lme     List of Model Events
        ck      Check locked instnaces
        re      Recover hung processes
        lu      List Users
        spw     Set User Password
        sv      Call one of the application services on its own: sv <name> [JSON input] [user], e.g. sv managerOf {"userName":"david.kim"} sarah.chen
        co      List connectors (coa add, cok set its key, coe enable/disable, cot test, cor refresh, cod delete, coc call)
        ?       repeat this list

From the command line, a command and its answers: npm run cli -- cod asana (then it quits)
Enter Command, q to quit, or ? to list commands
>
```

## Update an existing application

```sh
npm update bpmn-server bpmn-web bpmn-mcp
```

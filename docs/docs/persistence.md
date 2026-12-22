# Custom persistence

Where instances, models and everything else are kept, and how to change it. The application's configuration, in `settings/config.ts` or an embedded server's own, takes these options.

## Storage

Instances and models are kept in MongoDB by default. The configuration's `documentStore` replaces it, for both
data stores:

A bpmn-web application needs no code for SQLite: `DATABASE=sqlite:./data/bpmn.sqlite` in `.env` keeps everything in that
file: instances, models, locks, and the users and sessions too (since 3.7, on the same store as the instances). `npx
bpmn-server setup` offers it. A MongoDB server's users and sessions stay where they were.
[Try it: keep a waiting case in SQLite](walkthroughs/sqlite-resume.md).

- `SqliteDocumentStore(file)` keeps everything in one SQLite file (Node's built-in `node:sqlite`, Node 22.13 or later;
  22.5 to 22.12 with --experimental-sqlite): no database server, for small installs, demos and desktop use. Several servers may share the file.
- `MemoryDocumentStore` keeps everything in memory, for tests and demos.
- An application can implement `IDocumentStore` to use its own database.

```ts
import { SqliteDocumentStore } from 'bpmn-server';

const store = new SqliteDocumentStore('./data/bpmn.sqlite');
const configuration = new Configuration({
    // ... as above
    documentStore: () => store,
});
```

Or in memory:

```ts
import { MemoryDocumentStore } from 'bpmn-server';

const store = new MemoryDocumentStore();
const configuration = new Configuration({
    // ... as above
    documentStore: () => store,
});
```

Two servers given the same store share it, as two servers on one database do.

## Data store options

```ts
dataStore: (server) => {
    const ds = new DataStore(server);
    ds.enableSavePoints = true;  // keep a save point for each item, so an instance can be restarted from it
    ds.saveLogs = true;          // save each instance's log with it (the default)
    ds.saveSource = true;        // save the model with each instance, so it runs to the end on the model it started with
    return ds;
},
```

A case can choose for itself with its start option `flags` (`{ flags: { savePoints: true, saveLogs: false } }`).

bpmn-web sets the three from `.env`: `SAVE_POINTS`, `SAVE_LOGS` and `SAVE_SOURCE`, each on only when it is `true`
(so in bpmn-web, a setting left out is off).

The collections' names are database settings (`database.MongoDB` in the configuration), each with its default:
`Instance_collection` (`wf_instances`), `Locks_collection` (`wf_locks`), `Archive_collection` (`wf_archive`) and
`Counters_collection` (`wf_counters`). The full list of collections is in [Workflow data](data.md#what-is-stored).

## Model data store options

`definitions: (server) => new ModelsDatastore(server)`, the default, keeps each model as files in `definitionsPath`
(`<name>.bpmn`, its `.svg` and its tests), and an index of the models in `wf_models`, on the same document store as the
instances, so cases can be found by what their models contain. `definitions.rebuild()` (at each server start that runs
timers) brings the index up to date with the files, so a `.bpmn` file edited outside the server is picked up then.

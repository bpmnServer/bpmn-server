# Advanced topics
## command line interface

```sh
>npm run cli
```
```text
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
```

### One command, from the command line

A command after `--`, with the answers to its questions, runs just that and quits: for scripts, and for a server
(on one made by the installer, `owf cli ...` does the same). A yes/no question it does not answer is yes.

```sh
npm run cli -- lm                 # the models
npm run cli -- co                 # the connectors
npm run cli -- cod asana          # delete the connector asana
npm run cli -- spw alice N3w-pass # set alice's password
npm run cli -- lu                 # list the users
```

**Users: `lu` and `spw`.** They list and change the users bpmn-web keeps itself, on the database the console is started
against (a MongoDB or a SQLite file; a running server sees the change at once). They need a database that outlives the
console: with `MONGO_DB_URL=memory` the console makes its own empty one, so there is nothing of the server's to list or
change. A password is hashed as it is saved. `spw` says `Password set for <user>.`; for a user that does not exist it
says so and exits 1, so a script can tell.

In an application that manages its own users ([your users: a user manager](integration/integration-guide.md#a5-your-users-a-user-manager);
the HR demo does), there are none of bpmn-web's to show: `lu` and `spw` say that the application manages its own users, and
`spw` exits 1. Change those users in the application. Test: `apps/testSampleApp/test/web/console-users.test.mjs`.

## Instance Locking

Instance Locking is provided to ensure concurrencies supporting multiple nodeJS servers running against same MongoDB.
This is also useful, when having one server, since there is a potential of multiple requests can be running against the same instance.

The intent is to ensure that only one process/executing is running against the instance, others have to wait till completion.

This is accomplished through the `wf_locks` collection, on whichever store is used.

When a server fails, the instances it was running may stay locked. A lock older than `locks.staleAfter` (five minutes
by default, see [Configuration](configuration.md)) is taken over by the next server that needs it; the console's `ck`
lists the locks and, when you answer yes, releases them all.

## Scalability Feature

Scalability feature works out the box, no additional action on your part.

- define servers pointing to the same database;
- each server has its own identity as a lock owner: by default `SERVER_ID`, else one made from the host, the process
  id and a random suffix, so there is nothing to set;
- every server may run timers: before a timer fires, the server claims it, so one server fires each, and each server
  reads the store again every `timers.pollInterval` to take up the timers of one that stopped
  ([Timers](timers.md#several-servers-and-restarts)).

A server that should run no timers at all is started with `{ cron: false }`:

```
const server = new BPMNServer(configuration, logger, { cron: false });

```
## Concurrency Implementation
- Workflow instances are database bound; retrieved and saved all the time
- Before retrieving the instance, a lock is issued against it in collection `wf_locks`
- After execution of an instance is complete and data is saved, lock is released.
- This to ensure only one operation can be performed against the workflow at any time, other operations will have to wait for the lock to be released.
- The scope of the lock is the workflow instance only, other instances of same model or different models can still be executed

## Hung Tasks

When running long running tasks and a system failure occures, bpmn-server saves the activity state at start and recognize the hung task on restart

`cli` provides with an option to recover, however, you can write your own code :

To detect hung instances:

```js
	var list = await server.dataStore.findItems({ "items.status": "start" });
```
To recover (on the engine itself, as the console does; through `api.engine.invoke`, pass a user such as `SystemUser`
instead of `null`):

```js
		let ret = await server.engine.invoke({ "items.id": item.id }, {}, null, { recover: true });
```

The console's `re` does this, and the Admin dashboard lists hung items. A restart doesn't recover them by itself.

**A recovered step runs again from its start.** bpmn-server can't know how far it got before the failure, so a service that had already sent an email or charged a card does so again. Make services that have side effects safe to repeat, for example with the instance and item ids as an idempotency key, or check before recovering. Timers aren't affected: one that falls due while the engine is down fires once when it's back.

## Data Archiving

bpmn-web's `scripts/archive` takes two parameters:

1. days to archive, e.g. 30: the instances that ended more than 30 days ago are moved to the archive collection
   (`wf_archive`, `Archive_collection` in the database settings);
2. days to clean the archive, e.g. 120: the archived instances that ended more than 120 days ago are erased from it.

```sh
node dist/scripts/archive 30 120
```

It prints the cut-off of each step and how many instances it erased from the archive. Run without both numbers, it
says:

```text
Requires 2 parameters: 1) daysToArchive 2) daysToCleanArchive, e.g. node dist/scripts/archive 30 120
```

## Restarting Completed Workflow

Restarting an already completed instance at a particular node is achieved by calling [api.engine.restart](api/classes/APIEngine.md#restart)

 this function requires dataStore.enableSavePoints to be true in configuration.ts

 ```ts
 		dataStore: function (server) {
			let ds=new DataStore(server);
			ds.enableSavePoints=true;
			return ds;
		},
 ```
 
 this add a savePoint for each item, allowing you to select that item to restore it.

The case goes back to how it was at that item's save point: the item waiting again, what came after it gone, with the case's data and the data you pass. Completing the item goes on from there. Without save points the call is refused (`No savePoint found for item`), and a case that has not ended is refused too unless you pass `{ rewind: true }`. Each case can keep its own with the start option `{ flags: { savePoints: true } }`.

In bpmn-web, `SAVE_POINTS=true` in `.env` turns save points on. See the example `apps/testSampleApp/examples/restart.test.ts`.


## Performance Benchmark

For measured figures (speed, load, memory, the effect of the indexes) and the commands that reproduce them, see [Performance and test coverage](performance.md).

To time the queries of [dataStore.find](data_find.md) in your own application, set this in `.env`:
```.env
ENABLE_PROFILER=true
```
Each such query is then printed with its time, for example `find: 40.099ms`, and its count, `find-count`.

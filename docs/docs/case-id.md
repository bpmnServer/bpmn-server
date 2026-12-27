# A case's own id

A case is known by its id (`data.caseId`): the label `Leave #LV-2026-0007`, the lists' *caseId* column, a search. The
application that starts a case can send it. A model that wants its own makes it in a **script on its start event**, with
a service of the application's that gives a number that is never used twice.

```js
// the start event's start script
if (data.caseId) return;                                          // one the caller sent is kept
return appServices.newCaseId('LV').then(id => { data.caseId = id; });
```

`appServices.newCaseId('LV')` answers `LV-2026-0001`, then `LV-2026-0002`, and so on. A script can't `await`, but a promise
it **returns** is waited for, so the case does not go on until the id is there.

## The service

The test sample application's `apps/testSampleApp/delegates/appServices.ts` has it; copy it into the application's own services:

```ts
async newCaseId(prefix: string) {
    const year = new Date().getUTCFullYear();
    const key = `${prefix}-${year}`;
    const n = await this.appDelegate.server.dataStore.nextSequence('caseId', key);
    return `${key}-${String(n).padStart(4, '0')}`;
}
```

`dataStore.nextSequence(name, key)` is the engine's counter: it gives the next number for that name and key, and **never the same
one twice**, when cases start at once or on several servers. It is kept with the data store, in the collection
`wf_counters` (`Counters_collection` in the MongoDB settings names another), under a unique index, so it works on
MongoDB, SQLite and memory alike. A number a failed start used is not given again: there can be gaps, never repeats.

- The key says what counts together: with the year in it the number starts again every year; with the prefix alone it never does.
- The id is made when the case starts, so a label, an instruction and a confirmation can show it: `Case: ${data.caseId}; Leave by ${data.requester}`
  shows `Case: LV-2026-0001 · Leave by ann`, and *Case* is a column and a filter in the lists ([Labels](labels.md)).
- The web pages that start a process on their own send a number of their own as `caseId`; the `if (data.caseId) return;`
  line would keep it. A model whose script should always win does not test for it.

# Mocks: services answered by JavaScript beside the model

A model calls services: a service task's `implementation` (`lookupBalance`, `hr.lookupEmployee`) or a connector's operation (`crm/findCustomer`). Before those services exist, **mocks** answer for them. A mock is a plain JavaScript function in a file beside the model. With mocks, a model can run, be tested and be simulated without any delegate code. An AI agent that builds a model can write its mocks at the same time.

Mocks answer **outside production only**. In production they are ignored.

## The files

```
processes/
  leave-request.bpmn
  leave-request.feature
  leave-request.mocks.js      the model's own mocks
  common.mocks.js             mocks every model of the folder may use
  mock-data/
    leave-request.json        what the model's mocks keep between calls
    common.json               what the common mocks keep
```

A mock is a top-level function named after the service. It gets the call's input and the case's data:

```js
// leave-request.mocks.js
function lookupBalance(input, data) {
  return { days: data.employeeId === 'E-100' ? 3 : 20 };
}

// a dotted name (hr.lookupEmployee) is reached through objects
const hr = {
  lookupEmployee(input, data) { return { id: data.employeeId, name: 'Ann' }; },
};

// any other name, a connector's operation too, goes in an object called mocks
const mocks = {
  'crm/findCustomer': (input) => ({ id: input.id, tier: 'gold' }),
};
```

What a mock returns is the task's output, the same as a real service's. The task's output parameters save it in the case's data. To raise a BPMN error, return `{ bpmnError: 'NotFound' }`, as a service does.

## Which answers first

A service call is answered by the first of these that has the service:

1. the scenario's `@stub`, in a test;
2. the model's mock: `<model>.mocks.js`;
3. the host's service: the delegate's, or a connector;
4. the common mock: `common.mocks.js`.

So a model's mock stands in for a real service even where one exists, and a common mock only fills in for services the host doesn't have.

## What a mock can do

- **It gets copies** of the input and the case's data. What it changes in them is not kept.
- **It keeps its own data in a JSON file**, described in the next section.
- **It runs in the script sandbox:** no Node.js, no files, no network and no timers, with a time and a memory limit. That makes a mock written by anyone safe to run, on a shared trial site too.
- **The run says which mock answered.** The case's decisions show `answered by a mock: leave-request.mocks.js`, so the instance page and a test case's log record it. The catalog's Simulate replays those logs.

## A mock's data file

A mock can keep what it needs between calls, such as a leave balance or the bookings made, in its own data file. The file is a JSON object in the models folder's `mock-data/` folder:

- `mock-data/<model>.json` for the model's mocks;
- `mock-data/common.json` for the common mocks.

The mock gets the object as its third argument, `store`. What it changes there is written back to the file when it returns:

```js
// leave-request.mocks.js
function bookLeave(input, data, store) {
  store.bookings = store.bookings || [];
  store.bookings.push({ employee: data.employeeId, from: input.from });
  return { bookingId: 'BK-' + store.bookings.length };
}
```

- **There is no file until a mock writes one.** Until then, `store` is `{}`. To give the mocks data to start with, write the file yourself. To start over, delete it.
- **Every call reads the file again,** so a change you make by hand is seen by the next call.
- **The file is written only when the mock changed `store`.**
- **Calls to one file wait for each other,** so two cases running at the same time don't lose each other's change.
- **If the file isn't a JSON object, the call fails** with an error that names the file, and the file is left as it is.

Because the data file carries over from one run to the next, a mock that uses it can give a different answer each time. A test that needs a known answer can stub the call with `@stub`, or start from a data file it writes first.

## Where mocks answer

| `APP_ENV` | Mocks |
|---|---|
| `development`, `test` | answer, unless the configuration says `mocks: false` |
| `production`, or not set | ignored: the server says so once when it first meets a mock file |

A connector's **Outside production** answers ([Connectors](connectors.md#outside-production)) follow the same rule. A model's mock of a connector's operation comes before them.

Design: [docs/design/model-mocks.md](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/model-mocks.md).

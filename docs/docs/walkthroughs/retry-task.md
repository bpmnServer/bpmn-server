# Retry a failed task

A task whose work throws stays in the case with status `error`, for an administrator to run again. This example uses
a service of your application whose failure you can turn on and off.

1. In your application's services, add a method such as `callOut` that throws
   `Object.assign(new Error('Service unavailable'), { code: 'ECONNREFUSED' })` while the dependency is down, and
   returns `{ ok: true }` once it is up.
2. Model **Start → Call service → End**, with the service task calling `callOut`, and **Exceptions raise a BPMN
   error** left unchecked. Start it while the dependency is down.
3. Open the case: it shows **failed at Call service**, with the exception's message. The failed item's
   `statusDetails.code` is `ECONNREFUSED`.
4. Bring the dependency back and, as an administrator, click **Retry** on that item. The same item runs again and the
   case reaches **End**. From the application, the same is
   `await server.engine.retry({ 'items.id': failedItemId })`.

Retry runs the task's work again: when it writes to another system, give it an idempotency key, or check whether
the attempt before already made the change.

To handle the outage in the process instead, check **Exceptions raise a BPMN error** and attach an error boundary
event for `ECONNREFUSED`, leading to a path of its own: run again while the service is down, the case takes that
path instead of waiting for a Retry.

See [Throwing exceptions](../execution.md#throwing-exceptions), and the engine's failure and retry cases,
[task-exceptions.test.mjs](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-server/test/task-exceptions.test.mjs).

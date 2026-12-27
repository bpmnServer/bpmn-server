# Tutorial 6: Calling services

**The requirement:** an approved request is recorded in HR's system. If that system refuses it, HR fixes it and it is
tried again. Reminders and the outcome reach people.

## A service task calls your code

**Record the leave** is a service task. Its **Service name** is `recordLeave`, a method of your application's
services, in `delegates/appServices.ts`:

![Record the leave](design/record-service.png)

Its **Inputs** say what it is given (`requester`, `LeaveType`, the dates, `days`, each from the data), and its
**Outputs** what is kept of the answer (`recordId`). The service:

```ts
async recordLeave({ requester, LeaveType, StartDate, EndDate, days }, context) {
    // HR's system decides what it accepts: its refusal (409) is the error the model catches
    try {
        const { output } = await this.appDelegate.server.connectors.call('hr/recordLeave', { body: { requester, LeaveType, StartDate, EndDate, days } });
        return output;
    } catch (error) {
        if (error?.code === 'HTTP_409') return { bpmnError: 'RecordFailed' };
        throw error;
    }
}
```

HR's system, in the sample, is a stand-in served by the application itself (`/api/hr`), reached through the connector
`hr` that the server adds when it starts: a service calling a REST API through a connector. Put your HR system's
connector there.

**Remind the managers** and **Tell the employee** call `notifyUsers`: whom to tell (`users`, user names, or `groups`,
group names: one or a list), a subject and a message. The model decides when and why; the service only sends. In the
sample it only logs what it would send: put your email or chat there.

**Test is an environment of its own:** its own configuration (`.env`), its own database, and its own services:
`delegates/testServices.ts`, a class `TestServices` with the same service names, which answer as the real ones and
send or record nothing. `APP_ENV=test` in the test environment's `.env` makes the application use it; production
never loads it. `npm test` runs as the test environment. After adding a service, restart the server: it reads the service names
from the delegate's source when it starts, and the editor offers them under **Service name**.
`npx bpmn-web-services delegates/appDelegate.ts` prints what it finds.

A service task can also call a **REST API** with no code, through a connector: [Connect external services](tutorial-connectors.md).

## A script task, and expressions in the model

Not every calculation needs a service. Two lighter ways to put logic in the model:

**An expression**, anywhere a model takes a value — a flow's condition, a timer's date, an input or output, an
assignment:

```
${data.days > 10}
Leave for ${data.requester}, ${data.days} day(s)
```

An expression is JavaScript, and it sees `data`, `item`, `instance`, `input`, `output`, `appServices`, `appUtils` and
`appDelegate` — not each process variable by name. Coming from Camunda, write `${data.days > 10}`, not
`${days gt 10}`: the model check (**Problems** in the editor, `bpmn-server verify`) reports JUEL operators and names
an expression does not have.

**A script task**, for a few lines that belong to the process rather than to your application — working out a value
and keeping it in the data:

```js
data.days = (new Date(data.EndDate) - new Date(data.StartDate)) / 86400000 + 1;
data.longLeave = data.days > 10;
```

Decision tables take **FEEL** expressions instead, which is the DMN standard's own language: see
[Decisions](../decisions.md).

Which to use: an **expression** for a value the model reads once, a **script task** for a few lines of the process's
own arithmetic, a **service task** (above) for anything that belongs to your application or reaches outside it — a
database, an API, email. Keep the business's own rules out of scripts where a decision table would show them better.
More in [Scripting](../scripting.md).

## When the service fails

A service answering `{ bpmnError: 'RecordFailed' }` raises that BPMN error. **Not recorded** is a boundary error
event on Record the leave, catching `RecordFailed`:

![Not recorded](design/record-error.png)

It leads to **Fix the record**, a task for HR, and back to Record the leave. The instance never stops halfway: either
the leave is recorded, or someone in HR has it on their list.

What is not a BPMN error is a failure of the service itself (an exception, a timeout): the item is marked failed, the
instance stops there, and an administrator can **Retry** it from its instance page. Tick **Exceptions raise a BPMN
error** on the task to raise those as BPMN errors too, with the exception's code (`ETIMEDOUT`), and catch them with an
error event of their own: one with no error catches any. See [Exceptions as BPMN errors](../execution.md#exceptions-as-bpmn-errors).

## Design choices

- **Model the failures the business knows about** (a refusal, a missing record) as BPMN errors with a path of their
  own, and leave unexpected ones to the retry.
- **Keep services small and named for the business** (`recordLeave`, not `post`): the model reads as the process.
- **Keep what a service answers** that later steps or people need (`recordId`).

Previous: [Tutorial 5](deadlines.md). Next: [Tutorial 7, testing every path](tutorial-testing.md).

# Custom delegates

The app delegate is your application's code that the engine calls: the services service tasks call, and hooks on what the engine does. A web application's delegate extends bpmn-web's `WebAppDelegate`; an embedded engine's, `DefaultAppDelegate`. Service tasks are in [Application integration](customization.md#implement-service-tasks-in-application-code).

## AppDelegate Class

This class handles application specific calls. Extend `DefaultAppDelegate` and override what you need:

```ts
startUp(options);                       // the server starts
getServicesProvider(execution, context);         // the object whose methods service tasks call (default: the delegate)
serviceCalled(input, execution, item, context);  // a service task names no service the provider has
executionStarted(execution, context);
messageThrown(messageId, data, messageMatchingKey, item, context);
signalThrown(signalId, data, messageMatchingKey, item, context);
loadDataObject(name, item, context);
executionEvent(context, event);                  // every event
issueMessage(messageId, data);                   // a message no process is waiting for
issueSignal(signalId, data);
sendEmail(to, msg, body);
moddleOptions;
```

Optional, called only when the delegate has them:

```ts
decisionContext(context, about);   // the application's facts for a decision table or a policy, before it is evaluated
notify(notification);              // delivers a notification a notification policy decided on (bpmn-web's add-on)
instanceLabel(instance);           // a case's label, for a model with no camunda:label of its own
verifyModel(model);                // the application's own checks on a model, after the engine's
mayViewWorkload(asker, of);        // whether asker may see a person's or a team's workload (bpmn-web)
describe();                        // the application's contract (app-contract.json), checked against the code at start
```

**The context** (3.7.5) is the call's: `source` (where it was made: `item`, `element`, `dmn`, `query`, `form`),
`user`, `instance` (its actors: `instance.actors`), `element`, `item` (the item of this call, fixed for it), `data`,
`input`. A service is called `service(input, context)`. The hooks' earlier arguments are still given first. What the
context doesn't have it reads from the execution, as the execution was what code was handed before (`context.tokens`):
deprecated, removed in 4.0; reach the execution through `context.item.token.execution`. See
[the design note](https://github.com/bpmnServer/bpmn-server/blob/main/docs/design/context-object.md) (in the repository).

**A service a decision calls** (3.9: `appServices.tierOf(score)` in a table's cell, a business rule task's or a policy's)
is called with the cell's arguments only; it reads the decision's context, kind `dmn`, with `currentContext()` (exported
by bpmn-server): `source.decision`, `source.policy` (`assignment`, `security`, `notification`), `input`, and the `item`,
`instance` and `user` it was called from. Outside a decision it is `undefined`.

**A service sends by the case's outbox** (3.9): in a step's context, `context.outbox.add(kind, data, key?)` keeps what it
sends in the case, saved with the step's state in the same write, and delivered after that save by the handler the host
registers for the kind (`server.registrations.addOutboxHandler(kind, handler)`). Delivery is at least once: give a key
that stays the same if the step is retried (`book:${context.instance.id}`), and have the receiver deduplicate on it. A
step that fails sends nothing it added. See [messaging](add-ons/messaging.md).

```js
async book(input, context) {
    context.outbox.add('courier.book', { parcel: context.data.parcel }, `book:${context.instance.id}`);
    return { booking: 'requested' };
}
```


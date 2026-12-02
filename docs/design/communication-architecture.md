# OWF – Communication and Interaction Architecture

**Status:** the architecture as written by the product owner (2026-11-30), kept as it was given. The design that follows from it, what exists
today and what is built in what order, is [communication-interaction.md](communication-interaction.md).

## 1. Objective

Extend OWF with communication and interaction capabilities while maintaining the independence and simplicity of the workflow engine.

All communication infrastructure and external interaction services reside in the host application, outside the workflow engine.

The engine executes workflows. The host application manages communication and external interaction.

## 2. Architectural Layers

### OWF Engine

The engine remains responsible for:

* BPMN process execution.
* Sending BPMN messages.
* Receiving and correlating BPMN messages.
* Exposing workflow lifecycle events.
* Executing process and task operations.
* Validating operations against workflow state and business rules.

The engine has no knowledge of communication channels, message queues, inboxes, outboxes, notifications or external interaction endpoints.

No engine changes are required to introduce these capabilities, assuming the existing integration contracts are sufficient.

### OWF Application Services

The host application provides the following optional services:

* Notification Service.
* Outbox.
* Inbox.
* Message Queue Integration.
* Interaction Endpoints.

These services communicate with the engine through its existing APIs, events and App Delegate contracts.

### Integration Adapters

Integration adapters provide communication with external systems through:

* REST APIs.
* Email.
* SMS.
* Message brokers.
* Webhooks.
* Other communication protocols.

## 3. Notification Service

The Notification Service is responsible for determining:

* When a notification is required.
* Who should receive it.
* What information should be communicated.
* Which communication channel should be used.

The service uses workflow events and execution context exposed by the engine.

Notifications may be delivered directly or through the outbox.

Notifications may also contain Interaction Endpoint URLs, allowing recipients to participate in workflows without logging into OWF.

The existing notification architecture follows this separation of responsibilities and should continue to do so.

## 4. Outbox

The outbox is an optional host application service responsible for reliable outgoing communication.

When the engine sends a BPMN message, the App Delegate determines how to handle it.

The delegate may:

* Send the message directly.
* Persist the message in the outbox.
* Publish it to a message queue.
* Invoke an external API.
* Invoke another workflow.

The outbox provides:

* Persistent message storage.
* Delivery tracking.
* Retry management.
* Error handling.
* Operational visibility.
* Recovery following application restart.

A background dispatcher processes outgoing messages and delivers them through the appropriate integration adapter.

The engine remains unaware of these operations.

## 5. Inbox

The inbox is an optional host application service responsible for reliable incoming communication.

The host application receives messages from external systems through message queues, webhooks or other communication channels.

The incoming message may be persisted in the inbox before processing.

The inbox provides:

* Persistent message storage.
* Duplicate detection.
* Deferred processing.
* Retry management.
* Error handling.
* Processing history.

An inbox processor invokes the existing engine message API.

The engine is responsible for message correlation and determining whether the message can be accepted based on the current workflow state.

Not every incoming message requires an inbox. The host application may invoke the engine directly when appropriate.

## 6. Message Queue

A message queue provides asynchronous communication between OWF and external applications.

Message queues are optional integration mechanisms and are not dependencies of the workflow engine.

The host application may integrate with technologies such as RabbitMQ, Azure Service Bus or other message brokers.

For outgoing communication, an outbox dispatcher may publish messages to a message queue.

For incoming communication, a message queue consumer may persist received messages in the inbox before invoking the engine.

The outbox, inbox and message queue address different responsibilities:

* Outbox: reliable outgoing message persistence and delivery.
* Inbox: reliable incoming message persistence and processing.
* Message Queue: asynchronous message transport.

OWF does not need to implement its own general-purpose message broker.

The inbox and outbox may share a common persistent message store and processing infrastructure.

## 7. Interaction Endpoints

An Interaction Endpoint is a controlled, externally accessible binding to an existing OWF operation, with optional user presentation.

It unifies the concepts of incoming webhooks and pre-authorized task access links.

An Interaction Endpoint may allow an external user or application to:

* Start a process.
* Complete a user task.
* Deliver a BPMN message.
* Trigger an event.
* Submit information.
* Invoke another explicitly authorized workflow operation.

### Endpoint Definition

An Interaction Endpoint defines:

* Unique identifier.
* Authorization credentials or token.
* Target workflow operation.
* Optional correlation information.
* Optional presentation or form.

Authorization may include expiration and revocation where required.

### Endpoint Behaviour

There is no distinction between static and dynamic endpoints or between human and system endpoints.

There is no separate usage policy or consumed status.

The endpoint provides access to an operation. The target determines whether the operation is valid.

For example:

* A process start endpoint may repeatedly start new process instances.
* A task completion endpoint accepts a submission while the task is waiting and rejects subsequent submissions once the task is completed.
* A message endpoint invokes the engine's message correlation mechanism.

The engine remains responsible for validating the operation against its current state.

### Presentation

An endpoint may optionally present a form or application page to a human participant.

Without presentation, the endpoint can function as a webhook or external API entry point.

Opening an endpoint URL must not itself perform a state-changing operation. Submission requires an explicit request.

### Security

Interaction Endpoints may provide access without requiring a conventional OWF login.

A secure token or other credential grants narrowly scoped authorization to the target operation.

The host application is responsible for generating, securing, validating and resolving endpoint credentials.

The engine does not participate in endpoint management.

## 8. Integration Contracts

All outgoing communication uses the existing App Delegate and workflow event contracts.

All incoming communication uses existing engine APIs.

The host application is responsible for:

* Receiving external requests.
* Authorization.
* Message transformation.
* Routing.
* Persistence.
* Delivery.
* Retries.
* Presentation.
* Operational monitoring.

The engine is responsible for:

* Workflow execution.
* Message correlation.
* Workflow state management.
* Business validation.
* Accepting or rejecting workflow operations.

## 9. Transactional Reliability

Where reliable messaging is required, the application must ensure consistency between workflow state changes and outgoing message persistence.

A transactional outbox requires atomic persistence of the workflow state and the outgoing message, or an equivalent reliable handoff mechanism.

Persisting outgoing messages in a separate application database does not automatically provide this guarantee.

Similarly, incoming message processing must address duplicate delivery and recovery following partial failures.

These requirements should be addressed at the integration and persistence boundaries without introducing messaging infrastructure into the engine.

## 10. Packaging

OWF should provide reusable reference implementations of these application services as part of its standard host application.

Applications embedding OWF may adopt, replace or omit these services according to their requirements.

These are logical application modules and do not necessarily require separate deployments or microservices.

External message brokers and communication infrastructure remain optional.

## 11. Governing Architectural Principles

* Maintain the independence of the workflow engine.
* Keep communication and interaction infrastructure outside the engine.
* Use existing engine APIs, events and delegate contracts.
* Do not duplicate workflow state or lifecycle management.
* Allow the target operation to determine its validity.
* Keep infrastructure services optional and replaceable.
* Avoid unnecessary configuration and architectural abstractions.
* Address reliability at the appropriate integration boundary.

## 12. Architectural Decision

Notification, Inbox, Outbox, Message Queue Integration and Interaction Endpoints are OWF Application Services, not workflow engine capabilities.

We are extending OWF as a product, not extending the workflow engine.

The engine executes workflows. The host application manages communication and external interaction.

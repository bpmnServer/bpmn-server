# OWF – Functional Add-on Groups

*As given (2026-12-01). How it maps onto the concepts and the add-ons: [work-concepts.md](work-concepts.md).*

## 1. Overview

OWF organizes its add-on capabilities into three functional groups:

* Resource Management
* Monitoring and Notification
* Access Control

These groups govern how work is performed, while the BPMN engine governs the execution and progression of processes.

Each group represents an independent functional domain and may contain multiple components and implementations.

## 2. Resource Management

Resource Management is responsible for allocating the appropriate resources to perform work at the appropriate time, considering qualifications, availability, workload and business priorities.

Resource Management answers the following questions:

* Who is qualified to perform the work?
* Who is available to perform the work?
* When should the work be performed?
* How should work be distributed among resources?
* Under what conditions should work be reassigned or rescheduled?

Functional capabilities include:

* Assignment: Selecting appropriate resources to perform work.
* Scheduling: Allocating time for work execution.
* Availability: Determining resource availability.
* Capacity: Managing resource workload.
* Qualification: Evaluating skills, roles and eligibility.
* Reallocation: Reassigning and rescheduling work when circumstances change.

Resource Management operates on both work requirements and resource capabilities.

Assignment and scheduling belong to the same functional group but may remain separate software components.

## 3. Monitoring and Notification

Monitoring and Notification is responsible for observing the state and progress of work, evaluating it against business expectations, and initiating appropriate responses when specified events or conditions occur.

Monitoring and Notification answers the following questions:

* What should be monitored?
* What is expected to happen?
* When should a condition be evaluated?
* Who should be informed?
* What action should be taken?

Functional capabilities include:

* Monitoring: Observing events, state, data and conditions.
* Time Constraints: Managing deadlines and service-level agreements.
* Notification: Communicating relevant information to interested parties.
* Reminders: Prompting resources to take action.
* Escalation: Initiating corrective or management intervention.
* Exception Handling: Responding to deviations from business expectations.

The conceptual operating model consists of three steps:

1. Observe: Events, time, state and data.
2. Evaluate: Business conditions, policies and expectations.
3. Respond: Notify, escalate or initiate corrective action.

Notification is one possible response to monitoring, but not the only one. Monitoring may also initiate reassignment, rescheduling, management intervention or other business actions.

Monitoring determines when a response is required. Notification manages the communication and delivery of information.

## 4. Access Control

Access Control is responsible for determining who is authorized to access information and perform operations within a given business context.

Functional capabilities include:

* Authorization
* Permissions
* Visibility
* Role-based access
* Context-based access
* Operation-level access

Access Control is independent of assignment. Assigning work to a resource does not necessarily define all the permissions associated with that work.

## 5. Relationship Between Functional Groups

* Resource Management: Who should perform the work and when?
* Monitoring and Notification: Is the work proceeding as expected, and what response is required?
* Access Control: Who is permitted to see or act on the work?
* BPMN Engine: What work needs to be performed according to the process model?

The groups may cooperate through well-defined contracts. For example, Monitoring may identify an overdue task and request Resource Management to reassign it, while Access Control determines who is authorized to perform that operation.

## 6. Architectural Principles

* All three functional groups operate outside the BPMN engine.
* The BPMN engine remains independent of their implementations.
* Functional groups utilize the common OWF add-on infrastructure.
* Integration is achieved through events, hooks and public interfaces.
* Each group may contain multiple independently developed components.
* Implementations may be configurable, replaceable or optional, subject to application security requirements.
* Consolidation into functional groups does not require consolidation into single software modules.

The objective is to establish clear functional responsibilities while preserving the simplicity, independence and general-purpose nature of the OWF BPMN engine.

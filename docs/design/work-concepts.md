# Concepts: how work is organised in OWF

**Status:** a conceptual map (2026-12-01). It says what each concept means, which question it answers, and how they depend on one
another. Where a concept is built, designed or only an idea is said in §9. Details are in each concept's own design.

## 1. The things everything else is about

| Concept | What it is |
|---|---|
| **Model** (process) | The way a kind of work is done: its steps, their order, its decisions. Drawn in BPMN. *Leave Application.* |
| **Case** (instance) | One piece of that work, from start to end, with its data. *Ann's leave for 3 days in May.* |
| **Task** (item) | One step of a case. A **user task** waits for a person; others are done by the system (a service, a script, a timer, a message). *Approve Ann's leave.* |
| **Person, group, role** | Who can do work. Groups and roles are the application's (*People Manager*, *HR*); OWF reads them, it does not own them. |
| **Data** | What the case knows: what the person entered, what services returned. Every decision reads it. |

Every other concept answers a question about these: **who, when, who is told, who may, how long, what is it called, how does it
connect.**

## 2. The questions, and the concept that answers each

| Question | Concept | Answered by |
|---|---|---|
| Who works on this task? | **Assignment** | the assignment policy |
| By when, and how urgent? | **Scheduling** | the assignment policy (dates, priority); the business calendar |
| Is it on time? What happens if not? | **Monitoring** and **escalation** | the monitoring policy |
| Who is told, and what? | **Notification** | the notification policy |
| Who may see it, or act on it? | **Access** (security) | the security policy |
| What is the case or task called in a list? | **Labels** | the labels |
| What does the person fill in? | **Forms** | the task's form |
| How long does work take, where is the time lost? | **Performance** | read from what happened |
| Why did this happen? | **Rationale and history** | kept as it happens |
| How does an application take part? | **Integration** | the contract, the API, services, messages |

A **policy** is a decision table (DMN) that a business person can read and change without changing the model. All policies read the
same things (the task, the case's data, the people involved) and each answers one question. A model names its policies; a task can
have its own besides its process's.

## 3. Assignment: who

* **Assignee:** the one person the task is for. **Candidates:** the people or groups who may take it (**claim** it).
* Decided as the task starts: by the model (a lane, an attribute), or by the **assignment policy**, which replaces what the model said.
* Changed later by a person (a **claim**, a **reassignment**) or by an **escalation** (§5), which asks the assignment policy again.
* Kept on the task, with who decided it and why.

## 4. Scheduling: when

Scheduling ranges from simple to complex. Each level builds on the one before it:

| Level | What it means | Example |
|---|---|---|
| **Priority** | how urgent, relative to other work | *high* when the leave is over 10 days |
| **Due date** | when it must be done | two days after it starts |
| **Follow-up date** | when someone should look at it again | one day after it starts |
| **Business calendar** | durations count working time: hours, weekends, holidays | two days from Friday is Tuesday |
| **Deferral** | not to be worked on before a time; out of the work list until then | *not before Monday* |
| **Planned slot** | a date and time for a particular person to do it | *Ann, Tuesday 10:00 to 11:00* |
| **Availability and capacity** | who is away, how much each person has; assignment takes it into account | skip a manager who is on leave |
| **Scheduled cases** | cases that start on a calendar, not on a request | a review on the 1st of each month; a renewal 30 days before a contract ends |

* Priority and dates are answered **with the assignment** (the same table says who and by when), since both are decided as the task
  starts and read the same data.
* The **business calendar** is shared: due dates, monitoring and availability all count time with it.
* Planned slots and availability make scheduling and assignment one decision (*who is free, and when*); they come last.

## 5. Monitoring and escalation: is it on time

* **Monitoring** watches the time of waiting tasks against their schedule. Its **monitoring policy** says when to **remind**, whether
  a task becomes **overdue** at its due date, and when to **escalate**.
* **Escalation** is what happens when a task is late: its **level** goes up, and the **assignment policy is asked again at that level**,
  so the task can move to someone else (*level 1: the manager's group; level 2: HR*), with a new priority or due date. A level with
  no rule stops it.
* Monitoring also shows what needs attention **now**: overdue, escalated, unclaimed for too long, stuck cases, failed messages.
* Monitoring **decides when**; Assignment **decides who**; Notification **tells**. None of the three does another's job.

## 6. Notification: who is told

* A **notification** is a message to people about something that happened: a task waits for them, it was completed, the case ended,
  a reminder, an overdue, an escalation.
* The **notification policy** says whom, with what message (a template), by which channel. Every rule that matches notifies.
* **The application delivers** (email, its own inbox, a chat): OWF decides who and what, and keeps every notification, sent or not.
* A notification never stops the work: one that fails is kept as failed and the case goes on.

## 7. Access, labels and forms: what each person sees

* **Access** (the security policy): who may see a case, see its data, claim, complete, reassign, restart. It limits what the others
  offer: a person assigned a task they may not see cannot act on it.
* **Labels:** what a case and a task are called in lists, from their data (*Leave: Ann, 3 days*).
* **Forms:** what a person sees and enters for a task or a start: fields, choices, rules on what is valid.

## 8. Looking back: performance, rationale and history

* **Performance** measures what happened: how long cases take, how long each step takes, split into **waiting** (nobody on it) and
  **working** (someone on it), on time or late, how often escalated, per model, step, and (if the organisation chooses) person.
  It only reads; it changes nothing.
* **Rationale:** why each decision was made (*assigned to People Manager by policy LeaveApproval, rule 2*), kept with the case.
* **History:** what the case went through, step by step.

## 9. Connecting: how an application takes part

| Concept | What it is |
|---|---|
| **Integration contract** | What the application and OWF agree: its API, its roles, its services, its screens |
| **Services and connectors** | OWF calling the application (or another system) during a case: *record the leave in HR* |
| **API** | The application calling OWF: start a case, list a person's tasks, complete one |
| **Messaging** | Messages in and out that are kept with the case's state and retried until delivered (an outbox and an inbox) |
| **Interaction endpoints** | A link that does one thing without a sign-in: approve from an email, a webhook from another system |
| **Item sync** | The application's own copy of the tasks, in its own database, kept up to date |
| **Correlation** | One id that follows a request through the application, OWF and the services it calls |

## 10. How they relate

Along a task's life, each concept acts at its moment:

```
case starts ── task starts ──► Assignment: who ──► Scheduling: by when, how urgent
                                   │                      │
                                   ▼                      ▼
                             Notification:          Monitoring: watches the time
                             "a task waits for you"       │
                                                          ├─ before due ─► reminder ─► Notification
                                                          ├─ at due ─────► overdue ──► Notification
                                                          └─ after due ──► escalation ─► Assignment again (next level)
                                                                                         └► Notification
          person claims ─► works (Forms; Access decides what they may do)
          person completes ─► Notification: "completed" ─► next task ...
case ends ─► Notification: "ended"

Throughout:  Labels name it in lists · Rationale and History record why and what · Item sync copies it to the application
Afterwards:  Performance measures it
```

What depends on what:

| Concept | Uses | Used by |
|---|---|---|
| Assignment | data, people, the escalation level | Scheduling (same table), Escalation, Access (limits it), Performance |
| Scheduling | Assignment's table, the business calendar | Monitoring, Performance (on time or late), the work list (deferral, priority) |
| Monitoring | Scheduling's dates, the calendar | Escalation, Notification, the Monitor page |
| Escalation | Monitoring (when), Assignment (who) | Notification, Performance |
| Notification | events from all of the above | the application (delivers) |
| Access | people, data | every list, page and action |
| Performance | what happened: start, assignment, end, due dates, escalations | the Performance page, the application |
| Messaging | the case's own save | Item sync, interaction endpoints (deferred), notifications (later) |

## 11. Principles that hold for all of them

1. **One question, one place.** Who is answered only by Assignment, when only by Scheduling, who is told only by Notification.
   An escalation does not name people; a monitoring rule has no message text.
2. **Policies are the business's.** Decision tables a business person can read and change; the model stays the way the work flows.
3. **The engine knows none of them.** Each is an add-on, off until the application turns it on; turned off, the application can do
   the same itself through the API.
4. **The application owns its people and its screens.** OWF reads its users and roles, and leaves delivery, sign-in and its own UI to it.
5. **Everything is explained.** Every decision is kept with its reason (the Rationale), and every one can be tested in a scenario.

## 12. Status

| Concept | Status |
|---|---|
| Model, case, task, data | built |
| Assignment (policy, claim, reassignment) | built |
| Priority, due and follow-up dates from the model | built |
| Priority and dates from the assignment policy | designed ([scheduling-performance.md](scheduling-performance.md)) |
| Business calendar | designed, later step |
| Deferral, planned slots, availability and capacity | ideas |
| Scheduled cases | built in the model (timer start events); a policy or calendar for them is an idea |
| Monitoring and escalation | designed ([scheduling-performance.md](scheduling-performance.md)) |
| Notification (assigned, completed, ended) | built ([notification-policies.md](notification-policies.md)); reminder, overdue, escalated designed |
| Access (security policy) | built, a first slice ([security-policies.md](security-policies.md)) |
| Labels, forms | built ([labels.md](labels.md), [form-rules.md](form-rules.md)) |
| Rationale, history | built |
| Performance | designed ([scheduling-performance.md](scheduling-performance.md)) |
| Integration contract, services, connectors, API, correlation | built |
| Messaging, interaction endpoints, item sync | built, not tested (branch `communication-interaction`, [communication-interaction.md](communication-interaction.md)) |

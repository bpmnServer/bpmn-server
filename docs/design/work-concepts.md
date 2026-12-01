# Concepts: how work is performed

**Status:** a conceptual map (2026-12-01, revised to the functional groups). It follows
[functional-groups.md](functional-groups.md): the BPMN engine says **what** work needs to be performed; three groups of add-ons say
**how** it is performed. Details are in each concept's own design; what is built, designed or only an idea is in §7.

## 1. The engine and the three groups

| | Question | Concepts |
|---|---|---|
| **BPMN engine** | What work needs to be performed, according to the model? | model, case, task, data |
| **Resource Management** | Who should perform the work, and when? | assignment, scheduling, availability, capacity, qualification, reallocation |
| **Monitoring and Notification** | Is the work proceeding as expected, and what response is required? | monitoring, time constraints, reminders, escalation, exception handling, notification |
| **Access Control** | Who is permitted to see or act on the work? | authorization, permissions, visibility, role-, context- and operation-level access |

Each group is outside the engine, optional, and may be several components. The groups cooperate through defined contracts: Monitoring
finds an overdue task and asks Resource Management to reassign it; Access Control decides whether that operation is permitted.

## 2. What the engine provides

| Concept | What it is |
|---|---|
| **Model** (process) | The way a kind of work is done: its steps, their order, its decisions. *Leave Application.* |
| **Case** (instance) | One piece of that work, start to end, with its data. *Ann's leave for 3 days in May.* |
| **Task** (item) | One step of a case. A **user task** waits for a person. *Approve Ann's leave.* |
| **Data** | What the case knows. Every policy reads it. |
| **Events** | What happens to a case and its tasks: started, assigned, waiting, completed, ended. The groups observe them. |

People, groups and roles are the application's; the groups read them.

## 3. Resource Management: who, and when

Allocating the right resources to perform work at the right time, considering qualification, availability, workload and priority.
It works on both sides: what the work requires, and what the resources can do.

| Capability | Question | In OWF |
|---|---|---|
| **Qualification** | Who is qualified? | groups and roles today; skills and eligibility rules later |
| **Assignment** | Who is selected? | the **assignment policy**: assignee and candidates, as a task starts; a person claims |
| **Scheduling** | When should it be performed? | priority, due date, follow-up date (the assignment policy's dates); a business calendar; deferral; a planned slot for a person |
| **Availability** | Who is available? | who is away or off hours (later) |
| **Capacity** | How is work distributed? | each person's workload, taken into account when assigning (later) |
| **Reallocation** | When is work reassigned or rescheduled? | by a person (reassign), or at Monitoring's request (escalation): the assignment policy asked again, at the next level |

Scheduling ranges from simple to complex; each step builds on the one before:

| Level | Example |
|---|---|
| Priority | *high* when the leave is over 10 days |
| Due and follow-up dates | due two days after it starts |
| Business calendar | two days from Friday is Tuesday |
| Deferral | not before Monday |
| Planned slot | Ann, Tuesday 10:00 to 11:00 |
| Availability and capacity | skip a manager on leave; balance the load |

Assignment and scheduling belong together (the same decision as a task starts reads the same data), and may stay separate
components.

## 4. Monitoring and Notification: is it going as expected

Observing work, evaluating it against expectations, and responding.

| Step | What |
|---|---|
| **Observe** | events, time, state and data |
| **Evaluate** | business conditions, policies, expectations |
| **Respond** | notify, remind, escalate, or another corrective action |

| Capability | In OWF |
|---|---|
| **Monitoring** | the **monitoring policy**: what to watch and what is expected; today designed for time, to cover events, state and data |
| **Time constraints** | a task's due date; a deadline for a whole case (an SLA) |
| **Reminders** | before a task is due |
| **Escalation** | when a task is late: asks Resource Management to reallocate (the next level), and tells whom it should |
| **Exception handling** | a deviation (a failed task, a stuck case, a condition in the data): a response by policy |
| **Notification** | the **notification policy**: who is informed, with what message; the application delivers |

Monitoring decides **when** a response is needed; Resource Management decides **who**; Notification **communicates**. Notification is
one response among others.

## 5. Access Control: who may

Who may see a case, see its data, and perform each operation (claim, complete, reassign, restart), by role, by context (the case's
data, the person's relation to it) and by operation: the **security policy**.

Access Control is independent of assignment: being assigned a task does not by itself define every permission on it.

*To settle:* today a person a task is offered to may claim and complete it unless a security policy says otherwise. Keep that
default, or have permission come only from Access Control?

## 6. How they work together

Along a task's life:

```
Engine: task starts
  └► Resource Management: who (assignment), when (scheduling), considering who is qualified and available
       └► Monitoring and Notification: "a task waits for you" (notification); time constraints start being watched
            ├─ before due ─► reminder
            ├─ at due ─────► overdue ─► notification
            └─ after due ──► escalation ─► Resource Management reallocates (next level) ─► notification
  person claims, works, completes ─ Access Control decides each operation and what they see
Engine: task completed ─► Monitoring and Notification: "completed" ─► next task
```

| Group | Uses | Asked by |
|---|---|---|
| Resource Management | the task, the case's data, people and groups, the escalation level | the engine (a task starts), Monitoring (reallocate), a person (reassign) |
| Monitoring and Notification | the engine's events, the task's dates, the case's data | itself, as time passes; the engine's events |
| Access Control | people, the case's data, the operation | every view and operation, including Resource Management's and Monitoring's |

Principles: one question, one place (who only in Resource Management, when to respond only in Monitoring, what to say only in
Notification); policies are decision tables the business can read and change; the engine knows none of the groups.

## 7. Status

| Concept | Status |
|---|---|
| Assignment (policy, claim, reassignment) | built |
| Priority, due and follow-up dates from the model | built |
| Priority and dates from the assignment policy; reallocation by escalation | designed ([scheduling-performance.md](scheduling-performance.md)) |
| Business calendar | designed, later step |
| Qualification beyond groups and roles; availability; capacity; deferral; planned slots | ideas |
| Monitoring of time: reminders, overdue, escalation | designed ([scheduling-performance.md](scheduling-performance.md)) |
| Monitoring of events, state and data; case deadlines (SLAs); exception handling by policy | ideas |
| Notification (assigned, completed, ended) | built ([notification-policies.md](notification-policies.md)); reminder, overdue, escalated designed |
| Access Control (security policy) | built, a first slice ([security-policies.md](security-policies.md)) |

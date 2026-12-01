# Concepts: how work is performed

**Status:** superseded by [work-rules.md](work-rules.md) (2026-12-01): the rules are one policy with no types, and this
classification is kept only as background. A conceptual map (2026-12-01, revised to the functional groups). It follows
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

### Examples

**Assignment and scheduling in one table** (the assignment policy `LeaveApproval`, for the task *Approve*).
`escalation` is the task's **escalation level**: how many times it has been escalated. `0` as it starts, `1` after the first
escalation, `>= 2` the second and any after. The policy is asked again at each level, so the rows are a ladder: the manager, then
any People Manager, then the HR Director.

| escalation | data.days | candidateGroups | dueDate | priority |
|---|---|---|---|---|
| `0` | `> 10` | `"HR"` | `"P1D"` | `"high"` |
| `0` | - | `actors.manager` | `"P2D"` | `"normal"` |
| `1` | - | `"People Manager"` | `"P1D"` | `"high"` |
| `>= 2` | - | `"HR Director"` | | `"urgent"` |

Ann asks for 3 days: the task goes to her manager, due in two days. Ann asks for 12 days: it goes to HR, due tomorrow, high.

| Capability | Example |
|---|---|
| Qualification | *Approve* needs a People Manager; a contract in French needs someone with the skill *French* (later: a skill, not a group) |
| Assignment | *Approve* is offered to Ann's manager, Bob; Bob claims it |
| Scheduling | due in two working days; follow up after one |
| Deferral | *Prepare the desk* for a new hire: not before a week ahead of their start date |
| Planned slot | *Orientation*: the new hire and Carol from IT, Tuesday 10:00 to 11:00 |
| Availability | Bob is on leave until 12 May: his *Approve* tasks go to his deputy, Dana |
| Capacity | three HR officers: a new *Record leave* goes to the one with the fewest open tasks |
| Reallocation | Bob reassigns a task to Carol himself; or *Approve* is two days late and escalates to the People Manager group |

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

### What causes an escalation

An escalation is one of Monitoring's responses: a monitoring rule finds that what was expected has not happened, and escalates. The
rule says **when**; Resource Management then says **who** at the next level (§3), and Notification tells. The causes:

| Cause | Observe | The rule says | Example |
|---|---|---|---|
| **Late** | time | escalate a time after the due date | *Approve* is 2 days past due |
| **Not taken** | time, state | escalate if nobody has claimed it within a time | offered to HR 8 hours ago, still unclaimed |
| **Case deadline at risk** | time | escalate the open task when the whole case is about to miss its deadline | decided within 5 working days, and 4 have passed |
| **A condition in the data** | data | escalate as soon as a condition holds | more than 20 days asked, or the leave starts in less than 2 days |
| **An event** | events | escalate when something happens to the task or the case | sent back for information twice |
| **Asked by a person** | a person | the assignee (or a supervisor) escalates it | Bob: *I can't decide this one* |

Each raises the level by one. It stops when a level has no rule, or when the task is claimed (for *not taken*) or completed. The
monitoring design so far has *late* only ([scheduling-performance.md](scheduling-performance.md)); the others are to add.

### Examples

**What is watched on a task** (the monitoring policy `ApprovalWatch`, for *Approve*):

| escalation | data.days | remind | overdue | escalate |
|---|---|---|---|---|
| `0` | `> 10` | 4 hours before due | yes | 1 day after due |
| `0` | - | 1 day before due | yes | 2 days after due |
| `1` | - | 4 hours before due | | 1 day after due |
| `>= 2` | - | | | |

**Who is told, and what** (the notification policy `LeaveNotices`):

| event | task | notify | message |
|---|---|---|---|
| `assigned` | `"Approve"` | the assignee, the candidates | *Leave request from ${data.requester}: ${data.days} days* |
| `reminder` | `"Approve"` | the assignee, the candidates | *A leave request waits for you, due ${item.dueDate}* |
| `escalated` | `"Approve"` | the new candidates, the earlier ones | *Escalated to you: a leave request is ${item.escalation} level(s) late* |
| `completed` | `"Approve"` | the requester | *Your leave is ${data.decision}* |

| Capability | Observe | Evaluate | Respond |
|---|---|---|---|
| Reminder | time | *Approve* due tomorrow, still waiting | remind Bob |
| Time constraint (task) | time | *Approve* past its due date | mark it overdue, tell Bob |
| Time constraint (case) | time | a leave request not decided 5 working days after it was asked | tell HR |
| Escalation | time | overdue for 2 days | Resource Management reallocates to the People Manager group; tell them and Bob |
| Data | data | a request for more than 20 days | tell the HR Director as it starts |
| Event | events | *Record leave* in the HR system failed | exception handling: retry in an hour, then tell HR administration |
| State | state | a case waits on nothing (no task, no timer, no message) | show it as stuck; tell the administrator |
| Notification | events | Bob approved | tell Ann *Your leave is approved* |

## 5. Access Control: who may

Who may see a case, see its data, and perform each operation (claim, complete, reassign, restart), by role, by context (the case's
data, the person's relation to it) and by operation: the **security policy**.

Access Control is independent of assignment: being assigned a task does not by itself define every permission on it.

*To settle:* today a person a task is offered to may claim and complete it unless a security policy says otherwise. Keep that
default, or have permission come only from Access Control?

### Examples

| Kind | Example |
|---|---|
| Visibility | Ann sees her own leave requests; Bob sees his team's; HR sees all |
| Data | the field *medical reason* is seen by HR only, not by Bob, though Bob approves the request |
| Role-based | only HR may restart a case |
| Context-based | a manager may not approve **their own** leave, even when it is offered to their group (separation of duties) |
| Operation-level | Dana, Bob's deputy, may complete *Approve* but not reassign it |
| Independent of assignment | Ann's request escalates to the People Manager group, and Ann is a People Manager herself: the group is offered it, but Ann may not act on her own request |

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

### One case, start to end

Ann asks for 12 days of leave on Monday at 9:00.

| When | Who acts | What happens |
|---|---|---|
| Mon 9:00 | Engine | the case starts; the task *Approve* starts |
| Mon 9:00 | Resource Management | 12 days: offered to HR, due Tue 9:00, high |
| Mon 9:00 | Monitoring and Notification | HR is told *Leave request from Ann: 12 days*; reminder set for Tue 5:00, escalation for Wed 9:00 |
| Tue 5:00 | Monitoring and Notification | nobody has claimed it: HR is reminded |
| Tue 9:00 | Monitoring and Notification | overdue: HR is told |
| Wed 9:00 | Monitoring → Resource Management | escalation, level 1: reallocated to the People Manager group, due Thu 9:00; they and HR are told |
| Wed 10:30 | Access Control, Resource Management | Erin (People Manager) opens it: she may see it but not the medical reason; she claims it |
| Wed 11:00 | Access Control, Engine | Erin may complete it; she approves; the task ends, nothing more is watched |
| Wed 11:00 | Monitoring and Notification | Ann is told *Your leave is approved* |
| Wed 11:00 | Engine | the next task, *Record leave*, starts, and the same steps begin for it |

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

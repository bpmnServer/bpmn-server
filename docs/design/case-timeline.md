# A case's timeline, and its history

**Status:** built on the `policies` branch (2026-12-01): the history's verbs, `engine.appendDecisions`, the timeline
(`routes/caseTimeline.ts` for its data, `modeler/src/instance/timeline.js` to draw it), real times in Simulate. What is
left is in §4.

Two related pieces: **one case's timeline** (its steps over time, on the instance page; this page), and **analytics**
(task durations across all cases over a long time: [scheduling-performance.md](scheduling-performance.md) §4).

## 1. The case's history is its log

What happened to a case is in its log (`instance.logs`), as decision entries: a time, a step (`seq`, element), an
`action`, and `why`. The engine writes them during a run (`execution.decision`). An add-on writes them when no run is
going (a policy's timer fired, a request denied, a hung case) with **`engine.appendDecisions(instanceId, decisions)`**:
the same entry, under the case's lock, kept by the runs after it. No API: it is for the engine's add-ons and its host.

## 2. The action: a verb, then what

An entry's `action` starts with **a verb from a fixed list**, then a colon and what: `reminded: bob`, `timer set: Sat 10
Jan 2026 09:00`. A reader (the timeline, later the outbox and the analytics) takes the verb (`actionVerb`); a person
reads the line.

| Verb | Written by | What follows |
|---|---|---|
| `assigned`, `offered` | a policy's rule | who (a user; a role or group) |
| `claimed` | someone takes an offered task | who |
| `reassigned` | someone changes who | whom, `by` who |
| `escalated` | a policy's rule | to whom |
| `taken back` | a policy's rule | |
| `due`, `follow-up` | a policy's rule | the time |
| `priority` | a policy's rule | urgent, high, normal, low |
| `reminded`, `notified` | a policy's rule | to whom; the message's fate (delivered, kept, failed) in `why` |
| `set`, `noted` | a policy's rule | a case field and its value; a line |
| `late` | a policy's rule | |
| `allowed`, `denied` | a request answered | the request, who asked |
| `failed`, `not decided` | a lookup failed ([policy-architecture.md](policy-architecture.md) §2) | what failed |
| `timer set`, `timer fired`, `timer cancelled`, `timer dropped` | a policy's timer | its time; what cancelled it |
| `hung` | a step left in status start | |

The list is `RATIONALE_VERBS` (bpmn-web, `addons/policies/rules/policies.ts`). Lines written before it (`is claimed by
dora`) stay as they were; a reader that finds no verb shows them as plain lines. The engine's own decisions (a gateway
takes a flow) are not on the list yet.

The message a reminder or a notification sends is also kept in `wf_notifications` (to whom, its text, its status).

## 3. The timeline

On the instance page, above the items, beside the Rationale and Simulate. A leave case, Monday to Thursday: Approve was
offered to Managers, claimed by bob, reminded, then escalated to carol by the policy's timer.

**By step:**

![The case timeline by step: Approve waiting while offered, then bob, then carol; the policies' marks below](images/case-timeline-by-step.png)

**By person,** with Approve's bar clicked:

![The case timeline by person, a bar clicked: its step's history, waiting and working time](images/case-timeline-by-person.png)

The design, as first sketched:

```
Case LV-2026-0042  Leave Application  ·  started Mon 5 Jan 09:00  ·  ended Thu 8 Jan 11:20  ·  3 d 2 h 20 m
                     Mon 5          Tue 6          Wed 7          Thu 8
Request leave  (Ann) ▐█▌                                                       5 m
Approve        (Bob) ░░░░░████████████████████▶ ↑ escalated                    2 d
               (Carol)                          ░░░██████████▌                 1 d 1 h
Record in HR   (svc)                                              ▐█▌          2 m
Tell employee  (✉)                                                 ◆           sent
                         ⏰ reminder Tue 6 09:00                ⏰ due Wed 7 09:00
░ waiting (offered, no one has it)   █ working (someone has it)   ◆ instant   ⏰ timer   ↑ escalation
```

- **A bar per task,** from its start to its end. It is waiting until someone has it (`assigned`, `claimed`), then
  working. A task that changes hands (`escalated`, `reassigned`) is a segment per person in its lane.
- **Markers** from the history's verbs: timers, reminders, notifications, escalations, denials. A marker's hover shows
  its line and why.
- **A running case** has a *now* line; its open bars run to it.
- **Real dates everywhere,** in place of "step 0 of 13": the instance page, Simulate.
- **A bar's click** opens its step: started, assigned (by what), escalated, ended; waiting and working time.

Read from the items (start, end; not the flows between them), the history (who had it, from when) and the messages
sent (`wf_notifications`); nothing new is stored. A line written before the verbs is not a mark. A timeline that cannot
be drawn says so in its place; the rest of the page goes on.

## 4. Built, and left

- **Lanes:** one per step by default; **By person** regroups the same segments by who had them.
- **The page's filter** (a type, an element) narrows the timeline as it narrows the items and the Rationale: only those
  steps' lanes and marks; the case's span stays, so a step is still seen against the whole case.
- **Time:** a calendar axis (hours, days or weeks, whatever fits), weekends shaded, a day's name at its midnight; marks
  close together side by side.
- **Zoom:** Fit, + and −. Zooming by dragging over the axis is left.
- **Nights and weekends are not compressed** (decided 2026-12-01): the calendar axis is honest about elapsed time.
- **The engine's own decisions** (gateways, the model's timers) are not marks (decided 2026-12-01): the lanes show them.

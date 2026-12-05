# Workload: a person's or a team's open work

**Status:** design, agreed 2026-12-05, not built; for 3.9. Related: [scheduling-performance.md](scheduling-performance.md)
(§4 Performance), [work-rules.md](work-rules.md) (who works on a task and by when), the Project Work prototype (a team's
lead allocates its work).

## The question

How loaded is this person, or this team? A lead allocating work, or a manager moving it, needs to know before giving
more.

## Agreed: counts, due-ness and age; no effort

OWF does not know a task's effort, and often not its timing either. It does not need them to answer most of the
question. What every open user task already has:

| Known | From |
|---|---|
| who has it: its assignee, or the users and groups it is offered to (a team is a group, `team:<id>`) | the item: `assignee`, `candidateUsers`, `candidateGroups` |
| when it is due, when to follow it up, when the model or the rules give them | `dueDate`, `followUpDate` |
| how long it has waited | `startedAt` |
| how urgent | `priority`, when set |

The workload of a person or a team is then:

- **its open tasks**, in bands: **overdue**, **due this week**, **due later**, **no date** (pending, with no time given);
- **the oldest waiting first**: age is the measure when there is no date;
- **a team**: each member's claimed tasks, and those offered to the team that no one has claimed yet;
- **the trend**: tasks started against tasks completed, a week at a time: a backlog growing or shrinking.

**Effort is left out.** An estimate per step (in the model, or set by the assignment rules) may be added later, as an
optional field that the same view sums when it is there. Estimates are rarely kept up to date, and counts, deadlines and
age answer "who is overloaded" for most people.

## Where it lives

- **The engine:** a query over the tasks, as API v3 (`GET /api/v3/workload?user=` or `?group=`): the counts by band, the
  oldest, the trend; only the tasks the asker may see (the security policy), as every task query.
- **The pages:** the shell's Tasks (the person's own, and a lead's view of their team), and the application's own pages.
  In the HR demo, the project's teams on the Project work card and a Resources view: each person and team, what they are
  responsible for (already there) and their workload beside it.
- **The dates it relies on** come from the model's attributes and, when built, the rules that set by when
  ([work-rules.md](work-rules.md)). Without dates, the bands are mostly *no date* and age carries the view.

## Not in it

Capacity (hours a person has), calendars, effort-based levelling, forecasting. A later release, if asked.

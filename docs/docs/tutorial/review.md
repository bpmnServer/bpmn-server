# Tutorial 8: Review before release

**Developer outcome:** before release, validate the model, review the generated behavior with process owners, and run
an end-to-end acceptance check using representative user identities.

## Checked

- The **Problems** tab says *Model is validated: no problems found*. `npm run verify` checks every model the same way, from the command
  line.
- **Run all** in the Test tab, or `npm test`: every scenario passes.

## Read

The **Report** tab is the whole model as one document, in flow order: every element, its documentation, its
assignment, its form, its conditions, its timers and services:

![The model's report](design/report.png)

Print it, or send it, to the people who own the process: it is what they review, not the XML. The **History** tab
keeps each saved version, by who saved it: **Compare** shows what changed between two.

## Run an end-to-end acceptance check

With sign-in on (`DEMO_NO_LOGIN=false`, [Tutorial 1](start.md#set-up-the-developer-environment)) and the users of
Tutorial 1:

1. Sign in as `user1`. **My work → Start a process → Leave Application**, then open **Request** under **Assigned to
   me**, fill it in, and complete it.
2. Sign in as `manager1`. **Approve** is under **Available to me**: offered to the Manager group. Approve it, with a
   comment.
3. As the administrator, open the instance (**Workbench → Instances**). Its page shows the data, the diagram with the
   path it took (**Simulate** plays it), every item, and the **Rationale**, step by step: each step's line (who took it, its data) opens to what followed,
   each decision and why. The filters open the steps with a row of what they show.

   ![The Rationale, step by step](design/rationale-steps.png)

`user1` never sees Approve: tutorial 2's rules at work. The server's log shows what `notifyUsers` was asked to send;
**Record the leave** kept the leave in the sample's stand-in for HR's system, and its `recordId` is in the instance's data.

## What to look for

- A path a reviewer says "and then what?" about: it needs a next step, a timer, or an end.
- A task whose form asks for something nobody uses, or misses something somebody needs.
- Names the business doesn't use.

Previous: [Tutorial 7](tutorial-testing.md). Next: [Calling OmniWorkflow from your application](calling-owf.md), tutorials 9 to 12.

# Tutorial 1: Build a workflow

These tutorials are for developers building a production workflow. You will design, implement and test one example: a
**leave request**. The business scenario uses employees, managers, and HR so the requirements
are concrete; your job is to turn them into BPMN, forms, services, security, and tests.

The sample application has the finished model. Each tutorial explains what to change, why it belongs in the model or
application, and how to verify it before release.

Each tutorial has [a video](https://omniworkflow.com/videos/) of the same steps.

## Part 1: Modeling — straight BPMN

Start with BPMN structure and business behavior. Keep this part free of JavaScript and external services.

| Tutorial | Build this |
|---|---|
| [1. Build a workflow: the brief](#developer-brief-what-the-process-must-do) | Define the process and its acceptance criteria |
| [2. Roles and assignment](roles.md) | Model lanes, task ownership, and authorization boundaries |
| [3. Forms and data](forms.md) | Define user-task forms and the data contract |
| [4. Decisions and paths](paths.md) | Model gateways, outcomes, and joins |
| [5. Deadlines](deadlines.md) | Model timers and the behavior of waiting work |

## Part 2: Adding logic — JavaScript and FEEL

Add the smallest amount of executable logic needed to validate data, calculate values, call services, and handle
failures. Prove each path with automated tests.

| Tutorial | Add this |
|---|---|
| [6. Calling services](services.md) | Service tasks, script tasks, expressions, errors, and retries |
| [7. Testing every path](tutorial-testing.md) | Gherkin scenarios, stubs, and assertions |
| [8. Review before release](review.md) | Model verification and acceptance checks |

## Integration is a separate tutorial

Calling the workflow from your application, with your users and your interface, and releasing it, is
[Calling OmniWorkflow from your application](calling-owf.md): it starts from the workflow these tutorials build.

## Developer brief: what the process must do

An employee asks for leave. Before it is used for real:

1. The employee says what kind of leave, from when to when, and why. **Dates that make no sense go back to them.**
2. **Any manager** may decide: approve, reject, or ask for more information. Employees who are not managers may not.
3. A request nobody decides on is **not forgotten**: the managers are reminded.
4. An approved request is **recorded in HR's system**. If that system refuses it, **HR fixes it**, and it is tried again.
5. The employee is **told the outcome**, with the manager's comment.
6. Every path is **tested** before each release.

## Set up the developer environment

You need Node.js 20.11 or later.

```sh
npx bpmn-server init owf-app --sample
cd owf-app
```

`--sample` makes the sample application, which has the leave request and the folders the tutorials name
(`processes/`, `delegates/`, `settings/`, `connectors/`). Without it, `init` makes a one-model Hello application
instead ([Installation](../setup.md)). `init` asks for the database (MongoDB or SQLite; `--memory` to try it without one).

The sample application starts with **no sign-in**: whoever reaches it, from this machine only, is an administrator. The
tutorials sign in as different people, so turn sign-in on before the first start: add this line to `.env`:

```
DEMO_NO_LOGIN=false
```

Then `npm start`, open **http://localhost:3000**, and sign in as `admin`, with the password printed where `npm start`
runs. The tutorials use three more users: on **Dashboard > Administration**, add `user1` (group `Employee`), `manager1`
(groups `Employee, Manager`) and `hr1` (groups `Employee, HR`). See [The first start](../setup.md#the-first-start).

## The model

Open **Leave Application** in the model editor (Workbench → Models → **Open model**):

![The leave request in the model editor](design/editor.png)

| Lane | Elements |
|---|---|
| Employee | **Request** (its form checks the dates), **Tell the employee** |
| Manager | **Approve**, its reminder timer, **Remind the managers**, the **Outcome?** gateway |
| HR | **Record the leave**, its error event **Not recorded**, **Fix the record** |

The **Problems** tab under the diagram says *Model is validated: no problems found*: the model is checked as it is edited, against the
way the server runs it. Every element says what it is for in its **Documentation**, which is printed in the
**Report** tab: the model explains itself.

Its tests are in `processes/Leave Application.feature`, beside it: open the **Test** tab and choose **Run all**, or
run `npm test`. Tutorial 7 explains them.

Next: [Tutorial 2, roles and assignment](roles.md).

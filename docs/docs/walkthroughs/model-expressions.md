# Use `${...}` expressions in a model

Model **Start → Needs approval? (exclusive gateway)**: a conditional flow to **Approve** (a user task) and the
default flow to **End**; connect **Approve** to **End** as well. Then set:

| Field | Value | For the input below |
|---|---|---|
| The condition of the flow to **Approve** | `${data.amount > 1000}` | `true` (a boolean) |
| **Approve**'s assignee | `${data.owner}` | `ada` |
| **Approve**'s input parameter `amount` | `${data.amount}` | `2500` (a number) |
| **Approve**'s input parameter `title` | `Order ${data.id} for ${data.owner}` | `Order 7 for ada` (a string) |

Start it with `{"id":7,"amount":2500,"owner":"ada"}` (with sign-in on, `owner` must be a user who exists). The case
waits at **Approve**, assigned to that user. Start it again with `amount` 10: the gateway takes the default flow and
the case ends without **Approve**.

`${...}` as the whole value keeps the type of what the JavaScript gives; inside text, each part is filled in as text.
A duration of `PT${data.reminderHours}H` is `PT2H` for `reminderHours: 2`.

Change the condition to `${amount > 1000}`: **Problems** warns `expression-unknown-name`, since process data is
`data.amount`. Expressions are JavaScript (`>`, `&&`), not Camunda's JUEL.

See [Model expressions](../scripting.md#model-expressions), and the engine's test that checks the two parameters on
the waiting task, [expressions.test.mjs](https://github.com/bpmnServer/bpmn-server/blob/main/packages/bpmn-server/test/expressions.test.mjs).

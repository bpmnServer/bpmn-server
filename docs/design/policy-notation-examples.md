# Policy notation examples and review cases

This is the executable review set for [The policy language](policy-language.md). It contains ten small examples, each aimed at
one design claim rather than one business process. The executable source is
`packages/bpmn-server/test/policy-notation-examples.test.mjs`.

| # | Example | What it verifies | Expected result |
|---:|---|---|---|
| 1 | Manager approval | A typed resource lookup and due date | Ann's task goes to Bob and is due two working days later |
| 2 | Long-leave branch | `if`/`else` branch precedence and multiple actions | HR wins over the default manager rule and priority is high |
| 3 | Explicit fallback | Empty lookup versus `or to ... if there is none` | Carol's request goes to HR because she has no manager |
| 4 | Technician qualification | Hard resource criteria and soft selection | Only licensed, skilled technicians qualify; the least-loaded one wins |
| 5 | Inline decision table | `first row that matches` semantics | The long-leave row wins even when the Sales row also matches |
| 6 | Reminder cancellation | Time basis and `until` cancellation | A claim prevents the reminder from firing later |
| 7 | Escalation | Escalation count, reassignment and interpolation | Bob's late task moves to Carol and the message names both people |
| 8 | Completion outcomes | Branches on completion data and notification exclusivity | Rejection sends the rejection message, not the approval message |
| 9 | Service failure | Failure vocabulary and retry intent | The standalone runner observes the retry; runtime delivery remains explicitly deferred |
| 10 | Access decision | Request rules and deny precedence | An allow works for Bob, but a deny wins for the requester |

## Review conclusion

The ten cases establish a good semantic core for the agreed notation: typed elements, definitions, branch selection, resource
qualification, fallbacks, tables, time cancellation, escalation, interpolation, completion data and access decisions. They also
expose the boundary that should remain visible in the design:

- Example 9 is a standalone language test, not proof of runtime service-event execution. The policy-language design lists service
  and message events as vocabulary, while the architecture document defers monitoring providers. A release gate should keep this
  test separate from end-to-end runtime tests until the event bridge exists.
- The test set does not claim business-calendar support beyond Monday-to-Friday working days. Holidays, working hours and regional
  calendars remain deferred in the design.
- A lookup that fails because the directory or application service is unavailable is different from “no one qualifies”. That
  distinction needs a dedicated fault-injection integration test before production use.
- The language allows policies to answer access requests, while the architecture also describes security as a Policies add-on
  concern. The implementation should keep the request contract and deny precedence stable, and document how these rules compose
  with DMN security policies.

These are adequacy tests, not a replacement for model-level tests. The next release gate should run this file together with the
existing policy-folder, editor, timer, security and end-to-end suites.

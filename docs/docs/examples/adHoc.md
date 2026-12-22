# Ad-Hoc SubProcess

Ad-Hoc subprocess allow you to choose the activity you like to invoke:
- On start of subprocess, every activity with no incoming flow starts, in a wait state; one with an incoming flow starts when its flow is taken
- User can Invoke 'Execute' any task, in any order
- SubProcess is completed when:
    - its last activity is done (no `completionCondition`)
    - End Event is reached through a sequence flow (BPMN 13.2.5 has an ad hoc sub-process hold no end event; OWF allows
      one, on purpose, as a way to say it is done)
    - `completionCondition` returns true; it is checked each time an activity is done, never before
- When it completes by its condition, the activities still waiting are cancelled. With `cancelRemainingInstances="false"`
  they are left to finish, and the sub-process completes when the last of them is done; an end event reached inside
  still ends it at once. No new activity starts once the condition held: a flow inside from one left to finish is not taken.
- With `ordering="Sequential"`, one activity at a time, in the model's order: the next starts when the one before is
  done. With `Parallel` (the default), all at once. To choose another order, connect the activities with flows.

Its rules, and the tests that verify them: [the specs](../specs.md), area *Ad hoc sub-processes*.

## A completion condition

```xml
<bpmn:adHocSubProcess id="Checks" name="Checks">
  <bpmn:completionCondition xsi:type="bpmn:tFormalExpression">data.enough == true</bpmn:completionCondition>
  <bpmn:userTask id="CheckId" name="Check the ID" />
  <bpmn:userTask id="CheckAddress" name="Check the address" />
  <bpmn:userTask id="CheckReferences" name="Check the references" />
</bpmn:adHocSubProcess>
```

When **Checks** starts, the three tasks wait, to be done in any order. Each time one is done, the condition is
checked on the data it left. **Check the ID** completed with `enough: false`: the other two still wait.
**Check the references** completed with `enough: true`: the condition holds, **Check the address** is cancelled, and
the case goes on after **Checks**.

## An end event inside

![An ad hoc sub-process, running](./adHoc1.png)

Here the ad hoc sub-process **Options** offers its tasks at once. **Option 2** leads to a service task when it is done;
**Close Options** and **Terminate Options** (a receive task) lead to the end event inside, which completes **Options**
and cancels what still waits there.

## Models to look at

`apps/testSampleApp/processes/ad hoc.bpmn` and its `.feature`; the rules' own tests are in
`packages/bpmn-server/test/specs-11-adhoc.test.mjs`.

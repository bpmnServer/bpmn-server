# Link events

A link event connects two parts of one diagram without a sequence flow drawn between them: a large model's next page,
or a loop back that would cross the whole drawing. The path reaches a **link throw event** and goes on at the **link
catch event** of the same name, as if a sequence flow joined them (BPMN 10.4.5). From 3.9.3; before, the model check
reported link events as unsupported.

```xml
<bpmn:intermediateThrowEvent id="ToBilling" name="To billing">
  <bpmn:linkEventDefinition name="Billing" />
</bpmn:intermediateThrowEvent>

<bpmn:intermediateCatchEvent id="Billing" name="Billing">
  <bpmn:linkEventDefinition name="Billing" />
</bpmn:intermediateCatchEvent>
```

- **The catch is found by name**, or by the throw's `target` when the model gives one.
- **A link stays within its scope:** its catch is in the same process or sub-process as its throw. A link does not
  cross a sub-process's boundary, so a sub-process can reuse a name used outside it.
- **Several throws can lead to one catch.** Two catches of the same name in one scope are an error.
- **The catch does not wait:** the case passes through it at once. In the case's history both events show, and so
  does the link between them, as a flow taken.

The model check reports a throw with no catch of its name in its scope (`link-unmatched`), and two catches of one name
(`link-duplicate`). Both are errors: the path would end at the throw.

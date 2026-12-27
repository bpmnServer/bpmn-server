# Conditional flow

A sequence flow can carry a condition, so the path is taken only when the condition is true. It is how a case takes
one route rather than another, usually out of a [gateway](gateways.md).

![A condition in the editor](../images/bb-conditional-flow.PNG){align=left}

<div style="clear:both"></div>

```xml
<bpmn:sequenceFlow id="ToApprove" sourceRef="LongLeave" targetRef="Approve">
  <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="JavaScript">
    data.days &gt; 5
  </bpmn:conditionExpression>
</bpmn:sequenceFlow>
```

The flow is taken when the condition's value is `true`. A condition reads the case's data as `data`, and the item
being run as `this`.

## FEEL instead of JavaScript

`language="FEEL"` writes the condition in FEEL, over the data's values by name. The editor's **Language** field
chooses it, and the Problems tab checks it:

```xml
<bpmn:conditionExpression xsi:type="bpmn:tFormalExpression" language="FEEL">days &gt; 5</bpmn:conditionExpression>
```

## Always leave one way out

Out of an exclusive gateway, the first true condition wins. If no condition is true and the gateway has no default
flow, the gateway fails there (`NO_WAY_OUT`; before 3.9 the case ended). Mark one flow as the gateway's **default
flow**, the "otherwise" path, taken when no other holds. The model's checks note (as information, `no-default-flow`) a
gateway whose flows all have conditions and none is the default, and warn (`flow-without-condition`) about a flow
with no condition that is not the default, since it is always taken: [Checking models](../verify.md).

## In the editor, and in the Rationale

Select a flow and its **Condition** field holds the expression; the Problems tab reports one that cannot be parsed
before the model ever runs.

When a case runs, its Rationale records which conditions were true and false at each gateway, so the path a case took
needs no guessing.

More on what an expression may contain, and the other places one can go:
[Scripting](../scripting.md). The gateways themselves: [Gateways](gateways.md).

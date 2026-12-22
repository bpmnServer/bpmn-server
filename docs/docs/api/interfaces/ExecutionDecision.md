[bpmn-server](../readme.md) / ExecutionDecision

# Interface: ExecutionDecision

Why the engine did something at an element: its item's seq, the element, what it did, and the reasons.

## Table of contents

### Properties

- [seq](ExecutionDecision.md#seq)
- [element](ExecutionDecision.md#element)
- [action](ExecutionDecision.md#action)
- [why](ExecutionDecision.md#why)

## Properties

### seq

• `Optional` **seq**: `number`

#### Defined in

[packages/bpmn-server/src/engine/Execution.ts:1107](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Execution.ts#L1107)

___

### element

• **element**: `string`

e.g. "flow 'yes' (f1)", "gateway 'Covered?' (Covered)"

#### Defined in

[packages/bpmn-server/src/engine/Execution.ts:1109](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Execution.ts#L1109)

___

### action

• **action**: `string`

e.g. "taken", "not taken", "takes 'yes' (f1)", "waits", "continues"

#### Defined in

[packages/bpmn-server/src/engine/Execution.ts:1111](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Execution.ts#L1111)

___

### why

• `Optional` **why**: (`string` \| `string`[])[]

The reasons, a line each; a list is written under the line before it, indented.

#### Defined in

[packages/bpmn-server/src/engine/Execution.ts:1113](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Execution.ts#L1113)

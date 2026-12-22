[bpmn-server](../readme.md) / IModelVerification

# Interface: IModelVerification

## Table of contents

### Properties

- [valid](IModelVerification.md#valid)
- [errors](IModelVerification.md#errors)
- [warnings](IModelVerification.md#warnings)
- [issues](IModelVerification.md#issues)

## Properties

### valid

• **valid**: `boolean`

true when there are no errors; warnings do not make a model invalid

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:56](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L56)

___

### errors

• **errors**: `number`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:57](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L57)

___

### warnings

• **warnings**: `number`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:58](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L58)

___

### issues

• **issues**: [`IModelIssue`](IModelIssue.md)[]

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:59](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L59)

[bpmn-server](../readme.md) / IAppModelIssue

# Interface: IAppModelIssue

An issue an application's verifyModel reports (verifyModel's IModelIssue).

## Table of contents

### Properties

- [severity](IAppModelIssue.md#severity)
- [code](IAppModelIssue.md#code)
- [message](IAppModelIssue.md#message)
- [elementId](IAppModelIssue.md#elementid)
- [elementName](IAppModelIssue.md#elementname)

## Properties

### severity

• `Optional` **severity**: ``"info"`` \| ``"error"`` \| ``"warning"``

#### Defined in

[packages/bpmn-server/src/interfaces/common.ts:253](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/common.ts#L253)

___

### code

• **code**: `string`

stable identifier of the check, e.g. 'ambiguous-route'

#### Defined in

[packages/bpmn-server/src/interfaces/common.ts:255](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/common.ts#L255)

___

### message

• **message**: `string`

#### Defined in

[packages/bpmn-server/src/interfaces/common.ts:256](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/common.ts#L256)

___

### elementId

• `Optional` **elementId**: `string`

#### Defined in

[packages/bpmn-server/src/interfaces/common.ts:257](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/common.ts#L257)

___

### elementName

• `Optional` **elementName**: `string`

#### Defined in

[packages/bpmn-server/src/interfaces/common.ts:258](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/common.ts#L258)

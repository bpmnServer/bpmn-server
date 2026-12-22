[bpmn-server](../readme.md) / IUpgradeReport

# Interface: IUpgradeReport

## Table of contents

### Properties

- [model](IUpgradeReport.md#model)
- [refused](IUpgradeReport.md#refused)
- [instances](IUpgradeReport.md#instances)

## Properties

### model

• **model**: `string`

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:184](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L184)

___

### refused

• `Optional` **refused**: `string`

why none of the model's instances was considered: no saved model, or one with errors

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:186](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L186)

___

### instances

• **instances**: [`IUpgradeInstanceReport`](IUpgradeInstanceReport.md)[]

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:187](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L187)

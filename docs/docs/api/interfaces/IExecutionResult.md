[bpmn-server](../readme.md) / IExecutionResult

# Interface: IExecutionResult

What an engine call answers: a JSON copy of where the instance stands, not the running execution.

## Table of contents

### Properties

- [id](IExecutionResult.md#id)
- [name](IExecutionResult.md#name)
- [status](IExecutionResult.md#status)
- [userName](IExecutionResult.md#username)
- [operation](IExecutionResult.md#operation)
- [errors](IExecutionResult.md#errors)
- [action](IExecutionResult.md#action)
- [instance](IExecutionResult.md#instance)
- [execution](IExecutionResult.md#execution)

## Properties

### id

• **id**: `any`

#### Defined in

[packages/bpmn-server/src/interfaces/engine.ts:92](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/engine.ts#L92)

___

### name

• **name**: `any`

#### Defined in

[packages/bpmn-server/src/interfaces/engine.ts:93](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/engine.ts#L93)

___

### status

• **status**: `any`

#### Defined in

[packages/bpmn-server/src/interfaces/engine.ts:94](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/engine.ts#L94)

___

### userName

• `Optional` **userName**: `any`

#### Defined in

[packages/bpmn-server/src/interfaces/engine.ts:95](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/engine.ts#L95)

___

### operation

• `Optional` **operation**: `string`

#### Defined in

[packages/bpmn-server/src/interfaces/engine.ts:96](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/engine.ts#L96)

___

### errors

• `Optional` **errors**: `any`

#### Defined in

[packages/bpmn-server/src/interfaces/engine.ts:97](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/engine.ts#L97)

___

### action

• `Optional` **action**: `any`

#### Defined in

[packages/bpmn-server/src/interfaces/engine.ts:98](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/engine.ts#L98)

___

### instance

• **instance**: [`IInstanceData`](IInstanceData.md)

#### Defined in

[packages/bpmn-server/src/interfaces/engine.ts:99](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/engine.ts#L99)

___

### execution

• **execution**: `Object`

as a running execution's own `.execution` read: its id, name and status

#### Type declaration

| Name | Type |
| :------ | :------ |
| `id` | `any` |
| `name` | `any` |
| `status` | `any` |

#### Defined in

[packages/bpmn-server/src/interfaces/engine.ts:101](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/engine.ts#L101)

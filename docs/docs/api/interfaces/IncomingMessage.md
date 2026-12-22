[bpmn-server](../readme.md) / IncomingMessage

# Interface: IncomingMessage

What comes in from outside for the engine: a message, a signal, a start, a task's completion. `source` says whence, `externalId` is the sender's own id of it.

## Table of contents

### Properties

- [source](IncomingMessage.md#source)
- [externalId](IncomingMessage.md#externalid)
- [type](IncomingMessage.md#type)
- [target](IncomingMessage.md#target)
- [payload](IncomingMessage.md#payload)
- [matchingKey](IncomingMessage.md#matchingkey)
- [instanceId](IncomingMessage.md#instanceid)
- [actsAs](IncomingMessage.md#actsas)
- [correlationId](IncomingMessage.md#correlationid)

## Properties

### source

• **source**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:170](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L170)

___

### externalId

• `Optional` **externalId**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:171](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L171)

___

### type

• **type**: ``"event"`` \| ``"message"`` \| ``"signal"`` \| ``"start"`` \| ``"complete"``

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:172](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L172)

___

### target

• **target**: `string`

the message or signal id, the process, the task or element

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:174](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L174)

___

### payload

• `Optional` **payload**: `any`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:175](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L175)

___

### matchingKey

• `Optional` **matchingKey**: `any`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:176](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L176)

___

### instanceId

• `Optional` **instanceId**: `string`

the instance, for a task's completion or an event

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:178](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L178)

___

### actsAs

• `Optional` **actsAs**: `Object`

the user it is done as, when it is for a person

#### Type declaration

| Name | Type |
| :------ | :------ |
| `userName` | `string` |
| `groups?` | `string`[] |

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:180](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L180)

___

### correlationId

• `Optional` **correlationId**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:181](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L181)

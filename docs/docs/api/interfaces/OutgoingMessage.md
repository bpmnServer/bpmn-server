[bpmn-server](../readme.md) / OutgoingMessage

# Interface: OutgoingMessage

What goes out: a message or signal a process threw (kept with the instance's save), or a notification a policy made
(its id the notification's; `data` the notification; kept at once, as it changes nothing of the case's).

## Table of contents

### Properties

- [kind](OutgoingMessage.md#kind)
- [id](OutgoingMessage.md#id)
- [data](OutgoingMessage.md#data)
- [matchingKey](OutgoingMessage.md#matchingkey)
- [item](OutgoingMessage.md#item)
- [key](OutgoingMessage.md#key)
- [thrower](OutgoingMessage.md#thrower)

## Properties

### kind

• **kind**: ``"notification"`` \| ``"message"`` \| ``"signal"``

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:165](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L165)

___

### id

• **id**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:165](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L165)

___

### data

• **data**: `any`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:165](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L165)

___

### matchingKey

• `Optional` **matchingKey**: `any`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:165](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L165)

___

### item

• `Optional` **item**: `any`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:165](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L165)

___

### key

• `Optional` **key**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:165](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L165)

___

### thrower

• `Optional` **thrower**: `any`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:165](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L165)

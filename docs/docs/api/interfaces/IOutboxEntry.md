[bpmn-server](../readme.md) / IOutboxEntry

# Interface: IOutboxEntry

One thing an instance sends, kept in its `outbox` until delivered (engine/Outbox.ts).

## Table of contents

### Properties

- [key](IOutboxEntry.md#key)
- [kind](IOutboxEntry.md#kind)
- [data](IOutboxEntry.md#data)
- [at](IOutboxEntry.md#at)
- [itemId](IOutboxEntry.md#itemid)
- [correlation](IOutboxEntry.md#correlation)

## Properties

### key

• **key**: `string`

unique, stable across retries: what a receiver deduplicates on

#### Defined in

[packages/bpmn-server/src/interfaces/DataObjects.ts:69](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/DataObjects.ts#L69)

___

### kind

• **kind**: `string`

who delivers it: a handler registered for the kind (registrations.addOutboxHandler); `message` and `signal` the engine's

#### Defined in

[packages/bpmn-server/src/interfaces/DataObjects.ts:71](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/DataObjects.ts#L71)

___

### data

• **data**: `any`

#### Defined in

[packages/bpmn-server/src/interfaces/DataObjects.ts:72](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/DataObjects.ts#L72)

___

### at

• **at**: `string`

when it was made

#### Defined in

[packages/bpmn-server/src/interfaces/DataObjects.ts:74](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/DataObjects.ts#L74)

___

### itemId

• `Optional` **itemId**: `string`

#### Defined in

[packages/bpmn-server/src/interfaces/DataObjects.ts:75](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/DataObjects.ts#L75)

___

### correlation

• `Optional` **correlation**: `Object`

the request it was made in (3.9): its correlation id and trace id, so its delivery, now or by a later pass, carries the
same trace on (`traceparent`, `X-Correlation-Id`) and the receiver's logs find the request that caused it. For finding,
never for deduplication (`key` is that)

#### Type declaration

| Name | Type |
| :------ | :------ |
| `id` | `string` |
| `traceId` | `string` |

#### Defined in

[packages/bpmn-server/src/interfaces/DataObjects.ts:81](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/DataObjects.ts#L81)

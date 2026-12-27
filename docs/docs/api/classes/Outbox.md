[bpmn-server](../readme.md) / Outbox

# Class: Outbox

## Table of contents

### Constructors

- [constructor](Outbox.md#constructor)

### Properties

- [timer](Outbox.md#timer)
- [busy](Outbox.md#busy)
- [indexed](Outbox.md#indexed)
- [counters](Outbox.md#counters)
- [server](Outbox.md#server)

### Accessors

- [where](Outbox.md#where)

### Methods

- [handlerOf](Outbox.md#handlerof)
- [install](Outbox.md#install)
- [statusOf](Outbox.md#statusof)
- [deliverAll](Outbox.md#deliverall)
- [deliver](Outbox.md#deliver)
- [takeOut](Outbox.md#takeout)
- [pass](Outbox.md#pass)
- [start](Outbox.md#start)
- [stop](Outbox.md#stop)
- [list](Outbox.md#list)
- [counts](Outbox.md#counts)
- [retry](Outbox.md#retry)
- [discard](Outbox.md#discard)

## Constructors

### constructor

• **new Outbox**(`server`): [`Outbox`](Outbox.md)

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |

#### Returns

[`Outbox`](Outbox.md)

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:78](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L78)

## Properties

### timer

• `Private` **timer**: `Timeout` = `null`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:73](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L73)

___

### busy

• `Private` **busy**: `boolean` = `false`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:74](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L74)

___

### indexed

• `Private` **indexed**: `Promise`\<`void`\> = `null`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:75](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L75)

___

### counters

• `Readonly` **counters**: `Object`

#### Type declaration

| Name | Type |
| :------ | :------ |
| `delivered` | `number` |
| `failed` | `number` |
| `dead` | `number` |
| `superseded` | `number` |
| `passes` | `number` |

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:76](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L76)

___

### server

• `Private` **server**: `any`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:78](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L78)

## Accessors

### where

• `get` **where**(): `Object`

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `store` | `any` |
| `db` | `any` |
| `instances` | `any` |

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:80](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L80)

## Methods

### handlerOf

▸ **handlerOf**(`kind`): [`OutboxHandler`](../readme.md#outboxhandler)

#### Parameters

| Name | Type |
| :------ | :------ |
| `kind` | `string` |

#### Returns

[`OutboxHandler`](../readme.md#outboxhandler)

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:85](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L85)

___

### install

▸ **install**(): `Promise`\<`void`\>

Its indexes: the status by key (unique), what is due, and the instances with something in their outbox.

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:90](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L90)

___

### statusOf

▸ **statusOf**(`instanceId`): `Promise`\<[`IOutboxStatus`](../interfaces/IOutboxStatus.md)[]\>

How an instance's entries went (wf_outbox_status), newest first: the Playground's record of a case (3.9).

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `string` |

#### Returns

`Promise`\<[`IOutboxStatus`](../interfaces/IOutboxStatus.md)[]\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:102](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L102)

___

### deliverAll

▸ **deliverAll**(`instanceId`, `entries`): `Promise`\<`void`\>

Delivers an instance's entries, one after the other.

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `string` |
| `entries` | [`IOutboxEntry`](../interfaces/IOutboxEntry.md)[] |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:110](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L110)

___

### deliver

▸ **deliver**(`instanceId`, `entry`): `Promise`\<[`OutboxStatus`](../readme.md#outboxstatus) \| ``"waiting"`` \| ``"held"``\>

One entry: handed to its kind's handler unless done or held by another delivery; sent (taken out of the instance), failed
(tried again later), or dead. Answers how it went; `waiting` when nothing handles its kind (kept, for when something does).

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `string` |
| `entry` | [`IOutboxEntry`](../interfaces/IOutboxEntry.md) |

#### Returns

`Promise`\<[`OutboxStatus`](../readme.md#outboxstatus) \| ``"waiting"`` \| ``"held"``\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:118](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L118)

___

### takeOut

▸ **takeOut**(`instanceId`, `key`): `Promise`\<`void`\>

An entry done, out of its instance (precisely: by its key; the instance's next save writing it back is harmless, its status says done).

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `string` |
| `key` | `string` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:158](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L158)

___

### pass

▸ **pass**(`limit?`): `Promise`\<`number`\>

What is pending, delivered: the instances with entries in their outbox (what a stop left before delivering it, what failed
and is due again), then what add-ons do in the same pass (an inbox). Not overlapping itself. Answers how many were sent.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `limit` | `number` | `100` |

#### Returns

`Promise`\<`number`\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:168](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L168)

___

### start

▸ **start**(): `void`

The pass at start-up (what a stop left), then every OUTBOX_POLL_SECONDS.

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:192](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L192)

___

### stop

▸ **stop**(): `void`

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:198](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L198)

___

### list

▸ **list**(`query?`): `Promise`\<`any`[]\>

The entries: those pending in instances (no status yet), and those with a status; newest first.

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `Object` |
| `query.status?` | `string` |
| `query.kind?` | `string` |
| `query.limit?` | `number` |

#### Returns

`Promise`\<`any`[]\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:206](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L206)

___

### counts

▸ **counts**(): `Promise`\<`Record`\<`string`, `number`\>\>

#### Returns

`Promise`\<`Record`\<`string`, `number`\>\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:224](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L224)

___

### retry

▸ **retry**(`key`): `Promise`\<`boolean`\>

A failed or dead entry tried again at the next pass, its attempts from the start.

#### Parameters

| Name | Type |
| :------ | :------ |
| `key` | `string` |

#### Returns

`Promise`\<`boolean`\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:232](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L232)

___

### discard

▸ **discard**(`key`, `why?`): `Promise`\<`boolean`\>

An entry given up: not delivered, kept as dead with why.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `key` | `string` | `undefined` |
| `why` | `string` | `'discarded by an administrator'` |

#### Returns

`Promise`\<`boolean`\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:237](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L237)

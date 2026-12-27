[bpmn-server](../readme.md) / ILockManager

# Interface: ILockManager

The lock port: one owner at a time per instance, across processes. The engine locks an instance
for each operation on it and releases it afterwards, and claims a timer before firing it.

## Implemented by

- [`InstanceLocker`](../classes/InstanceLocker.md)

## Table of contents

### Properties

- [owner](ILockManager.md#owner)

### Methods

- [lock](ILockManager.md#lock)
- [release](ILockManager.md#release)
- [claim](ILockManager.md#claim)
- [list](ILockManager.md#list)

## Properties

### owner

• `Readonly` **owner**: `string`

This process's identity as a lock owner.

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:66](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L66)

## Methods

### lock

▸ **lock**(`id`): `Promise`\<`boolean`\>

Waits until `id` is locked by this owner, or throws once the configured tries are spent. A lock older than the stale age is taken over.

#### Parameters

| Name | Type |
| :------ | :------ |
| `id` | `string` |

#### Returns

`Promise`\<`boolean`\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:68](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L68)

___

### release

▸ **release**(`id`): `Promise`\<`void`\>

Releases `id` only when this owner holds it.

#### Parameters

| Name | Type |
| :------ | :------ |
| `id` | `string` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:70](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L70)

___

### claim

▸ **claim**(`key`): `Promise`\<`boolean`\>

Takes `key` once, without waiting: true for the one claimant, false when another (any process) holds it. Claims expire after the stale age.

#### Parameters

| Name | Type |
| :------ | :------ |
| `key` | `string` |

#### Returns

`Promise`\<`boolean`\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:72](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L72)

___

### list

▸ **list**(): `Promise`\<`any`[]\>

Every current lock, for diagnostics.

#### Returns

`Promise`\<`any`[]\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:74](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L74)

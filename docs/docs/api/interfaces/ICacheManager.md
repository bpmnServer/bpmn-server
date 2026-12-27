[bpmn-server](../readme.md) / ICacheManager

# Interface: ICacheManager

## Implemented by

- [`CacheManager`](../classes/CacheManager.md)
- [`NoCacheManager`](../classes/NoCacheManager.md)

## Table of contents

### Methods

- [list](ICacheManager.md#list)
- [getInstance](ICacheManager.md#getinstance)
- [add](ICacheManager.md#add)
- [remove](ICacheManager.md#remove)
- [shutdown](ICacheManager.md#shutdown)

## Methods

### list

▸ **list**(): `any`

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:201](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L201)

___

### getInstance

▸ **getInstance**(`instanceId`): [`IExecution`](IExecution.md)

The live execution of an instance this cache holds, or null/undefined.

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `any` |

#### Returns

[`IExecution`](IExecution.md)

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:203](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L203)

___

### add

▸ **add**(`execution`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `execution` | [`IExecution`](IExecution.md) |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:204](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L204)

___

### remove

▸ **remove**(`instanceId`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `any` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:205](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L205)

___

### shutdown

▸ **shutdown**(): `any`

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:206](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L206)

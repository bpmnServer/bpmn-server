[bpmn-server](../readme.md) / DataHandler

# Class: DataHandler

## Table of contents

### Constructors

- [constructor](DataHandler.md#constructor)

### Methods

- [scopeNames](DataHandler.md#scopenames)
- [appendData](DataHandler.md#appenddata)
- [getData](DataHandler.md#getdata)
- [getAndCreateData](DataHandler.md#getandcreatedata)
- [scopesOf](DataHandler.md#scopesof)
- [visible](DataHandler.md#visible)
- [chained](DataHandler.md#chained)

## Constructors

### constructor

• **new DataHandler**(): [`DataHandler`](DataHandler.md)

#### Returns

[`DataHandler`](DataHandler.md)

## Methods

### scopeNames

▸ **scopeNames**(`definition`): `string`[]

A model's sub-processes' ids: names that read the scope chain when the data has none (their data is their parent's).

#### Parameters

| Name | Type |
| :------ | :------ |
| `definition` | `any` |

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/engine/DataHandler.ts:7](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DataHandler.ts#L7)

___

### appendData

▸ **appendData**(`instanceData`, `inputData`, `item`, `dataPath?`, `assignment?`): `void`

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `instanceData` | `any` | `undefined` |
| `inputData` | `any` | `undefined` |
| `item` | `any` | `undefined` |
| `dataPath` | `any` | `null` |
| `assignment` | `any` | `null` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/DataHandler.ts:20](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DataHandler.ts#L20)

___

### getData

▸ **getData**(`instanceData`, `dataPath`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceData` | `any` |
| `dataPath` | `any` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/DataHandler.ts:56](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DataHandler.ts#L56)

___

### getAndCreateData

▸ **getAndCreateData**(`instanceData`, `dataPath`, `asArray?`): `any`

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `instanceData` | `any` | `undefined` |
| `dataPath` | `any` | `undefined` |
| `asArray` | `boolean` | `false` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/DataHandler.ts:69](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DataHandler.ts#L69)

___

### scopesOf

▸ **scopesOf**(`instanceData`, `dataPath`): `Record`\<`string`, `any`\>[]

The scopes a data path reads through, nearest first: its own, its parent's, up to the process's (the data
itself). 'Loop_1.2' reads 'Loop_1.2', 'Loop_1', ''. A scope not made yet is left out.

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceData` | `any` |
| `dataPath` | `string` |

#### Returns

`Record`\<`string`, `any`\>[]

#### Defined in

[packages/bpmn-server/src/engine/DataHandler.ts:95](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DataHandler.ts#L95)

___

### visible

▸ **visible**(`instanceData`, `dataPath`, `scopeNames?`): `Record`\<`string`, `any`\>

The scope chain (docs/design/roadmap-3.8.md, "To fix"): the names a scope reads, its own and, for a name it does
not have, its parent's, up to the process's; the nearer wins. A plain object, for expressions and decisions:
nothing in it is stored. `scopeNames`: names that are a scope no longer stored (a sub-process's id: since 3.8
its data is its parent's), each reading the chain itself, when the data has nothing of that name.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `instanceData` | `any` | `undefined` |
| `dataPath` | `string` | `undefined` |
| `scopeNames` | `Iterable`\<`string`\> | `[]` |

#### Returns

`Record`\<`string`, `any`\>

#### Defined in

[packages/bpmn-server/src/engine/DataHandler.ts:111](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DataHandler.ts#L111)

___

### chained

▸ **chained**(`instanceData`, `dataPath`, `scopeNames?`): `any`

The same chain for a script's `data`: a name read is its scope's, else its parent's, up to the process's; a name
written, deleted or listed is the scope's own. Only `data`: `item.data` is the scope as stored.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `instanceData` | `any` | `undefined` |
| `dataPath` | `string` | `undefined` |
| `scopeNames` | `Iterable`\<`string`\> | `[]` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/DataHandler.ts:124](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DataHandler.ts#L124)

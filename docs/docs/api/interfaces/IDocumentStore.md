[bpmn-server](../readme.md) / IDocumentStore

# Interface: IDocumentStore

## Implemented by

- [`MemoryDocumentStore`](../classes/MemoryDocumentStore.md)
- [`MongoDB`](../classes/MongoDB.md)
- [`SqliteDocumentStore`](../classes/SqliteDocumentStore.md)

## Table of contents

### Methods

- [find](IDocumentStore.md#find)
- [count](IDocumentStore.md#count)
- [insert](IDocumentStore.md#insert)
- [update](IDocumentStore.md#update)
- [remove](IDocumentStore.md#remove)
- [createIndex](IDocumentStore.md#createindex)
- [transaction](IDocumentStore.md#transaction)
- [transactionsSupported](IDocumentStore.md#transactionssupported)
- [close](IDocumentStore.md#close)

## Methods

### find

▸ **find**(`database`, `collection`, `query`, `projection?`, `sort?`, `limit?`): `Promise`\<`any`[]\>

Documents of `collection` matching `query`, projected and sorted. `database` names the logical database (MongoDB's
db name; ignored by single-database adapters). `limit`: at most that many, the first after sorting; optional, so
an adapter written before it may return more, and callers cut the answer to it themselves.

#### Parameters

| Name | Type |
| :------ | :------ |
| `database` | `string` |
| `collection` | `string` |
| `query` | [`StorageQuery`](../readme.md#storagequery) |
| `projection?` | `Record`\<`string`, `any`\> |
| `sort?` | `Record`\<`string`, ``-1`` \| ``1``\> |
| `limit?` | `number` |

#### Returns

`Promise`\<`any`[]\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:22](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L22)

___

### count

▸ **count**(`database`, `collection`, `query`): `Promise`\<`number`\>

How many documents of `collection` match `query`. Optional: without it, callers count what [find](IDocumentStore.md#find) returns.

#### Parameters

| Name | Type |
| :------ | :------ |
| `database` | `string` |
| `collection` | `string` |
| `query` | [`StorageQuery`](../readme.md#storagequery) |

#### Returns

`Promise`\<`number`\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:24](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L24)

___

### insert

▸ **insert**(`database`, `collection`, `documents`): `Promise`\<`number`\>

Inserts all of `documents`, or none: a unique-index conflict throws a [DuplicateKeyError](../classes/DuplicateKeyError.md); any other failure throws as it is. Returns how many were inserted.

#### Parameters

| Name | Type |
| :------ | :------ |
| `database` | `string` |
| `collection` | `string` |
| `documents` | `any`[] |

#### Returns

`Promise`\<`number`\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:26](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L26)

___

### update

▸ **update**(`database`, `collection`, `query`, `update`, `options?`): `Promise`\<`number`\>

Updates the first document matching `query` (`$set` fields, or replaces it); `{ upsert: true }` inserts when none matches. Returns how many were modified.

#### Parameters

| Name | Type |
| :------ | :------ |
| `database` | `string` |
| `collection` | `string` |
| `query` | [`StorageQuery`](../readme.md#storagequery) |
| `update` | `Record`\<`string`, `any`\> |
| `options?` | `Object` |
| `options.upsert?` | `boolean` |

#### Returns

`Promise`\<`number`\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:28](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L28)

___

### remove

▸ **remove**(`database`, `collection`, `query`): `Promise`\<\{ `deletedCount`: `number`  }\>

Removes every document matching `query`; returns `{ deletedCount }`.

#### Parameters

| Name | Type |
| :------ | :------ |
| `database` | `string` |
| `collection` | `string` |
| `query` | [`StorageQuery`](../readme.md#storagequery) |

#### Returns

`Promise`\<\{ `deletedCount`: `number`  }\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:30](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L30)

___

### createIndex

▸ **createIndex**(`database`, `collection`, `index`, `options?`): `Promise`\<`string`\>

Declares an index; `{ unique: true }` makes [insert](IDocumentStore.md#insert) refuse a second document with the same values. Idempotent.

#### Parameters

| Name | Type |
| :------ | :------ |
| `database` | `string` |
| `collection` | `string` |
| `index` | `Record`\<`string`, ``-1`` \| ``1``\> |
| `options?` | `Object` |
| `options.unique?` | `boolean` |

#### Returns

`Promise`\<`string`\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:32](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L32)

___

### transaction

▸ **transaction**\<`T`\>(`fn`): `Promise`\<`T`\>

Runs `fn` as one transaction: every write made through `tx` happens, or none does (`fn` throwing, or the commit failing,
rolls all back). Optional, and MongoDB's alone (on a replica set): the messaging and item sync add-ons, which write in the
instance's own save, run on MongoDB and refuse any other store. SQLite and memory have none. Reads through `tx` see what is committed.

#### Type parameters

| Name |
| :------ |
| `T` |

#### Parameters

| Name | Type |
| :------ | :------ |
| `fn` | (`tx`: [`IDocumentTransaction`](../readme.md#idocumenttransaction)) => `Promise`\<`T`\> |

#### Returns

`Promise`\<`T`\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:38](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L38)

___

### transactionsSupported

▸ **transactionsSupported**(): `Promise`\<`boolean`\>

Whether [transaction](IDocumentStore.md#transaction) will work here, asked before relying on it (MongoDB: only on a replica set).

#### Returns

`Promise`\<`boolean`\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:40](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L40)

___

### close

▸ **close**(): `Promise`\<`void`\>

Releases connections. Idempotent.

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:42](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L42)

[bpmn-server](../readme.md) / MongoDB

# Class: MongoDB

The MongoDB adapter of the storage port: one client, opened on first use, closed by `close()` for good.

## Implements

- [`IDocumentStore`](../interfaces/IDocumentStore.md)

## Table of contents

### Constructors

- [constructor](MongoDB.md#constructor)

### Properties

- [client](MongoDB.md#client)
- [connecting](MongoDB.md#connecting)
- [closed](MongoDB.md#closed)
- [dbConfig](MongoDB.md#dbconfig)
- [logger](MongoDB.md#logger)
- [operation](MongoDB.md#operation)

### Methods

- [profilerStart](MongoDB.md#profilerstart)
- [profilerEnd](MongoDB.md#profilerend)
- [getClient](MongoDB.md#getclient)
- [find](MongoDB.md#find)
- [count](MongoDB.md#count)
- [createIndex](MongoDB.md#createindex)
- [insert](MongoDB.md#insert)
- [update](MongoDB.md#update)
- [remove](MongoDB.md#remove)
- [transactionsSupported](MongoDB.md#transactionssupported)
- [transaction](MongoDB.md#transaction)
- [removeById](MongoDB.md#removebyid)
- [close](MongoDB.md#close)
- [connect](MongoDB.md#connect)

## Constructors

### constructor

• **new MongoDB**(`dbConfig`, `logger`): [`MongoDB`](MongoDB.md)

#### Parameters

| Name | Type |
| :------ | :------ |
| `dbConfig` | `any` |
| `logger` | `any` |

#### Returns

[`MongoDB`](MongoDB.md)

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:37](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L37)

## Properties

### client

• **client**: `MongoClient` = `null`

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:29](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L29)

___

### connecting

• `Private` **connecting**: `Promise`\<`MongoClient`\> = `null`

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:30](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L30)

___

### closed

• `Private` **closed**: `boolean` = `false`

closed: a call after it (work that finished after its server shut down) fails, and opens nothing

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:32](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L32)

___

### dbConfig

• **dbConfig**: `any`

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:33](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L33)

___

### logger

• **logger**: `any`

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:34](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L34)

___

### operation

• **operation**: `string`

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:35](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L35)

## Methods

### profilerStart

▸ **profilerStart**(`operation`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `operation` | `string` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:42](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L42)

___

### profilerEnd

▸ **profilerEnd**(): `void`

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:47](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L47)

___

### getClient

▸ **getClient**(): `Promise`\<`MongoClient`\>

#### Returns

`Promise`\<`MongoClient`\>

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:51](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L51)

___

### find

▸ **find**(`dbName`, `collName`, `qry`, `projection?`, `sort?`, `limit?`): `Promise`\<`WithId`\<`Document`\>[]\>

Documents of `collection` matching `query`, projected and sorted. `database` names the logical database (MongoDB's
db name; ignored by single-database adapters). `limit`: at most that many, the first after sorting; optional, so
an adapter written before it may return more, and callers cut the answer to it themselves.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `dbName` | `any` | `undefined` |
| `collName` | `any` | `undefined` |
| `qry` | `any` | `undefined` |
| `projection` | `any` | `null` |
| `sort` | `any` | `null` |
| `limit?` | `number` | `undefined` |

#### Returns

`Promise`\<`WithId`\<`Document`\>[]\>

#### Implementation of

[IDocumentStore](../interfaces/IDocumentStore.md).[find](../interfaces/IDocumentStore.md#find)

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:60](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L60)

___

### count

▸ **count**(`dbName`, `collName`, `qry`): `Promise`\<`number`\>

How many documents of `collection` match `query`. Optional: without it, callers count what [find](../interfaces/IDocumentStore.md#find) returns.

#### Parameters

| Name | Type |
| :------ | :------ |
| `dbName` | `any` |
| `collName` | `any` |
| `qry` | `any` |

#### Returns

`Promise`\<`number`\>

#### Implementation of

[IDocumentStore](../interfaces/IDocumentStore.md).[count](../interfaces/IDocumentStore.md#count)

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:77](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L77)

___

### createIndex

▸ **createIndex**(`dbName`, `collName`, `index`, `unique?`): `Promise`\<`string`\>

Declares an index; `{ unique: true }` makes [insert](../interfaces/IDocumentStore.md#insert) refuse a second document with the same values. Idempotent.

#### Parameters

| Name | Type |
| :------ | :------ |
| `dbName` | `any` |
| `collName` | `any` |
| `index` | `any` |
| `unique` | `any` |

#### Returns

`Promise`\<`string`\>

#### Implementation of

[IDocumentStore](../interfaces/IDocumentStore.md).[createIndex](../interfaces/IDocumentStore.md#createindex)

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:88](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L88)

___

### insert

▸ **insert**(`dbName`, `collName`, `docs`): `Promise`\<`number`\>

Inserts all of `documents`, or none: a unique-index conflict throws a [DuplicateKeyError](DuplicateKeyError.md); any other failure throws as it is. Returns how many were inserted.

#### Parameters

| Name | Type |
| :------ | :------ |
| `dbName` | `any` |
| `collName` | `any` |
| `docs` | `any` |

#### Returns

`Promise`\<`number`\>

#### Implementation of

[IDocumentStore](../interfaces/IDocumentStore.md).[insert](../interfaces/IDocumentStore.md#insert)

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:106](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L106)

___

### update

▸ **update**(`dbName`, `collName`, `query`, `updateObject`, `options?`): `Promise`\<`number`\>

Updates the first document matching `query` (`$set` fields, or replaces it); `{ upsert: true }` inserts when none matches. Returns how many were modified.

#### Parameters

| Name | Type |
| :------ | :------ |
| `dbName` | `any` |
| `collName` | `any` |
| `query` | `any` |
| `updateObject` | `any` |
| `options` | `any` |

#### Returns

`Promise`\<`number`\>

#### Implementation of

[IDocumentStore](../interfaces/IDocumentStore.md).[update](../interfaces/IDocumentStore.md#update)

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:122](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L122)

___

### remove

▸ **remove**(`dbName`, `collName`, `query`): `Promise`\<`DeleteResult`\>

Removes every document matching `query`; returns `{ deletedCount }`.

#### Parameters

| Name | Type |
| :------ | :------ |
| `dbName` | `any` |
| `collName` | `any` |
| `query` | `any` |

#### Returns

`Promise`\<`DeleteResult`\>

#### Implementation of

[IDocumentStore](../interfaces/IDocumentStore.md).[remove](../interfaces/IDocumentStore.md#remove)

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:136](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L136)

___

### transactionsSupported

▸ **transactionsSupported**(): `Promise`\<`boolean`\>

Transactions need a replica set (or a sharded cluster): a standalone server refuses them.

#### Returns

`Promise`\<`boolean`\>

#### Implementation of

[IDocumentStore](../interfaces/IDocumentStore.md).[transactionsSupported](../interfaces/IDocumentStore.md#transactionssupported)

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:155](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L155)

___

### transaction

▸ **transaction**\<`T`\>(`fn`): `Promise`\<`T`\>

One transaction on a session: the writes through `tx` commit together or not at all (the driver retries a transient failure, so `fn` must be repeatable).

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

#### Implementation of

[IDocumentStore](../interfaces/IDocumentStore.md).[transaction](../interfaces/IDocumentStore.md#transaction)

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:162](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L162)

___

### removeById

▸ **removeById**(`dbName`, `collName`, `id`): `Promise`\<`DeleteResult`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `dbName` | `any` |
| `collName` | `any` |
| `id` | `any` |

#### Returns

`Promise`\<`DeleteResult`\>

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:182](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L182)

___

### close

▸ **close**(): `Promise`\<`void`\>

Releases connections. Idempotent.

#### Returns

`Promise`\<`void`\>

#### Implementation of

[IDocumentStore](../interfaces/IDocumentStore.md).[close](../interfaces/IDocumentStore.md#close)

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:196](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L196)

___

### connect

▸ **connect**(): `Promise`\<`MongoClient`\>

#### Returns

`Promise`\<`MongoClient`\>

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:204](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L204)

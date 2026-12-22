[bpmn-server](../readme.md) / IAPIEngine

# Interface: IAPIEngine

## Implemented by

- [`APIEngine`](../classes/APIEngine.md)

## Table of contents

### Methods

- [start](IAPIEngine.md#start)
- [invoke](IAPIEngine.md#invoke)
- [assign](IAPIEngine.md#assign)
- [throwMessage](IAPIEngine.md#throwmessage)
- [throwSignal](IAPIEngine.md#throwsignal)
- [startEvent](IAPIEngine.md#startevent)
- [restart](IAPIEngine.md#restart)
- [updateData](IAPIEngine.md#updatedata)
- [evaluateConditions](IAPIEngine.md#evaluateconditions)
- [upgrade](IAPIEngine.md#upgrade)

## Methods

### start

▸ **start**(`modelName`, `data`, `user`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

start a new Instance of specified model

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `modelName` | `any` | name of the model to start. |
| `data` | `Object` | - |
| `user` | [`ISecureUser`](ISecureUser.md) | user object {} |
| `options?` | [`IEngineOptions`](IEngineOptions.md) | - |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/API/API.ts:162](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L162)

___

### invoke

▸ **invoke**(`query`, `data`, `user`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

continue with the execution of a particular item that is in a wait state, typically a user task

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |
| `data` | `Object` |
| `user` | [`ISecureUser`](ISecureUser.md) |
| `options?` | [`IEngineOptions`](IEngineOptions.md) |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/API/API.ts:169](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L169)

___

### assign

▸ **assign**(`query`, `data`, `assignment`, `user`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

provide assignment data to a user task
Also, updates item data

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |
| `data` | `any` |
| `assignment` | `any` |
| `user` | [`ISecureUser`](ISecureUser.md) |
| `options?` | [`IEngineOptions`](IEngineOptions.md) |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/API/API.ts:174](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L174)

___

### throwMessage

▸ **throwMessage**(`messageId`, `data`, `messageMatchingKey`, `user`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

throw a message with an id, system will identify receiving item

#### Parameters

| Name | Type |
| :------ | :------ |
| `messageId` | `any` |
| `data` | `any` |
| `messageMatchingKey` | `any` |
| `user` | [`ISecureUser`](ISecureUser.md) |
| `options?` | [`IEngineOptions`](IEngineOptions.md) |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/API/API.ts:178](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L178)

___

### throwSignal

▸ **throwSignal**(`signalId`, `data`, `messageMatchingKey`, `user`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

throw a signal with an id, system will identify receiving item(s)

#### Parameters

| Name | Type |
| :------ | :------ |
| `signalId` | `any` |
| `data` | `any` |
| `messageMatchingKey` | `any` |
| `user` | [`ISecureUser`](ISecureUser.md) |
| `options?` | [`IEngineOptions`](IEngineOptions.md) |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/API/API.ts:182](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L182)

___

### startEvent

▸ **startEvent**(`query`, `elementId`, `data`, `user`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

start a second event node (in a subprocess) for a running instance

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |
| `elementId` | `any` |
| `data` | `Object` |
| `user` | [`ISecureUser`](ISecureUser.md) |
| `options?` | [`IEngineOptions`](IEngineOptions.md) |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/API/API.ts:186](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L186)

___

### restart

▸ **restart**(`itemQuery`, `data`, `userName`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

restarting an already completed instance at a particular node
this function requires `dataStore.enableSavePoints` to be true in configuration.ts
this add a savePoint for each item, allowing you to select that item to restore it

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `itemQuery` | `any` | Query to find a single item |
| `data` | `any` | - |
| `userName` | `any` | - |
| `options?` | `any` | - |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/API/API.ts:200](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L200)

___

### updateData

▸ **updateData**(`instanceQuery`, `data`, `user`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

Changes a running case's data without completing a task (a data-only change): the case's conditional events are
checked, as after any step. For the system (the application's service key) and administrators.

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `instanceQuery` | `any` | Query to find a single instance, as `{ id }` |
| `data` | `Object` | the fields to change, merged into the case's data |
| `user` | [`ISecureUser`](ISecureUser.md) | - |
| `options?` | `any` | - |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/API/API.ts:208](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L208)

___

### evaluateConditions

▸ **evaluateConditions**(`data`, `user`, `options?`): `Promise`\<[`IExecution`](IExecution.md)[]\>

Starts each model whose own conditional start event holds for the data given (Camunda's createConditionEvaluation).
For the system (the application's service key) and administrators.

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `data` | `Object` | what the condition reads, and the new cases' data |
| `user` | [`ISecureUser`](ISecureUser.md) | - |
| `options?` | `Object` | `models`: only these models |
| `options.models?` | `string`[] | - |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)[]\>

#### Defined in

[packages/bpmn-server/src/API/API.ts:216](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L216)

___

### upgrade

▸ **upgrade**(`model`, `afterNodeIds`, `user`): `Promise`\<`string`[] \| \{ `errors`: `any`  }\>

upgrade running instances with the latest revised bpmn model
default behaviour is that running instances will retain the model at start
However, this routine will upgrade already started instances with the revised model;
an ended instance keeps the model it ran, the record of what ran

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `model` | `string` | Model Name |
| `afterNodeIds` | `string`[] | list of nodeIds, to check if already started, don't apply the upgrade |
| `user` | [`ISecureUser`](ISecureUser.md) | - |

#### Returns

`Promise`\<`string`[] \| \{ `errors`: `any`  }\>

#### Defined in

[packages/bpmn-server/src/API/API.ts:228](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L228)

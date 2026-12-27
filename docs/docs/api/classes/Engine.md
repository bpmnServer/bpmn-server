[bpmn-server](../readme.md) / Engine

# Class: Engine

super class for various objects that are part of the server

## Hierarchy

- [`ServerComponent`](ServerComponent.md)

  ↳ **`Engine`**

## Implements

- [`IEngine`](../interfaces/IEngine.md)

## Table of contents

### Constructors

- [constructor](Engine.md#constructor)

### Properties

- [runningCounter](Engine.md#runningcounter)
- [callsCounter](Engine.md#callscounter)
- [workers](Engine.md#workers)
- [closing](Engine.md#closing)
- [server](Engine.md#server)

### Accessors

- [configuration](Engine.md#configuration)
- [logger](Engine.md#logger)
- [cron](Engine.md#cron)
- [cache](Engine.md#cache)
- [appDelegate](Engine.md#appdelegate)
- [engine](Engine.md#engine)
- [dataStore](Engine.md#datastore)
- [lockManager](Engine.md#lockmanager)
- [definitions](Engine.md#definitions)
- [listener](Engine.md#listener)
- [scriptHandler](Engine.md#scripthandler)

### Methods

- [close](Engine.md#close)
- [drain](Engine.md#drain)
- [start](Engine.md#start)
- [raiseError](Engine.md#raiseerror)
- [retry](Engine.md#retry)
- [restart](Engine.md#restart)
- [get](Engine.md#get)
- [cancel](Engine.md#cancel)
- [updateData](Engine.md#updatedata)
- [evaluateConditions](Engine.md#evaluateconditions)
- [lock](Engine.md#lock)
- [release](Engine.md#release)
- [restore](Engine.md#restore)
- [invokeItem](Engine.md#invokeitem)
- [assign](Engine.md#assign)
- [invoke](Engine.md#invoke)
- [startRepeatTimerEvent](Engine.md#startrepeattimerevent)
- [startEvent](Engine.md#startevent)
- [throwMessage](Engine.md#throwmessage)
- [waitingFor](Engine.md#waitingfor)
- [throwSignal](Engine.md#throwsignal)
- [status](Engine.md#status)
- [deleteInstances](Engine.md#deleteinstances)
- [appendDecisions](Engine.md#appenddecisions)
- [appendOutbox](Engine.md#appendoutbox)
- [tagInstance](Engine.md#taginstance)
- [modelSVG](Engine.md#modelsvg)
- [upgrade](Engine.md#upgrade)
- [stuckJoins](Engine.md#stuckjoins)
- [upgradeRunning](Engine.md#upgraderunning)
- [findOneItem](Engine.md#findoneitem)
- [assertOpen](Engine.md#assertopen)
- [handOff](Engine.md#handoff)
- [report](Engine.md#report)
- [exception](Engine.md#exception)
- [sanitizeData](Engine.md#sanitizedata)

## Constructors

### constructor

• **new Engine**(`server`): [`Engine`](Engine.md)

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |

#### Returns

[`Engine`](Engine.md)

#### Overrides

[ServerComponent](ServerComponent.md).[constructor](ServerComponent.md#constructor)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:81](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L81)

## Properties

### runningCounter

• **runningCounter**: `number` = `0`

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:76](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L76)

___

### callsCounter

• **callsCounter**: `number` = `0`

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:77](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L77)

___

### workers

• `Private` `Readonly` **workers**: `Set`\<`Promise`\<`unknown`\>\>

Executions handed off with `noWait`, still running.

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:79](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L79)

___

### closing

• `Private` **closing**: `boolean` = `false`

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:80](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L80)

___

### server

• **server**: `any`

#### Inherited from

[ServerComponent](ServerComponent.md).[server](ServerComponent.md#server)

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:10](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L10)

## Accessors

### configuration

• `get` **configuration**(): `any`

#### Returns

`any`

#### Inherited from

ServerComponent.configuration

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:15](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L15)

___

### logger

• `get` **logger**(): `any`

#### Returns

`any`

#### Inherited from

ServerComponent.logger

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:16](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L16)

___

### cron

• `get` **cron**(): [`Cron`](Cron.md)

#### Returns

[`Cron`](Cron.md)

#### Inherited from

ServerComponent.cron

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:17](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L17)

___

### cache

• `get` **cache**(): [`ICacheManager`](../interfaces/ICacheManager.md)

#### Returns

[`ICacheManager`](../interfaces/ICacheManager.md)

#### Inherited from

ServerComponent.cache

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:18](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L18)

___

### appDelegate

• `get` **appDelegate**(): `any`

#### Returns

`any`

#### Inherited from

ServerComponent.appDelegate

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:19](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L19)

___

### engine

• `get` **engine**(): [`IEngine`](../interfaces/IEngine.md)

#### Returns

[`IEngine`](../interfaces/IEngine.md)

#### Inherited from

ServerComponent.engine

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:20](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L20)

___

### dataStore

• `get` **dataStore**(): `any`

#### Returns

`any`

#### Inherited from

ServerComponent.dataStore

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:21](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L21)

___

### lockManager

• `get` **lockManager**(): `any`

The lock port: the configuration's, else the data store's.

#### Returns

`any`

#### Inherited from

ServerComponent.lockManager

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:23](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L23)

___

### definitions

• `get` **definitions**(): `any`

#### Returns

`any`

#### Inherited from

ServerComponent.definitions

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:24](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L24)

___

### listener

• `get` **listener**(): `any`

#### Returns

`any`

#### Inherited from

ServerComponent.listener

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:25](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L25)

___

### scriptHandler

• `get` **scriptHandler**(): `any`

#### Returns

`any`

#### Inherited from

ServerComponent.scriptHandler

#### Defined in

[packages/bpmn-server/src/server/ServerComponent.ts:26](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/ServerComponent.ts#L26)

## Methods

### close

▸ **close**(): `void`

From now on, new calls are refused; running ones finish.

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:90](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L90)

___

### drain

▸ **drain**(`timeout?`): `Promise`\<`boolean`\>

Waits until no call runs and no handed-off execution is running, or `timeout` ms pass; true when idle.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `timeout` | `number` | `10_000` |

#### Returns

`Promise`\<`boolean`\>

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:92](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L92)

___

### start

▸ **start**(`name`, `data?`, `startNodeId?`, `userName?`, `options?`): `Promise`\<[`Execution`](Execution.md)\>

loads a definitions  and start execution

#### Parameters

| Name | Type | Default value | Description |
| :------ | :------ | :------ | :------ |
| `name` | `any` | `undefined` | name of the process to start |
| `data` | `any` | `{}` | input data |
| `startNodeId` | `string` | `null` | in process has multiple start node; you need to specify which one |
| `userName` | `string` | `null` | - |
| `options` | `Object` | `{}` | - |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[start](../interfaces/IEngine.md#start)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:108](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L108)

___

### raiseError

▸ **raiseError**(`itemQuery`, `errorCode`, `userName?`, `options?`): `Promise`\<[`Execution`](Execution.md)\>

A BPMN error raised at a waiting item (Execution.raiseError): its error event takes it; nothing catching it, the item is `error` and the call fails (spec raise-error-uncaught).

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `itemQuery` | `any` | `undefined` |
| `errorCode` | `string` | `undefined` |
| `userName` | `string` | `null` |
| `options` | `Object` | `{}` |
| `options.calledCaseEnded?` | `boolean` | `undefined` |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[raiseError](../interfaces/IEngine.md#raiseerror)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:170](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L170)

___

### retry

▸ **retry**(`itemQuery`, `userName?`): `Promise`\<[`Execution`](Execution.md)\>

Runs a failed item's work again: an item whose status is `error` (its work threw; statusDetails.error says
why), and the instance on from it. One that failed as it started (an input, a listener: statusDetails.failedAt
'start') runs again from its start.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `itemQuery` | `any` | `undefined` |
| `userName` | `string` | `null` |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[retry](../interfaces/IEngine.md#retry)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:197](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L197)

___

### restart

▸ **restart**(`itemQuery`, `data`, `userName`, `options?`): `Promise`\<[`Execution`](Execution.md)\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `itemQuery` | `any` |
| `data` | `any` |
| `userName` | `any` |
| `options` | `Object` |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[restart](../interfaces/IEngine.md#restart)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:220](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L220)

___

### get

▸ **get**(`instanceQuery`): `Promise`\<[`Execution`](Execution.md)\>

restores an instance into memeory or provides you access to a running instance

this will also resume execution

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `instanceQuery` | `any` | criteria to fetch the instance query example: ```jsonl { id: instanceId} { data: {caseId: 1005}} { items.id : 'abcc111322'} { items.itemKey : 'businesskey here'} ``` |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[get](../interfaces/IEngine.md#get)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:270](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L270)

___

### cancel

▸ **cancel**(`instanceQuery`, `userName?`, `options?`): `Promise`\<[`Execution`](Execution.md)\>

Cancels a running instance: its tokens are terminated (their waiting items end as
terminated), its timers on this server are cancelled, `process.terminated` is emitted, and it
is saved as `terminated`: never deleted. An instance that has ended or was cancelled before is
left as it is.

#### Parameters

| Name | Type | Default value | Description |
| :------ | :------ | :------ | :------ |
| `instanceQuery` | `any` | `undefined` | criteria to fetch the instance, as for `get` |
| `userName` | `string` | `null` | - |
| `options` | `Object` | `{}` | - |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[cancel](../interfaces/IEngine.md#cancel)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:292](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L292)

___

### updateData

▸ **updateData**(`instanceQuery`, `data?`, `userName?`, `options?`): `Promise`\<[`Execution`](Execution.md)\>

A case's data changed, no step invoked: merged into its data, its conditional events checked (one that becomes
true fires, in this call), saved. A running case only.

#### Parameters

| Name | Type | Default value | Description |
| :------ | :------ | :------ | :------ |
| `instanceQuery` | `any` | `undefined` | criteria to fetch the instance, as for `get` |
| `data` | `Object` | `{}` | what to merge into its data |
| `userName` | `string` | `null` | - |
| `options` | `Object` | `{}` | - |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[updateData](../interfaces/IEngine.md#updatedata)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:332](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L332)

___

### evaluateConditions

▸ **evaluateConditions**(`data?`, `options?`, `userName?`): `Promise`\<[`Execution`](Execution.md)[]\>

Starts each model whose own conditional start event holds for the data given: something the application learned
(an order is late, a sensor reads high), not tied to a case. Each start that holds starts its model once, with
that data; a condition that cannot be evaluated starts nothing (it is logged). `options.models`: only these models.
Camunda's createConditionEvaluation().

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `data` | `Object` | `{}` |
| `options` | `Object` | `{}` |
| `options.models?` | `string`[] | `undefined` |
| `userName` | `string` | `null` |

#### Returns

`Promise`\<[`Execution`](Execution.md)[]\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[evaluateConditions](../interfaces/IEngine.md#evaluateconditions)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:362](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L362)

___

### lock

▸ **lock**(`executionId`): `Promise`\<`void`\>

lock instance

#### Parameters

| Name | Type |
| :------ | :------ |
| `executionId` | `any` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:400](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L400)

___

### release

▸ **release**(`execution`, `id?`): `Promise`\<`void`\>

release instance lock

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `execution` | [`Execution`](Execution.md) | `undefined` |
| `id` | `any` | `null` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:412](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L412)

___

### restore

▸ **restore**(`instanceId`, `itemId?`): `Promise`\<[`Execution`](Execution.md)\>

*
Loads instance into memory for purpose of execution
Locks instance first if required
check if in cache

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `instanceId` | `any` | `undefined` |
| `itemId` | `any` | `null` |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:431](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L431)

___

### invokeItem

▸ **invokeItem**(`itemQuery`, `data?`): `Promise`\<[`Execution`](Execution.md)\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `itemQuery` | `any` |
| `data` | `Object` |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:455](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L455)

___

### assign

▸ **assign**(`itemQuery`, `data?`, `assignment?`, `userName`, `options?`): `Promise`\<[`Execution`](Execution.md)\>

update an existing item that is in a wait state with an assignment
can modify data or assignment or both

-------------------------------------------------

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `itemQuery` | `any` | criteria to retrieve the item |
| `data` | `Object` |  |
| `assignment` | `Object` | - |
| `userName` | `string` | - |
| `options` | `Object` | - |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[assign](../interfaces/IEngine.md#assign)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:468](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L468)

___

### invoke

▸ **invoke**(`itemQuery`, `data?`, `userName?`, `options?`): `Promise`\<[`Execution`](Execution.md)\>

Continue an existing item that is in a wait state

-------------------------------------------------

scenario:

```
itemId 	{itemId: value }
itemKey 	{itemKey: value}
instance,task	{instanceId: instanceId, elementId: value }
```

#### Parameters

| Name | Type | Default value | Description |
| :------ | :------ | :------ | :------ |
| `itemQuery` | `any` | `undefined` | criteria to retrieve the item |
| `data` | `Object` | `{}` |  |
| `userName` | `string` | `null` | - |
| `options` | `Object` | `{}` | - |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[invoke](../interfaces/IEngine.md#invoke)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:516](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L516)

___

### startRepeatTimerEvent

▸ **startRepeatTimerEvent**(`instanceId`, `prevItem`, `data?`, `options?`): `Promise`\<[`Execution`](Execution.md)\>

Repeat Timers need to create new Item

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `any` |
| `prevItem` | `any` |
| `data` | `Object` |
| `options` | `Object` |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[startRepeatTimerEvent](../interfaces/IEngine.md#startrepeattimerevent)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:573](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L573)

___

### startEvent

▸ **startEvent**(`instanceId`, `elementId`, `data?`, `userName?`, `options?`): `Promise`\<[`Execution`](Execution.md)\>

Invoking an event (usually start event of a secondary process) against an existing instance
or
Invoking a start event (of a secondary process) against an existing instance
----------------------------------------------------------------------------
	 instance,task
```
	{instanceId: instanceId, elementId: value }
```

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `instanceId` | `any` | `undefined` |
| `elementId` | `any` | `undefined` |
| `data` | `Object` | `{}` |
| `userName` | `string` | `null` |
| `options` | `Object` | `{}` |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[startEvent](../interfaces/IEngine.md#startevent)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:618](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L618)

___

### throwMessage

▸ **throwMessage**(`messageId`, `data?`, `matchingQuery?`, `from?`, `options?`): `Promise`\<[`Execution`](Execution.md)\>

Throws a message: the first instance waiting for it takes it, else a process that starts on it starts. `options`:
`messageKey`, the key of what delivers it (an outbox or inbox entry), kept in the instance that takes it (exactly
once); `thrower`, who threw it, when it is delivered after the thrower's save (the receiver's Rationale says so).

#### Parameters

| Name | Type |
| :------ | :------ |
| `messageId` | `any` |
| `data` | `Object` |
| `matchingQuery` | `Object` |
| `from?` | [`IItem`](../interfaces/IItem.md) |
| `options` | `Object` |
| `options.messageKey?` | `string` |
| `options.thrower?` | `any` |
| `options.said?` | (`action`: `string`) => `void` |

#### Returns

`Promise`\<[`Execution`](Execution.md)\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[throwMessage](../interfaces/IEngine.md#throwmessage)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:665](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L665)

___

### waitingFor

▸ **waitingFor**(`kind`, `name`, `matchingQuery?`): `Promise`\<`any`\>

The items waiting for a message or signal (`kind`: messageId or signalId), the matching query narrowing their instances.

#### Parameters

| Name | Type |
| :------ | :------ |
| `kind` | ``"messageId"`` \| ``"signalId"`` |
| `name` | `string` |
| `matchingQuery` | `Object` |

#### Returns

`Promise`\<`any`\>

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:701](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L701)

___

### throwSignal

▸ **throwSignal**(`signalId`, `data?`, `matchingQuery?`, `from?`, `options?`): `Promise`\<`any`[]\>

`options`: `ownOnly`, only the throwing instance's own items (in its step: the rest goes through its outbox);
`excludeInstanceId`, not that instance's (the thrower's, done); `messageKey`, kept in each instance that takes it
(exactly once: one that has it is not signalled again); `thrower`, who threw it, when it is delivered later.

#### Parameters

| Name | Type |
| :------ | :------ |
| `signalId` | `any` |
| `data` | `Object` |
| `matchingQuery` | `Object` |
| `from?` | [`IItem`](../interfaces/IItem.md) |
| `options` | `Object` |
| `options.ownOnly?` | `boolean` |
| `options.excludeInstanceId?` | `string` |
| `options.messageKey?` | `string` |
| `options.thrower?` | `any` |
| `options.said?` | (`action`: `string`) => `void` |

#### Returns

`Promise`\<`any`[]\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[throwSignal](../interfaces/IEngine.md#throwsignal)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:729](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L729)

___

### status

▸ **status**(): `Object`

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `running` | `number` |
| `calls` | `number` |
| `handedOff` | `number` |

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:831](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L831)

___

### deleteInstances

▸ **deleteInstances**(`query`): `Promise`\<\{ `deletedCount`: `number`  }\>

Removes the instances a query matches, each under its lock, so a call running it finishes first, and with its timers,
so nothing fires for it after. What changes an instance is the engine's: its host asks.

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |

#### Returns

`Promise`\<\{ `deletedCount`: `number`  }\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[deleteInstances](../interfaces/IEngine.md#deleteinstances)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:839](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L839)

___

### appendDecisions

▸ **appendDecisions**(`instanceId`, `decisions`): `Promise`\<`boolean`\>

Adds decisions to a saved case's history (its log) when no run of it is going (an add-on's timer, a denied request):
each as a run writes one (formatDecision), under the case's lock. False when the store cannot, or the case is not there.

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `string` |
| `decisions` | [`ExecutionDecision`](../interfaces/ExecutionDecision.md)[] |

#### Returns

`Promise`\<`boolean`\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[appendDecisions](../interfaces/IEngine.md#appenddecisions)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:862](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L862)

___

### appendOutbox

▸ **appendOutbox**(`instanceId`, `entries`): `Promise`\<`boolean`\>

Adds to a saved instance's outbox when no run of it is going (an add-on's timer: a reminder's notification), under its
lock, then delivers them (engine/Outbox.ts). Each `{ kind, data, key?, itemId? }`. False when the instance is not there.

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `string` |
| `entries` | \{ `kind`: `string` ; `data`: `any` ; `key?`: `string` ; `itemId?`: `string`  }[] |

#### Returns

`Promise`\<`boolean`\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[appendOutbox](../interfaces/IEngine.md#appendoutbox)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:878](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L878)

___

### tagInstance

▸ **tagInstance**(`instanceId`, `tag`): `Promise`\<`void`\>

Marks a saved instance with a tag of the caller's (a test's run), as the data store does.

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `string` |
| `tag` | `any` |

#### Returns

`Promise`\<`void`\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[tagInstance](../interfaces/IEngine.md#taginstance)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:894](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L894)

___

### modelSVG

▸ **modelSVG**(`model`): `Promise`\<`string`\>

The model's saved diagram, to go with its source onto an upgraded instance; null when it has none.

#### Parameters

| Name | Type |
| :------ | :------ |
| `model` | `string` |

#### Returns

`Promise`\<`string`\>

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:900](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L900)

___

### upgrade

▸ **upgrade**(`model`, `afterNodeIds`): `Promise`\<`string`[] \| \{ `errors`: `any`  }\>

Points the saved instances of `model` that have not ended at its current definition source, each under its
instance lock; with `afterNodeIds`, only the instances that have not reached any of them. An ended instance
keeps its source, the record of what ran, as upgradeRunning leaves it.

#### Parameters

| Name | Type |
| :------ | :------ |
| `model` | `string` |
| `afterNodeIds` | `string`[] |

#### Returns

`Promise`\<`string`[] \| \{ `errors`: `any`  }\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[upgrade](../interfaces/IEngine.md#upgrade)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:913](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L913)

___

### stuckJoins

▸ **stuckJoins**(`query?`): `Promise`\<[`IStuckJoin`](../interfaces/IStuckJoin.md)[]\>

The running instances held at a join that can never go on (BPMN: a parallel join one branch bypassed waits for
ever, as verifyModel's parallel-join-may-wait warns at design time): every item still open in them is a join
waiting, so no step, timer or event is left to bring a token. An instance with anything else open (a step, a
boundary event, a failed step to retry) is not listed: a token may still come. Read only.

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `query` | `any` | narrows the instances, as findInstances takes it (`{ name: 'Leave' }`) |

#### Returns

`Promise`\<[`IStuckJoin`](../interfaces/IStuckJoin.md)[]\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[stuckJoins](../interfaces/IEngine.md#stuckjoins)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:961](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L961)

___

### upgradeRunning

▸ **upgradeRunning**(`models?`, `options?`): `Promise`\<[`IUpgradeReport`](../interfaces/IUpgradeReport.md)[]\>

Moves the instances that have not ended onto their model's current saved source: a model saved again
(with the data store's saveSource, each instance runs the source it started with) reaches the instances
still running, not only those started afterwards. Unlike upgrade(), it needs no node ids and leaves the
ended instances alone: their source is the record of what ran.

- The saved model must pass verifyModel; one with errors is refused and none of its instances changed.
- An instance on a step (waiting, or part-way) that the new model does not have would be stranded: it is
  left as it is and reported.
- Each instance changes under its instance lock and is checked again once the lock is held; one another
  call holds past the lock wait is reported as busy, to try again.

#### Parameters

| Name | Type | Default value | Description |
| :------ | :------ | :------ | :------ |
| `models` | `string`[] | `[]` | the models to upgrade; none: every model that has instances still running |
| `options` | `Object` | `{}` | dryRun: report what would change, change nothing Refused while the server stops (close, shutdown), as other new work is; a dry run still answers. |
| `options.dryRun?` | `boolean` | `undefined` | - |

#### Returns

`Promise`\<[`IUpgradeReport`](../interfaces/IUpgradeReport.md)[]\>

#### Implementation of

[IEngine](../interfaces/IEngine.md).[upgradeRunning](../interfaces/IEngine.md#upgraderunning)

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:999](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L999)

___

### findOneItem

▸ **findOneItem**(`itemQuery`): `Promise`\<`any`\>

The one item `itemQuery` names; none, or more than one, is an error.

#### Parameters

| Name | Type |
| :------ | :------ |
| `itemQuery` | `any` |

#### Returns

`Promise`\<`any`\>

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:1083](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L1083)

___

### assertOpen

▸ **assertOpen**(): `void`

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:1091](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L1091)

___

### handOff

▸ **handOff**(`execution`, `run`): `void`

Keeps a handed-off execution's worker until it settles (then its lock is released); its rejection stays on `execution.worker`, for whoever awaits it, and is reported.

#### Parameters

| Name | Type |
| :------ | :------ |
| `execution` | [`Execution`](Execution.md) |
| `run` | `Promise`\<`unknown`\> |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:1095](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L1095)

___

### report

▸ **report**(`error`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `error` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:1101](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L1101)

___

### exception

▸ **exception**(`exc`, `execution`): `Promise`\<`never`\>

A failed call: reported, the execution dropped from the cache (its state in memory may be
part-way; the next call restores it from the store), `process.exception` emitted, and the
error thrown to the caller as it is (the engine has always thrown here).

#### Parameters

| Name | Type |
| :------ | :------ |
| `exc` | `any` |
| `execution` | `any` |

#### Returns

`Promise`\<`never`\>

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:1110](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L1110)

___

### sanitizeData

▸ **sanitizeData**(`data`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `data` | `any` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/server/Engine.ts:1125](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/Engine.ts#L1125)

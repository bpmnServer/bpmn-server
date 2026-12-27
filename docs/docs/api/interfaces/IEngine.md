[bpmn-server](../readme.md) / IEngine

# Interface: IEngine

## Implemented by

- [`Engine`](../classes/Engine.md)

## Table of contents

### Methods

- [start](IEngine.md#start)
- [get](IEngine.md#get)
- [invoke](IEngine.md#invoke)
- [assign](IEngine.md#assign)
- [startRepeatTimerEvent](IEngine.md#startrepeattimerevent)
- [deleteInstances](IEngine.md#deleteinstances)
- [tagInstance](IEngine.md#taginstance)
- [appendDecisions](IEngine.md#appenddecisions)
- [appendOutbox](IEngine.md#appendoutbox)
- [startEvent](IEngine.md#startevent)
- [throwMessage](IEngine.md#throwmessage)
- [updateData](IEngine.md#updatedata)
- [evaluateConditions](IEngine.md#evaluateconditions)
- [throwSignal](IEngine.md#throwsignal)
- [raiseError](IEngine.md#raiseerror)
- [retry](IEngine.md#retry)
- [restart](IEngine.md#restart)
- [cancel](IEngine.md#cancel)
- [upgrade](IEngine.md#upgrade)
- [upgradeRunning](IEngine.md#upgraderunning)
- [stuckJoins](IEngine.md#stuckjoins)

## Methods

### start

▸ **start**(`name`, `data?`, `startNodeId?`, `userName?`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

loads a definitions  and start execution

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `name` | `any` | name of the process to start |
| `data?` | `any` | input data |
| `startNodeId?` | `string` | in process has multiple start node; you need to specify which one |
| `userName?` | `string` | - |
| `options?` | `any` | - |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:57](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L57)

___

### get

▸ **get**(`instanceQuery`): `Promise`\<[`IExecution`](IExecution.md)\>

restores an instance into memeory or provides you access to a running instance

this will also resume execution

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `instanceQuery` | `any` | criteria to fetch the instance query example: ```jsonl { id: instanceId} { data: {caseId: 1005}} { items.id : 'abcc111322'} { items.itemKey : 'businesskey here'} ``` |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:75](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L75)

___

### invoke

▸ **invoke**(`itemQuery`, `data`, `userName?`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

Continue an existing item that is in a wait state

-------------------------------------------------

scenario:

```
itemId 	{itemId: value }
itemKey 	{itemKey: value}
instance,task	{instanceId: instanceId, elementId: value }
```

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `itemQuery` | `any` | criteria to retrieve the item |
| `data` | `Object` |  |
| `userName?` | `string` | - |
| `options?` | `Object` | - |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:92](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L92)

___

### assign

▸ **assign**(`itemQuery`, `data`, `assignment`, `userName`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `itemQuery` | `any` |
| `data` | `Object` |
| `assignment` | `Object` |
| `userName` | `string` |
| `options?` | `Object` |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:94](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L94)

___

### startRepeatTimerEvent

▸ **startRepeatTimerEvent**(`instanceId`, `prevItem`, `data`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `any` |
| `prevItem` | [`IItem`](IItem.md) |
| `data` | `Object` |
| `options?` | `Object` |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:97](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L97)

___

### deleteInstances

▸ **deleteInstances**(`query`): `Promise`\<\{ `deletedCount`: `number`  }\>

Removes the instances a query matches, each under its lock and with its timers.

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |

#### Returns

`Promise`\<\{ `deletedCount`: `number`  }\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:100](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L100)

___

### tagInstance

▸ **tagInstance**(`instanceId`, `tag`): `Promise`\<`void`\>

Marks a saved instance with a tag of the caller's.

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `string` |
| `tag` | `any` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:102](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L102)

___

### appendDecisions

▸ **appendDecisions**(`instanceId`, `decisions`): `Promise`\<`boolean`\>

Adds decisions to a saved case's history (its log), when no run of it is going: a timer of an add-on fired, a request
denied. Each is written as a run writes one (Execution.decision): its step (seq, element), its action, why. Under the
case's lock; called from within a run of the same case it throws (that run's execution.decision is the way there).

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `string` |
| `decisions` | \{ `seq?`: `number` ; `element`: `string` ; `action`: `string` ; `why?`: (`string` \| `string`[])[]  }[] |

#### Returns

`Promise`\<`boolean`\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:108](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L108)

___

### appendOutbox

▸ **appendOutbox**(`instanceId`, `entries`): `Promise`\<`boolean`\>

Adds to a saved instance's outbox outside a run of it (an add-on's timer), under its lock, then delivers them (engine/Outbox.ts).

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `string` |
| `entries` | \{ `kind`: `string` ; `data`: `any` ; `key?`: `string` ; `itemId?`: `string`  }[] |

#### Returns

`Promise`\<`boolean`\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:110](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L110)

___

### startEvent

▸ **startEvent**(`instanceId`, `elementId`, `data?`, `userName?`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

Invoking an event (usually start event of a secondary process) against an existing instance
or
Invoking a start event (of a secondary process) against an existing instance
----------------------------------------------------------------------------
	 instance,task
```
	{instanceId: instanceId, elementId: value }
```

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceId` | `any` |
| `elementId` | `any` |
| `data?` | `Object` |
| `userName?` | `string` |
| `options?` | `Object` |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:128](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L128)

___

### throwMessage

▸ **throwMessage**(`messageId`, `data`, `matchingQuery`, `from?`): `Promise`\<[`IExecution`](IExecution.md)\>

`from`: the item throwing it, in an instance; the Rationale says whom it reached, and each receiver from whom.

#### Parameters

| Name | Type |
| :------ | :------ |
| `messageId` | `any` |
| `data` | `Object` |
| `matchingQuery` | `Object` |
| `from?` | [`IItem`](IItem.md) |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:143](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L143)

___

### updateData

▸ **updateData**(`instanceQuery`, `data?`, `userName?`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

A data-only change to a running case: its conditional events are checked.

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceQuery` | `any` |
| `data?` | `Object` |
| `userName?` | `string` |
| `options?` | `any` |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:145](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L145)

___

### evaluateConditions

▸ **evaluateConditions**(`data?`, `options?`, `userName?`): `Promise`\<[`IExecution`](IExecution.md)[]\>

Starts each model whose own conditional start event holds for the data given.

#### Parameters

| Name | Type |
| :------ | :------ |
| `data?` | `Object` |
| `options?` | `Object` |
| `options.models?` | `string`[] |
| `userName?` | `string` |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)[]\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:147](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L147)

___

### throwSignal

▸ **throwSignal**(`signalId`, `data`, `matchingQuery`, `from?`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `signalId` | `any` |
| `data` | `Object` |
| `matchingQuery` | `Object` |
| `from?` | [`IItem`](IItem.md) |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:148](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L148)

___

### raiseError

▸ **raiseError**(`itemQuery`, `errorCode`, `userName?`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

A BPMN error raised at a waiting item: its error event takes it, else the case ends (a called case's uncaught error, passed up).

#### Parameters

| Name | Type |
| :------ | :------ |
| `itemQuery` | `any` |
| `errorCode` | `string` |
| `userName?` | `string` |
| `options?` | `Object` |
| `options.calledCaseEnded?` | `boolean` |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:151](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L151)

___

### retry

▸ **retry**(`itemQuery`, `userName?`): `Promise`\<[`IExecution`](IExecution.md)\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `itemQuery` | `any` |
| `userName?` | `string` |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:152](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L152)

___

### restart

▸ **restart**(`itemQuery`, `data`, `userName`, `options`): `Promise`\<[`IExecution`](IExecution.md)\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `itemQuery` | `any` |
| `data` | `any` |
| `userName` | `any` |
| `options` | `any` |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:153](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L153)

___

### cancel

▸ **cancel**(`instanceQuery`, `userName?`, `options?`): `Promise`\<[`IExecution`](IExecution.md)\>

Cancels a running instance: terminated and saved, never deleted.

#### Parameters

| Name | Type |
| :------ | :------ |
| `instanceQuery` | `any` |
| `userName?` | `string` |
| `options?` | `Object` |

#### Returns

`Promise`\<[`IExecution`](IExecution.md)\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:155](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L155)

___

### upgrade

▸ **upgrade**(`model`, `afterNodeIds`): `Promise`\<`string`[] \| \{ `errors`: `any`  }\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `model` | `string` |
| `afterNodeIds` | `string`[] |

#### Returns

`Promise`\<`string`[] \| \{ `errors`: `any`  }\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:157](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L157)

___

### upgradeRunning

▸ **upgradeRunning**(`models?`, `options?`): `Promise`\<[`IUpgradeReport`](IUpgradeReport.md)[]\>

Moves the instances that have not ended onto their model's current saved source (see Engine.upgradeRunning).

#### Parameters

| Name | Type |
| :------ | :------ |
| `models?` | `string`[] |
| `options?` | `Object` |
| `options.dryRun?` | `boolean` |

#### Returns

`Promise`\<[`IUpgradeReport`](IUpgradeReport.md)[]\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:159](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L159)

___

### stuckJoins

▸ **stuckJoins**(`query?`): `Promise`\<[`IStuckJoin`](IStuckJoin.md)[]\>

The running instances held at a join that can never go on: nothing else in them is open (see Engine.stuckJoins).

#### Parameters

| Name | Type |
| :------ | :------ |
| `query?` | `any` |

#### Returns

`Promise`\<[`IStuckJoin`](IStuckJoin.md)[]\>

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:161](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L161)

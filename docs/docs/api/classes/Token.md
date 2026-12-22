[bpmn-server](../readme.md) / Token

# Class: Token

## Implements

- [`IToken`](../interfaces/IToken.md)

## Table of contents

### Constructors

- [constructor](Token.md#constructor)

### Properties

- [id](Token.md#id)
- [type](Token.md#type)
- [execution](Token.md#execution)
- [dataPath](Token.md#datapath)
- [startNodeId](Token.md#startnodeid)
- [parentToken](Token.md#parenttoken)
- [originItem](Token.md#originitem)
- [path](Token.md#path)
- [loop](Token.md#loop)
- [\_currentNode](Token.md#_currentnode)
- [processId](Token.md#processid)
- [status](Token.md#status)
- [input](Token.md#input)
- [output](Token.md#output)
- [messageMatchingKey](Token.md#messagematchingkey)
- [itemsKey](Token.md#itemskey)
- [via](Token.md#via)

### Accessors

- [currentNode](Token.md#currentnode)
- [data](Token.md#data)
- [currentItem](Token.md#currentitem)
- [firstItem](Token.md#firstitem)
- [lastItem](Token.md#lastitem)
- [childrenTokens](Token.md#childrentokens)
- [ownPathDone](Token.md#ownpathdone)

### Methods

- [hasNode](Token.md#hasnode)
- [getFullPath](Token.md#getfullpath)
- [startNewToken](Token.md#startnewtoken)
- [save](Token.md#save)
- [load](Token.md#load)
- [stop](Token.md#stop)
- [resume](Token.md#resume)
- [restored](Token.md#restored)
- [getSubProcessToken](Token.md#getsubprocesstoken)
- [openWork](Token.md#openwork)
- [getChildrenTokens](Token.md#getchildrentokens)
- [preExecute](Token.md#preexecute)
- [preNext](Token.md#prenext)
- [execute](Token.md#execute)
- [retry](Token.md#retry)
- [addItemToPath](Token.md#additemtopath)
- [processError](Token.md#processerror)
- [getScopeCatchEvent](Token.md#getscopecatchevent)
- [checkTokensForError](Token.md#checktokensforerror)
- [processCancel](Token.md#processcancel)
- [processEscalation](Token.md#processescalation)
- [appendData](Token.md#appenddata)
- [terminate](Token.md#terminate)
- [continue](Token.md#continue)
- [signal](Token.md#signal)
- [signal2](Token.md#signal2)
- [end](Token.md#end)
- [setCurrentNode](Token.md#setcurrentnode)
- [goNext](Token.md#gonext)
- [log](Token.md#log)
- [logS](Token.md#logs)
- [logE](Token.md#loge)
- [info](Token.md#info)
- [decision](Token.md#decision)
- [error](Token.md#error)

## Constructors

### constructor

• **new Token**(`type`, `execution`, `startNode`, `dataPath?`, `parentToken?`, `originItem?`): [`Token`](Token.md)

#### Parameters

| Name | Type |
| :------ | :------ |
| `type` | [`TOKEN_TYPE`](../enums/TOKEN_TYPE.md) |
| `execution` | [`Execution`](Execution.md) |
| `startNode` | [`Node`](Node.md) |
| `dataPath?` | `any` |
| `parentToken?` | [`Token`](Token.md) |
| `originItem?` | [`Item`](Item.md) |

#### Returns

[`Token`](Token.md)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:127](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L127)

## Properties

### id

• **id**: `any`

#### Implementation of

[IToken](../interfaces/IToken.md).[id](../interfaces/IToken.md#id)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:60](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L60)

___

### type

• **type**: [`TOKEN_TYPE`](../enums/TOKEN_TYPE.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[type](../interfaces/IToken.md#type)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:61](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L61)

___

### execution

• **execution**: [`IExecution`](../interfaces/IExecution.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[execution](../interfaces/IToken.md#execution)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:62](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L62)

___

### dataPath

• **dataPath**: `string`

#### Implementation of

[IToken](../interfaces/IToken.md).[dataPath](../interfaces/IToken.md#datapath)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:63](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L63)

___

### startNodeId

• **startNodeId**: `any`

#### Implementation of

[IToken](../interfaces/IToken.md).[startNodeId](../interfaces/IToken.md#startnodeid)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:64](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L64)

___

### parentToken

• `Optional` **parentToken**: [`Token`](Token.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[parentToken](../interfaces/IToken.md#parenttoken)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:65](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L65)

___

### originItem

• **originItem**: [`Item`](Item.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[originItem](../interfaces/IToken.md#originitem)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:68](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L68)

___

### path

• **path**: [`Item`](Item.md)[]

#### Implementation of

[IToken](../interfaces/IToken.md).[path](../interfaces/IToken.md#path)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:69](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L69)

___

### loop

• **loop**: [`Loop`](Loop.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[loop](../interfaces/IToken.md#loop)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:70](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L70)

___

### \_currentNode

• **\_currentNode**: [`Node`](Node.md)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:71](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L71)

___

### processId

• **processId**: `any`

#### Implementation of

[IToken](../interfaces/IToken.md).[processId](../interfaces/IToken.md#processid)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:73](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L73)

___

### status

• **status**: [`TOKEN_STATUS`](../enums/TOKEN_STATUS.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[status](../interfaces/IToken.md#status)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:74](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L74)

___

### input

• **input**: `Object`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:75](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L75)

___

### output

• **output**: `Object`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:76](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L76)

___

### messageMatchingKey

• **messageMatchingKey**: `Object`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:77](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L77)

___

### itemsKey

• **itemsKey**: `any` = `null`

#### Implementation of

[IToken](../interfaces/IToken.md).[itemsKey](../interfaces/IToken.md#itemskey)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:78](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L78)

___

### via

• **via**: `string` = `null`

The sequence flow the token took to its current node (its id), or null: it started there (a start event, a
boundary event, a round of a loop) or was moved there without a flow. A converging gateway reads it to know which
of its incoming flows have a token (BPMN 13.3); it is saved with the token, so a join read back by another server
still knows. Saved before 3.8, a token has none: the gateway works it out from the token's path (Gateway.arrivedBy).

#### Implementation of

[IToken](../interfaces/IToken.md).[via](../interfaces/IToken.md#via)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:85](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L85)

## Accessors

### currentNode

• `get` **currentNode**(): [`Node`](Node.md)

#### Returns

[`Node`](Node.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[currentNode](../interfaces/IToken.md#currentnode)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:72](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L72)

___

### data

• `get` **data**(): `any`

#### Returns

`any`

#### Implementation of

[IToken](../interfaces/IToken.md).[data](../interfaces/IToken.md#data)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:87](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L87)

___

### currentItem

• `get` **currentItem**(): [`Item`](Item.md)

#### Returns

[`Item`](Item.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[currentItem](../interfaces/IToken.md#currentitem)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:90](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L90)

___

### firstItem

• `get` **firstItem**(): [`Item`](Item.md)

#### Returns

[`Item`](Item.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[firstItem](../interfaces/IToken.md#firstitem)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:93](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L93)

___

### lastItem

• `get` **lastItem**(): [`Item`](Item.md)

#### Returns

[`Item`](Item.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[lastItem](../interfaces/IToken.md#lastitem)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:105](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L105)

___

### childrenTokens

• `get` **childrenTokens**(): [`Token`](Token.md)[]

#### Returns

[`Token`](Token.md)[]

#### Implementation of

[IToken](../interfaces/IToken.md).[childrenTokens](../interfaces/IToken.md#childrentokens)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:115](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L115)

___

### ownPathDone

• `get` **ownPathDone**(): `boolean`

A sub-process's own token with nothing of its own to do: its path ended, diverged, or was interrupted.

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:263](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L263)

## Methods

### hasNode

▸ **hasNode**(`nodeId`): `Boolean`

#### Parameters

| Name | Type |
| :------ | :------ |
| `nodeId` | `any` |

#### Returns

`Boolean`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:97](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L97)

___

### getFullPath

▸ **getFullPath**(`path?`): [`Item`](Item.md)[]

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `path` | `any`[] | `[]` |

#### Returns

[`Item`](Item.md)[]

#### Implementation of

[IToken](../interfaces/IToken.md).[getFullPath](../interfaces/IToken.md#getfullpath)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:121](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L121)

___

### startNewToken

▸ **startNewToken**(`type`, `execution`, `startNode`, `dataPath`, `parentToken`, `originItem`, `loop`, `data?`, `noExecute?`, `itemsKey?`, `via?`): `Promise`\<[`Token`](Token.md)\>

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `type` | [`TOKEN_TYPE`](../enums/TOKEN_TYPE.md) | `undefined` |
| `execution` | `any` | `undefined` |
| `startNode` | `any` | `undefined` |
| `dataPath` | `any` | `undefined` |
| `parentToken` | [`Token`](Token.md) | `undefined` |
| `originItem` | [`Item`](Item.md) | `undefined` |
| `loop` | [`Loop`](Loop.md) | `undefined` |
| `data` | `any` | `null` |
| `noExecute` | `boolean` | `false` |
| `itemsKey` | `any` | `null` |
| `via` | `string` | `null` |

#### Returns

`Promise`\<[`Token`](Token.md)\>

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:159](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L159)

___

### save

▸ **save**(): `Object`

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `id` | `any` |
| `type` | [`TOKEN_TYPE`](../enums/TOKEN_TYPE.md) |
| `status` | [`TOKEN_STATUS`](../enums/TOKEN_STATUS.md) |
| `dataPath` | `string` |
| `loopId` | `any` |
| `parentToken` | `any` |
| `originItem` | `any` |
| `startNodeId` | `any` |
| `currentNode` | `any` |
| `itemsKey` | `any` |
| `via` | `string` |

#### Implementation of

[IToken](../interfaces/IToken.md).[save](../interfaces/IToken.md#save)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:191](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L191)

___

### load

▸ **load**(`execution`, `da`): [`Token`](Token.md)

#### Parameters

| Name | Type |
| :------ | :------ |
| `execution` | [`Execution`](Execution.md) |
| `da` | `any` |

#### Returns

[`Token`](Token.md)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:206](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L206)

___

### stop

▸ **stop**(): `void`

#### Returns

`void`

#### Implementation of

[IToken](../interfaces/IToken.md).[stop](../interfaces/IToken.md#stop)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:221](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L221)

___

### resume

▸ **resume**(): `void`

#### Returns

`void`

#### Implementation of

[IToken](../interfaces/IToken.md).[resume](../interfaces/IToken.md#resume)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:230](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L230)

___

### restored

▸ **restored**(): `void`

#### Returns

`void`

#### Implementation of

[IToken](../interfaces/IToken.md).[restored](../interfaces/IToken.md#restored)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:234](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L234)

___

### getSubProcessToken

▸ **getSubProcessToken**(): [`Token`](Token.md)

#### Returns

[`Token`](Token.md)

#### Implementation of

[IToken](../interfaces/IToken.md).[getSubProcessToken](../interfaces/IToken.md#getsubprocesstoken)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:239](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L239)

___

### openWork

▸ **openWork**(`ending?`): [`Token`](Token.md)[]

Work still open inside this (sub-process) token's scope (spec sub-separate-ends): a branch still on its way, or an
event sub-process's handler running. Not: an event sub-process waiting at its start, a boundary event not yet fired
(its activity's branch is counted; once fired, its branch is open work), a token at an end event (it is ending now), a branch a join took.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `ending` | [`Token`](Token.md) | `null` |

#### Returns

[`Token`](Token.md)[]

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:253](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L253)

___

### getChildrenTokens

▸ **getChildrenTokens**(): `any`[]

#### Returns

`any`[]

#### Implementation of

[IToken](../interfaces/IToken.md).[getChildrenTokens](../interfaces/IToken.md#getchildrentokens)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:267](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L267)

___

### preExecute

▸ **preExecute**(): `Promise`\<`boolean`\>

#### Returns

`Promise`\<`boolean`\>

#### Implementation of

[IToken](../interfaces/IToken.md).[preExecute](../interfaces/IToken.md#preexecute)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:279](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L279)

___

### preNext

▸ **preNext**(): `Promise`\<`boolean`\>

#### Returns

`Promise`\<`boolean`\>

#### Implementation of

[IToken](../interfaces/IToken.md).[preNext](../interfaces/IToken.md#prenext)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:286](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L286)

___

### execute

▸ **execute**(`input`): `Promise`\<`void`\>

this is the primary exectuion method for a token, it executes from current node till:
     a node hits a wait

Pre-Conditions:
     currentNode is set 
     status!= end

#### Parameters

| Name | Type |
| :------ | :------ |
| `input` | `any` |

#### Returns

`Promise`\<`void`\>

#### Implementation of

[IToken](../interfaces/IToken.md).[execute](../interfaces/IToken.md#execute)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:299](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L299)

___

### retry

▸ **retry**(`item`): `Promise`\<`void`\>

A failed item's work again (its status `error`): then on, as execute goes on after its node.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:370](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L370)

___

### addItemToPath

▸ **addItemToPath**(`item`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:407](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L407)

___

### processError

▸ **processError**(`errorCode`, `callingEvent`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `errorCode` | `any` |
| `callingEvent` | `any` |

#### Returns

`Promise`\<`void`\>

#### Implementation of

[IToken](../interfaces/IToken.md).[processError](../interfaces/IToken.md#processerror)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:412](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L412)

___

### getScopeCatchEvent

▸ **getScopeCatchEvent**(`type`, `code`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `type` | ``"error"`` \| ``"escalation"`` \| ``"cancel"`` |
| `code` | `any` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:453](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L453)

___

### checkTokensForError

▸ **checkTokensForError**(`tokens`, `bhName`, `propertyName`, `errorCode`, `nodeSubType`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `tokens` | `any` |
| `bhName` | `any` |
| `propertyName` | `any` |
| `errorCode` | `any` |
| `nodeSubType` | `any` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:520](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L520)

___

### processCancel

▸ **processCancel**(`callingEvent`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `callingEvent` | `any` |

#### Returns

`Promise`\<`void`\>

#### Implementation of

[IToken](../interfaces/IToken.md).[processCancel](../interfaces/IToken.md#processcancel)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:550](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L550)

___

### processEscalation

▸ **processEscalation**(`escalationCode`, `callingEvent`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `escalationCode` | `any` |
| `callingEvent` | `any` |

#### Returns

`Promise`\<`void`\>

#### Implementation of

[IToken](../interfaces/IToken.md).[processEscalation](../interfaces/IToken.md#processescalation)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:558](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L558)

___

### appendData

▸ **appendData**(`inputData`, `item`): `void`

renamed from applyInput to appendData

#### Parameters

| Name | Type |
| :------ | :------ |
| `inputData` | `any` |
| `item` | `any` |

#### Returns

`void`

#### Implementation of

[IToken](../interfaces/IToken.md).[appendData](../interfaces/IToken.md#appenddata)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:593](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L593)

___

### terminate

▸ **terminate**(): `Promise`\<`void`\>

is called by Gateways to cancel current token

#### Returns

`Promise`\<`void`\>

#### Implementation of

[IToken](../interfaces/IToken.md).[terminate](../interfaces/IToken.md#terminate)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:600](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L600)

___

### continue

▸ **continue**(): `Promise`\<`void`\>

is called by events to cancel current token

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:625](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L625)

___

### signal

▸ **signal**(`data`, `options?`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `data` | `any` |
| `options` | `Object` |

#### Returns

`Promise`\<`void`\>

#### Implementation of

[IToken](../interfaces/IToken.md).[signal](../interfaces/IToken.md#signal)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:634](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L634)

___

### signal2

▸ **signal2**(): `Promise`\<[`Token`](Token.md)\>

#### Returns

`Promise`\<[`Token`](Token.md)\>

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:690](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L690)

___

### end

▸ **end**(`cancel?`, `ending?`): `Promise`\<`void`\>

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `cancel` | `Boolean` | `false` |
| `ending` | [`Token`](Token.md) | `null` |

#### Returns

`Promise`\<`void`\>

#### Implementation of

[IToken](../interfaces/IToken.md).[end](../interfaces/IToken.md#end)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:718](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L718)

___

### setCurrentNode

▸ **setCurrentNode**(`newCurrentNode`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `newCurrentNode` | [`Node`](Node.md) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:796](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L796)

___

### goNext

▸ **goNext**(): `Promise`\<`void`\>

#### Returns

`Promise`\<`void`\>

#### Implementation of

[IToken](../interfaces/IToken.md).[goNext](../interfaces/IToken.md#gonext)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:808](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L808)

___

### log

▸ **log**(`...msg`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `...msg` | `any`[] |

#### Returns

`void`

#### Implementation of

[IToken](../interfaces/IToken.md).[log](../interfaces/IToken.md#log)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:918](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L918)

___

### logS

▸ **logS**(`...msg`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `...msg` | `any`[] |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:921](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L921)

___

### logE

▸ **logE**(`...msg`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `...msg` | `any`[] |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:924](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L924)

___

### info

▸ **info**(`msg`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `msg` | `any` |

#### Returns

`void`

#### Implementation of

[IToken](../interfaces/IToken.md).[info](../interfaces/IToken.md#info)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:927](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L927)

___

### decision

▸ **decision**(`msg`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `msg` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:930](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L930)

___

### error

▸ **error**(`msg`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `msg` | `any` |

#### Returns

`void`

#### Implementation of

[IToken](../interfaces/IToken.md).[error](../interfaces/IToken.md#error)

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:933](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L933)

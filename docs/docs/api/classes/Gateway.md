[bpmn-server](../readme.md) / Gateway

# Class: Gateway

## Hierarchy

- [`Node`](Node.md)

  ↳ **`Gateway`**

  ↳↳ [`XORGateway`](XORGateway.md)

  ↳↳ [`ComplexGateway`](ComplexGateway.md)

  ↳↳ [`EventBasedGateway`](EventBasedGateway.md)

## Table of contents

### Constructors

- [constructor](Gateway.md#constructor)

### Properties

- [id](Gateway.md#id)
- [type](Gateway.md#type)
- [subType](Gateway.md#subtype)
- [behaviours](Gateway.md#behaviours)
- [isFlow](Gateway.md#isflow)
- [lane](Gateway.md#lane)
- [reachCache](Gateway.md#reachcache)
- [name](Gateway.md#name)
- [process](Gateway.md#process)
- [def](Gateway.md#def)
- [outbounds](Gateway.md#outbounds)
- [inbounds](Gateway.md#inbounds)
- [attachments](Gateway.md#attachments)
- [attachedTo](Gateway.md#attachedto)
- [messageId](Gateway.md#messageid)
- [signalId](Gateway.md#signalid)
- [initiator](Gateway.md#initiator)
- [assignee](Gateway.md#assignee)
- [candidateGroups](Gateway.md#candidategroups)
- [candidateUsers](Gateway.md#candidateusers)
- [scripts](Gateway.md#scripts)

### Accessors

- [joinFlows](Gateway.md#joinflows)
- [converges](Gateway.md#converges)
- [processId](Gateway.md#processid)
- [requiresWait](Gateway.md#requireswait)
- [canBeInvoked](Gateway.md#canbeinvoked)
- [loopDefinition](Gateway.md#loopdefinition)
- [isCatching](Gateway.md#iscatching)
- [dataObjectNames](Gateway.md#dataobjectnames)
- [exceptionsAsErrors](Gateway.md#exceptionsaserrors)

### Methods

- [restored](Gateway.md#restored)
- [hasBehaviour](Gateway.md#hasbehaviour)
- [getBehaviour](Gateway.md#getbehaviour)
- [addBehaviour](Gateway.md#addbehaviour)
- [getOutbounds](Gateway.md#getoutbounds)
- [choose](Gateway.md#choose)
- [explain](Gateway.md#explain)
- [flowsThatHold](Gateway.md#flowsthathold)
- [getPotentialPath](Gateway.md#getpotentialpath)
- [canReach](Gateway.md#canreach)
- [inboundsReachable](Gateway.md#inboundsreachable)
- [arrivedBy](Gateway.md#arrivedby)
- [getRelatedTokens](Gateway.md#getrelatedtokens)
- [analyzeConvergingTokens](Gateway.md#analyzeconvergingtokens)
- [readyToJoin](Gateway.md#readytojoin)
- [start](Gateway.md#start)
- [takeAsOne](Gateway.md#takeasone)
- [goOn](Gateway.md#goon)
- [validate](Gateway.md#validate)
- [doEvent](Gateway.md#doevent)
- [setInput](Gateway.md#setinput)
- [getInput](Gateway.md#getinput)
- [getOutput](Gateway.md#getoutput)
- [enter](Gateway.md#enter)
- [loadDataObjects](Gateway.md#loaddataobjects)
- [execute](Gateway.md#execute)
- [perform](Gateway.md#perform)
- [failed](Gateway.md#failed)
- [continue](Gateway.md#continue)
- [run](Gateway.md#run)
- [interrupted](Gateway.md#interrupted)
- [cancelEBG](Gateway.md#cancelebg)
- [cancelBoundaryEvents](Gateway.md#cancelboundaryevents)
- [getBoundaryEventItems](Gateway.md#getboundaryeventitems)
- [end](Gateway.md#end)
- [resume](Gateway.md#resume)
- [init](Gateway.md#init)
- [startBoundaryEvents](Gateway.md#startboundaryevents)
- [describe](Gateway.md#describe)

## Constructors

### constructor

• **new Gateway**(`id`, `process`, `type`, `def`): [`Gateway`](Gateway.md)

#### Parameters

| Name | Type |
| :------ | :------ |
| `id` | `any` |
| `process` | `any` |
| `type` | `any` |
| `def` | `any` |

#### Returns

[`Gateway`](Gateway.md)

#### Inherited from

[Node](Node.md).[constructor](Node.md#constructor)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:40](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L40)

## Properties

### id

• **id**: `any`

#### Inherited from

[Node](Node.md).[id](Node.md#id)

#### Defined in

[packages/bpmn-server/src/elements/Element.ts:13](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Element.ts#L13)

___

### type

• **type**: `any`

#### Inherited from

[Node](Node.md).[type](Node.md#type)

#### Defined in

[packages/bpmn-server/src/elements/Element.ts:14](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Element.ts#L14)

___

### subType

• **subType**: `any`

#### Inherited from

[Node](Node.md).[subType](Node.md#subtype)

#### Defined in

[packages/bpmn-server/src/elements/Element.ts:15](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Element.ts#L15)

___

### behaviours

• **behaviours**: `Map`\<`any`, `any`\>

#### Inherited from

[Node](Node.md).[behaviours](Node.md#behaviours)

#### Defined in

[packages/bpmn-server/src/elements/Element.ts:17](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Element.ts#L17)

___

### isFlow

• **isFlow**: `boolean` = `false`

#### Inherited from

[Node](Node.md).[isFlow](Node.md#isflow)

#### Defined in

[packages/bpmn-server/src/elements/Element.ts:18](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Element.ts#L18)

___

### lane

• **lane**: `any`

#### Inherited from

[Node](Node.md).[lane](Node.md#lane)

#### Defined in

[packages/bpmn-server/src/elements/Element.ts:19](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Element.ts#L19)

___

### reachCache

• `Private` **reachCache**: `Map`\<`string`, `Set`\<`string`\>\>

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:134](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L134)

___

### name

• **name**: `string` = `''`

#### Inherited from

[Node](Node.md).[name](Node.md#name)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:21](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L21)

___

### process

• **process**: `any`

#### Inherited from

[Node](Node.md).[process](Node.md#process)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:22](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L22)

___

### def

• **def**: `any`

#### Inherited from

[Node](Node.md).[def](Node.md#def)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:23](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L23)

___

### outbounds

• **outbounds**: [`Flow`](Flow.md)[]

#### Inherited from

[Node](Node.md).[outbounds](Node.md#outbounds)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:24](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L24)

___

### inbounds

• **inbounds**: [`Flow`](Flow.md)[]

#### Inherited from

[Node](Node.md).[inbounds](Node.md#inbounds)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:25](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L25)

___

### attachments

• **attachments**: [`Node`](Node.md)[]

#### Inherited from

[Node](Node.md).[attachments](Node.md#attachments)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:26](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L26)

___

### attachedTo

• **attachedTo**: [`Node`](Node.md)

#### Inherited from

[Node](Node.md).[attachedTo](Node.md#attachedto)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:27](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L27)

___

### messageId

• **messageId**: `any`

#### Inherited from

[Node](Node.md).[messageId](Node.md#messageid)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:28](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L28)

___

### signalId

• **signalId**: `any`

#### Inherited from

[Node](Node.md).[signalId](Node.md#signalid)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:29](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L29)

___

### initiator

• **initiator**: `any`

#### Inherited from

[Node](Node.md).[initiator](Node.md#initiator)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:30](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L30)

___

### assignee

• **assignee**: `any`

#### Inherited from

[Node](Node.md).[assignee](Node.md#assignee)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:31](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L31)

___

### candidateGroups

• **candidateGroups**: `any`

#### Inherited from

[Node](Node.md).[candidateGroups](Node.md#candidategroups)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:32](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L32)

___

### candidateUsers

• **candidateUsers**: `any`

#### Inherited from

[Node](Node.md).[candidateUsers](Node.md#candidateusers)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:33](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L33)

___

### scripts

• **scripts**: `Map`\<`any`, `any`\>

#### Inherited from

[Node](Node.md).[scripts](Node.md#scripts)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:34](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L34)

## Accessors

### joinFlows

• `get` **joinFlows**(): [`Flow`](Flow.md)[]

Its incoming sequence flows: the flows a join counts (a message flow brings a message, not a branch).

#### Returns

[`Flow`](Flow.md)[]

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:126](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L126)

___

### converges

• `get` **converges**(): `boolean`

Whether it joins or merges: more than one sequence flow in. An event-based gateway never does: its flows merge.

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:130](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L130)

___

### processId

• `get` **processId**(): `any`

#### Returns

`any`

#### Inherited from

Node.processId

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:35](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L35)

___

### requiresWait

• `get` **requiresWait**(): `boolean`

#### Returns

`boolean`

#### Inherited from

Node.requiresWait

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:164](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L164)

___

### canBeInvoked

• `get` **canBeInvoked**(): `boolean`

#### Returns

`boolean`

#### Inherited from

Node.canBeInvoked

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:169](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L169)

___

### loopDefinition

• `get` **loopDefinition**(): `any`

#### Returns

`any`

#### Inherited from

Node.loopDefinition

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:171](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L171)

___

### isCatching

• `get` **isCatching**(): `boolean`

#### Returns

`boolean`

#### Inherited from

Node.isCatching

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:175](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L175)

___

### dataObjectNames

• `get` **dataObjectNames**(): `string`[]

The data objects connected to this element by a data association, either way: their names, as the diagram
shows them (the reference's name, else the data object's or data store's, else its id).

#### Returns

`string`[]

#### Inherited from

Node.dataObjectNames

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:189](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L189)

___

### exceptionsAsErrors

• `get` **exceptionsAsErrors**(): `boolean`

`owf:exceptionsAsErrors="true"` (or the old `camunda:` name): an exception of the task's work is raised as a BPMN error.

#### Returns

`boolean`

#### Inherited from

Node.exceptionsAsErrors

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:358](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L358)

## Methods

### restored

▸ **restored**(`item`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`void`

#### Inherited from

[Node](Node.md).[restored](Node.md#restored)

#### Defined in

[packages/bpmn-server/src/elements/Element.ts:24](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Element.ts#L24)

___

### hasBehaviour

▸ **hasBehaviour**(`name`): `boolean`

respond by providing behaviour attributes beyond item and node information
 ex: timer due , input/outupt , fields

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | `any` |

#### Returns

`boolean`

#### Inherited from

[Node](Node.md).[hasBehaviour](Node.md#hasbehaviour)

#### Defined in

[packages/bpmn-server/src/elements/Element.ts:34](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Element.ts#L34)

___

### getBehaviour

▸ **getBehaviour**(`name`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | `any` |

#### Returns

`any`

#### Inherited from

[Node](Node.md).[getBehaviour](Node.md#getbehaviour)

#### Defined in

[packages/bpmn-server/src/elements/Element.ts:38](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Element.ts#L38)

___

### addBehaviour

▸ **addBehaviour**(`nane`, `behavriour`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `nane` | `any` |
| `behavriour` | `any` |

#### Returns

`void`

#### Inherited from

[Node](Node.md).[addBehaviour](Node.md#addbehaviour)

#### Defined in

[packages/bpmn-server/src/elements/Element.ts:41](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Element.ts#L41)

___

### getOutbounds

▸ **getOutbounds**(`item`): `Promise`\<[`Item`](Item.md)[]\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<[`Item`](Item.md)[]\>

#### Overrides

[Node](Node.md).[getOutbounds](Node.md#getoutbounds)

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:36](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L36)

___

### choose

▸ **choose**(`held`, `item`): [`Item`](Item.md)[]

Which of its flows the gateway takes, of those that hold (an exclusive gateway: one).

#### Parameters

| Name | Type |
| :------ | :------ |
| `held` | [`Item`](Item.md)[] |
| `item` | [`Item`](Item.md) |

#### Returns

[`Item`](Item.md)[]

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:44](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L44)

___

### explain

▸ **explain**(`item`, `held`, `chosen`): `void`

The decision in words, for the instance's log: the flows taken and why, for a gateway that chooses.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |
| `held` | [`Item`](Item.md)[] |
| `chosen` | [`Item`](Item.md)[] |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:49](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L49)

___

### flowsThatHold

▸ **flowsThatHold**(`item`): `Promise`\<[`Item`](Item.md)[]\>

The outgoing flows whose conditions hold; the default flow when none does.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<[`Item`](Item.md)[]\>

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:71](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L71)

___

### getPotentialPath

▸ **getPotentialPath**(`node`, `path?`): `any`

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `node` | `any` | `undefined` |
| `path` | `any` | `null` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:101](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L101)

___

### canReach

▸ **canReach**(`node`, `target`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `node` | `any` |
| `target` | `any` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:115](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L115)

___

### inboundsReachable

▸ **inboundsReachable**(`node`): `Set`\<`string`\>

The incoming flows of this gateway that a node can reach without passing through it (BPMN 13.3: a path that does
not visit the gateway). The walk follows sequence flows, and from an activity the flows of its boundary events
too, since a boundary event's flow is a sequence-flow path. The graph does not change once loaded, so each node's
answer is kept.

#### Parameters

| Name | Type |
| :------ | :------ |
| `node` | `any` |

#### Returns

`Set`\<`string`\>

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:141](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L141)

___

### arrivedBy

▸ **arrivedBy**(`t`): `string`

The incoming flow a token arrived at this gateway by (its id), or null. Recorded on the token as it moves
(Token.via) and saved with it. A token saved before 3.8 has none: it is worked out from the token's path, the
last flow into this gateway, or the flow from the node it split from.

#### Parameters

| Name | Type |
| :------ | :------ |
| `t` | [`Token`](Token.md) |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:169](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L169)

___

### getRelatedTokens

▸ **getRelatedTokens**(`item`): `any`[]

The other live tokens that bear on this join: those waiting at it, and those on their way that can still reach
one of its incoming flows (inboundsReachable). Tokens of the same loop pass only, when in a loop (#233).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`any`[]

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:187](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L187)

___

### analyzeConvergingTokens

▸ **analyzeConvergingTokens**(`item`): `Object`

Where a join stands as `item`'s token arrives at it, or is looked at again (Execution.checkJoins), by BPMN's rules:
- which incoming flows have a token (`occupied`: the arriving token's, and those of the tokens waiting here);
- parallel (BPMN 13.3.2): it fires once every incoming flow has a token;
- inclusive (BPMN 13.3, table 13.3): it waits for a branch (`pendingTokens`) only while that branch can reach an
  incoming flow with no token yet and none that has one; a branch that can only come back round a loop onto a
  flow that already has a token is not waited for;
- firing, it takes one token from each flow that has one (`consumed`, besides the arriving token); a second token
  on the same flow stays, and fires the join again (Execution.checkJoins).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `pendingTokens` | [`Token`](Token.md)[] |
| `waitingTokens` | [`Token`](Token.md)[] |
| `occupied` | `Map`\<`string`, [`Token`](Token.md)[]\> |
| `empty` | `any`[] |
| `ready` | `boolean` |
| `consumed` | [`Token`](Token.md)[] |

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:247](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L247)

___

### readyToJoin

▸ **readyToJoin**(`item`): `Promise`\<`boolean`\>

Whether a join waiting at this gateway can go on now (Execution.checkJoins).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<`boolean`\>

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:287](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L287)

___

### start

▸ **start**(`item`): `Promise`\<[`NODE_ACTION`](../enums/NODE_ACTION.md)\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<[`NODE_ACTION`](../enums/NODE_ACTION.md)\>

#### Overrides

[Node](Node.md).[start](Node.md#start)

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:291](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L291)

___

### takeAsOne

▸ **takeAsOne**(`item`, `consumed`): `Promise`\<`void`\>

A firing of the join is one item, whichever way it goes on (the arriving token, or the branches' parent): the
tokens it takes (`consumed`) end, and the items they waited here with are dropped from their paths, so the
instance's items, its log and the Rationale show the join once per firing. The item that goes on (the arriving
token's) takes the first arrival's seq and start; its log line reads as that arrival.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |
| `consumed` | [`Token`](Token.md)[] |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:341](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L341)

___

### goOn

▸ **goOn**(`item`, `consumed`, `why?`): `Promise`\<[`NODE_ACTION`](../enums/NODE_ACTION.md)\>

Goes on from a converging gateway, after ending the tokens it took from its flows (`consumed`). When the arriving
token is a branch of a split and no other branch of that split is still live (the join its last branch reaches),
the branches' parent token goes on from here, as one item. While another branch is still live (it may reach
another join, or this one on a later pass), the arriving token goes on by itself, and the parent waits for the
join that the last of them reaches.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `item` | [`Item`](Item.md) | `undefined` |
| `consumed` | [`Token`](Token.md)[] | `undefined` |
| `why` | `string`[] | `null` |

#### Returns

`Promise`\<[`NODE_ACTION`](../enums/NODE_ACTION.md)\>

#### Defined in

[packages/bpmn-server/src/elements/Gateway.ts:371](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Gateway.ts#L371)

___

### validate

▸ **validate**(`item`, `form?`): `Promise`\<`void`\>

The validate event's scripts; and, when a task is completed (`form`: the data sent, and the case's before it), its
form's rules (elements/FormRules.ts). On completion, a rule broken or a script's `{ error }` refuses it:
FormInvalidError (FORM_INVALID), before anything is saved. Otherwise (an assignment) a script's error is an
execution error, as it always was.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |
| `form?` | `Object` |
| `form.sent` | `Record`\<`string`, `any`\> |
| `form.current` | `Record`\<`string`, `any`\> |

#### Returns

`Promise`\<`void`\>

#### Inherited from

[Node](Node.md).[validate](Node.md#validate)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:60](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L60)

___

### doEvent

▸ **doEvent**(`item`, `event`, `newStatus?`, `eventDetails?`, `runScripts?`): `Promise`\<`any`[]\>

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `item` | [`Item`](Item.md) | `undefined` |
| `event` | [`EXECUTION_EVENT`](../enums/EXECUTION_EVENT.md) | `undefined` |
| `newStatus` | [`ITEM_STATUS`](../enums/ITEM_STATUS.md) | `null` |
| `eventDetails` | `Object` | `{}` |
| `runScripts` | `boolean` | `true` |

#### Returns

`Promise`\<`any`[]\>

#### Inherited from

[Node](Node.md).[doEvent](Node.md#doevent)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:89](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L89)

___

### setInput

▸ **setInput**(`item`, `input`): `Promise`\<`void`\>

is Called after execution 
transform data using input rules
todo

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |
| `input` | `any` |

#### Returns

`Promise`\<`void`\>

#### Inherited from

[Node](Node.md).[setInput](Node.md#setinput)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:127](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L127)

___

### getInput

▸ **getInput**(`item`, `input`): `Promise`\<{}\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |
| `input` | `any` |

#### Returns

`Promise`\<{}\>

#### Inherited from

[Node](Node.md).[getInput](Node.md#getinput)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:137](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L137)

___

### getOutput

▸ **getOutput**(`item`): `Promise`\<{}\>

transform data using output rules
todo

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<{}\>

#### Inherited from

[Node](Node.md).[getOutput](Node.md#getoutput)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:151](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L151)

___

### enter

▸ **enter**(`item`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`void`

#### Inherited from

[Node](Node.md).[enter](Node.md#enter)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:155](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L155)

___

### loadDataObjects

▸ **loadDataObjects**(`item`): `Promise`\<`void`\>

Load the element's data objects into the instance data (appDelegate.loadDataObject), where they are saved
with the instance: `data.client` for a data object 'client'. They load each time the element runs.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<`void`\>

#### Inherited from

[Node](Node.md).[loadDataObjects](Node.md#loaddataobjects)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:206](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L206)

___

### execute

▸ **execute**(`item`): `Promise`\<`any`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<`any`\>

#### Inherited from

[Node](Node.md).[execute](Node.md#execute)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:222](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L222)

___

### perform

▸ **perform**(`item`): `Promise`\<`any`\>

Steps 4 and 5 of execute: the work (run), then on. Also a failed item's retry (Token.retry): the work again.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<`any`\>

#### Inherited from

[Node](Node.md).[perform](Node.md#perform)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:311](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L311)

___

### failed

▸ **failed**(`item`, `error`, `phase?`): `Promise`\<[`NODE_ACTION`](../enums/NODE_ACTION.md)\>

The task's work threw. With exceptionsAsErrors and an error event that catches it (by the exception's code,
else its name; an error event with no code catches any), it is raised there as a BPMN error and the task
ends. Otherwise the item's status is `error`, with the message, saved so the instance shows it and the item
can be retried (engine.retry), and the exception is thrown to the caller as before.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |
| `error` | `any` |
| `phase?` | ``"start"`` |

#### Returns

`Promise`\<[`NODE_ACTION`](../enums/NODE_ACTION.md)\>

#### Inherited from

[Node](Node.md).[failed](Node.md#failed)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:367](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L367)

___

### continue

▸ **continue**(`item`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<`void`\>

#### Inherited from

[Node](Node.md).[continue](Node.md#continue)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:409](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L409)

___

### run

▸ **run**(`item`): `Promise`\<[`NODE_ACTION`](../enums/NODE_ACTION.md)\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<[`NODE_ACTION`](../enums/NODE_ACTION.md)\>

#### Inherited from

[Node](Node.md).[run](Node.md#run)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:424](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L424)

___

### interrupted

▸ **interrupted**(`item`): `Promise`\<`void`\>

Cut short by an interrupting boundary event (Event.terminate): what it started elsewhere is stopped (a call activity's case).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<`void`\>

#### Inherited from

[Node](Node.md).[interrupted](Node.md#interrupted)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:429](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L429)

___

### cancelEBG

▸ **cancelEBG**(`item`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |

#### Returns

`Promise`\<`void`\>

#### Inherited from

[Node](Node.md).[cancelEBG](Node.md#cancelebg)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:430](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L430)

___

### cancelBoundaryEvents

▸ **cancelBoundaryEvents**(`item`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |

#### Returns

`Promise`\<`void`\>

#### Inherited from

[Node](Node.md).[cancelBoundaryEvents](Node.md#cancelboundaryevents)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:438](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L438)

___

### getBoundaryEventItems

▸ **getBoundaryEventItems**(`item`): `any`[]

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |

#### Returns

`any`[]

#### Inherited from

[Node](Node.md).[getBoundaryEventItems](Node.md#getboundaryeventitems)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:477](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L477)

___

### end

▸ **end**(`item`, `cancel?`): `Promise`\<`void`\>

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `item` | [`Item`](Item.md) | `undefined` |
| `cancel` | `Boolean` | `false` |

#### Returns

`Promise`\<`void`\>

#### Inherited from

[Node](Node.md).[end](Node.md#end)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:515](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L515)

___

### resume

▸ **resume**(`item`): `void`

is called by the token after an execution resume for every active (in wait) item
different than init, which is called for all items

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`void`

#### Inherited from

[Node](Node.md).[resume](Node.md#resume)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:580](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L580)

___

### init

▸ **init**(`item`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`void`

#### Inherited from

[Node](Node.md).[init](Node.md#init)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:583](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L583)

___

### startBoundaryEvents

▸ **startBoundaryEvents**(`item`, `token`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |
| `token` | `any` |

#### Returns

`Promise`\<`void`\>

#### Inherited from

[Node](Node.md).[startBoundaryEvents](Node.md#startboundaryevents)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:621](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L621)

___

### describe

▸ **describe**(): `any`[]

#### Returns

`any`[]

#### Inherited from

[Node](Node.md).[describe](Node.md#describe)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:640](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L640)

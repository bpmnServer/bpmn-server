[bpmn-server](../readme.md) / AdHocSubProcess

# Class: AdHocSubProcess

ad hoc behaviour:
 on `start of subprocess`:
     all nodes without in-flow will be started; user-tasks, timers, script/service tasks etc.
 on `end of subprocess`:
     all nodes that didn't finish, will be terminated
 To `end subprocess`:
 1.  any node can have flow to `end-event`
 2.  model can have an Exclusive-Gateway to terminate the subprocess at particular point
 3   a signal or message can be sent by a script

## Hierarchy

- [`Node`](Node.md)

  ↳ **`AdHocSubProcess`**

## Table of contents

### Constructors

- [constructor](AdHocSubProcess.md#constructor)

### Properties

- [id](AdHocSubProcess.md#id)
- [type](AdHocSubProcess.md#type)
- [subType](AdHocSubProcess.md#subtype)
- [behaviours](AdHocSubProcess.md#behaviours)
- [isFlow](AdHocSubProcess.md#isflow)
- [lane](AdHocSubProcess.md#lane)
- [name](AdHocSubProcess.md#name)
- [process](AdHocSubProcess.md#process)
- [def](AdHocSubProcess.md#def)
- [outbounds](AdHocSubProcess.md#outbounds)
- [inbounds](AdHocSubProcess.md#inbounds)
- [attachments](AdHocSubProcess.md#attachments)
- [attachedTo](AdHocSubProcess.md#attachedto)
- [messageId](AdHocSubProcess.md#messageid)
- [signalId](AdHocSubProcess.md#signalid)
- [initiator](AdHocSubProcess.md#initiator)
- [assignee](AdHocSubProcess.md#assignee)
- [candidateGroups](AdHocSubProcess.md#candidategroups)
- [candidateUsers](AdHocSubProcess.md#candidateusers)
- [scripts](AdHocSubProcess.md#scripts)
- [childProcess](AdHocSubProcess.md#childprocess)

### Accessors

- [processId](AdHocSubProcess.md#processid)
- [loopDefinition](AdHocSubProcess.md#loopdefinition)
- [isCatching](AdHocSubProcess.md#iscatching)
- [dataObjectNames](AdHocSubProcess.md#dataobjectnames)
- [exceptionsAsErrors](AdHocSubProcess.md#exceptionsaserrors)
- [requiresWait](AdHocSubProcess.md#requireswait)
- [canBeInvoked](AdHocSubProcess.md#canbeinvoked)
- [jobType](AdHocSubProcess.md#jobtype)
- [adHoc](AdHocSubProcess.md#adhoc)
- [sequential](AdHocSubProcess.md#sequential)

### Methods

- [restored](AdHocSubProcess.md#restored)
- [hasBehaviour](AdHocSubProcess.md#hasbehaviour)
- [getBehaviour](AdHocSubProcess.md#getbehaviour)
- [addBehaviour](AdHocSubProcess.md#addbehaviour)
- [validate](AdHocSubProcess.md#validate)
- [doEvent](AdHocSubProcess.md#doevent)
- [setInput](AdHocSubProcess.md#setinput)
- [getInput](AdHocSubProcess.md#getinput)
- [getOutput](AdHocSubProcess.md#getoutput)
- [enter](AdHocSubProcess.md#enter)
- [loadDataObjects](AdHocSubProcess.md#loaddataobjects)
- [execute](AdHocSubProcess.md#execute)
- [perform](AdHocSubProcess.md#perform)
- [failed](AdHocSubProcess.md#failed)
- [continue](AdHocSubProcess.md#continue)
- [interrupted](AdHocSubProcess.md#interrupted)
- [cancelEBG](AdHocSubProcess.md#cancelebg)
- [cancelBoundaryEvents](AdHocSubProcess.md#cancelboundaryevents)
- [getBoundaryEventItems](AdHocSubProcess.md#getboundaryeventitems)
- [resume](AdHocSubProcess.md#resume)
- [init](AdHocSubProcess.md#init)
- [getOutbounds](AdHocSubProcess.md#getoutbounds)
- [startBoundaryEvents](AdHocSubProcess.md#startboundaryevents)
- [describe](AdHocSubProcess.md#describe)
- [start](AdHocSubProcess.md#start)
- [candidates](AdHocSubProcess.md#candidates)
- [notStarted](AdHocSubProcess.md#notstarted)
- [activate](AdHocSubProcess.md#activate)
- [runJob](AdHocSubProcess.md#runjob)
- [collectOutput](AdHocSubProcess.md#collectoutput)
- [adHocTokenEnded](AdHocSubProcess.md#adhoctokenended)
- [startsNoMore](AdHocSubProcess.md#startsnomore)
- [completed](AdHocSubProcess.md#completed)
- [end](AdHocSubProcess.md#end)
- [getAdHocNodes](AdHocSubProcess.md#getadhocnodes)
- [run](AdHocSubProcess.md#run)

## Constructors

### constructor

• **new AdHocSubProcess**(`id`, `process`, `type`, `def`): [`AdHocSubProcess`](AdHocSubProcess.md)

#### Parameters

| Name | Type |
| :------ | :------ |
| `id` | `any` |
| `process` | `any` |
| `type` | `any` |
| `def` | `any` |

#### Returns

[`AdHocSubProcess`](AdHocSubProcess.md)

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

___

### childProcess

• **childProcess**: [`Process`](Process.md)

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:475](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L475)

## Accessors

### processId

• `get` **processId**(): `any`

#### Returns

`any`

#### Inherited from

Node.processId

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:35](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L35)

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

___

### requiresWait

• `get` **requiresWait**(): `boolean`

#### Returns

`boolean`

#### Overrides

Node.requiresWait

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:476](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L476)

___

### canBeInvoked

• `get` **canBeInvoked**(): `boolean`

#### Returns

`boolean`

#### Overrides

Node.canBeInvoked

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:477](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L477)

___

### jobType

• `get` **jobType**(): `string`

Camunda 8's job for the ad hoc sub-process itself (an AI agent): its zeebe:taskDefinition type, a service's name.

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:480](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L480)

___

### adHoc

• `get` **adHoc**(): `Object`

Camunda 8's zeebe:adHoc: activeElementsCollection, outputCollection, outputElement.

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `activeElementsCollection?` | `string` |
| `outputCollection?` | `string` |
| `outputElement?` | `string` |

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:486](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L486)

___

### sequential

• `get` **sequential**(): `boolean`

BPMN's ordering: Sequential runs one activity at a time; Parallel, the default, all at once.

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:541](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L541)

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

### getOutbounds

▸ **getOutbounds**(`item`): `Promise`\<[`Item`](Item.md)[]\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<[`Item`](Item.md)[]\>

#### Inherited from

[Node](Node.md).[getOutbounds](Node.md#getoutbounds)

#### Defined in

[packages/bpmn-server/src/elements/Node.ts:588](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Node.ts#L588)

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

___

### start

▸ **start**(`item`): `Promise`\<[`NODE_ACTION`](../enums/NODE_ACTION.md)\>

Offers every activity without an incoming flow at once, each on its own token. The ad hoc sub-process
completes when all of them are done, when one reaches an end event, or when its completionCondition holds
after one is done (adHocTokenEnded). As Camunda 8: with zeebe:adHoc activeElementsCollection, only the
elements it lists; with a job of its own (zeebe:taskDefinition: an AI agent), the job first, and the elements its
answer activates (runJob). With ordering="Sequential", one at a time: the first in the model's order, the next
when it is done (spec adhoc-sequential).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |

#### Returns

`Promise`\<[`NODE_ACTION`](../enums/NODE_ACTION.md)\>

#### Overrides

[Node](Node.md).[start](Node.md#start)

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:500](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L500)

___

### candidates

▸ **candidates**(`item`, `tell?`): `Promise`\<[`Node`](Node.md)[]\>

The activities it starts without a flow: those with no incoming flow, in the model's order, or, with zeebe:adHoc
activeElementsCollection, those it lists (said in the trace when told).

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `item` | [`Item`](Item.md) | `undefined` |
| `tell` | `boolean` | `false` |

#### Returns

`Promise`\<[`Node`](Node.md)[]\>

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:546](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L546)

___

### notStarted

▸ **notStarted**(`item`): `Promise`\<[`Node`](Node.md)[]\>

Sequential: the candidates not started yet in this run (its tokens keep where they started, also read back).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<[`Node`](Node.md)[]\>

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:559](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L559)

___

### activate

▸ **activate**(`item`, `which`): `Promise`\<`void`\>

Starts these activities, each on its own token, with its variables (Camunda's activateElements' variables).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |
| `which` | \{ `node`: [`Node`](Node.md) ; `variables?`: `any`  }[] |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:564](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L564)

___

### runJob

▸ **runJob**(`item`): `Promise`\<`boolean`\>

The ad hoc sub-process's own job (Camunda 8, an AI agent): the service its type names, called again each time
the elements it activated are done. Its answer is the item's output (its zeebe:output mapping reads it); a
Camunda job result's activateElements (each an elementId, or { elementId, variables }) are started; none, or
isCompletionConditionFulfilled, and it is done (true).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<`boolean`\>

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:579](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L579)

___

### collectOutput

▸ **collectOutput**(`item`, `ended`): `Promise`\<`void`\>

Camunda 8's outputElement of an activity done, added to the outputCollection (zeebe:adHoc).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |
| `ended` | [`Token`](Token.md) |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:603](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L603)

___

### adHocTokenEnded

▸ **adHocTokenEnded**(`item`, `ended`): `Promise`\<`void`\>

An activity's token ended (not cancelled): complete the ad hoc sub-process when it is done.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |
| `ended` | [`Token`](Token.md) |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:615](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L615)

___

### startsNoMore

▸ **startsNoMore**(`item`): `boolean`

Its completion condition held while activities were left to finish (cancelRemainingInstances false): no new
activity starts (BPMN 10.3.5). A token inside ends at the activity it finished instead of taking its next flow
(Token.goNext), and the ad hoc sub-process completes when the last of them is done (spec adhoc-none-after-condition).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:665](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L665)

___

### completed

▸ **completed**(`item`): `Promise`\<`void`\>

Done: it goes on, by its start when that is still running (start returns continue), else by a signal.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](Item.md) |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:669](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L669)

___

### end

▸ **end**(`item`, `cancel`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |
| `cancel` | `any` |

#### Returns

`Promise`\<`void`\>

#### Overrides

[Node](Node.md).[end](Node.md#end)

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:676](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L676)

___

### getAdHocNodes

▸ **getAdHocNodes**(): `any`[]

#### Returns

`any`[]

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:679](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L679)

___

### run

▸ **run**(`item`): `Promise`\<`any`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |

#### Returns

`Promise`\<`any`\>

#### Overrides

[Node](Node.md).[run](Node.md#run)

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:697](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L697)

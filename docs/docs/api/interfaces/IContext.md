[bpmn-server](../readme.md) / IContext

# Interface: IContext

## Indexable

▪ [more: `string`]: `any`

## Table of contents

### Properties

- [source](IContext.md#source)
- [user](IContext.md#user)
- [instance](IContext.md#instance)
- [element](IContext.md#element)
- [item](IContext.md#item)
- [data](IContext.md#data)
- [input](IContext.md#input)
- [event](IContext.md#event)
- [details](IContext.md#details)
- [decision](IContext.md#decision)
- [query](IContext.md#query)
- [field](IContext.md#field)
- [conditions](IContext.md#conditions)
- [replacesNarrowing](IContext.md#replacesnarrowing)
- [action](IContext.md#action)
- [appServices](IContext.md#appservices)
- [outbox](IContext.md#outbox)

## Properties

### source

• **source**: [`IContextSource`](IContextSource.md)

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:39](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L39)

___

### user

• `Optional` **user**: [`ISecureUser`](ISecureUser.md) \| \{ `userName`: `string` ; `userGroups?`: `string`[]  }

who acts: the user object (its userName, userGroups)

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:41](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L41)

___

### instance

• `Optional` **instance**: `any`

the case; its actors are instance.actors

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:43](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L43)

___

### element

• `Optional` **element**: `any`

the model's element

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:45](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L45)

___

### item

• `Optional` **item**: `any`

the item of this call: fixed for it

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:47](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L47)

___

### data

• `Optional` **data**: `any`

the item's data (its scope of the instance's), else the instance's

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:49](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L49)

___

### input

• `Optional` **input**: `any`

what is passed in: a service's input, a message's, a form's values

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:51](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L51)

___

### event

• `Optional` **event**: `string`

an event's name and details (a listener's context)

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:53](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L53)

___

### details

• `Optional` **details**: `any`

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:54](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L54)

___

### decision

• `Optional` **decision**: `string`

kind dmn: the decision; kind query: the query, which a listener narrows; kind form: the field

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:56](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L56)

___

### query

• `Optional` **query**: `Record`\<`string`, `any`\>

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:57](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L57)

___

### field

• `Optional` **field**: `string`

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:58](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L58)

___

### conditions

• `Optional` **conditions**: `Record`\<`string`, `any`\>[]

kind query, pre-action: the conditions listeners added (ANDed), the action

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:60](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L60)

___

### replacesNarrowing

• `Optional` **replacesNarrowing**: `boolean`

kind query: a listener that says who sees what in place of the built-in narrowing (the tasks offered to the user,
what they started) sets it, with its own condition (the Policies' assignment). Unset, the built-in narrowing holds
and the conditions narrow it further: a listener that only watches, or adds a condition, never widens a query.

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:66](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L66)

___

### action

• `Optional` **action**: `string`

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:67](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L67)

___

### appServices

• `Optional` **appServices**: `any`

the application's functions

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:69](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L69)

___

### outbox

• `Optional` **outbox**: `Object`

kind item (3.9): what this step sends, by the case's outbox: `outbox.add(kind, data, key?)` keeps it in the case, saved
with the step's state in the same write, and delivered after the save by the handler registered for its kind
(registrations.addOutboxHandler), at least once (its key is what a receiver deduplicates on; give your own to be
stable across retries). A step that fails sends nothing it added. Answers the entry.

#### Type declaration

| Name | Type |
| :------ | :------ |
| `add` | (`kind`: `string`, `data?`: `any`, `key?`: `string`) => \{ `key`: `string` ; `kind`: `string`  } |

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:76](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L76)

[bpmn-server](../readme.md) / Registrations

# Class: Registrations

## Table of contents

### Constructors

- [constructor](Registrations.md#constructor)

### Properties

- [startups](Registrations.md#startups)
- [shutdowns](Registrations.md#shutdowns)
- [saveTriggers](Registrations.md#savetriggers)
- [outgoing](Registrations.md#outgoing)
- [incoming](Registrations.md#incoming)
- [outboxHandlers](Registrations.md#outboxhandlers)
- [pendingPasses](Registrations.md#pendingpasses)
- [adapters](Registrations.md#adapters)
- [modelChecks](Registrations.md#modelchecks)
- [decisionLookups](Registrations.md#decisionlookups)
- [queryFilters](Registrations.md#queryfilters)
- [expressionNames](Registrations.md#expressionnames)
- [fieldRules](Registrations.md#fieldrules)
- [fieldChoices](Registrations.md#fieldchoices)
- [instanceReaders](Registrations.md#instancereaders)
- [apiListeners](Registrations.md#apilisteners)

### Methods

- [addStartup](Registrations.md#addstartup)
- [addShutdown](Registrations.md#addshutdown)
- [addSaveTrigger](Registrations.md#addsavetrigger)
- [setOutgoing](Registrations.md#setoutgoing)
- [setIncoming](Registrations.md#setincoming)
- [addOutboxHandler](Registrations.md#addoutboxhandler)
- [addPendingPass](Registrations.md#addpendingpass)
- [addAdapter](Registrations.md#addadapter)
- [addInstanceReader](Registrations.md#addinstancereader)
- [addFieldRule](Registrations.md#addfieldrule)
- [addFieldChoices](Registrations.md#addfieldchoices)
- [addExpressionName](Registrations.md#addexpressionname)
- [addModelCheck](Registrations.md#addmodelcheck)
- [addQueryFilter](Registrations.md#addqueryfilter)
- [addDecisionLookup](Registrations.md#adddecisionlookup)
- [addApiListener](Registrations.md#addapilistener)

## Constructors

### constructor

• **new Registrations**(): [`Registrations`](Registrations.md)

#### Returns

[`Registrations`](Registrations.md)

## Properties

### startups

• `Readonly` **startups**: (`server`: `any`, `options`: `Record`\<`string`, `any`\>) => `void` \| `Promise`\<`void`\>[] = `[]`

Work an add-on does as the server starts (after the delegate's start-up): it may refuse to start by throwing. `options.cron === false`: no background work.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:195](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L195)

___

### shutdowns

• `Readonly` **shutdowns**: (`server`: `any`) => `void` \| `Promise`\<`void`\>[] = `[]`

Work an add-on does as the server stops (its loops, its connections).

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:198](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L198)

___

### saveTriggers

• `Readonly` **saveTriggers**: [`SaveTrigger`](../readme.md#savetrigger)[] = `[]`

What runs inside an instance's save, in its transaction (see [SaveTrigger](../readme.md#savetrigger)).

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:201](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L201)

___

### outgoing

• **outgoing**: [`OutgoingHandler`](../readme.md#outgoinghandler) = `null`

Who handles a message nobody received (an outbox), at most one.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:204](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L204)

___

### incoming

• **incoming**: [`IncomingHandler`](../readme.md#incominghandler) = `null`

Who takes what comes in from outside, when something keeps it first (an inbox); with none, the sender calls the engine directly.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:207](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L207)

___

### outboxHandlers

• `Readonly` **outboxHandlers**: `Map`\<`string`, [`OutboxHandler`](../readme.md#outboxhandler)\>

Who delivers an outbox entry of each kind (engine/Outbox.ts): the engine's `message` and `signal` (to other instances),
and an add-on's (a notification, an item's snapshot). An entry of a kind nobody handles waits in its instance.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:213](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L213)

___

### pendingPasses

• `Readonly` **pendingPasses**: (`server`: `any`) => `void` \| `Promise`\<`void`\>[] = `[]`

What an add-on does in the outbox's pass, as often (an inbox's entries): one worker for all.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:216](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L216)

___

### adapters

• `Readonly` **adapters**: `Map`\<`string`, [`IDeliveryAdapter`](../interfaces/IDeliveryAdapter.md)\>

Delivery adapters by name, shared by whatever delivers: the outbox, item sync.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:219](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L219)

___

### modelChecks

• `Readonly` **modelChecks**: [`IModelCheck`](../interfaces/IModelCheck.md)[] = `[]`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:222](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L222)

___

### decisionLookups

• `Readonly` **decisionLookups**: [`DecisionLookup`](../readme.md#decisionlookup)[] = `[]`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:223](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L223)

___

### queryFilters

• `Readonly` **queryFilters**: [`IQueryFilter`](../interfaces/IQueryFilter.md)[] = `[]`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:224](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L224)

___

### expressionNames

• `Readonly` **expressionNames**: [`IExpressionName`](../interfaces/IExpressionName.md)[] = `[]`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:225](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L225)

___

### fieldRules

• `Readonly` **fieldRules**: [`IFieldRule`](../interfaces/IFieldRule.md)[] = `[]`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:226](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L226)

___

### fieldChoices

• `Readonly` **fieldChoices**: [`IFieldChoices`](../interfaces/IFieldChoices.md)[] = `[]`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:227](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L227)

___

### instanceReaders

• `Readonly` **instanceReaders**: (`instance`: `any`) => `void`[] = `[]`

What fills in an instance as it is read (the Policies add-on: `actors`, for a case saved before 3.7.5).

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:229](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L229)

___

### apiListeners

• `Readonly` **apiListeners**: `Map`\<`string`, (`context`: `any`) => `any`[]\>

The API's events' listeners of add-ons registered apart (a launched server): `pre-query`, `pre-action`.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:238](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L238)

## Methods

### addStartup

▸ **addStartup**(`fn`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `fn` | (`server`: `any`, `options`: `Record`\<`string`, `any`\>) => `void` \| `Promise`\<`void`\> |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:196](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L196)

___

### addShutdown

▸ **addShutdown**(`fn`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `fn` | (`server`: `any`) => `void` \| `Promise`\<`void`\> |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:199](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L199)

___

### addSaveTrigger

▸ **addSaveTrigger**(`trigger`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `trigger` | [`SaveTrigger`](../readme.md#savetrigger) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:202](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L202)

___

### setOutgoing

▸ **setOutgoing**(`handler`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `handler` | [`OutgoingHandler`](../readme.md#outgoinghandler) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:205](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L205)

___

### setIncoming

▸ **setIncoming**(`handler`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `handler` | [`IncomingHandler`](../readme.md#incominghandler) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:208](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L208)

___

### addOutboxHandler

▸ **addOutboxHandler**(`kind`, `handler`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `kind` | `string` |
| `handler` | [`OutboxHandler`](../readme.md#outboxhandler) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:214](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L214)

___

### addPendingPass

▸ **addPendingPass**(`fn`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `fn` | (`server`: `any`) => `void` \| `Promise`\<`void`\> |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:217](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L217)

___

### addAdapter

▸ **addAdapter**(`adapter`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `adapter` | [`IDeliveryAdapter`](../interfaces/IDeliveryAdapter.md) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:220](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L220)

___

### addInstanceReader

▸ **addInstanceReader**(`reader`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `reader` | (`instance`: `any`) => `void` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:230](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L230)

___

### addFieldRule

▸ **addFieldRule**(`rule`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `rule` | [`IFieldRule`](../interfaces/IFieldRule.md) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:231](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L231)

___

### addFieldChoices

▸ **addFieldChoices**(`choices`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `choices` | [`IFieldChoices`](../interfaces/IFieldChoices.md) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:232](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L232)

___

### addExpressionName

▸ **addExpressionName**(`name`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | [`IExpressionName`](../interfaces/IExpressionName.md) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:233](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L233)

___

### addModelCheck

▸ **addModelCheck**(`check`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `check` | [`IModelCheck`](../interfaces/IModelCheck.md) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:234](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L234)

___

### addQueryFilter

▸ **addQueryFilter**(`filter`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `filter` | [`IQueryFilter`](../interfaces/IQueryFilter.md) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:235](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L235)

___

### addDecisionLookup

▸ **addDecisionLookup**(`lookup`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `lookup` | [`DecisionLookup`](../readme.md#decisionlookup) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:236](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L236)

___

### addApiListener

▸ **addApiListener**(`event`, `listener`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `event` | `string` |
| `listener` | (`context`: `any`) => `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:239](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L239)

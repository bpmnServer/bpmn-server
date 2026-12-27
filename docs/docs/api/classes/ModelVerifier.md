[bpmn-server](../readme.md) / ModelVerifier

# Class: ModelVerifier

## Table of contents

### Constructors

- [constructor](ModelVerifier.md#constructor)

### Properties

- [issues](ModelVerifier.md#issues)
- [processId](ModelVerifier.md#processid)
- [services](ModelVerifier.md#services)
- [server](ModelVerifier.md#server)
- [options](ModelVerifier.md#options)
- [source](ModelVerifier.md#source)
- [#contract](ModelVerifier.md##contract)
- [#roles](ModelVerifier.md##roles)

### Accessors

- [modelChecks](ModelVerifier.md#modelchecks)
- [addOnCheck](ModelVerifier.md#addoncheck)
- [decisionsFolder](ModelVerifier.md#decisionsfolder)
- [moddleOptions](ModelVerifier.md#moddleoptions)

### Methods

- [verifyAddOnsOff](ModelVerifier.md#verifyaddonsoff)
- [addOnChecks](ModelVerifier.md#addonchecks)
- [addOnDecisionFiles](ModelVerifier.md#addondecisionfiles)
- [checkLabel](ModelVerifier.md#checklabel)
- [checkDocumentation](ModelVerifier.md#checkdocumentation)
- [checkFormFields](ModelVerifier.md#checkformfields)
- [add](ModelVerifier.md#add)
- [result](ModelVerifier.md#result)
- [verify](ModelVerifier.md#verify)
- [verifyApplication](ModelVerifier.md#verifyapplication)
- [verifyDataObjects](ModelVerifier.md#verifydataobjects)
- [verifyContainer](ModelVerifier.md#verifycontainer)
- [verifyJoins](ModelVerifier.md#verifyjoins)
- [verifyGateway](ModelVerifier.md#verifygateway)
- [verifyEventDefinitions](ModelVerifier.md#verifyeventdefinitions)
- [verifyDiagram](ModelVerifier.md#verifydiagram)
- [loadDefinition](ModelVerifier.md#loaddefinition)
- [checkConnector](ModelVerifier.md#checkconnector)
- [operationOf](ModelVerifier.md#operationof)
- [verifyConditionSyntax](ModelVerifier.md#verifyconditionsyntax)
- [verifyExecutables](ModelVerifier.md#verifyexecutables)
- [verifyWholeModel](ModelVerifier.md#verifywholemodel)
- [roles](ModelVerifier.md#roles)
- [contract](ModelVerifier.md#contract)
- [verifyContract](ModelVerifier.md#verifycontract)
- [decisionFilesUsed](ModelVerifier.md#decisionfilesused)
- [checkDecision](ModelVerifier.md#checkdecision)
- [checkScript](ModelVerifier.md#checkscript)
- [checkServiceReferences](ModelVerifier.md#checkservicereferences)
- [checkExpression](ModelVerifier.md#checkexpression)
- [checkTemplate](ModelVerifier.md#checktemplate)
- [checkValue](ModelVerifier.md#checkvalue)
- [checkTimer](ModelVerifier.md#checktimer)
- [knownModels](ModelVerifier.md#knownmodels)
- [bindingHint](ModelVerifier.md#bindinghint)
- [servicesProvider](ModelVerifier.md#servicesprovider)

## Constructors

### constructor

• **new ModelVerifier**(`server?`, `options?`): [`ModelVerifier`](ModelVerifier.md)

#### Parameters

| Name | Type |
| :------ | :------ |
| `server?` | [`IBPMNServer`](../interfaces/IBPMNServer.md) |
| `options` | [`IVerifyOptions`](../interfaces/IVerifyOptions.md) |

#### Returns

[`ModelVerifier`](ModelVerifier.md)

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:79](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L79)

## Properties

### issues

• **issues**: [`IModelIssue`](../interfaces/IModelIssue.md)[] = `[]`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:74](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L74)

___

### processId

• **processId**: `string`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:75](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L75)

___

### services

• **services**: `any` = `null`

the application's services provider, when it can be had without a running execution

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:77](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L77)

___

### server

• `Private` `Optional` **server**: [`IBPMNServer`](../interfaces/IBPMNServer.md)

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:79](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L79)

___

### options

• `Private` **options**: [`IVerifyOptions`](../interfaces/IVerifyOptions.md) = `{}`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:79](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L79)

___

### source

• **source**: `string`

the model's XML, as it was given

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:185](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L185)

___

### #contract

• `Private` **#contract**: [`IAppContract`](../interfaces/IAppContract.md) = `undefined`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:843](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L843)

___

### #roles

• `Private` **#roles**: `string`[] = `undefined`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:892](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L892)

## Accessors

### modelChecks

• `get` **modelChecks**(): [`IModelCheck`](../interfaces/IModelCheck.md)[]

The model checks the add-ons registered: the server's, else those of the add-ons given.

#### Returns

[`IModelCheck`](../interfaces/IModelCheck.md)[]

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:103](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L103)

___

### addOnCheck

• `get` **addOnCheck**(): [`IAddOnModelCheck`](../interfaces/IAddOnModelCheck.md)

What an add-on's checks are given: the folder, the roles, and a way to report (engine/AddOns.ts).

#### Returns

[`IAddOnModelCheck`](../interfaces/IAddOnModelCheck.md)

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:108](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L108)

___

### decisionsFolder

• `get` **decisionsFolder**(): `string`

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:135](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L135)

___

### moddleOptions

• `get` **moddleOptions**(): `any`

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:180](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L180)

## Methods

### verifyAddOnsOff

▸ **verifyAddOnsOff**(`definition`): `void`

A model that uses an add-on that is off: its attributes (the add-on's manifest says which) are kept, and the
engine doesn't read them. One warning for each such add-on, naming where.

#### Parameters

| Name | Type |
| :------ | :------ |
| `definition` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:85](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L85)

___

### addOnChecks

▸ **addOnChecks**(`hook`, `...args`): `Promise`\<`void`\>

Each add-on's model check, in turn; one that throws is a warning.

#### Parameters

| Name | Type |
| :------ | :------ |
| `hook` | ``"verifyNode"`` \| ``"verifyProcess"`` |
| `...args` | `any`[] |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:117](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L117)

___

### addOnDecisionFiles

▸ **addOnDecisionFiles**(`definition`): `Promise`\<[`IAddOnDecisionFile`](../interfaces/IAddOnDecisionFile.md)[]\>

The decision files the model uses through its add-ons (its policies).

#### Parameters

| Name | Type |
| :------ | :------ |
| `definition` | `any` |

#### Returns

`Promise`\<[`IAddOnDecisionFile`](../interfaces/IAddOnDecisionFile.md)[]\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:126](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L126)

___

### checkLabel

▸ **checkLabel**(`def`): `void`

Label templates (owf:label, owf:endLabel): data paths, names once (addons/labels/Labels.ts). And OWF's attributes
still under their old camunda: names (elements/owfAttributes.ts).

#### Parameters

| Name | Type |
| :------ | :------ |
| `def` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:144](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L144)

___

### checkDocumentation

▸ **checkDocumentation**(`def`, `type?`): `void`

Documentation's Instructions and Confirmation (engine/Documentation.ts): their placeholders are data paths. In the engine, not an add-on's.

#### Parameters

| Name | Type |
| :------ | :------ |
| `def` | `any` |
| `type?` | `string` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:150](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L150)

___

### checkFormFields

▸ **checkFormFields**(`node`): `void`

A form field's owf:showIf (engine/ShowIf.ts) must parse.

#### Parameters

| Name | Type |
| :------ | :------ |
| `node` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:156](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L156)

___

### add

▸ **add**(`severity`, `code`, `message`, `element?`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `severity` | [`ModelIssueSeverity`](../readme.md#modelissueseverity) |
| `code` | `string` |
| `message` | `string` |
| `element?` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:165](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L165)

___

### result

▸ **result**(): [`IModelVerification`](../interfaces/IModelVerification.md)

#### Returns

[`IModelVerification`](../interfaces/IModelVerification.md)

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:173](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L173)

___

### verify

▸ **verify**(`source`, `name`): `Promise`\<[`IModelVerification`](../interfaces/IModelVerification.md)\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `source` | `string` |
| `name` | `string` |

#### Returns

`Promise`\<[`IModelVerification`](../interfaces/IModelVerification.md)\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:187](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L187)

___

### verifyApplication

▸ **verifyApplication**(`name`, `source`, `definition`): `Promise`\<`void`\>

5. the application's own checks (appDelegate.verifyModel), reported with these. A check that throws is
reported as a warning: it never stops the model being verified.

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | `string` |
| `source` | `string` |
| `definition` | `any` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:258](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L258)

___

### verifyDataObjects

▸ **verifyDataObjects**(`processes`): `void`

Data objects are loaded by the application (appDelegate.loadDataObject) when an element connected to them
runs: one connected to nothing is never loaded, and an application without loadDataObject loads none.

#### Parameters

| Name | Type |
| :------ | :------ |
| `processes` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:278](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L278)

___

### verifyContainer

▸ **verifyContainer**(`container`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `container` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:303](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L303)

___

### verifyJoins

▸ **verifyJoins**(`nodes`, `incomingOf`, `outgoingOf`): `void`

Converging gateways follow BPMN's rules (from 3.8; docs/docs/examples/gateways.md): an exclusive merge lets each
token through, an inclusive join waits only for branches that can reach a flow with no token yet and none that has
one (BPMN table 13.3), a parallel join waits for a token on every flow in. These checks say where that leaves a
model waiting for ever, or changes what it did before 3.8:
- parallel-join-loop: a flow into a parallel join can have a token only once the join has gone on (a loop back
  into it; nothing reaches it from a start event without passing the join). On the first pass it has none, and
  the join waits for it for ever. Merge the loop with an exclusive gateway before the join.
- parallel-join-may-wait: a choice (a gateway's, conditions on a step's flows, a boundary event) has ways that
  bring a token to different flows of the parallel join, one of them to some of its flows only: taken, the join
  waits for ever for the others. An inclusive join waits only for the branches still on their way.
- exclusive-merge-concurrent: two branches of a split can reach an exclusive merge at once, by different flows.
  Each passes through, and what follows runs once for each; before 3.8 the first went on and the others were
  cancelled. A parallel or inclusive join runs it once.
- inclusive-join-loop (information): a step on one branch of a split can reach a flow into the inclusive join
  that another branch can bring a token to (round a loop, or by a choice): once that flow has a token, the join
  no longer waits for the step's branch; before 3.8 it waited.
Each container (process, sub-process) is checked by itself, as a join sees only the tokens of its own scope.

#### Parameters

| Name | Type |
| :------ | :------ |
| `nodes` | `any` |
| `incomingOf` | `any` |
| `outgoingOf` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:411](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L411)

___

### verifyGateway

▸ **verifyGateway**(`gateway`, `incoming`, `outgoing`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `gateway` | `any` |
| `incoming` | `any` |
| `outgoing` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:508](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L508)

___

### verifyEventDefinitions

▸ **verifyEventDefinitions**(`event`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `event` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:536](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L536)

___

### verifyDiagram

▸ **verifyDiagram**(`root`, `processes`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `root` | `any` |
| `processes` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:551](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L551)

___

### loadDefinition

▸ **loadDefinition**(`name`, `source`): `Promise`\<[`Definition`](Definition.md)\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | `string` |
| `source` | `string` |

#### Returns

`Promise`\<[`Definition`](Definition.md)\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:570](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L570)

___

### checkConnector

▸ **checkConnector**(`node`, `connector`, `def`): `Promise`\<`void`\>

A task that calls a connector (docs/docs/connectors.md): it names `<connector>/<operationId>`, and no service; with a
server, the connector and the operation are there and enabled, the operation's required inputs are given, and
every input is one of the operation's.

#### Parameters

| Name | Type |
| :------ | :------ |
| `node` | [`ServiceTask`](ServiceTask.md) |
| `connector` | `any` |
| `def` | `any` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:593](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L593)

___

### operationOf

▸ **operationOf**(`ref`, `def`, `fails`): `Promise`\<`any`\>

A connector's operation a model names, `<connector>/<operationId>` (already checked to be one), with the server's
connectors: the connector and the operation there and enabled. `fails`: what happens when one is disabled.
Undefined, with the error added, when it is not there; and when the server has no connectors.

#### Parameters

| Name | Type |
| :------ | :------ |
| `ref` | `string` |
| `def` | `any` |
| `fails` | `string` |

#### Returns

`Promise`\<`any`\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:633](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L633)

___

### verifyConditionSyntax

▸ **verifyConditionSyntax**(`processes`): `void`

The conditions' syntax, from the parsed XML, for a model that can not be loaded as the engine does (a reference that
does not resolve): as verifyExecutables checks them once it loads, so a broken condition is reported with the rest.

#### Parameters

| Name | Type |
| :------ | :------ |
| `processes` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:667](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L667)

___

### verifyExecutables

▸ **verifyExecutables**(`definition`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `definition` | [`Definition`](Definition.md) |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:693](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L693)

___

### verifyWholeModel

▸ **verifyWholeModel**(`source`, `definition`): `Promise`\<`void`\>

The whole model, once, by the add-ons' checks (engine/AddOns.ts, verifyModel): with its source, its definition,
and the decision files it uses (its business rule tasks' and the add-ons' whose actors are read), each its text.

#### Parameters

| Name | Type |
| :------ | :------ |
| `source` | `string` |
| `definition` | `any` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:793](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L793)

___

### roles

▸ **roles**(): `string`[]

The roles: the application's contract (app-contract.json), which is where they belong. `roles.json` beside the
models is what they were before 3.7.5: still read when a contract declares none, so an application that has not
moved them keeps working. A bad roles.json is an error.

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:823](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L823)

___

### contract

▸ **contract**(): [`IAppContract`](../interfaces/IAppContract.md)

The application's contract (its delegate's describe(): app-contract.json), or null.

#### Returns

[`IAppContract`](../interfaces/IAppContract.md)

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:835](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L835)

___

### verifyContract

▸ **verifyContract**(`source`, `definition?`): `Promise`\<`void`\>

The model against the application's contract (docs/design/app-contract.md §5), when it has one: each
appServices.<name> a function it declares, with as many arguments as it takes; each app:<page> form key one of its pages; and no decision the model uses (its business rule tasks',
its policies) calling a function that changes things (effect write). Warnings, but the last: the contract is
guidance; the model runs as it is.

#### Parameters

| Name | Type |
| :------ | :------ |
| `source` | `string` |
| `definition?` | `any` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:851](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L851)

___

### decisionFilesUsed

▸ **decisionFilesUsed**(`text`, `definition?`): `Promise`\<\{ `what`: `string` ; `file`: `string`  }[]\>

The decision files a model uses: its business rule tasks' decisions and its add-ons' (the policies it names).

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `string` |
| `definition?` | `any` |

#### Returns

`Promise`\<\{ `what`: `string` ; `file`: `string`  }[]\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:882](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L882)

___

### checkDecision

▸ **checkDecision**(`node`, `def`): `Promise`\<`void`\>

A business rule task's decision: named, found in the decisions folder, readable and valid, and its result
saved (a result variable or output parameters).

#### Parameters

| Name | Type |
| :------ | :------ |
| `node` | [`BusinessRuleTask`](BusinessRuleTask.md) |
| `def` | `any` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:898](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L898)

___

### checkScript

▸ **checkScript**(`script`, `what`, `element`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `script` | `string` |
| `what` | `string` |
| `element` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:932](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L932)

___

### checkServiceReferences

▸ **checkServiceReferences**(`code`, `what`, `element`): `void`

`appServices.name` in a script or expression must be something the application's services provide:
calling one that is not there fails when the process runs; reading one gives undefined, which fails
as soon as it is used (Object.keys(appServices.rules)).

#### Parameters

| Name | Type |
| :------ | :------ |
| `code` | `string` |
| `what` | `string` |
| `element` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:948](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L948)

___

### checkExpression

▸ **checkExpression**(`expression`, `what`, `element`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `expression` | `string` |
| `what` | `string` |
| `element` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:961](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L961)

___

### checkTemplate

▸ **checkTemplate**(`text`, `what`, `element`): `void`

A text with ${...} parts: each part is an expression.

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `string` |
| `what` | `string` |
| `element` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:988](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L988)

___

### checkValue

▸ **checkValue**(`value`, `what`, `element`): `void`

A value evaluated only when it is an expression ($js, ${js}) or has ${...} parts; any other text is as written.

#### Parameters

| Name | Type |
| :------ | :------ |
| `value` | `string` |
| `what` | `string` |
| `element` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:995](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L995)

___

### checkTimer

▸ **checkTimer**(`timer`, `element`, `checkScripts`): `void`

#### Parameters

| Name | Type |
| :------ | :------ |
| `timer` | `any` |
| `element` | `any` |
| `checkScripts` | `boolean` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:1004](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L1004)

___

### knownModels

▸ **knownModels**(): `Promise`\<`Set`\<`string`\>\>

#### Returns

`Promise`\<`Set`\<`string`\>\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:1017](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L1017)

___

### bindingHint

▸ **bindingHint**(`def`, `services`, `named?`): `string`

What a service task not bound to a service can be bound to, in words: the worker it named elsewhere (Camunda 8's
zeebe:taskDefinition type, Camunda 7's external topic), this site's services, a connector; and, in its tests, a stub,
not a script in its place (a model that pretends to call a system no longer says where the system plugs in).

#### Parameters

| Name | Type |
| :------ | :------ |
| `def` | `any` |
| `services` | `any` |
| `named?` | `string` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:1033](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L1033)

___

### servicesProvider

▸ **servicesProvider**(): `Promise`\<[`IServiceProvider`](../interfaces/IServiceProvider.md)\>

#### Returns

`Promise`\<[`IServiceProvider`](../interfaces/IServiceProvider.md)\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:1057](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L1057)

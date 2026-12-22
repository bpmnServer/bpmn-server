[bpmn-server](../readme.md) / SecureUser

# Class: SecureUser

## Implements

- [`ISecureUser`](../interfaces/ISecureUser.md)

## Table of contents

### Constructors

- [constructor](SecureUser.md#constructor)

### Properties

- [userName](SecureUser.md#username)
- [userGroups](SecureUser.md#usergroups)
- [tenantId](SecureUser.md#tenantid)
- [modelsOwner](SecureUser.md#modelsowner)
- [#bypass](SecureUser.md##bypass)
- [warned](SecureUser.md#warned)
- [granted](SecureUser.md#granted)

### Accessors

- [securityBypassed](SecureUser.md#securitybypassed)

### Methods

- [SystemUser](SecureUser.md#systemuser)
- [#decided](SecureUser.md##decided)
- [isAdmin](SecureUser.md#isadmin)
- [isDesigner](SecureUser.md#isdesigner)
- [isSystem](SecureUser.md#issystem)
- [inGroup](SecureUser.md#ingroup)
- [qualifyInstances](SecureUser.md#qualifyinstances)
- [qualifyItems](SecureUser.md#qualifyitems)
- [qualifyStartEvents](SecureUser.md#qualifystartevents)
- [qualifyDeleteInstances](SecureUser.md#qualifydeleteinstances)
- [qualifyModels](SecureUser.md#qualifymodels)
- [canModifyModel](SecureUser.md#canmodifymodel)
- [canDeleteModel](SecureUser.md#candeletemodel)
- [qualifyViewItems](SecureUser.md#qualifyviewitems)
- [canInvoke](SecureUser.md#caninvoke)
- [canAssign](SecureUser.md#canassign)
- [canStart](SecureUser.md#canstart)

## Constructors

### constructor

• **new SecureUser**(`params`, `options?`): [`SecureUser`](SecureUser.md)

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `params` | [`IUserInfo`](../interfaces/IUserInfo.md) | - |
| `options` | `Object` | - |
| `options.enforceSecurity?` | `boolean` | true or false decides it for this user; absent, the environment does (as before, but for this user only: the upstream set it once for the whole process, and never back) |

#### Returns

[`SecureUser`](SecureUser.md)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:53](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L53)

## Properties

### userName

• **userName**: `any`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[userName](../interfaces/ISecureUser.md#username)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:40](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L40)

___

### userGroups

• **userGroups**: `any`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[userGroups](../interfaces/ISecureUser.md#usergroups)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:41](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L41)

___

### tenantId

• `Optional` **tenantId**: `any`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[tenantId](../interfaces/ISecureUser.md#tenantid)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:42](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L42)

___

### modelsOwner

• `Optional` **modelsOwner**: `any`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[modelsOwner](../interfaces/ISecureUser.md#modelsowner)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:43](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L43)

___

### #bypass

• `Private` `Readonly` **#bypass**: `boolean`

Whether the security rules are off for this user: decided when it is made, never changed after, never shared with another user.

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:45](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L45)

___

### warned

▪ `Static` `Private` **warned**: `boolean` = `false`

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:46](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L46)

___

### granted

▪ `Static` **granted**: `Map`\<`string`, readonly `string`[]\>

The permissions the application's contract gives each of its roles (app-contract.json, rolePermissionsOf): set
once when the server starts, so a role an application said may administer or design is one here too. It only
ever grants: the groups below are matched as they always were, so no user loses what they had.

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:71](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L71)

## Accessors

### securityBypassed

• `get` **securityBypassed**(): `boolean`

Whether this user's security rules are off.

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:62](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L62)

## Methods

### SystemUser

▸ **SystemUser**(): [`SecureUser`](SecureUser.md)

#### Returns

[`SecureUser`](SecureUser.md)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:63](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L63)

___

### #decided

▸ **#decided**(`permission`): `boolean`

Whether this user holds `permission`, and whether anything said so at all. A role the contract mentions decides
for itself — ticked, it holds the permission; mentioned without it, it does not, even where the role's name is
one this server would otherwise match on. A role the contract does not mention leaves the default alone.

#### Parameters

| Name | Type |
| :------ | :------ |
| `permission` | `string` |

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:77](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L77)

___

### isAdmin

▸ **isAdmin**(): `boolean`

#### Returns

`boolean`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[isAdmin](../interfaces/ISecureUser.md#isadmin)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:87](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L87)

___

### isDesigner

▸ **isDesigner**(): `boolean`

Whether this user may design models: the DESIGNER group, an administrator, or a role the contract allows it.

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:95](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L95)

___

### isSystem

▸ **isSystem**(): `boolean`

#### Returns

`boolean`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[isSystem](../interfaces/ISecureUser.md#issystem)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:102](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L102)

___

### inGroup

▸ **inGroup**(`userGroup`): `boolean`

#### Parameters

| Name | Type |
| :------ | :------ |
| `userGroup` | `any` |

#### Returns

`boolean`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[inGroup](../interfaces/ISecureUser.md#ingroup)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:107](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L107)

___

### qualifyInstances

▸ **qualifyInstances**(`query`, `filters?`): `any`

The query narrowed to what this user may see: their tenant's, and, unless an administrator, what the add-ons'
filters let them (`filters`: the server's, registrationsOf(server).queryFilters; the Assignment add-on's, the
tasks offered to them). Without `filters` (a caller from before add-ons), the tasks offered to them, as before.

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |
| `filters?` | [`IQueryFilter`](../interfaces/IQueryFilter.md)[] |

#### Returns

`any`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[qualifyInstances](../interfaces/ISecureUser.md#qualifyinstances)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:117](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L117)

___

### qualifyItems

▸ **qualifyItems**(`query`, `filters?`): `any`

alters the query adding conditions based on security rules

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |
| `filters?` | [`IQueryFilter`](../interfaces/IQueryFilter.md)[] |

#### Returns

`any`

query

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[qualifyItems](../interfaces/ISecureUser.md#qualifyitems)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:158](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L158)

___

### qualifyStartEvents

▸ **qualifyStartEvents**(`query`, `filters?`): `any`

alters the query adding conditions based on security rules

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |
| `filters?` | [`IQueryFilter`](../interfaces/IQueryFilter.md)[] |

#### Returns

`any`

query

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[qualifyStartEvents](../interfaces/ISecureUser.md#qualifystartevents)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:174](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L174)

___

### qualifyDeleteInstances

▸ **qualifyDeleteInstances**(`query`, `filters?`): `any`

alters the query adding conditions based on security rules

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |
| `filters?` | [`IQueryFilter`](../interfaces/IQueryFilter.md)[] |

#### Returns

`any`

query

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[qualifyDeleteInstances](../interfaces/ISecureUser.md#qualifydeleteinstances)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:198](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L198)

___

### qualifyModels

▸ **qualifyModels**(`query`): `any`

alters the query adding conditions based on security rules

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |

#### Returns

`any`

query

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[qualifyModels](../interfaces/ISecureUser.md#qualifymodels)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:209](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L209)

___

### canModifyModel

▸ **canModifyModel**(`name`): `boolean`

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | `any` |

#### Returns

`boolean`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[canModifyModel](../interfaces/ISecureUser.md#canmodifymodel)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:219](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L219)

___

### canDeleteModel

▸ **canDeleteModel**(`name`): `boolean`

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | `any` |

#### Returns

`boolean`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[canDeleteModel](../interfaces/ISecureUser.md#candeletemodel)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:227](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L227)

___

### qualifyViewItems

▸ **qualifyViewItems**(`query`): `Promise`\<`void`\>

alters the query adding conditions based on security rules

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `any` |

#### Returns

`Promise`\<`void`\>

query

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[qualifyViewItems](../interfaces/ISecureUser.md#qualifyviewitems)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:238](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L238)

___

### canInvoke

▸ **canInvoke**(`item`): `boolean`

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |

#### Returns

`boolean`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[canInvoke](../interfaces/ISecureUser.md#caninvoke)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:241](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L241)

___

### canAssign

▸ **canAssign**(`item`): `boolean`

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |

#### Returns

`boolean`

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[canAssign](../interfaces/ISecureUser.md#canassign)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:250](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L250)

___

### canStart

▸ **canStart**(`name`, `startNodeId`, `user`): `Promise`\<`void`\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | `any` |
| `startNodeId` | `any` |
| `user` | `any` |

#### Returns

`Promise`\<`void`\>

#### Implementation of

[ISecureUser](../interfaces/ISecureUser.md).[canStart](../interfaces/ISecureUser.md#canstart)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:277](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L277)

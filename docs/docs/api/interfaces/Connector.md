[bpmn-server](../readme.md) / Connector

# Interface: Connector

## Table of contents

### Properties

- [id](Connector.md#id)
- [name](Connector.md#name)
- [description](Connector.md#description)
- [openapi](Connector.md#openapi)
- [baseUrl](Connector.md#baseurl)
- [operations](Connector.md#operations)
- [groups](Connector.md#groups)
- [enabled](Connector.md#enabled)
- [timeout](Connector.md#timeout)
- [retries](Connector.md#retries)
- [actingHeader](Connector.md#actingheader)
- [auth](Connector.md#auth)
- [test](Connector.md#test)
- [testing](Connector.md#testing)
- [createdAt](Connector.md#createdat)
- [updatedAt](Connector.md#updatedat)

## Properties

### id

• **id**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:53](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L53)

___

### name

• **name**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:54](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L54)

___

### description

• `Optional` **description**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:55](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L55)

___

### openapi

• **openapi**: `Object`

where the document came from and what it is; the document itself in the file (`document(id)` reads it)

#### Type declaration

| Name | Type |
| :------ | :------ |
| `source?` | `string` |
| `version` | `string` |
| `title?` | `string` |
| `fetchedAt` | `string` |
| `bytes` | `number` |
| `document?` | `any` |

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:57](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L57)

___

### baseUrl

• **baseUrl**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:58](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L58)

___

### operations

• **operations**: `Record`\<`string`, `boolean`\>

the operations designers may use, by operationId

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:60](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L60)

___

### groups

• **groups**: `string`[]

the groups that may design with it; empty: every designer

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:62](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L62)

___

### enabled

• **enabled**: `boolean`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:63](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L63)

___

### timeout

• `Optional` **timeout**: `number`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:64](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L64)

___

### retries

• `Optional` **retries**: `number`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:65](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L65)

___

### actingHeader

• `Optional` **actingHeader**: `string` \| ``false``

The header that tells the application who the call is on behalf of: the person the request is for, or SYSTEM when no
person started it (a timer, the engine itself). Default X-OWF-On-Behalf-Of; false sends none. Only who the request is for,
not what the application then does with it. The key proves the call is OWF's: the application honours this header only with it.

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:71](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L71)

___

### auth

• `Optional` **auth**: [`ConnectorAuth`](ConnectorAuth.md)

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:72](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L72)

___

### test

• `Optional` **test**: `Object`

#### Type declaration

| Name | Type |
| :------ | :------ |
| `at` | `string` |
| `operation` | `string` |
| `ok` | `boolean` |
| `status?` | `number` |
| `message?` | `string` |

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:73](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L73)

___

### testing

• `Optional` **testing**: [`ConnectorTesting`](ConnectorTesting.md)

what it answers outside production (APP_ENV development or test only): ConnectorTesting

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:75](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L75)

___

### createdAt

• **createdAt**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:76](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L76)

___

### updatedAt

• **updatedAt**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:77](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L77)

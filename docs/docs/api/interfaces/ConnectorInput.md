[bpmn-server](../readme.md) / ConnectorInput

# Interface: ConnectorInput

What `add` takes: the document as text (JSON or YAML) or an object, or its URL.

## Table of contents

### Properties

- [id](ConnectorInput.md#id)
- [name](ConnectorInput.md#name)
- [description](ConnectorInput.md#description)
- [source](ConnectorInput.md#source)
- [document](ConnectorInput.md#document)
- [baseUrl](ConnectorInput.md#baseurl)
- [documentKey](ConnectorInput.md#documentkey)
- [operations](ConnectorInput.md#operations)
- [groups](ConnectorInput.md#groups)
- [enabled](ConnectorInput.md#enabled)
- [timeout](ConnectorInput.md#timeout)
- [retries](ConnectorInput.md#retries)

## Properties

### id

• **id**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:107](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L107)

___

### name

• `Optional` **name**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:108](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L108)

___

### description

• `Optional` **description**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:109](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L109)

___

### source

• `Optional` **source**: `string`

the document's URL (fetched now, and by refresh)

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:111](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L111)

___

### document

• `Optional` **document**: `string` \| `object`

the document itself

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:113](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L113)

___

### baseUrl

• `Optional` **baseUrl**: `string`

default: the document's first server

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:115](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L115)

___

### documentKey

• `Optional` **documentKey**: `Object`

the key a document that needs one is fetched with (sent in the header `name`); the connector's own key is set separately

#### Type declaration

| Name | Type |
| :------ | :------ |
| `name` | `string` |
| `key` | `string` |

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:117](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L117)

___

### operations

• `Optional` **operations**: `Record`\<`string`, `boolean`\>

default: every operation

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:119](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L119)

___

### groups

• `Optional` **groups**: `string`[]

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:120](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L120)

___

### enabled

• `Optional` **enabled**: `boolean`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:121](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L121)

___

### timeout

• `Optional` **timeout**: `number`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:122](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L122)

___

### retries

• `Optional` **retries**: `number`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:123](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L123)

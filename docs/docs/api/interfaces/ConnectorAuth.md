[bpmn-server](../readme.md) / ConnectorAuth

# Interface: ConnectorAuth

## Table of contents

### Properties

- [type](ConnectorAuth.md#type)
- [in](ConnectorAuth.md#in)
- [name](ConnectorAuth.md#name)
- [scheme](ConnectorAuth.md#scheme)
- [secret](ConnectorAuth.md#secret)
- [last4](ConnectorAuth.md#last4)
- [setAt](ConnectorAuth.md#setat)
- [setBy](ConnectorAuth.md#setby)

## Properties

### type

• **type**: ``"bearer"`` \| ``"apiKey"`` \| ``"basic"``

how the key is sent

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:39](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L39)

___

### in

• `Optional` **in**: ``"header"`` \| ``"query"`` \| ``"cookie"``

apiKey: in a header, the query or a cookie, under this name

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:41](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L41)

___

### name

• `Optional` **name**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:42](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L42)

___

### scheme

• `Optional` **scheme**: `string`

the securitySchemes entry it came from, when it did

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:44](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L44)

___

### secret

• `Optional` **secret**: `string`

the key, encrypted (never returned)

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:46](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L46)

___

### last4

• `Optional` **last4**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:47](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L47)

___

### setAt

• `Optional` **setAt**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:48](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L48)

___

### setBy

• `Optional` **setBy**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:49](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L49)

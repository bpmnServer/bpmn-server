[bpmn-server](../readme.md) / ConnectorTesting

# Interface: ConnectorTesting

What a connector answers outside production (docs/docs/connectors.md#outside-production): only where APP_ENV is
development or test; production, or a server that does not say, always calls the real API.
- `real` (the default): the real API, as in production;
- `examples`: no call: each operation answers its document's example (else one made from its schema);
- `sandbox`: the same calls, to `baseUrl` (a sandbox of the API), with the same key.
`answers`, by operationId: an operation's own answer, in place of the example (`examples`): the answer itself, or
`{ cases: [{ when, status, output }] }`: the first case whose `when` its input matches (each value, as text; a
case without `when` matches any); a status other than 2xx fails as the API's would (HTTP_<status>).
`environments`: where it applies, development and test (the default), or one of them.

## Table of contents

### Properties

- [answer](ConnectorTesting.md#answer)
- [baseUrl](ConnectorTesting.md#baseurl)
- [answers](ConnectorTesting.md#answers)
- [environments](ConnectorTesting.md#environments)

## Properties

### answer

• **answer**: ``"real"`` \| ``"examples"`` \| ``"sandbox"``

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:92](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L92)

___

### baseUrl

• `Optional` **baseUrl**: `string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:93](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L93)

___

### answers

• `Optional` **answers**: `Record`\<`string`, `any`\>

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:94](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L94)

___

### environments

• `Optional` **environments**: (``"test"`` \| ``"development"``)[]

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:95](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L95)

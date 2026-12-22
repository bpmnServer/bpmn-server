[bpmn-server](../readme.md) / IEngineOptions

# Interface: IEngineOptions

common parameters:

- query:      MongoDB query to locate the target instance or item

- data:       input Data 

- user:       an instance of ISecureUser object 

- options:    various options, this is an open object that is based through the run-time

Returns IExecution
containing the instance and the results of the call

## Indexable

▪ [otherOptions: `string`]: `unknown`

## Table of contents

### Properties

- [startNodeId](IEngineOptions.md#startnodeid)
- [noWait](IEngineOptions.md#nowait)
- [recover](IEngineOptions.md#recover)

## Properties

### startNodeId

• `Optional` **startNodeId**: `any`

#### Defined in

[packages/bpmn-server/src/API/API.ts:147](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L147)

___

### noWait

• `Optional` **noWait**: `boolean`

#### Defined in

[packages/bpmn-server/src/API/API.ts:148](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L148)

___

### recover

• `Optional` **recover**: `boolean`

#### Defined in

[packages/bpmn-server/src/API/API.ts:149](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/API.ts#L149)

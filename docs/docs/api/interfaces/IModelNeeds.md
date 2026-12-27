[bpmn-server](../readme.md) / IModelNeeds

# Interface: IModelNeeds

What a model needs from the application and the server around it, read from its source text (no engine run): the
connector operations it calls, the services it names, the groups its lanes and tasks are given to, and the form keys
its tasks and start events name. It is what the contract card shows for each model chosen to implement, and what it
checks against the contract (its APIs, roles and pages).

## Table of contents

### Properties

- [connectors](IModelNeeds.md#connectors)
- [services](IModelNeeds.md#services)
- [groups](IModelNeeds.md#groups)
- [formKeys](IModelNeeds.md#formkeys)

## Properties

### connectors

• **connectors**: \{ `id`: `string` ; `operations`: `string`[]  }[]

the connectors its tasks call, each with the operations (`<connector>/<operationId>`)

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:9](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L9)

___

### services

• **services**: `string`[]

the application's services it calls (`appServices.<name>`, a delegate expression)

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:11](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L11)

___

### groups

• **groups**: `string`[]

the groups a lane or a task is given to (candidateGroups, a lane's name), not the expressions

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:13](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L13)

___

### formKeys

• **formKeys**: `string`[]

the form keys named, `app:<page>` (the application's page by id) or an address

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:15](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L15)

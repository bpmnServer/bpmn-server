[bpmn-server](../readme.md) / IModelSummary

# Interface: IModelSummary

What a catalog shows of a model, from its source text: its first process's name and documentation, its category, keywords.

## Table of contents

### Properties

- [processName](IModelSummary.md#processname)
- [description](IModelSummary.md#description)
- [category](IModelSummary.md#category)
- [keywords](IModelSummary.md#keywords)

## Properties

### processName

• **processName**: `string`

its name; none when it has only an id

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:24](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L24)

___

### description

• **description**: `string`

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:25](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L25)

___

### category

• **category**: `string`

`owf:category` on the process (Finance, HR): one, or none

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:27](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L27)

___

### keywords

• **keywords**: `string`[]

`owf:keywords` on the process: comma separated, each trimmed, none empty

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:29](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L29)

[bpmn-server](../readme.md) / IPlaygroundResult

# Interface: IPlaygroundResult

## Table of contents

### Properties

- [ok](IPlaygroundResult.md#ok)
- [value](IPlaygroundResult.md#value)
- [error](IPlaygroundResult.md#error)
- [language](IPlaygroundResult.md#language)
- [kind](IPlaygroundResult.md#kind)
- [asScript](IPlaygroundResult.md#asscript)
- [changes](IPlaygroundResult.md#changes)
- [data](IPlaygroundResult.md#data)
- [logs](IPlaygroundResult.md#logs)
- [servicesNotCalled](IPlaygroundResult.md#servicesnotcalled)
- [names](IPlaygroundResult.md#names)
- [place](IPlaygroundResult.md#place)
- [ms](IPlaygroundResult.md#ms)

## Properties

### ok

• **ok**: `boolean`

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:45](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L45)

___

### value

• `Optional` **value**: `any`

the expression's value; a script's returned value, if any

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:47](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L47)

___

### error

• `Optional` **error**: `string`

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:48](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L48)

___

### language

• **language**: ``"javascript"`` \| ``"feel"``

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:49](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L49)

___

### kind

• **kind**: ``"expression"`` \| ``"script"``

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:50](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L50)

___

### asScript

• `Optional` **asScript**: `boolean`

run as a script though an expression was asked: it is not one expression (if, several statements)

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:52](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L52)

___

### changes

• **changes**: \{ `name`: `string` ; `before`: `any` ; `after`: `any`  }[]

what a script would change in the data: not applied

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:54](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L54)

___

### data

• `Optional` **data**: `Record`\<`string`, `any`\>

when it changed something: the data (all of it, the case's) with its changes, for a working copy to go on from; not saved

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:56](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L56)

___

### logs

• **logs**: `string`[]

what it said, in order: console.log(...), or log(...), alert(...), debug(...) (the same, shorter)

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:58](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L58)

___

### servicesNotCalled

• **servicesNotCalled**: `string`[]

services the JavaScript called: not called here

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:60](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L60)

___

### names

• **names**: `string`[]

the names the expression could read

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:62](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L62)

___

### place

• **place**: `string`

where it ran: 'data', 'case 123', 'item 45 of case 123 (scope Sub.0)'

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:64](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L64)

___

### ms

• **ms**: `number`

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:65](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L65)

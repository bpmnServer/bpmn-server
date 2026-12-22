[bpmn-server](../readme.md) / IExpressionPlace

# Interface: IExpressionPlace

A place in an instance, where an expression or a decision is evaluated: for the names an add-on gives it.

## Table of contents

### Properties

- [instance](IExpressionPlace.md#instance)
- [items](IExpressionPlace.md#items)
- [definition](IExpressionPlace.md#definition)
- [scope](IExpressionPlace.md#scope)
- [materialized](IExpressionPlace.md#materialized)

## Properties

### instance

• **instance**: `any`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:111](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L111)

___

### items

• `Optional` **items**: `any`[]

the instance's items (a running instance's); `instance.items` when not given

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:113](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L113)

___

### definition

• `Optional` **definition**: `any`

its model: a loaded definition, or its XML

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:115](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L115)

___

### scope

• `Optional` **scope**: `string`

the data path of the branch (a multi-instance's), '' at the top; null: all of them

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:117](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L117)

___

### materialized

• `Optional` **materialized**: `boolean`

plain values (a decision's, the sandbox's), not worked out when read

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:119](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L119)

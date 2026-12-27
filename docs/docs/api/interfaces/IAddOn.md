[bpmn-server](../readme.md) / IAddOn

# Interface: IAddOn

## Table of contents

### Properties

- [name](IAddOn.md#name)

### Methods

- [register](IAddOn.md#register)

## Properties

### name

• **name**: `string`

its name, for the log

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:272](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L272)

## Methods

### register

▸ **register**(`server`): `void`

Registers what it brings, as the server is built: for the engine's events (`server.listener.subscribe`), and in
`server.registrations` (model checks, decision lookups). Its subscriptions end with the server.

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `Object` |
| `server.listener` | `Object` |
| `server.listener.subscribe` | (`listener`: `any`) => () => `void` |
| `server.listener.on?` | (`event`: `string`, `listener`: (...`args`: `any`[]) => `any`) => `any` |
| `server.registrations` | [`Registrations`](../classes/Registrations.md) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:278](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L278)

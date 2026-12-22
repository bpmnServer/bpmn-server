[bpmn-server](../readme.md) / IAddOnManifest

# Interface: IAddOnManifest

An add-on's manifest (`addon.json` in its folder): its name, its title, and the model attributes it reads. Read for
every add-on bpmn-server comes with, on or off, so a model using one that's off is told (verifyModel's add-on-off),
and the model report and the Settings page show its attributes.

## Table of contents

### Properties

- [name](IAddOnManifest.md#name)
- [title](IAddOnManifest.md#title)
- [description](IAddOnManifest.md#description)
- [brief](IAddOnManifest.md#brief)
- [defaultOn](IAddOnManifest.md#defaulton)
- [options](IAddOnManifest.md#options)
- [partOf](IAddOnManifest.md#partof)
- [docs](IAddOnManifest.md#docs)
- [details](IAddOnManifest.md#details)
- [attributes](IAddOnManifest.md#attributes)
- [elements](IAddOnManifest.md#elements)
- [settings](IAddOnManifest.md#settings)

## Properties

### name

• **name**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:53](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L53)

___

### title

• **title**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:54](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L54)

___

### description

• `Optional` **description**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:55](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L55)

___

### brief

• `Optional` **brief**: `string`

what it is, in a few words (its card on the Settings page)

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:57](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L57)

___

### defaultOn

• `Optional` **defaultOn**: `boolean`

false: off until the application's app-config.json names it (infrastructure an application opts into); else on with no file, as before

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:59](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L59)

___

### options

• `Optional` **options**: `boolean`

its settings are its options, each switched on or off on its card (Model Options): it has no on/off of its own

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:61](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L61)

___

### partOf

• `Optional` **partOf**: `string`

one of another add-on's options (Extended Forms, Model Options'): no card of its own; on as that option says

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:63](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L63)

___

### docs

• `Optional` **docs**: `string`

its doc page: a path of the docs site (`add-ons/policies/`), or a full address for an application's own

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:65](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L65)

___

### details

• `Optional` **details**: \{ `head`: `string` ; `text?`: `string` ; `list?`: `string`[] ; `note?`: `string` ; `code?`: `string`  }[]

Its Settings page in parts, where one paragraph (`description`) is hard to read: each a heading and a text, a list,
a note under them, or code (a snippet of JSON or SQL). None: the page shows `description`.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:70](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L70)

___

### attributes

• **attributes**: `string`[]

the model attributes it reads: `camunda:candidateGroups`, `owf:assignmentPolicy`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:72](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L72)

___

### elements

• `Optional` **elements**: `string`[]

the model elements it reads: `owf:list`, `owf:lookup`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:74](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L74)

___

### settings

• `Optional` **settings**: \{ `name`: `string` ; `label`: `string` ; `editor?`: ``"admin"`` \| ``"designer"`` ; `main?`: `boolean`  }[]

Its settings (the server's .env names), shown in its own area of the Settings page: `editor` designer, a designer
changes it too (else an administrator); `main`, shown first.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:79](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L79)

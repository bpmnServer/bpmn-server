[bpmn-server](../readme.md) / IAppContract

# Interface: IAppContract

## Table of contents

### Properties

- [name](IAppContract.md#name)
- [description](IAppContract.md#description)
- [expressions](IAppContract.md#expressions)
- [types](IAppContract.md#types)
- [roles](IAppContract.md#roles)
- [apis](IAppContract.md#apis)
- [pages](IAppContract.md#pages)
- [models](IAppContract.md#models)
- [tests](IAppContract.md#tests)

## Properties

### name

• `Optional` **name**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:29](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L29)

___

### description

• `Optional` **description**: `string`

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:30](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L30)

___

### expressions

• `Optional` **expressions**: [`IContractExpression`](IContractExpression.md)[]

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:31](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L31)

___

### types

• `Optional` **types**: `Record`\<`string`, `any`\>

JSON Schemas, by name, that the expressions' types name

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:33](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L33)

___

### roles

• `Optional` **roles**: \{ `name`: `string` ; `title?`: `string` ; `description?`: `string` ; `permissions?`: (``"designer"`` \| ``"administrator"``)[]  }[]

The roles lanes and tasks are given to. `permissions` is what the role is allowed to do
(docs/design/security-profiles.md): 'user' starts the workflows it may and works its own tasks, 'designer'
designs models, 'administrator' manages users, roles, credentials and the settings. A role the contract does
not mention keeps the server's default for its name; one it mentions decides for itself, either way.

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:40](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L40)

___

### apis

• `Optional` **apis**: \{ `id`: `string` ; `openapi`: `string`  }[]

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:41](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L41)

___

### pages

• `Optional` **pages**: \{ `id`: `string` ; `url`: `string` ; `title?`: `string`  }[]

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:42](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L42)

___

### models

• `Optional` **models**: \{ `name`: `string` ; `forms?`: ``"application"`` \| ``"owf"``  }[]

The models the application implements (3.8): the ones its people work in through the application. `forms` says who
draws that model's forms: 'application' (the default) or 'owf' (OWF's own pages, by a handoff: a stopgap). It is
what the AI agent integrating the application is told to build; a model not listed here is not integrated.

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:48](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L48)

___

### tests

• `Optional` **tests**: \{ `model`: `string` ; `scenario`: `string`  }[]

The flows the integrating agent must replay in a browser (3.8): scenarios of the models' `.feature` files, each
`{ model, scenario }`. The browser test takes its users, data and expected results from them.

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:53](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L53)

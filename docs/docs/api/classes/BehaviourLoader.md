[bpmn-server](../readme.md) / BehaviourLoader

# Class: BehaviourLoader

## Table of contents

### Constructors

- [constructor](BehaviourLoader.md#constructor)

### Properties

- [behaviours](BehaviourLoader.md#behaviours)

### Methods

- [register](BehaviourLoader.md#register)
- [load](BehaviourLoader.md#load)

## Constructors

### constructor

• **new BehaviourLoader**(): [`BehaviourLoader`](BehaviourLoader.md)

#### Returns

[`BehaviourLoader`](BehaviourLoader.md)

## Properties

### behaviours

▪ `Static` **behaviours**: (\{ `name`: `string` = Behaviour\_names.TimerEventDefinition; `funct`: (`node`: `any`, `def`: `any`) => [`TimerBehaviour`](TimerBehaviour.md)  } \| \{ `name`: `string` = Behaviour\_names.LoopCharacteristics; `funct`: (`node`: `any`, `def`: `any`) => [`LoopBehaviour`](LoopBehaviour.md)  } \| \{ `name`: `string` = Behaviour\_names.CamundaFormData; `funct`: (`node`: `any`, `def`: `any`) => [`CamundaFormData`](CamundaFormData.md)  } \| \{ `name`: `string` = Behaviour\_names.CamundaIO; `funct`: (`node`: `any`, `def`: `any`) => [`IOBehaviour`](IOBehaviour.md)  } \| \{ `name`: `string` = Behaviour\_names.CamundaConnector; `funct`: (`node`: `any`, `def`: `any`) => `ConnectorBehaviour`  } \| \{ `name`: `string` = Behaviour\_names.MessageEventDefinition; `funct`: (`node`: `any`, `def`: `any`) => [`MessageEventBehaviour`](MessageEventBehaviour.md)  } \| \{ `name`: `string` = Behaviour\_names.SignalEventDefinition; `funct`: (`node`: `any`, `def`: `any`) => [`SignalEventBehaviour`](SignalEventBehaviour.md)  } \| \{ `name`: `string` = Behaviour\_names.ConditionalEventDefinition; `funct`: (`node`: `any`, `def`: `any`) => `ConditionalEventBehaviour`  } \| \{ `name`: `string` = Behaviour\_names.EscalationEventDefinition; `funct`: (`node`: `any`, `def`: `any`) => `EscalationEventBehaviour`  } \| \{ `name`: `string` = Behaviour\_names.CompensateEventDefinition; `funct`: (`node`: `any`, `def`: `any`) => `CompensateEventBehaviour`  } \| \{ `name`: `string` = Behaviour\_names.CancelEventDefinition; `funct`: (`node`: `any`, `def`: `any`) => `CancelEventBehaviour`  } \| \{ `name`: `string` = Behaviour\_names.CamundaScript2; `funct`: (`node`: `any`, `def`: `any`) => [`ScriptBehaviour`](ScriptBehaviour.md)  } \| \{ `name`: `string` = Behaviour\_names.TerminateEventDefinition; `funct`: (`node`: `any`, `def`: `any`) => [`TerminateBehaviour`](TerminateBehaviour.md)  })[]

#### Defined in

[packages/bpmn-server/src/elements/behaviours/BehaviourLoader.ts:46](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/behaviours/BehaviourLoader.ts#L46)

## Methods

### register

▸ **register**(`name`, `funct`): `void`

Adds a behaviour for a BPMN element, extension or event definition, by its name (`funct(node, def)`
makes it). The registry is the library's, for every server in the process, as a moddle extension
is: it extends what BPMN the engine understands, not one server's configuration. Register once,
at start, before servers load definitions.

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | `any` |
| `funct` | `any` |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/behaviours/BehaviourLoader.ts:146](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/behaviours/BehaviourLoader.ts#L146)

___

### load

▸ **load**(`node`): `void`

#### 1. Load behaviours from node definition

`node.definition[<name>]`

#### 2. Load behaviours from node definition.eventDefinitions

```ts
node.definition.eventDefinitions
         $type == <name>
```
example:

```xml  
       <bpmn:timerEventDefinition id="TimerEventDefinition_07xu06a">
          <bpmn:timeDuration xsi:type="bpmn:tExpression">PT2S</bpmn:timeDuration>
       </bpmn:timerEventDefinition>
 ```
 #### 3. Load behaviours from node definition.extensionElements

```ts
node.definitions.extensionElements
         $type == <name>
```
example:

```xml
'camunda:formData'
   <extensionElements>
       <camunda:formData >
           <camunda: formField id = "surname" label = "Surname" type = "string" />
               <camunda: formField id = "givenName" label = "Given name" type = "string" />
       </camunda:formData>
   < /extensionElements>
```

#### Parameters

| Name | Type |
| :------ | :------ |
| `node` | [`Node`](Node.md) |

#### Returns

`void`

#### Defined in

[packages/bpmn-server/src/elements/behaviours/BehaviourLoader.ts:188](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/behaviours/BehaviourLoader.ts#L188)

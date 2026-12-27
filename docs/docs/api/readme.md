bpmn-server

# bpmn-server

## Table of contents

### Enumerations

- [USER\_ROLE](enums/USER_ROLE.md)
- [TOKEN\_TYPE](enums/TOKEN_TYPE.md)
- [BPMN\_TYPE](enums/BPMN_TYPE.md)
- [NODE\_SUBTYPE](enums/NODE_SUBTYPE.md)
- [EXECUTION\_EVENT](enums/EXECUTION_EVENT.md)
- [NODE\_ACTION](enums/NODE_ACTION.md)
- [ITEM\_STATUS](enums/ITEM_STATUS.md)
- [EXECUTION\_STATUS](enums/EXECUTION_STATUS.md)
- [TOKEN\_STATUS](enums/TOKEN_STATUS.md)
- [FLOW\_ACTION](enums/FLOW_ACTION.md)

### Classes

- [BPMNAPI](classes/BPMNAPI.md)
- [BPMNAdminAPI](classes/BPMNAdminAPI.md)
- [APIEngine](classes/APIEngine.md)
- [APIData](classes/APIData.md)
- [APIModelReader](classes/APIModelReader.md)
- [APIModel](classes/APIModel.md)
- [SecureUser](classes/SecureUser.md)
- [Configuration](classes/Configuration.md)
- [Logger](classes/Logger.md)
- [ConnectorError](classes/ConnectorError.md)
- [Connectors](classes/Connectors.md)
- [DataStore](classes/DataStore.md)
- [DocumentPager](classes/DocumentPager.md)
- [DocumentQuery](classes/DocumentQuery.md)
- [InstanceLocker](classes/InstanceLocker.md)
- [MemoryDocumentStore](classes/MemoryDocumentStore.md)
- [ModelHistory](classes/ModelHistory.md)
- [BpmnModelData](classes/BpmnModelData.md)
- [ProcessData](classes/ProcessData.md)
- [EventData](classes/EventData.md)
- [ModelsDatastore](classes/ModelsDatastore.md)
- [ModelsDatastoreDB](classes/ModelsDatastoreDB.md)
- [MongoDB](classes/MongoDB.md)
- [QueryTranslator](classes/QueryTranslator.md)
- [SqliteDocumentStore](classes/SqliteDocumentStore.md)
- [DMNEngine](classes/DMNEngine.md)
- [DMNParser](classes/DMNParser.md)
- [Definition](classes/Definition.md)
- [Element](classes/Element.md)
- [Event](classes/Event.md)
- [CatchEvent](classes/CatchEvent.md)
- [BoundaryEvent](classes/BoundaryEvent.md)
- [ThrowEvent](classes/ThrowEvent.md)
- [EndEvent](classes/EndEvent.md)
- [StartEvent](classes/StartEvent.md)
- [Flow](classes/Flow.md)
- [MessageFlow](classes/MessageFlow.md)
- [FormInvalidError](classes/FormInvalidError.md)
- [Gateway](classes/Gateway.md)
- [XORGateway](classes/XORGateway.md)
- [ComplexGateway](classes/ComplexGateway.md)
- [EventBasedGateway](classes/EventBasedGateway.md)
- [Node](classes/Node.md)
- [NodeLoader](classes/NodeLoader.md)
- [Process](classes/Process.md)
- [ScriptTask](classes/ScriptTask.md)
- [ServiceTask](classes/ServiceTask.md)
- [BusinessRuleTask](classes/BusinessRuleTask.md)
- [SendTask](classes/SendTask.md)
- [UserTask](classes/UserTask.md)
- [ReceiveTask](classes/ReceiveTask.md)
- [SubProcess](classes/SubProcess.md)
- [AdHocSubProcess](classes/AdHocSubProcess.md)
- [CallActivity](classes/CallActivity.md)
- [Transaction](classes/Transaction.md)
- [Behaviour](classes/Behaviour.md)
- [BehaviourLoader](classes/BehaviourLoader.md)
- [CamundaFormData](classes/CamundaFormData.md)
- [IOBehaviour](classes/IOBehaviour.md)
- [LoopBehaviour](classes/LoopBehaviour.md)
- [MessageEventBehaviour](classes/MessageEventBehaviour.md)
- [SignalEventBehaviour](classes/SignalEventBehaviour.md)
- [ScriptBehaviour](classes/ScriptBehaviour.md)
- [TerminateBehaviour](classes/TerminateBehaviour.md)
- [TimerBehaviour](classes/TimerBehaviour.md)
- [ModelVerifier](classes/ModelVerifier.md)
- [Registrations](classes/Registrations.md)
- [DataHandler](classes/DataHandler.md)
- [DefaultAppDelegate](classes/DefaultAppDelegate.md)
- [Execution](classes/Execution.md)
- [Item](classes/Item.md)
- [ListColumnError](classes/ListColumnError.md)
- [Loop](classes/Loop.md)
- [InstanceObject](classes/InstanceObject.md)
- [ItemObject](classes/ItemObject.md)
- [TokenObject](classes/TokenObject.md)
- [LoopObject](classes/LoopObject.md)
- [Query](classes/Query.md)
- [OutboxGiveUp](classes/OutboxGiveUp.md)
- [Outbox](classes/Outbox.md)
- [SandboxScriptHandler](classes/SandboxScriptHandler.md)
- [ScriptHandler](classes/ScriptHandler.md)
- [TestStubs](classes/TestStubs.md)
- [Token](classes/Token.md)
- [DuplicateKeyError](classes/DuplicateKeyError.md)
- [BPMNServer](classes/BPMNServer.md)
- [NoCacheManager](classes/NoCacheManager.md)
- [CacheManager](classes/CacheManager.md)
- [Cron](classes/Cron.md)
- [ReentrantCallError](classes/ReentrantCallError.md)
- [ItemNotWaitingError](classes/ItemNotWaitingError.md)
- [BroadcastError](classes/BroadcastError.md)
- [Engine](classes/Engine.md)
- [EngineNotRunningError](classes/EngineNotRunningError.md)
- [LaunchedEngine](classes/LaunchedEngine.md)
- [LaunchedServer](classes/LaunchedServer.md)
- [Listener](classes/Listener.md)
- [ServerComponent](classes/ServerComponent.md)

### Interfaces

- [IEngineOptions](interfaces/IEngineOptions.md)
- [IAPIEngine](interfaces/IAPIEngine.md)
- [IAPIData](interfaces/IAPIData.md)
- [IAPIModel](interfaces/IAPIModel.md)
- [Correlation](interfaces/Correlation.md)
- [ConnectorAuth](interfaces/ConnectorAuth.md)
- [Connector](interfaces/Connector.md)
- [ConnectorTesting](interfaces/ConnectorTesting.md)
- [ConnectorInput](interfaces/ConnectorInput.md)
- [CallResult](interfaces/CallResult.md)
- [OperationParameter](interfaces/OperationParameter.md)
- [Operation](interfaces/Operation.md)
- [IModelVersion](interfaces/IModelVersion.md)
- [SqliteOptions](interfaces/SqliteOptions.md)
- [IFormProblem](interfaces/IFormProblem.md)
- [IBehaviour](interfaces/IBehaviour.md)
- [IModelIssue](interfaces/IModelIssue.md)
- [IVerifyOptions](interfaces/IVerifyOptions.md)
- [IModelVerification](interfaces/IModelVerification.md)
- [IAddOnModelCheck](interfaces/IAddOnModelCheck.md)
- [IAddOnDecisionFile](interfaces/IAddOnDecisionFile.md)
- [IAddOnManifest](interfaces/IAddOnManifest.md)
- [IModelCheck](interfaces/IModelCheck.md)
- [IQueryFilter](interfaces/IQueryFilter.md)
- [IExpressionPlace](interfaces/IExpressionPlace.md)
- [IExpressionName](interfaces/IExpressionName.md)
- [IFieldProblem](interfaces/IFieldProblem.md)
- [IFieldRule](interfaces/IFieldRule.md)
- [IFieldChoices](interfaces/IFieldChoices.md)
- [OutgoingMessage](interfaces/OutgoingMessage.md)
- [IncomingMessage](interfaces/IncomingMessage.md)
- [IncomingReceipt](interfaces/IncomingReceipt.md)
- [IDeliveryAdapter](interfaces/IDeliveryAdapter.md)
- [IAddOn](interfaces/IAddOn.md)
- [IContractParam](interfaces/IContractParam.md)
- [IContractExpression](interfaces/IContractExpression.md)
- [IAppContract](interfaces/IAppContract.md)
- [IContextSource](interfaces/IContextSource.md)
- [IContext](interfaces/IContext.md)
- [IDecisionUser](interfaces/IDecisionUser.md)
- [IDecisionAbout](interfaces/IDecisionAbout.md)
- [DocumentationSections](interfaces/DocumentationSections.md)
- [DocumentationScope](interfaces/DocumentationScope.md)
- [DocumentationProblem](interfaces/DocumentationProblem.md)
- [ExecutionDecision](interfaces/ExecutionDecision.md)
- [IListField](interfaces/IListField.md)
- [IListColumn](interfaces/IListColumn.md)
- [IModelNeeds](interfaces/IModelNeeds.md)
- [IModelSummary](interfaces/IModelSummary.md)
- [IOutboxStatus](interfaces/IOutboxStatus.md)
- [IPlaygroundRequest](interfaces/IPlaygroundRequest.md)
- [IPlaygroundResult](interfaces/IPlaygroundResult.md)
- [ShowIfScope](interfaces/ShowIfScope.md)
- [StubSet](interfaces/StubSet.md)
- [IItemData](interfaces/IItemData.md)
- [IInstanceData](interfaces/IInstanceData.md)
- [IOutboxEntry](interfaces/IOutboxEntry.md)
- [IInstanceFlags](interfaces/IInstanceFlags.md)
- [IDefinitionData](interfaces/IDefinitionData.md)
- [IElementData](interfaces/IElementData.md)
- [IFlowData](interfaces/IFlowData.md)
- [IEventData](interfaces/IEventData.md)
- [IBpmnModelData](interfaces/IBpmnModelData.md)
- [IProcessData](interfaces/IProcessData.md)
- [IUserInfo](interfaces/IUserInfo.md)
- [ISecureUser](interfaces/ISecureUser.md)
- [IConfiguration](interfaces/IConfiguration.md)
- [IConnectorsConfiguration](interfaces/IConnectorsConfiguration.md)
- [ILogger](interfaces/ILogger.md)
- [IServiceProvider](interfaces/IServiceProvider.md)
- [IAppDelegate](interfaces/IAppDelegate.md)
- [IAppModelIssue](interfaces/IAppModelIssue.md)
- [FindParams](interfaces/FindParams.md)
- [FindResult](interfaces/FindResult.md)
- [IDataStore](interfaces/IDataStore.md)
- [IModelsDatastore](interfaces/IModelsDatastore.md)
- [IDefinition](interfaces/IDefinition.md)
- [IElement](interfaces/IElement.md)
- [IFlow](interfaces/IFlow.md)
- [INode](interfaces/INode.md)
- [IScriptHandler](interfaces/IScriptHandler.md)
- [IToken](interfaces/IToken.md)
- [IExecutionResult](interfaces/IExecutionResult.md)
- [IExecution](interfaces/IExecution.md)
- [IItem](interfaces/IItem.md)
- [ILifecycleListener](interfaces/ILifecycleListener.md)
- [IBPMNServer](interfaces/IBPMNServer.md)
- [IServerComponent](interfaces/IServerComponent.md)
- [IEngine](interfaces/IEngine.md)
- [IStuckJoin](interfaces/IStuckJoin.md)
- [IUpgradeInstanceReport](interfaces/IUpgradeInstanceReport.md)
- [IUpgradeReport](interfaces/IUpgradeReport.md)
- [ICron](interfaces/ICron.md)
- [ICacheManager](interfaces/ICacheManager.md)
- [IDocumentStore](interfaces/IDocumentStore.md)
- [ILockManager](interfaces/ILockManager.md)

### Type Aliases

- [InstanceLockerOptions](readme.md#instancelockeroptions)
- [DMNOptions](readme.md#dmnoptions)
- [FoundDecision](readme.md#founddecision)
- [InputClause](readme.md#inputclause)
- [OutputClause](readme.md#outputclause)
- [Rule](readme.md#rule)
- [DecisionTable](readme.md#decisiontable)
- [Decision](readme.md#decision)
- [DMNDefinitions](readme.md#dmndefinitions)
- [DMNIssue](readme.md#dmnissue)
- [ModelIssueSeverity](readme.md#modelissueseverity)
- [DecisionLookup](readme.md#decisionlookup)
- [SaveTrigger](readme.md#savetrigger)
- [OutgoingHandler](readme.md#outgoinghandler)
- [IncomingHandler](readme.md#incominghandler)
- [ApiEvent](readme.md#apievent)
- [RolePermission](readme.md#rolepermission)
- [ContextKind](readme.md#contextkind)
- [DecisionKind](readme.md#decisionkind)
- [OutboxStatus](readme.md#outboxstatus)
- [OutboxHandler](readme.md#outboxhandler)
- [ScriptContext](readme.md#scriptcontext)
- [LifecycleNotification](readme.md#lifecyclenotification)
- [IUpgradeOutcome](readme.md#iupgradeoutcome)
- [StorageQuery](readme.md#storagequery)
- [StorageProjection](readme.md#storageprojection)
- [StorageSort](readme.md#storagesort)
- [IDocumentTransaction](readme.md#idocumenttransaction)

### Variables

- [SystemUser](readme.md#systemuser)
- [defaultConfiguration](readme.md#defaultconfiguration)
- [HTTP\_METHODS](readme.md#http_methods)
- [SECRETS\_KEY](readme.md#secrets_key)
- [OLD\_SECRETS\_KEY](readme.md#old_secrets_key)
- [HIT\_POLICIES](readme.md#hit_policies)
- [Behaviour\_names](readme.md#behaviour_names)
- [moddleOptions](readme.md#moddleoptions)
- [OWF\_NAMESPACE](readme.md#owf_namespace)
- [LEGACY\_CAMUNDA](readme.md#legacy_camunda)
- [ASSIGNMENT\_FIELDS](readme.md#assignment_fields)
- [API\_EVENTS](readme.md#api_events)
- [APP\_CONTRACT\_FILE](readme.md#app_contract_file)
- [ROLE\_PERMISSIONS](readme.md#role_permissions)
- [DECISION\_KEYS](readme.md#decision_keys)
- [DOCUMENTATION\_ROOTS](readme.md#documentation_roots)
- [MAX\_COLUMNS](readme.md#max_columns)
- [OUTBOX\_STATUS](readme.md#outbox_status)
- [LEASE\_MS](readme.md#lease_ms)
- [SHOWIF\_ROOTS](readme.md#showif_roots)

### Functions

- [correlationFrom](readme.md#correlationfrom)
- [runWithCorrelation](readme.md#runwithcorrelation)
- [currentCorrelation](readme.md#currentcorrelation)
- [correlationHeaders](readme.md#correlationheaders)
- [settingProblem](readme.md#settingproblem)
- [settingsProblems](readme.md#settingsproblems)
- [parseEnv](readme.md#parseenv)
- [renderEnv](readme.md#renderenv)
- [dateDiff](readme.md#datediff)
- [connectorsTesting](readme.md#connectorstesting)
- [withoutOverlap](readme.md#withoutoverlap)
- [parseDocument](readme.md#parsedocument)
- [refResolver](readme.md#refresolver)
- [resolveRefs](readme.md#resolverefs)
- [listOperations](readme.md#listoperations)
- [exampleOf](readme.md#exampleof)
- [secretsKey](readme.md#secretskey)
- [canEncrypt](readme.md#canencrypt)
- [withDraftModels](readme.md#withdraftmodels)
- [draftModel](readme.md#draftmodel)
- [databaseName](readme.md#databasename)
- [orderedId](readme.md#orderedid)
- [feelParses](readme.md#feelparses)
- [legacyTest](readme.md#legacytest)
- [label](readme.md#label)
- [valuesRead](readme.md#valuesread)
- [constraintsOf](readme.md#constraintsof)
- [fieldProblems](readme.md#fieldproblems)
- [formProblems](readme.md#formproblems)
- [checkForm](readme.md#checkform)
- [taskAttribute](readme.md#taskattribute)
- [waitsAsEventSubProcessStart](readme.md#waitsaseventsubprocessstart)
- [owfAttribute](readme.md#owfattribute)
- [legacyAttributes](readme.md#legacyattributes)
- [verifyModel](readme.md#verifymodel)
- [listensTo](readme.md#listensto)
- [fireApiEvent](readme.md#fireapievent)
- [registrationsOf](readme.md#registrationsof)
- [addOnsOf](readme.md#addonsof)
- [contractProblems](readme.md#contractproblems)
- [readAppContract](readme.md#readappcontract)
- [saveContractRoles](readme.md#savecontractroles)
- [saveContractModels](readme.md#savecontractmodels)
- [saveContractApi](readme.md#savecontractapi)
- [saveContractTests](readme.md#savecontracttests)
- [saveContractItemSyncTo](readme.md#savecontractitemsyncto)
- [rolePermissionsOf](readme.md#rolepermissionsof)
- [contractNames](readme.md#contractnames)
- [methodNames](readme.md#methodnames)
- [compareWithCode](readme.md#comparewithcode)
- [currentContext](readme.md#currentcontext)
- [runInContext](readme.md#runincontext)
- [makeContext](readme.md#makecontext)
- [itemContext](readme.md#itemcontext)
- [elementContext](readme.md#elementcontext)
- [decisionContextOf](readme.md#decisioncontextof)
- [queryContext](readme.md#querycontext)
- [formContext](readme.md#formcontext)
- [actionContext](readme.md#actioncontext)
- [narrowed](readme.md#narrowed)
- [pathProblem](readme.md#pathproblem)
- [pathValue](readme.md#pathvalue)
- [valueText](readme.md#valuetext)
- [dataPathOf](readme.md#datapathof)
- [inScope](readme.md#inscope)
- [elementType](readme.md#elementtype)
- [elementIdOf](readme.md#elementidof)
- [feelView](readme.md#feelview)
- [itemView](readme.md#itemview)
- [instanceView](readme.md#instanceview)
- [decisionContext](readme.md#decisioncontext)
- [namesAt](readme.md#namesat)
- [runningDecisionContext](readme.md#runningdecisioncontext)
- [hasGuidance](readme.md#hasguidance)
- [documentationText](readme.md#documentationtext)
- [parseDocumentation](readme.md#parsedocumentation)
- [documentationOf](readme.md#documentationof)
- [placeholdersOf](readme.md#placeholdersof)
- [documentationProblems](readme.md#documentationproblems)
- [fillDocumentation](readme.md#filldocumentation)
- [formatDecision](readme.md#formatdecision)
- [templateParts](readme.md#templateparts)
- [expressionScript](readme.md#expressionscript)
- [isExpression](readme.md#isexpression)
- [evaluateTemplate](readme.md#evaluatetemplate)
- [columnKeys](readme.md#columnkeys)
- [listColumns](readme.md#listcolumns)
- [columnPath](readme.md#columnpath)
- [columnSortPath](readme.md#columnsortpath)
- [columnRaw](readme.md#columnraw)
- [columnValues](readme.md#columnvalues)
- [isLabelPath](readme.md#islabelpath)
- [compareValues](readme.md#comparevalues)
- [sortRecords](readme.md#sortrecords)
- [modelFormFields](readme.md#modelformfields)
- [sortOrder](readme.md#sortorder)
- [modelSummary](readme.md#modelsummary)
- [featureScenarios](readme.md#featurescenarios)
- [modelNeeds](readme.md#modelneeds)
- [maxAttempts](readme.md#maxattempts)
- [pollSeconds](readme.md#pollseconds)
- [backoffMs](readme.md#backoffms)
- [outboxEntry](readme.md#outboxentry)
- [addToOutbox](readme.md#addtooutbox)
- [throwerFrom](readme.md#throwerfrom)
- [messageHandler](readme.md#messagehandler)
- [signalHandler](readme.md#signalhandler)
- [evaluateInPlayground](readme.md#evaluateinplayground)
- [roleNames](readme.md#rolenames)
- [roleNameProblem](readme.md#rolenameproblem)
- [saveRoleNames](readme.md#saverolenames)
- [runSandboxed](readme.md#runsandboxed)
- [showIfProblem](readme.md#showifproblem)
- [showIfHolds](readme.md#showifholds)
- [showIfOf](readme.md#showifof)
- [visibleFields](readme.md#visiblefields)
- [cloneData](readme.md#clonedata)
- [callService](readme.md#callservice)
- [invokeDecision](readme.md#invokedecision)
- [delegateFacts](readme.md#delegatefacts)
- [executionResult](readme.md#executionresult)
- [engineCalls](readme.md#enginecalls)
- [startEngineService](readme.md#startengineservice)

## Type Aliases

### InstanceLockerOptions

Ƭ **InstanceLockerOptions**: `Object`

#### Type declaration

| Name | Type | Description |
| :------ | :------ | :------ |
| `database` | `string` | The logical database (MongoDB's db name). |
| `collection?` | `string` | - |
| `owner?` | `string` | This process's identity as an owner; default `SERVER_ID`, else host, process id and a random suffix. |
| `retryDelay?` | `number` | Milliseconds between tries. |
| `maxTries?` | `number` | Tries before `lock` gives up. |
| `staleAfter?` | `number` | Milliseconds after which a lock or claim is stale: its owner is presumed gone and another may take it. |
| `logger?` | \{ `log`: (...`m`: `any`[]) => `any` ; `warn?`: (...`m`: `any`[]) => `any`  } | - |
| `logger.log` | [object Object] | - |
| `logger.warn?` | [object Object] | - |

#### Defined in

[packages/bpmn-server/src/datastore/InstanceLocker.ts:8](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/InstanceLocker.ts#L8)

___

### DMNOptions

Ƭ **DMNOptions**: `Object`

#### Type declaration

| Name | Type | Description |
| :------ | :------ | :------ |
| `debug?` | `boolean` | - |
| `log?` | (`message`: `string`) => `void` | - |
| `keepOutput?` | (`cell`: `string`) => `boolean` | - |
| `listInputs?` | `boolean` | an input whose value is a list matches a rule's test when the list or one of its values does (every decision: engine/DecisionContext.ts) |
| `from?` | `Partial`\<[`IContext`](interfaces/IContext.md)\> | What the decision is called from (an item's context, an instance's): the services its cells call read the decision's context, kind dmn, by currentContext() (engine/Context.ts). Unset, the context running when it is evaluated, if any. |
| `policy?` | `string` | the policy it is, when it is one (assignment, security, notification) |

#### Defined in

[packages/bpmn-server/src/dmn/DMNEngine.ts:21](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNEngine.ts#L21)

___

### FoundDecision

Ƭ **FoundDecision**: `Object`

Where a decision was found.

#### Type declaration

| Name | Type |
| :------ | :------ |
| `filePath` | `string` |
| `definitions` | [`DMNDefinitions`](readme.md#dmndefinitions) |
| `decision` | [`Decision`](readme.md#decision) |

#### Defined in

[packages/bpmn-server/src/dmn/DMNEngine.ts:39](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNEngine.ts#L39)

___

### InputClause

Ƭ **InputClause**: `Object`

#### Type declaration

| Name | Type |
| :------ | :------ |
| `id` | `string` |
| `label` | `string` |
| `expression` | `string` |
| `typeRef` | `string` |
| `values?` | `string` |

#### Defined in

[packages/bpmn-server/src/dmn/DMNParser.ts:12](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNParser.ts#L12)

___

### OutputClause

Ƭ **OutputClause**: `Object`

#### Type declaration

| Name | Type |
| :------ | :------ |
| `id` | `string` |
| `name` | `string` |
| `label` | `string` |
| `typeRef` | `string` |
| `values?` | `string` |

#### Defined in

[packages/bpmn-server/src/dmn/DMNParser.ts:13](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNParser.ts#L13)

___

### Rule

Ƭ **Rule**: `Object`

#### Type declaration

| Name | Type |
| :------ | :------ |
| `id` | `string` |
| `description` | `string` |
| `inputEntries` | `string`[] |
| `outputEntries` | `string`[] |

#### Defined in

[packages/bpmn-server/src/dmn/DMNParser.ts:14](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNParser.ts#L14)

___

### DecisionTable

Ƭ **DecisionTable**: `Object`

#### Type declaration

| Name | Type |
| :------ | :------ |
| `hitPolicy` | `string` |
| `aggregation?` | `string` |
| `inputs` | [`InputClause`](readme.md#inputclause)[] |
| `outputs` | [`OutputClause`](readme.md#outputclause)[] |
| `rules` | [`Rule`](readme.md#rule)[] |

#### Defined in

[packages/bpmn-server/src/dmn/DMNParser.ts:16](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNParser.ts#L16)

___

### Decision

Ƭ **Decision**: `Object`

#### Type declaration

| Name | Type |
| :------ | :------ |
| `id` | `string` |
| `name` | `string` |
| `requires` | `string`[] |
| `table?` | [`DecisionTable`](readme.md#decisiontable) |
| `literal?` | \{ `text`: `string` ; `variable`: `string` ; `typeRef`: `string`  } |
| `literal.text` | `string` |
| `literal.variable` | `string` |
| `literal.typeRef` | `string` |

#### Defined in

[packages/bpmn-server/src/dmn/DMNParser.ts:24](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNParser.ts#L24)

___

### DMNDefinitions

Ƭ **DMNDefinitions**: `Object`

#### Type declaration

| Name | Type |
| :------ | :------ |
| `id` | `string` |
| `name` | `string` |
| `decisions` | [`Decision`](readme.md#decision)[] |

#### Defined in

[packages/bpmn-server/src/dmn/DMNParser.ts:32](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNParser.ts#L32)

___

### DMNIssue

Ƭ **DMNIssue**: `Object`

A problem found in a DMN file: where it is and what is wrong.

#### Type declaration

| Name | Type |
| :------ | :------ |
| `decisionId?` | `string` |
| `ruleId?` | `string` |
| `ruleIndex?` | `number` |
| `message` | `string` |

#### Defined in

[packages/bpmn-server/src/dmn/DMNParser.ts:35](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNParser.ts#L35)

___

### ModelIssueSeverity

Ƭ **ModelIssueSeverity**: ``"error"`` \| ``"warning"`` \| ``"info"``

Static verification of a BPMN model: reports what would stop the engine from loading or
running it (errors) and what is likely a modelling mistake (warnings), without starting it.

```ts
 const result = await verifyModel(xml, server);
 if (!result.valid) result.issues.filter(i => i.severity == 'error').forEach(i => console.log(i.message));
```

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:33](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L33)

___

### DecisionLookup

Ƭ **DecisionLookup**: (`ref`: `string`, `folder`: `string`) => \{ `folder`: `string` ; `name`: `string`  } \| ``null``

A decision found by its tests' name (`LeaveApproval.policy`): its folder and name, or null when it isn't this one's.

#### Type declaration

▸ (`ref`, `folder`): \{ `folder`: `string` ; `name`: `string`  } \| ``null``

##### Parameters

| Name | Type |
| :------ | :------ |
| `ref` | `string` |
| `folder` | `string` |

##### Returns

\{ `folder`: `string` ; `name`: `string`  } \| ``null``

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:147](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L147)

___

### SaveTrigger

Ƭ **SaveTrigger**: (`tx`: [`IDocumentTransaction`](readme.md#idocumenttransaction), `state`: `any`, `execution?`: `any`) => `Promise`\<`void`\> \| `void`

Work done inside the transaction of an instance's save, in the same database (docs/design/communication-interaction.md §8): called
`(tx, state, execution)` after the instance's own write, writing through `tx`. It throws to refuse: the save is rolled back with it.
The engine runs what is registered and knows nothing of what a trigger writes.

#### Type declaration

▸ (`tx`, `state`, `execution?`): `Promise`\<`void`\> \| `void`

##### Parameters

| Name | Type |
| :------ | :------ |
| `tx` | [`IDocumentTransaction`](readme.md#idocumenttransaction) |
| `state` | `any` |
| `execution?` | `any` |

##### Returns

`Promise`\<`void`\> \| `void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:158](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L158)

___

### OutgoingHandler

Ƭ **OutgoingHandler**: (`message`: [`OutgoingMessage`](interfaces/OutgoingMessage.md)) => `Promise`\<`void`\> \| `void`

#### Type declaration

▸ (`message`): `Promise`\<`void`\> \| `void`

##### Parameters

| Name | Type |
| :------ | :------ |
| `message` | [`OutgoingMessage`](interfaces/OutgoingMessage.md) |

##### Returns

`Promise`\<`void`\> \| `void`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:166](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L166)

___

### IncomingHandler

Ƭ **IncomingHandler**: (`message`: [`IncomingMessage`](interfaces/IncomingMessage.md)) => `Promise`\<[`IncomingReceipt`](interfaces/IncomingReceipt.md)\>

#### Type declaration

▸ (`message`): `Promise`\<[`IncomingReceipt`](interfaces/IncomingReceipt.md)\>

##### Parameters

| Name | Type |
| :------ | :------ |
| `message` | [`IncomingMessage`](interfaces/IncomingMessage.md) |

##### Returns

`Promise`\<[`IncomingReceipt`](interfaces/IncomingReceipt.md)\>

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:185](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L185)

___

### ApiEvent

Ƭ **ApiEvent**: typeof [`API_EVENTS`](readme.md#api_events)[`number`]

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:250](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L250)

___

### RolePermission

Ƭ **RolePermission**: typeof [`ROLE_PERMISSIONS`](readme.md#role_permissions)[`number`]

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:201](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L201)

___

### ContextKind

Ƭ **ContextKind**: ``"item"`` \| ``"element"`` \| ``"dmn"`` \| ``"query"`` \| ``"form"``

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:20](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L20)

___

### DecisionKind

Ƭ **DecisionKind**: ``"decision"`` \| ``"assignment"`` \| ``"security"`` \| ``"notification"``

What is deciding: a business rule task's decision, an assignment, security or notification policy.

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:24](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L24)

___

### OutboxStatus

Ƭ **OutboxStatus**: ``"sending"`` \| ``"sent"`` \| ``"failed"`` \| ``"dead"`` \| ``"superseded"``

How an entry went, by its key: sending (held for its lease), sent, failed (tried again at nextAt), dead (given up), superseded.

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:18](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L18)

___

### OutboxHandler

Ƭ **OutboxHandler**: (`entry`: [`IOutboxEntry`](interfaces/IOutboxEntry.md), `context`: \{ `server`: `any` ; `instanceId`: `string` ; `attempts`: `number`  }) => `Promise`\<`void` \| ``"superseded"``\> \| `void` \| ``"superseded"``

Delivers one entry of its kind. Throws to have it tried again later (OutboxGiveUp: not again); answers 'superseded' when there is
nothing to send (an item's snapshot older than one sent). At least once: the entry's key is what a receiver deduplicates on.

#### Type declaration

▸ (`entry`, `context`): `Promise`\<`void` \| ``"superseded"``\> \| `void` \| ``"superseded"``

##### Parameters

| Name | Type |
| :------ | :------ |
| `entry` | [`IOutboxEntry`](interfaces/IOutboxEntry.md) |
| `context` | `Object` |
| `context.server` | `any` |
| `context.instanceId` | `string` |
| `context.attempts` | `number` |

##### Returns

`Promise`\<`void` \| ``"superseded"``\> \| `void` \| ``"superseded"``

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:43](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L43)

___

### ScriptContext

Ƭ **ScriptContext**: `Record`\<`string`, (`scope`: \{ `data`: `any`  }) => `any`\>

A variable scripts see besides their own: its value, from a copy of the data (so it can not change the process's).

#### Defined in

[packages/bpmn-server/src/engine/ScriptHandler.ts:26](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ScriptHandler.ts#L26)

___

### LifecycleNotification

Ƭ **LifecycleNotification**: `Object`

Internal engine lifecycle notifications: what happened to an execution (`process.start`,
`wait`, `end`, …: the [EXECUTION_EVENT](enums/EXECUTION_EVENT.md) names), distinct from BPMN events (messages,
signals, timers, which the engine correlates itself) and from an application's business events.

Delivery: in order, awaited, after the engine's own listeners and the application delegate.
A subscriber's failure is reported to the server's logger and does not abort the execution or
reach the other subscribers: a subscriber that must not miss a notification records it durably
itself (an outbox) and treats a repeat as a duplicate (`item.id` with the event identifies it).

#### Type declaration

| Name | Type | Description |
| :------ | :------ | :------ |
| `type` | `string` | The event's name (an EXECUTION_EVENT value). |
| `context` | `any` | The execution it happened to. |
| `details?` | `unknown` | - |

#### Defined in

[packages/bpmn-server/src/interfaces/lifecycle.ts:11](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/lifecycle.ts#L11)

___

### IUpgradeOutcome

Ƭ **IUpgradeOutcome**: ``"upgraded"`` \| ``"would-upgrade"`` \| ``"current"`` \| ``"ended"`` \| ``"stranded"`` \| ``"busy"`` \| ``"failed"``

What upgradeRunning did with an instance.

#### Defined in

[packages/bpmn-server/src/interfaces/server.ts:174](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/server.ts#L174)

___

### StorageQuery

Ƭ **StorageQuery**: `Record`\<`string`, `any`\>

The storage ports: what the engine's persistence components (the instance DataStore, the models
datastore and the instance locker) need from a database, so that MongoDB is one adapter among
others (an in-memory store; an application's PostgreSQL) and no engine code changes with it.

Documents are plain JSON objects. Queries, updates, projections and sorts use the subset of
MongoDB's query language the engine issues (equality, dotted paths into arrays, `$elemMatch`,
`$or`, `$nor`, `$and`, `$exists`, `$eq`, `$ne`, `$in`, `$nin`, `$lt`, `$lte`, `$gt`, `$gte`, `$not`, `$regex`;
`$set` and whole-document updates, with `upsert`); an adapter that cannot evaluate a query
refuses it, never ignores part of it.

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:12](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L12)

___

### StorageProjection

Ƭ **StorageProjection**: `Record`\<`string`, ``0`` \| ``1`` \| `any`\> \| ``null``

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:13](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L13)

___

### StorageSort

Ƭ **StorageSort**: `Record`\<`string`, ``1`` \| ``-1``\> \| ``null``

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:14](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L14)

___

### IDocumentTransaction

Ƭ **IDocumentTransaction**: `Pick`\<[`IDocumentStore`](interfaces/IDocumentStore.md), ``"find"`` \| ``"insert"`` \| ``"update"`` \| ``"remove"``\> & `Partial`\<`Pick`\<[`IDocumentStore`](interfaces/IDocumentStore.md), ``"count"``\>\>

What a transaction offers: the store's reads and writes, the writes made together.

#### Defined in

[packages/bpmn-server/src/interfaces/storage.ts:46](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/interfaces/storage.ts#L46)

## Variables

### SystemUser

• `Const` **SystemUser**: [`SecureUser`](classes/SecureUser.md)

#### Defined in

[packages/bpmn-server/src/API/SecureUser.ts:279](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/API/SecureUser.ts#L279)

___

### defaultConfiguration

• `Const` **defaultConfiguration**: [`Configuration`](classes/Configuration.md)

#### Defined in

[packages/bpmn-server/src/common/DefaultConfiguration.ts:124](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/DefaultConfiguration.ts#L124)

___

### HTTP\_METHODS

• `Const` **HTTP\_METHODS**: `string`[]

#### Defined in

[packages/bpmn-server/src/connectors/OpenAPI.ts:7](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/OpenAPI.ts#L7)

___

### SECRETS\_KEY

• `Const` **SECRETS\_KEY**: ``"SECRETS_KEY"``

The variable that holds the key, and its name before 3.7.5.

#### Defined in

[packages/bpmn-server/src/connectors/Secrets.ts:11](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Secrets.ts#L11)

___

### OLD\_SECRETS\_KEY

• `Const` **OLD\_SECRETS\_KEY**: ``"CONNECTORS_KEY"``

#### Defined in

[packages/bpmn-server/src/connectors/Secrets.ts:12](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Secrets.ts#L12)

___

### HIT\_POLICIES

• `Const` **HIT\_POLICIES**: `string`[]

#### Defined in

[packages/bpmn-server/src/dmn/DMNParser.ts:37](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNParser.ts#L37)

___

### Behaviour\_names

• `Const` **Behaviour\_names**: `Object`

#### Type declaration

| Name | Type |
| :------ | :------ |
| `TimerEventDefinition` | `string` |
| `LoopCharacteristics` | `string` |
| `IOSpecification` | `string` |
| `TerminateEventDefinition` | `string` |
| `MessageEventDefinition` | `string` |
| `SignalEventDefinition` | `string` |
| `ErrorEventDefinition` | `string` |
| `EscalationEventDefinition` | `string` |
| `CancelEventDefinition` | `string` |
| `CompensateEventDefinition` | `string` |
| `ConditionalEventDefinition` | `string` |
| `CamundaFormData` | `string` |
| `CamundaScript` | `string` |
| `CamundaScript2` | `string` |
| `CamundaScript3` | `string` |
| `CamundaIO` | `string` |
| `ZeebeIO` | `string` |
| `CamundaConnector` | `string` |

#### Defined in

[packages/bpmn-server/src/elements/behaviours/BehaviourLoader.ts:23](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/behaviours/BehaviourLoader.ts#L23)

___

### moddleOptions

• `Const` **moddleOptions**: `Object`

#### Type declaration

| Name | Type |
| :------ | :------ |
| `name` | `string` |
| `uri` | `string` |
| `prefix` | `string` |
| `xml` | \{ `tagAlias`: `string` = "lowerCase" } |
| `xml.tagAlias` | `string` |
| `types` | (\{ `name`: `string` = "Output"; `superClass`: `string`[] ; `isAbstract?`: `undefined` = true; `extends?`: `undefined` ; `properties?`: `undefined`  } \| \{ `superClass?`: `undefined` ; `name`: `string` = "processExtensions"; `isAbstract`: `boolean` = true; `extends`: `string`[] ; `properties`: (\{ `name`: `string` = "camunda:candidateStarterGroups"; `isAttr`: `boolean` = true; `type`: `string` = "String"; `default?`: `undefined` = true } \| \{ `name`: `string` = "camunda:isStartableInTasklist"; `isAttr`: `boolean` = true; `type`: `string` = "Boolean"; `default`: `boolean` = true })[]  })[] |

#### Defined in

[packages/bpmn-server/src/elements/js-bpmn-moddle.ts:1](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/js-bpmn-moddle.ts#L1)

___

### OWF\_NAMESPACE

• `Const` **OWF\_NAMESPACE**: ``"http://omniworkflow.com/schema/owf/1.0"``

The `owf:` namespace's URI, as a model declares it: xmlns:owf="http://omniworkflow.com/schema/owf/1.0".

#### Defined in

[packages/bpmn-server/src/elements/owfAttributes.ts:8](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/owfAttributes.ts#L8)

___

### LEGACY\_CAMUNDA

• `Const` **LEGACY\_CAMUNDA**: readonly [``"assignmentPolicy"``, ``"label"``, ``"endLabel"``, ``"exceptionsAsErrors"``]

OWF's attributes once written as `camunda:` (Camunda does not define them).

#### Defined in

[packages/bpmn-server/src/elements/owfAttributes.ts:11](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/owfAttributes.ts#L11)

___

### ASSIGNMENT\_FIELDS

• `Const` **ASSIGNMENT\_FIELDS**: readonly [``"assignee"``, ``"candidateUsers"``, ``"candidateGroups"``]

The fields that say who works on a user task: its assignee and its candidates. The engine's, an add-on may set them.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:20](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L20)

___

### API\_EVENTS

• `Const` **API\_EVENTS**: readonly [``"pre-query"``, ``"pre-action"``]

The API's own events (docs/design/context-object.md): fired before a read (`pre-query`, a context of kind query: a
listener adds conditions to `context.conditions`, never widens) and before an action (`pre-action`: a listener may
refuse, by throwing). An add-on listens as to any event, `server.listener.on('pre-query', (context) => ...)`.

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:249](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L249)

___

### APP\_CONTRACT\_FILE

• `Const` **APP\_CONTRACT\_FILE**: ``"app-contract.json"``

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:13](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L13)

___

### ROLE\_PERMISSIONS

• `Const` **ROLE\_PERMISSIONS**: readonly [``"user"``, ``"designer"``, ``"administrator"``]

What a role may be allowed to do beyond its own tasks (docs/design/security-profiles.md).

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:200](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L200)

___

### DECISION\_KEYS

• `Const` **DECISION\_KEYS**: readonly [``"data"``, ``"user"``, ``"actors"``, ``"task"``, ``"decision"``, ``"item"``, ``"this"``, ``"instance"``, ``"appServices"``]

The names the protocol sets: the data and the prepared inputs can't.

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:44](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L44)

___

### DOCUMENTATION\_ROOTS

• `Const` **DOCUMENTATION\_ROOTS**: readonly [``"data"``, ``"assignee"``, ``"completedBy"``]

What a placeholder may start with: the case's data, who the task is given to, who completed it.

#### Defined in

[packages/bpmn-server/src/engine/Documentation.ts:27](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Documentation.ts#L27)

___

### MAX\_COLUMNS

• `Const` **MAX\_COLUMNS**: ``12``

At most this many columns in a list.

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:14](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L14)

___

### OUTBOX\_STATUS

• `Const` **OUTBOX\_STATUS**: ``"wf_outbox_status"``

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:32](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L32)

___

### LEASE\_MS

• `Const` **LEASE\_MS**: `number`

How long an entry being delivered is held: a server that stops part way leaves it `sending`; after this it is due again.

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:50](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L50)

___

### SHOWIF\_ROOTS

• `Const` **SHOWIF\_ROOTS**: readonly [``"data"``, ``"assignee"``]

#### Defined in

[packages/bpmn-server/src/engine/ShowIf.ts:19](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ShowIf.ts#L19)

## Functions

### correlationFrom

▸ **correlationFrom**(`headers?`): [`Correlation`](interfaces/Correlation.md)

The correlation of a request from its headers: its `traceparent`, else its `X-Correlation-Id`, else a new one. A malformed one is replaced, not refused.

#### Parameters

| Name | Type |
| :------ | :------ |
| `headers?` | `Record`\<`string`, `any`\> |

#### Returns

[`Correlation`](interfaces/Correlation.md)

#### Defined in

[packages/bpmn-server/src/common/correlation.ts:43](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/correlation.ts#L43)

___

### runWithCorrelation

▸ **runWithCorrelation**\<`T`\>(`correlation`, `fn`): `T`

Runs `fn` with this correlation current: what it awaits, and the calls it makes, see it.

#### Type parameters

| Name |
| :------ |
| `T` |

#### Parameters

| Name | Type |
| :------ | :------ |
| `correlation` | [`Correlation`](interfaces/Correlation.md) |
| `fn` | () => `T` |

#### Returns

`T`

#### Defined in

[packages/bpmn-server/src/common/correlation.ts:59](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/correlation.ts#L59)

___

### currentCorrelation

▸ **currentCorrelation**(): [`Correlation`](interfaces/Correlation.md) \| `undefined`

The correlation of the request being served, or undefined outside one (a timer, a start-up task).

#### Returns

[`Correlation`](interfaces/Correlation.md) \| `undefined`

#### Defined in

[packages/bpmn-server/src/common/correlation.ts:64](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/correlation.ts#L64)

___

### correlationHeaders

▸ **correlationHeaders**(`correlation?`): `Record`\<`string`, `string`\>

The headers to send on a call made for this request: `traceparent` (the same trace, a new span, so the receiver's logs and any
tracing show whose call it was) and `X-Correlation-Id`. None outside a request.

#### Parameters

| Name | Type |
| :------ | :------ |
| `correlation` | [`Correlation`](interfaces/Correlation.md) |

#### Returns

`Record`\<`string`, `string`\>

#### Defined in

[packages/bpmn-server/src/common/correlation.ts:72](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/correlation.ts#L72)

___

### settingProblem

▸ **settingProblem**(`value`, `entry`): `string` \| ``null``

Why a value does not fit its schema entry, or null. An empty value is unset, and fits.

#### Parameters

| Name | Type |
| :------ | :------ |
| `value` | `string` |
| `entry` | `any` |

#### Returns

`string` \| ``null``

#### Defined in

[packages/bpmn-server/src/common/settingValue.ts:8](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/settingValue.ts#L8)

___

### settingsProblems

▸ **settingsProblems**(`env`, `schema`, `names?`): `string`[]

The settings' problems, one line each: a value of the wrong kind (`PORT=abc: PORT is a number`), and among `names`
(those the .env file sets) one that is not a setting but close to one (`SESSON_SECRET: not a setting; SESSION_SECRET?`).
A name far from every setting is the application's own, and not reported.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `env` | `Record`\<`string`, `string`\> | `undefined` |
| `schema` | `any` | `undefined` |
| `names` | `string`[] | `[]` |

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/common/settingValue.ts:40](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/settingValue.ts#L40)

___

### parseEnv

▸ **parseEnv**(`text`): `Record`\<`string`, `string`\>

A .env file's values, by name (quotes removed).

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `string` |

#### Returns

`Record`\<`string`, `string`\>

#### Defined in

[packages/bpmn-server/src/common/settingValue.ts:59](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/settingValue.ts#L59)

___

### renderEnv

▸ **renderEnv**(`text`, `changes`, `by?`): `string`

The .env with the changes (lines it adds go under a comment saying who set them, `by`): a setting's line replaced (or its commented #NAME= line), else added; null removes it.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `text` | `string` | `undefined` |
| `changes` | `Record`\<`string`, `string`\> | `undefined` |
| `by` | `string` | `'bpmn-server setup'` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/common/settingValue.ts:74](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/settingValue.ts#L74)

___

### dateDiff

▸ **dateDiff**(`dateStr`): `string`

#### Parameters

| Name | Type |
| :------ | :------ |
| `dateStr` | `any` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/common/timer.ts:4](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/common/timer.ts#L4)

___

### connectorsTesting

▸ **connectorsTesting**(`env?`): `string`

The environment connectors may answer outside production in: APP_ENV, when it says development or test; else none.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `env` | `ProcessEnv` | `process.env` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:100](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L100)

___

### withoutOverlap

▸ **withoutOverlap**(`base`, `paths`): `string`

A base address whose last segment the document's paths all begin with is that segment twice: `http://h/hr/api` with `/api/employees` calls
`/hr/api/api/employees`. The segment is taken off once (`http://h/hr`). Paths that do not all begin with it leave the address as given.

#### Parameters

| Name | Type |
| :------ | :------ |
| `base` | `string` |
| `paths` | `string`[] |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/connectors/Connectors.ts:777](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Connectors.ts#L777)

___

### parseDocument

▸ **parseDocument**(`text`): `any`

A document from text: JSON, else YAML. Refuses what is not OpenAPI 3.x, and a `$ref` to another file. The
document is returned as it is written: its `$ref`s are resolved when it is read (listOperations), never
stored resolved (that copies each shared schema wherever it is used: GitHub's 11 MB document becomes 50).

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `string` \| `object` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/connectors/OpenAPI.ts:37](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/OpenAPI.ts#L37)

___

### refResolver

▸ **refResolver**(`document`): (`value`: `any`) => `any`

A resolver of the document's local `$ref`s (`#/components/...`): what a value is with each reference replaced by
what it points to. Each target is resolved once and shared by every place that refers to it (a recursive schema
refers back to itself), so resolving costs what the document is, however often its schemas are used.

#### Parameters

| Name | Type |
| :------ | :------ |
| `document` | `any` |

#### Returns

`fn`

▸ (`value`): `any`

##### Parameters

| Name | Type |
| :------ | :------ |
| `value` | `any` |

##### Returns

`any`

#### Defined in

[packages/bpmn-server/src/connectors/OpenAPI.ts:79](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/OpenAPI.ts#L79)

___

### resolveRefs

▸ **resolveRefs**(`document`): `any`

The document with its references resolved (shared: see refResolver).

#### Parameters

| Name | Type |
| :------ | :------ |
| `document` | `any` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/connectors/OpenAPI.ts:126](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/OpenAPI.ts#L126)

___

### listOperations

▸ **listOperations**(`document`): `Object`

Every operation of the document that has an operationId, by it; `skipped` lists those that have none.

#### Parameters

| Name | Type |
| :------ | :------ |
| `document` | `any` |

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `operations` | `Map`\<`string`, [`Operation`](interfaces/Operation.md)\> |
| `skipped` | `string`[] |

#### Defined in

[packages/bpmn-server/src/connectors/OpenAPI.ts:142](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/OpenAPI.ts#L142)

___

### exampleOf

▸ **exampleOf**(`schema`, `depth?`): `any`

A value as a schema describes it (a connector's answer outside production, from its document): its example, else
its default, else one made from its type: an object's properties, an array of one item, the first of an enum, a
date for a date, 0, false, a string.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `schema` | `any` | `undefined` |
| `depth` | `number` | `0` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/connectors/OpenAPI.ts:189](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/OpenAPI.ts#L189)

___

### secretsKey

▸ **secretsKey**(`env?`, `warn?`): `string` \| `undefined`

The server's key for the secrets it stores: SECRETS_KEY, else CONNECTORS_KEY (its name before 3.7.5, said once).

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `env` | `ProcessEnv` | `process.env` |
| `warn` | (`message`: `string`) => `void` | `console.warn` |

#### Returns

`string` \| `undefined`

#### Defined in

[packages/bpmn-server/src/connectors/Secrets.ts:17](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Secrets.ts#L17)

___

### canEncrypt

▸ **canEncrypt**(): `boolean`

Whether keys can be stored: SECRETS_KEY (or CONNECTORS_KEY, before 3.7.5) is set.

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/connectors/Secrets.ts:35](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/connectors/Secrets.ts#L35)

___

### withDraftModels

▸ **withDraftModels**\<`T`\>(`models`, `run`): `Promise`\<`T`\>

Runs `run` with these models ({ name: BPMN XML }) in place of the saved ones of the same names, for it alone.

#### Type parameters

| Name |
| :------ |
| `T` |

#### Parameters

| Name | Type |
| :------ | :------ |
| `models` | `Record`\<`string`, `string`\> |
| `run` | () => `Promise`\<`T`\> |

#### Returns

`Promise`\<`T`\>

#### Defined in

[packages/bpmn-server/src/datastore/ModelsDatastoreDB.ts:25](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/ModelsDatastoreDB.ts#L25)

___

### draftModel

▸ **draftModel**(`name`): `string`

This run's model of that name, when one was given (withDraftModels).

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | `string` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/datastore/ModelsDatastoreDB.ts:31](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/ModelsDatastoreDB.ts#L31)

___

### databaseName

▸ **databaseName**(`dbConfig`): `string`

The database a MongoDB configuration means: its `db`, else the database named in `db_url`'s path, else
`test` — the one the MongoDB driver itself uses when `client.db()` is given no name. Naming it lets every
component use the same database: without it the instance, archive and model collections followed the
driver while the lock manager used the literal 'bpmn', so locks were kept in a database of their own.

#### Parameters

| Name | Type |
| :------ | :------ |
| `dbConfig` | `Object` |
| `dbConfig.db?` | `string` |
| `dbConfig.db_url?` | `string` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/datastore/MongoDB.ts:20](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/MongoDB.ts#L20)

___

### orderedId

▸ **orderedId**(): `string`

An id for a document stored without one, ordered by when it was made, as MongoDB's ObjectIds are: newest-first
paging by `_id` (the instance lists, `find` with `after`) means the same on every store. 24 hex characters: the
milliseconds (12), a counter within the millisecond (4), random (8). In one process each is greater than the last.

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/datastore/orderedId.ts:10](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/datastore/orderedId.ts#L10)

___

### feelParses

▸ **feelParses**(`source`, `unary`): `boolean`

The FEEL text parses: as unary tests (an input cell) or as an expression.

#### Parameters

| Name | Type |
| :------ | :------ |
| `source` | `string` |
| `unary` | `boolean` |

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/dmn/DMNParser.ts:173](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNParser.ts#L173)

___

### legacyTest

▸ **legacyTest**(`source`): `string`

Input cells written for bpmn-server's earlier evaluator: `== 5` and `!= 5` are FEEL `5` and `not(5)`.

#### Parameters

| Name | Type |
| :------ | :------ |
| `source` | `string` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/dmn/DMNParser.ts:189](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/dmn/DMNParser.ts#L189)

___

### label

▸ **label**(`element`): `string`

An element in a decision's words: 'Name' (Id), or Id.

#### Parameters

| Name | Type |
| :------ | :------ |
| `element` | `any` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/elements/Flow.ts:15](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Flow.ts#L15)

___

### valuesRead

▸ **valuesRead**(`expression`, `data`): `string`

The values of the data an expression reads (data.x, $data.x.y, item.data.z): "x=1, y=\"a\"".

#### Parameters

| Name | Type |
| :------ | :------ |
| `expression` | `any` |
| `data` | `any` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/elements/Flow.ts:18](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Flow.ts#L18)

___

### constraintsOf

▸ **constraintsOf**(`field`): `Record`\<`string`, `string` \| ``true``\>

A field's constraints, as { name: config }: from the parsed model, or the editor's moddle object.

#### Parameters

| Name | Type |
| :------ | :------ |
| `field` | `any` |

#### Returns

`Record`\<`string`, `string` \| ``true``\>

#### Defined in

[packages/bpmn-server/src/elements/FormRules.ts:38](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/FormRules.ts#L38)

___

### fieldProblems

▸ **fieldProblems**(`field`, `value`, `«destructured»?`): [`IFormProblem`](interfaces/IFormProblem.md)[]

The problems of one field's value (`value`) by its type and constraints, but its list's.

#### Parameters

| Name | Type |
| :------ | :------ |
| `field` | `any` |
| `value` | `any` |
| `«destructured»` | `Object` |
| › `sent` | `boolean` |
| › `current?` | `any` |

#### Returns

[`IFormProblem`](interfaces/IFormProblem.md)[]

#### Defined in

[packages/bpmn-server/src/elements/FormRules.ts:60](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/FormRules.ts#L60)

___

### formProblems

▸ **formProblems**(`server`, `fields`, `sent?`, `current?`, `context?`): `Promise`\<[`IFormProblem`](interfaces/IFormProblem.md)[]\>

The problems of a form's values: `sent`, the data of the call; `current`, the case's. A list's value is checked
against its source's choices (as `context` asks); a source that fails refuses the value, which cannot be checked.

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |
| `fields` | `any`[] |
| `sent` | `Record`\<`string`, `any`\> |
| `current` | `Record`\<`string`, `any`\> |
| `context` | `Record`\<`string`, `any`\> |

#### Returns

`Promise`\<[`IFormProblem`](interfaces/IFormProblem.md)[]\>

#### Defined in

[packages/bpmn-server/src/elements/FormRules.ts:104](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/FormRules.ts#L104)

___

### checkForm

▸ **checkForm**(`server`, `elementId`, `fields`, `sent`, `current`, `context?`): `Promise`\<`void`\>

Throws FormInvalidError when the values break the form's rules.

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |
| `elementId` | `string` |
| `fields` | `any`[] |
| `sent` | `Record`\<`string`, `any`\> |
| `current` | `Record`\<`string`, `any`\> |
| `context` | `Record`\<`string`, `any`\> |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/elements/FormRules.ts:135](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/FormRules.ts#L135)

___

### taskAttribute

▸ **taskAttribute**(`item`, `def`, `attr`, `isDate?`): `Promise`\<\{ `value`: `any`  } \| ``null``\>

A user task's attribute (`camunda:<attr>`), evaluated: an expression, a `#` script, else its text with its `${...}`
parts filled in (a text with commas a list). Null when the task has none. For the task's own attributes, and for the
add-ons that read others (who works on it).

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `item` | `any` | `undefined` |
| `def` | `any` | `undefined` |
| `attr` | `string` | `undefined` |
| `isDate` | `boolean` | `false` |

#### Returns

`Promise`\<\{ `value`: `any`  } \| ``null``\>

#### Defined in

[packages/bpmn-server/src/elements/Tasks.ts:355](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/Tasks.ts#L355)

___

### waitsAsEventSubProcessStart

▸ **waitsAsEventSubProcessStart**(`item`): `boolean`

A catching start event of an event sub-process waits for what it catches (a process's own start is started from outside).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | [`Item`](classes/Item.md) |

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/elements/behaviours/MessageSignal.ts:9](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/behaviours/MessageSignal.ts#L9)

___

### owfAttribute

▸ **owfAttribute**(`def`, `name`): `any`

An element's (or a process's) OWF attribute: `owf:<name>`, else the old `camunda:<name>`.

#### Parameters

| Name | Type |
| :------ | :------ |
| `def` | `any` |
| `name` | `string` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/elements/owfAttributes.ts:14](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/owfAttributes.ts#L14)

___

### legacyAttributes

▸ **legacyAttributes**(`def`): `string`[]

The OWF attributes an element still has under the old `camunda:` name.

#### Parameters

| Name | Type |
| :------ | :------ |
| `def` | `any` |

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/elements/owfAttributes.ts:20](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/owfAttributes.ts#L20)

___

### verifyModel

▸ **verifyModel**(`source`, `server?`, `name?`, `options?`): `Promise`\<[`IModelVerification`](interfaces/IModelVerification.md)\>

Verifies a BPMN model's XML. Pass the server to also check services and called models
against the application; without it only the model itself is checked.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `source` | `string` | `undefined` |
| `server?` | [`IBPMNServer`](interfaces/IBPMNServer.md) | `undefined` |
| `name` | `string` | `'model'` |
| `options?` | [`IVerifyOptions`](interfaces/IVerifyOptions.md) | `undefined` |

#### Returns

`Promise`\<[`IModelVerification`](interfaces/IModelVerification.md)\>

#### Defined in

[packages/bpmn-server/src/elements/verifyModel.ts:1092](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/elements/verifyModel.ts#L1092)

___

### listensTo

▸ **listensTo**(`server`, `event`): `boolean`

Whether anything listens to an API event: with none, the API's built-in rules apply.

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |
| `event` | ``"pre-query"`` \| ``"pre-action"`` |

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:261](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L261)

___

### fireApiEvent

▸ **fireApiEvent**(`server`, `event`, `context`): `Promise`\<`void`\>

An API event, to each listener in turn, awaited. A listener that throws refuses: the error goes to the caller.

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |
| `event` | ``"pre-query"`` \| ``"pre-action"`` |
| `context` | `any` |

#### Returns

`Promise`\<`void`\>

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:266](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L266)

___

### registrationsOf

▸ **registrationsOf**(`server`, `addOns?`): [`Registrations`](classes/Registrations.md)

What a server's add-ons registered. A server built with them has its own; else (a launched server, an object of the
application's, a model checked alone) they are registered apart, their events going nowhere: `addOns`, else the
server's configuration's.

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |
| `addOns?` | [`IAddOn`](interfaces/IAddOn.md)[] |

#### Returns

[`Registrations`](classes/Registrations.md)

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:289](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L289)

___

### addOnsOf

▸ **addOnsOf**(`server`): [`IAddOn`](interfaces/IAddOn.md)[]

A server's add-ons: what it was built with; a server that wasn't (a launched one, an object of the application's), its
configuration's; none when there is neither.

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |

#### Returns

[`IAddOn`](interfaces/IAddOn.md)[]

#### Defined in

[packages/bpmn-server/src/engine/AddOns.ts:305](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AddOns.ts#L305)

___

### contractProblems

▸ **contractProblems**(`contract`): `string`[]

What is wrong with a contract, as sentences; none when it is fine.

#### Parameters

| Name | Type |
| :------ | :------ |
| `contract` | `any` |

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:59](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L59)

___

### readAppContract

▸ **readAppContract**(`file?`): `Object`

The contract in a file (default: the working folder's app-contract.json): { contract, problems }; contract null
when there is no file, or it can't be read. Read again only when the file changed.

#### Parameters

| Name | Type |
| :------ | :------ |
| `file` | `string` |

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `contract` | [`IAppContract`](interfaces/IAppContract.md) \| ``null`` |
| `problems` | `string`[] |
| `file` | `string` |

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:104](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L104)

___

### saveContractRoles

▸ **saveContractRoles**(`file`, `roles`): `string`[]

The roles the application declares, written back to its `app-contract.json` (3.7.5: where roles belong, replacing
the models folder's `roles.json`). Each role keeps what it had; a new one is added with its name only, and the
order given is kept. Returns the names written.

An application whose contract comes from its delegate's `describe()` has no file to write: the caller checks
`readAppContract(file).contract` is from the file before offering to edit.

#### Parameters

| Name | Type |
| :------ | :------ |
| `file` | `string` |
| `roles` | \{ `name`: `string` ; `title?`: `string` ; `description?`: `string`  }[] |

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:129](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L129)

___

### saveContractModels

▸ **saveContractModels**(`file`, `models`): \{ `name`: `string` ; `forms`: ``"application"`` \| ``"owf"``  }[]

The models the application implements, written back to its `app-contract.json`: each with who draws its forms
(`application` unless it says `owf`). The order given is kept; a name twice is kept once. Returns what was written.

#### Parameters

| Name | Type |
| :------ | :------ |
| `file` | `string` |
| `models` | \{ `name`: `string` ; `forms?`: ``"application"`` \| ``"owf"``  }[] |

#### Returns

\{ `name`: `string` ; `forms`: ``"application"`` \| ``"owf"``  }[]

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:145](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L145)

___

### saveContractApi

▸ **saveContractApi**(`file`, `api`): `Object`

An API the application publishes, written to `app-contract.json`: `openapi` is the path of its document (the host is in `.env`, as
`<ID>_URL`). The API of that id is replaced, the others kept. The file is made when there is none. Returns the entry written.

#### Parameters

| Name | Type |
| :------ | :------ |
| `file` | `string` |
| `api` | `Object` |
| `api.id` | `string` |
| `api.openapi` | `string` |

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `id` | `string` |
| `openapi` | `string` |

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:161](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L161)

___

### saveContractTests

▸ **saveContractTests**(`file`, `tests`): \{ `model`: `string` ; `scenario`: `string`  }[]

The flows to replay in a browser, written back to `app-contract.json`; a pair twice is kept once. Returns what was written.

#### Parameters

| Name | Type |
| :------ | :------ |
| `file` | `string` |
| `tests` | \{ `model`: `string` ; `scenario`: `string`  }[] |

#### Returns

\{ `model`: `string` ; `scenario`: `string`  }[]

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:172](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L172)

___

### saveContractItemSyncTo

▸ **saveContractItemSyncTo**(`file`, `to`): `any`

Where the item sync add-on sends items (the contract's itemSync.to): { webhook }, { connector } or { queue }, the rest
of itemSync (items, data) kept; null removes it. Returns what is saved.

#### Parameters

| Name | Type |
| :------ | :------ |
| `file` | `string` |
| `to` | `Object` |
| `to.webhook?` | `string` |
| `to.connector?` | `string` |
| `to.queue?` | `string` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:188](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L188)

___

### rolePermissionsOf

▸ **rolePermissionsOf**(`contract`): `Map`\<`string`, [`RolePermission`](readme.md#rolepermission)[]\>

The permissions the contract gives each role, by role name: what an application has said its roles may do, which
the server grants in addition to the groups it has always matched on (ADMIN, SYSTEM, DESIGNER). Nothing is taken
away by this, so a server that declares none behaves as before.

#### Parameters

| Name | Type |
| :------ | :------ |
| `contract` | [`IAppContract`](interfaces/IAppContract.md) |

#### Returns

`Map`\<`string`, [`RolePermission`](readme.md#rolepermission)[]\>

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:208](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L208)

___

### contractNames

▸ **contractNames**(`contract`): `Object`

A contract's names, by kind: its functions (by name), its roles, its pages.

#### Parameters

| Name | Type |
| :------ | :------ |
| `contract` | [`IAppContract`](interfaces/IAppContract.md) |

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `functions` | `Map`\<`string`, [`IContractExpression`](interfaces/IContractExpression.md)\> |
| `roles` | `string`[] |
| `pages` | `string`[] |

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:218](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L218)

___

### methodNames

▸ **methodNames**(`aClass`): `string`[]

The names of a class's methods (its prototype's, and its parents' up to Object's): a services class.

#### Parameters

| Name | Type |
| :------ | :------ |
| `aClass` | `any` |

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:228](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L228)

___

### compareWithCode

▸ **compareWithCode**(`contract`, `«destructured»`): \{ `severity`: ``"error"`` \| ``"warning"`` ; `message`: `string`  }[]

The contract compared with the delegate's code: a declared function the services provider lacks is an error, one
it has that is not declared a warning. A contract that declares no `expressions` says nothing about its functions
(the sample application's has only roles), so nothing is compared. As { severity, message }.

#### Parameters

| Name | Type |
| :------ | :------ |
| `contract` | [`IAppContract`](interfaces/IAppContract.md) |
| `«destructured»` | `Object` |
| › `services?` | `string`[] |

#### Returns

\{ `severity`: ``"error"`` \| ``"warning"`` ; `message`: `string`  }[]

#### Defined in

[packages/bpmn-server/src/engine/AppContract.ts:241](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/AppContract.ts#L241)

___

### currentContext

▸ **currentContext**(): [`IContext`](interfaces/IContext.md) \| `undefined`

The context of the call running now, for code that is not handed one: a service a decision's table calls
(`appServices.tierOf(score)` in a cell) is called with the cell's arguments only, and reads its context, kind dmn
(the decision, its input, the item it was called from), here. Undefined outside a decision.

#### Returns

[`IContext`](interfaces/IContext.md) \| `undefined`

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:92](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L92)

___

### runInContext

▸ **runInContext**\<`T`\>(`context`, `fn`): `T`

Runs `fn` with `context` as the current context (currentContext), and everything it awaits.

#### Type parameters

| Name |
| :------ |
| `T` |

#### Parameters

| Name | Type |
| :------ | :------ |
| `context` | [`IContext`](interfaces/IContext.md) |
| `fn` | () => `T` |

#### Returns

`T`

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:97](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L97)

___

### makeContext

▸ **makeContext**(`fields`, `execution?`): [`IContext`](interfaces/IContext.md)

A context of these fields. With `execution`, what it doesn't have is read from the execution, and written there
(deprecated: the context was the execution before 3.7.5); `execution` itself is there too, not enumerable.

#### Parameters

| Name | Type |
| :------ | :------ |
| `fields` | [`IContext`](interfaces/IContext.md) |
| `execution?` | `any` |

#### Returns

[`IContext`](interfaces/IContext.md)

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:105](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L105)

___

### itemContext

▸ **itemContext**(`item`, `extra?`): [`IContext`](interfaces/IContext.md)

Kind item: an item that exists.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |
| `extra` | `Partial`\<[`IContext`](interfaces/IContext.md)\> & \{ `what?`: `string`  } |

#### Returns

[`IContext`](interfaces/IContext.md)

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:142](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L142)

___

### elementContext

▸ **elementContext**(`execution`, `element?`, `extra?`): [`IContext`](interfaces/IContext.md)

Kind element: an element with no item yet (or the process itself, with none given).

#### Parameters

| Name | Type |
| :------ | :------ |
| `execution` | `any` |
| `element?` | `any` |
| `extra` | `Partial`\<[`IContext`](interfaces/IContext.md)\> & \{ `what?`: `string`  } |

#### Returns

[`IContext`](interfaces/IContext.md)

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:167](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L167)

___

### decisionContextOf

▸ **decisionContextOf**(`decision`, `input`, `from?`, `policy?`): [`IContext`](interfaces/IContext.md)

Kind dmn: a decision, from the context it was called from (an item's, an instance's), with its input.

#### Parameters

| Name | Type |
| :------ | :------ |
| `decision` | `string` |
| `input` | `any` |
| `from?` | `Partial`\<[`IContext`](interfaces/IContext.md)\> |
| `policy?` | `string` |

#### Returns

[`IContext`](interfaces/IContext.md)

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:180](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L180)

___

### queryContext

▸ **queryContext**(`query`, `user`, `filter`): [`IContext`](interfaces/IContext.md)

Kind query: a read, its query and the conditions the `pre-query` listeners add.

#### Parameters

| Name | Type |
| :------ | :------ |
| `query` | `string` |
| `user` | `any` |
| `filter` | `Record`\<`string`, `any`\> |

#### Returns

[`IContext`](interfaces/IContext.md)

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:194](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L194)

___

### formContext

▸ **formContext**(`field`, `input`, `from?`): [`IContext`](interfaces/IContext.md)

Kind form: a form field, with the form's values (`input`). What else `from` has is kept: the names a form's rules
and choices were handed before 3.7.5 (`processName`, `elementId`, `instanceId`, `taskId`).

#### Parameters

| Name | Type |
| :------ | :------ |
| `field` | `string` |
| `input` | `any` |
| `from` | `Partial`\<[`IContext`](interfaces/IContext.md)\> |

#### Returns

[`IContext`](interfaces/IContext.md)

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:202](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L202)

___

### actionContext

▸ **actionContext**(`action`, `user`, `on?`): [`IContext`](interfaces/IContext.md)

Kind item or element, for a `pre-action`: the action, who asks, and what it is on (an item and its instance, or a
model's element; a model's name for a model's change).

#### Parameters

| Name | Type |
| :------ | :------ |
| `action` | `string` |
| `user` | `any` |
| `on` | `Object` |
| `on.item?` | `any` |
| `on.instance?` | `any` |
| `on.element?` | `any` |
| `on.model?` | `string` |
| `on.input?` | `any` |
| `on.assignment?` | `any` |

#### Returns

[`IContext`](interfaces/IContext.md)

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:216](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L216)

___

### narrowed

▸ **narrowed**(`query`, `conditions?`): `Record`\<`string`, `any`\>

Adds the listeners' conditions to a query, all of them holding (narrowing, never widening): each one's keys merged
where they are new, the query and the condition both kept (`$and`) where they say the same key.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `query` | `Record`\<`string`, `any`\> | `undefined` |
| `conditions` | `Record`\<`string`, `any`\>[] | `[]` |

#### Returns

`Record`\<`string`, `any`\>

#### Defined in

[packages/bpmn-server/src/engine/Context.ts:227](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Context.ts#L227)

___

### pathProblem

▸ **pathProblem**(`path`): `string` \| ``null``

Why a path can't be used, or null: names separated by dots, none of them __proto__, prototype, constructor.

#### Parameters

| Name | Type |
| :------ | :------ |
| `path` | `unknown` |

#### Returns

`string` \| ``null``

#### Defined in

[packages/bpmn-server/src/engine/DataPaths.ts:9](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DataPaths.ts#L9)

___

### pathValue

▸ **pathValue**(`scope`, `path`): `any`

The value at a path, own fields only; undefined when it is not there.

#### Parameters

| Name | Type |
| :------ | :------ |
| `scope` | `unknown` |
| `path` | `string` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/DataPaths.ts:18](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DataPaths.ts#L18)

___

### valueText

▸ **valueText**(`value`): `string`

A value as text: '' for none, ISO for a date, lists joined, objects as JSON.

#### Parameters

| Name | Type |
| :------ | :------ |
| `value` | `unknown` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/engine/DataPaths.ts:28](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DataPaths.ts#L28)

___

### dataPathOf

▸ **dataPathOf**(`item`, `tokens?`): `string`

An item's data path (its scope): a running item's token's, else its saved token's ('' at the top).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |
| `tokens?` | `any`[] |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:47](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L47)

___

### inScope

▸ **inScope**(`path`, `scope`): `boolean`

Whether an item at `path` is in the scope `scope`: the same branch, one inside it, or one it is inside.

#### Parameters

| Name | Type |
| :------ | :------ |
| `path` | `string` |
| `scope` | `string` |

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:57](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L57)

___

### elementType

▸ **elementType**(`item`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:62](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L62)

___

### elementIdOf

▸ **elementIdOf**(`item`): `any`

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:63](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L63)

___

### feelView

▸ **feelView**(`target`, `depth?`): `any`

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `target` | `any` | `undefined` |
| `depth` | `number` | `2` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:69](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L69)

___

### itemView

▸ **itemView**(`item`, `data?`): `Object`

An item as an expression reads it: its own fields and its element, not the engine's objects.

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |
| `data?` | `any` |

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `id` | `any` |
| `elementId` | `any` |
| `name` | `any` |
| `type` | `any` |
| `status` | `any` |
| `userName` | `any` |
| `assignee` | `any` |
| `seq` | `any` |
| `element` | \{ `id`: `any` ; `name`: `any` ; `type`: `any`  } |
| `element.id` | `any` |
| `element.name` | `any` |
| `element.type` | `any` |
| `data` | `any` |
| `input` | `any` |
| `output` | `any` |

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:96](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L96)

___

### instanceView

▸ **instanceView**(`instance`): `Object`

An instance as an expression reads it.

#### Parameters

| Name | Type |
| :------ | :------ |
| `instance` | `any` |

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `id` | `any` |
| `name` | `any` |
| `status` | `any` |
| `data` | `any` |
| `startedAt` | `any` |
| `endedAt` | `any` |

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:108](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L108)

___

### decisionContext

▸ **decisionContext**(`«destructured»`): `Promise`\<`Record`\<`string`, `any`\>\>

The context a decision table reads (see above). `data`: the item's data (in its scope); `input`: its prepared
inputs; `names`: the names the add-ons give (namesAt: the policies' add-ons' `actors`); `appServices`: the
application's functions.

#### Parameters

| Name | Type |
| :------ | :------ |
| `«destructured»` | `Object` |
| › `data?` | `Record`\<`string`, `any`\> |
| › `input?` | `Record`\<`string`, `any`\> |
| › `user?` | [`IDecisionUser`](interfaces/IDecisionUser.md) |
| › `instance?` | `any` |
| › `task?` | `string` |
| › `kind` | [`DecisionKind`](readme.md#decisionkind) |
| › `name?` | `string` |
| › `appDelegate?` | `any` |
| › `appServices?` | `any` |
| › `item?` | `any` |
| › `names?` | `Record`\<`string`, `any`\> |
| › `log?` | (`message`: `string`) => `void` |

#### Returns

`Promise`\<`Record`\<`string`, `any`\>\>

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:119](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L119)

___

### namesAt

▸ **namesAt**(`server`, `at`): `Record`\<`string`, `any`\>

The names the add-ons give expressions and decisions (engine/AddOns.ts, addExpressionName) for a place in a running
instance: its items, its model, the data path of the branch (`scope`).

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |
| `at` | [`IExpressionPlace`](interfaces/IExpressionPlace.md) |

#### Returns

`Record`\<`string`, `any`\>

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:161](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L161)

___

### runningDecisionContext

▸ **runningDecisionContext**(`item`, `«destructured»`): `Promise`\<`Record`\<`string`, `any`\>\>

The context for a decision about a running item (a business rule task's, a user task's assignment policy): its
data in its scope, its prepared inputs, the operation's user, and the add-ons' names for its place (actors).

#### Parameters

| Name | Type |
| :------ | :------ |
| `item` | `any` |
| `«destructured»` | `Object` |
| › `kind` | [`DecisionKind`](readme.md#decisionkind) |
| › `name?` | `string` |
| › `task?` | `string` |

#### Returns

`Promise`\<`Record`\<`string`, `any`\>\>

#### Defined in

[packages/bpmn-server/src/engine/DecisionContext.ts:174](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/DecisionContext.ts#L174)

___

### hasGuidance

▸ **hasGuidance**(`type`): `boolean`

#### Parameters

| Name | Type |
| :------ | :------ |
| `type` | `string` |

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/engine/Documentation.ts:38](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Documentation.ts#L38)

___

### documentationText

▸ **documentationText**(`def`): `string`

The text of an element's documentation (a model element's `documentation`, one or several), or ''.

#### Parameters

| Name | Type |
| :------ | :------ |
| `def` | `any` |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/engine/Documentation.ts:45](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Documentation.ts#L45)

___

### parseDocumentation

▸ **parseDocumentation**(`text`): [`DocumentationSections`](interfaces/DocumentationSections.md)

A documentation's parts. Text before the first reserved heading is the general documentation; each reserved heading's
runs to the next one. A heading of any other kind stays in the part it is in; a reserved heading in a code fence is code.
A part with nothing in it is left out.

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `string` |

#### Returns

[`DocumentationSections`](interfaces/DocumentationSections.md)

#### Defined in

[packages/bpmn-server/src/engine/Documentation.ts:76](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Documentation.ts#L76)

___

### documentationOf

▸ **documentationOf**(`def`, `type?`): [`DocumentationSections`](interfaces/DocumentationSections.md)

An element's parts, by what it is: a process or an element other than a start event and a user task has its
documentation only (a reserved heading there is just text of it, as it always was).

#### Parameters

| Name | Type |
| :------ | :------ |
| `def` | `any` |
| `type?` | `string` |

#### Returns

[`DocumentationSections`](interfaces/DocumentationSections.md)

#### Defined in

[packages/bpmn-server/src/engine/Documentation.ts:90](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Documentation.ts#L90)

___

### placeholdersOf

▸ **placeholdersOf**(`text`): `string`[]

The placeholders of a text: what is inside each `${ }`, trimmed.

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `string` |

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/engine/Documentation.ts:97](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Documentation.ts#L97)

___

### documentationProblems

▸ **documentationProblems**(`text`, `type?`): [`DocumentationProblem`](interfaces/DocumentationProblem.md)[]

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `string` |
| `type?` | `string` |

#### Returns

[`DocumentationProblem`](interfaces/DocumentationProblem.md)[]

#### Defined in

[packages/bpmn-server/src/engine/Documentation.ts:104](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Documentation.ts#L104)

___

### fillDocumentation

▸ **fillDocumentation**(`text`, `scope?`): `string`

A text with its placeholders filled in from `scope`, the Markdown around them as it is. A value that is missing (not
there, null, empty) or a placeholder that is not a safe path is left out; never `undefined`, never the placeholder.
Values go in as text: a host that shows Markdown as HTML escapes them as it does any text it did not write.

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `string` |
| `scope` | [`DocumentationScope`](interfaces/DocumentationScope.md) |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/engine/Documentation.ts:130](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Documentation.ts#L130)

___

### formatDecision

▸ **formatDecision**(`d`): `string`

A decision as a block:

    seq: 3   flow 'repair' (flow_gw1_repair)
    action: taken
    why:
        condition
            (item.data.needsRepairs=="Yes") || item.data.needsRepairs
        result: true (needsRepairs="Yes")

#### Parameters

| Name | Type |
| :------ | :------ |
| `d` | [`ExecutionDecision`](interfaces/ExecutionDecision.md) |

#### Returns

`string`

#### Defined in

[packages/bpmn-server/src/engine/Execution.ts:1126](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Execution.ts#L1126)

___

### templateParts

▸ **templateParts**(`text`): `TemplatePart`[] \| ``null``

The parts of a text with ${...} in it; null when it has none, or one of them is not closed.

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `any` |

#### Returns

`TemplatePart`[] \| ``null``

#### Defined in

[packages/bpmn-server/src/engine/Expressions.ts:32](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Expressions.ts#L32)

___

### expressionScript

▸ **expressionScript**(`value`): `string` \| ``null``

The JavaScript of an expression ($js, $(js), or ${js} as the whole value); null for any other value.

#### Parameters

| Name | Type |
| :------ | :------ |
| `value` | `any` |

#### Returns

`string` \| ``null``

#### Defined in

[packages/bpmn-server/src/engine/Expressions.ts:52](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Expressions.ts#L52)

___

### isExpression

▸ **isExpression**(`cell`): `boolean`

A decision table's cell that is a model expression, `$(...)` or `${...}`, evaluated as the model's others are.

#### Parameters

| Name | Type |
| :------ | :------ |
| `cell` | `string` |

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/engine/Expressions.ts:77](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Expressions.ts#L77)

___

### evaluateTemplate

▸ **evaluateTemplate**(`handler`, `scope`, `text`): `Promise`\<`string`\>

A text with ${...} parts: each part's value in its place ('' for null and undefined).

#### Parameters

| Name | Type |
| :------ | :------ |
| `handler` | [`IScriptHandler`](interfaces/IScriptHandler.md) |
| `scope` | `any` |
| `text` | `string` |

#### Returns

`Promise`\<`string`\>

#### Defined in

[packages/bpmn-server/src/engine/Expressions.ts:118](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Expressions.ts#L118)

___

### columnKeys

▸ **columnKeys**(`asked`): `string`[]

The keys asked, as a list: `Client,data.amount` or an array; each once, empty ones left out.

#### Parameters

| Name | Type |
| :------ | :------ |
| `asked` | `unknown` |

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:33](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L33)

___

### listColumns

▸ **listColumns**(`fields`, `keys`, `model?`): [`IListColumn`](interfaces/IListColumn.md)[]

The columns for these keys: a data path (`data.…`), or a name the case labels give (`Client`), within `model` when
one is chosen. A key that is neither is a 400 BAD_COLUMN.

#### Parameters

| Name | Type |
| :------ | :------ |
| `fields` | [`IListField`](interfaces/IListField.md)[] |
| `keys` | `string`[] |
| `model?` | `string` |

#### Returns

[`IListColumn`](interfaces/IListColumn.md)[]

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:42](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L42)

___

### columnPath

▸ **columnPath**(`column`, `model`): `string` \| `undefined`

The path a column reads in a model's case; undefined when that model doesn't name it.

#### Parameters

| Name | Type |
| :------ | :------ |
| `column` | [`IListColumn`](interfaces/IListColumn.md) |
| `model` | `string` |

#### Returns

`string` \| `undefined`

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:59](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L59)

___

### columnSortPath

▸ **columnSortPath**(`column`): `string` \| `undefined`

The one path a column reads in every case, so a database can sort by it; undefined when models differ.

#### Parameters

| Name | Type |
| :------ | :------ |
| `column` | [`IListColumn`](interfaces/IListColumn.md) |

#### Returns

`string` \| `undefined`

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:64](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L64)

___

### columnRaw

▸ **columnRaw**(`column`, `model`, `data`): `unknown`

A case's value of a column (its model, its data), as it is.

#### Parameters

| Name | Type |
| :------ | :------ |
| `column` | [`IListColumn`](interfaces/IListColumn.md) |
| `model` | `string` |
| `data` | `unknown` |

#### Returns

`unknown`

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:71](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L71)

___

### columnValues

▸ **columnValues**(`columns`, `model`, `data`): `Record`\<`string`, `string`\>

A case's columns as text, by key: `{ Client: 'acme', 'data.amount': '1200' }`.

#### Parameters

| Name | Type |
| :------ | :------ |
| `columns` | [`IListColumn`](interfaces/IListColumn.md)[] |
| `model` | `string` |
| `data` | `unknown` |

#### Returns

`Record`\<`string`, `string`\>

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:77](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L77)

___

### isLabelPath

▸ **isLabelPath**(`fields`, `path`): `boolean`

Whether a data path is one the models' case labels read: shown in every list already (a label is public by design).

#### Parameters

| Name | Type |
| :------ | :------ |
| `fields` | [`IListField`](interfaces/IListField.md)[] |
| `path` | `string` |

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:82](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L82)

___

### compareValues

▸ **compareValues**(`a`, `b`): `number`

Two values in a sort's order: none last, numbers as numbers, dates by time, text by its letters.

#### Parameters

| Name | Type |
| :------ | :------ |
| `a` | `unknown` |
| `b` | `unknown` |

#### Returns

`number`

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:87](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L87)

___

### sortRecords

▸ **sortRecords**\<`T`\>(`records`, `valueOf`, `direction`, `tie?`): `T`[]

Records sorted by a value, in `direction`; those without one last either way; `tie` orders equal ones.

#### Type parameters

| Name |
| :------ |
| `T` |

#### Parameters

| Name | Type |
| :------ | :------ |
| `records` | `T`[] |
| `valueOf` | (`r`: `T`) => `unknown` |
| `direction` | ``-1`` \| ``1`` |
| `tie` | (`a`: `T`, `b`: `T`) => `number` |

#### Returns

`T`[]

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:97](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L97)

___

### modelFormFields

▸ **modelFormFields**(`source`): \{ `id`: `string` ; `label`: `string`  }[]

A model's form fields, each once, in the order the model has them: their ids (each a field of the case's data,
`data.<id>`) and labels. What a person knows a case's data by, to choose a list's columns.

#### Parameters

| Name | Type |
| :------ | :------ |
| `source` | `string` |

#### Returns

\{ `id`: `string` ; `label`: `string`  }[]

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:114](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L114)

___

### sortOrder

▸ **sortOrder**(`order`, `fallback`): ``1`` \| ``-1``

The order asked: asc or desc (a 400 BAD_SORT otherwise); `fallback` when none.

#### Parameters

| Name | Type |
| :------ | :------ |
| `order` | `unknown` |
| `fallback` | ``-1`` \| ``1`` |

#### Returns

``1`` \| ``-1``

#### Defined in

[packages/bpmn-server/src/engine/ListColumns.ts:131](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ListColumns.ts#L131)

___

### modelSummary

▸ **modelSummary**(`source`): [`IModelSummary`](interfaces/IModelSummary.md)

A model's summary for a catalog (no engine run): the first process's `name`, its own `documentation` (not an element's),
and OWF's `owf:category` and `owf:keywords` on it (docs/design/owf-namespace.md: OWF's attributes are `owf:`).

#### Parameters

| Name | Type |
| :------ | :------ |
| `source` | `string` |

#### Returns

[`IModelSummary`](interfaces/IModelSummary.md)

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:36](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L36)

___

### featureScenarios

▸ **featureScenarios**(`source`): `string`[]

The scenarios of a model's `.feature` file (Gherkin): the names after `Scenario:` or `Scenario Outline:`, in order.

#### Parameters

| Name | Type |
| :------ | :------ |
| `source` | `string` |

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:53](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L53)

___

### modelNeeds

▸ **modelNeeds**(`source`): [`IModelNeeds`](interfaces/IModelNeeds.md)

#### Parameters

| Name | Type |
| :------ | :------ |
| `source` | `string` |

#### Returns

[`IModelNeeds`](interfaces/IModelNeeds.md)

#### Defined in

[packages/bpmn-server/src/engine/ModelNeeds.ts:57](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ModelNeeds.ts#L57)

___

### maxAttempts

▸ **maxAttempts**(): `number`

#### Returns

`number`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:45](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L45)

___

### pollSeconds

▸ **pollSeconds**(): `number`

#### Returns

`number`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:46](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L46)

___

### backoffMs

▸ **backoffMs**(`attempts`): `number`

After a failure: 1 minute, 5, 30, 2 hours, 12 hours.

#### Parameters

| Name | Type |
| :------ | :------ |
| `attempts` | `number` |

#### Returns

`number`

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:48](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L48)

___

### outboxEntry

▸ **outboxEntry**(`e`): [`IOutboxEntry`](interfaces/IOutboxEntry.md)

An entry as kept in an instance's outbox: its key (made unless given: unique), kind, data, when, the item that made it.

#### Parameters

| Name | Type |
| :------ | :------ |
| `e` | `Object` |
| `e.kind` | `string` |
| `e.data` | `any` |
| `e.key?` | `string` |
| `e.itemId?` | `string` |

#### Returns

[`IOutboxEntry`](interfaces/IOutboxEntry.md)

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:53](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L53)

___

### addToOutbox

▸ **addToOutbox**(`execution`, `e`): [`IOutboxEntry`](interfaces/IOutboxEntry.md)

Adds to a running instance's outbox (in its step): saved with its next save, delivered after it. An entry with the key of one
there replaces it (an item's snapshot, the last in the save). Outside a step: engine.appendOutbox.

#### Parameters

| Name | Type |
| :------ | :------ |
| `execution` | `any` |
| `e` | `Object` |
| `e.kind` | `string` |
| `e.data` | `any` |
| `e.key?` | `string` |
| `e.itemId?` | `string` |

#### Returns

[`IOutboxEntry`](interfaces/IOutboxEntry.md)

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:63](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L63)

___

### throwerFrom

▸ **throwerFrom**(`execution`, `item`): `Object`

Who threw it, as the receiver's Rationale names it (the thrower's instance and element).

#### Parameters

| Name | Type |
| :------ | :------ |
| `execution` | `any` |
| `item` | `any` |

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `instanceId` | `any` |
| `name` | `string` |
| `elementId` | `any` |
| `elementName` | `any` |
| `seq` | `any` |

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:253](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L253)

___

### messageHandler

▸ **messageHandler**(`entry`, `context`): `void` \| ``"superseded"`` \| `Promise`\<`void` \| ``"superseded"``\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `entry` | [`IOutboxEntry`](interfaces/IOutboxEntry.md) |
| `context` | `Object` |
| `context.server` | `any` |
| `context.instanceId` | `string` |
| `context.attempts` | `number` |

#### Returns

`void` \| ``"superseded"`` \| `Promise`\<`void` \| ``"superseded"``\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:267](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L267)

___

### signalHandler

▸ **signalHandler**(`entry`, `context`): `void` \| ``"superseded"`` \| `Promise`\<`void` \| ``"superseded"``\>

#### Parameters

| Name | Type |
| :------ | :------ |
| `entry` | [`IOutboxEntry`](interfaces/IOutboxEntry.md) |
| `context` | `Object` |
| `context.server` | `any` |
| `context.instanceId` | `string` |
| `context.attempts` | `number` |

#### Returns

`void` \| ``"superseded"`` \| `Promise`\<`void` \| ``"superseded"``\>

#### Defined in

[packages/bpmn-server/src/engine/Outbox.ts:282](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Outbox.ts#L282)

___

### evaluateInPlayground

▸ **evaluateInPlayground**(`request`): `Promise`\<[`IPlaygroundResult`](interfaces/IPlaygroundResult.md)\>

Evaluates on a copy: see the file's comment.

#### Parameters

| Name | Type |
| :------ | :------ |
| `request` | [`IPlaygroundRequest`](interfaces/IPlaygroundRequest.md) |

#### Returns

`Promise`\<[`IPlaygroundResult`](interfaces/IPlaygroundResult.md)\>

#### Defined in

[packages/bpmn-server/src/engine/Playground.ts:73](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Playground.ts#L73)

___

### roleNames

▸ **roleNames**(`definitionsPath`): `string`[] \| ``null``

The roles of a models folder (`roles.json`, a list of names), or null when it has none.

#### Parameters

| Name | Type |
| :------ | :------ |
| `definitionsPath` | `string` |

#### Returns

`string`[] \| ``null``

#### Defined in

[packages/bpmn-server/src/engine/Roles.ts:9](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Roles.ts#L9)

___

### roleNameProblem

▸ **roleNameProblem**(`name`): `string` \| ``null``

Why a role name can't be used, or null: a name of letters, digits, spaces, `_`, `-` or `.`, at most 64.

#### Parameters

| Name | Type |
| :------ | :------ |
| `name` | `unknown` |

#### Returns

`string` \| ``null``

#### Defined in

[packages/bpmn-server/src/engine/Roles.ts:19](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Roles.ts#L19)

___

### saveRoleNames

▸ **saveRoleNames**(`definitionsPath`, `roles`): `string`[]

Writes roles.json: the names, each once, in the order given.

#### Parameters

| Name | Type |
| :------ | :------ |
| `definitionsPath` | `string` |
| `roles` | `string`[] |

#### Returns

`string`[]

#### Defined in

[packages/bpmn-server/src/engine/Roles.ts:27](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Roles.ts#L27)

___

### runSandboxed

▸ **runSandboxed**(`values`, `body`, `options?`): `Promise`\<\{ `result`: `any` ; `back`: `any` ; `calls`: `string`[]  }\>

Runs a function body in QuickJS with `values` as its variables (JSON copies). `appServices` and `appUtils` are
there too: calling one of their methods returns undefined and is listed in `calls`, or, given `services`, runs it.
Returns the body's value and `returned` (an expression over the variables, default all of them) as JSON. Throws the
script's error, or a time-limit error. The time limit is the script's own: not what it waits for a service.

#### Parameters

| Name | Type | Description |
| :------ | :------ | :------ |
| `values` | `Record`\<`string`, `any`\> | - |
| `body` | `string` | - |
| `options` | `Object` | - |
| `options.name?` | `string` | - |
| `options.timeLimit?` | `number` | - |
| `options.memoryLimit?` | `number` | - |
| `options.log?` | (`text`: `string`) => `void` | - |
| `options.self?` | `string` | an expression: `this` in the body |
| `options.prelude?` | `string` | statements run before the body |
| `options.returned?` | `string` | an expression: what comes back of the variables |
| `options.services?` | `Object` | what calling appServices.x and appUtils.x runs |
| `options.services.appServices?` | `any` | - |
| `options.services.appUtils?` | `any` | - |

#### Returns

`Promise`\<\{ `result`: `any` ; `back`: `any` ; `calls`: `string`[]  }\>

#### Defined in

[packages/bpmn-server/src/engine/SandboxScriptHandler.ts:81](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/SandboxScriptHandler.ts#L81)

___

### showIfProblem

▸ **showIfProblem**(`text`): `string` \| ``null``

Why a condition can't be used, or null.

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `string` |

#### Returns

`string` \| ``null``

#### Defined in

[packages/bpmn-server/src/engine/ShowIf.ts:105](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ShowIf.ts#L105)

___

### showIfHolds

▸ **showIfHolds**(`text`, `scope`): `boolean`

Whether the field is there: its condition's answer; no condition, or one that doesn't parse, is yes.

#### Parameters

| Name | Type |
| :------ | :------ |
| `text` | `string` |
| `scope` | [`ShowIfScope`](interfaces/ShowIfScope.md) |

#### Returns

`boolean`

#### Defined in

[packages/bpmn-server/src/engine/ShowIf.ts:149](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ShowIf.ts#L149)

___

### showIfOf

▸ **showIfOf**(`field`): `string` \| `undefined`

A form field's `owf:showIf`, as written, or undefined. From the parsed model or the editor's moddle object.

#### Parameters

| Name | Type |
| :------ | :------ |
| `field` | `any` |

#### Returns

`string` \| `undefined`

#### Defined in

[packages/bpmn-server/src/engine/ShowIf.ts:157](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ShowIf.ts#L157)

___

### visibleFields

▸ **visibleFields**(`fields`, `scope`): `any`[]

The fields that are there, by their conditions and the data.

#### Parameters

| Name | Type |
| :------ | :------ |
| `fields` | `any`[] |
| `scope` | [`ShowIfScope`](interfaces/ShowIfScope.md) |

#### Returns

`any`[]

#### Defined in

[packages/bpmn-server/src/engine/ShowIf.ts:163](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/ShowIf.ts#L163)

___

### cloneData

▸ **cloneData**(`data`): `any`

A copy of the case's data as it was (a value that cannot be cloned is kept as it is).

#### Parameters

| Name | Type |
| :------ | :------ |
| `data` | `any` |

#### Returns

`any`

#### Defined in

[packages/bpmn-server/src/engine/Token.ts:54](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/engine/Token.ts#L54)

___

### callService

▸ **callService**(`server`, `name`, `input?`, `as?`): `Promise`\<\{ `ms`: `number`  }\>

A service by its name (`managerOf`, `hr.managerOf`), or a connector's operation (`hr/listEmployees`), called with this input and no case, as the user `as` (none: SYSTEM).

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |
| `name` | `string` |
| `input` | `Record`\<`string`, `any`\> |
| `as?` | `string` |

#### Returns

`Promise`\<\{ `ms`: `number`  }\>

#### Defined in

[packages/bpmn-server/src/server/EngineService.ts:14](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/EngineService.ts#L14)

___

### invokeDecision

▸ **invokeDecision**(`server`, `ref`, `data?`): `Promise`\<\{ `decision`: `string` = found.decision.id; `file`: `string` ; `result`: `any`  }\>

A decision of the models folder evaluated, as a business rule task does: `ref` is a file's name or a decision's id;
an add-on's by its tests' name (a policy: `LeaveApproval.policy`, `Cases.security-policy`), as the add-on says
(decisionByName). The engine's own (EngineService's invokeDecision, and a scenario's @evaluate, which runs in the engine).

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | `any` |
| `ref` | `string` |
| `data` | `Object` |

#### Returns

`Promise`\<\{ `decision`: `string` = found.decision.id; `file`: `string` ; `result`: `any`  }\>

#### Defined in

[packages/bpmn-server/src/server/EngineService.ts:61](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/EngineService.ts#L61)

___

### delegateFacts

▸ **delegateFacts**(`delegate`): `Object`

The application's delegate: its class, and the methods it defines itself (not those of bpmn-server's or bpmn-web's base).

#### Parameters

| Name | Type |
| :------ | :------ |
| `delegate` | `any` |

#### Returns

`Object`

| Name | Type |
| :------ | :------ |
| `name` | `string` \| ``null`` |
| `methods` | `string`[] |

#### Defined in

[packages/bpmn-server/src/server/EngineService.ts:70](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/EngineService.ts#L70)

___

### executionResult

▸ **executionResult**(`execution`): [`IExecutionResult`](interfaces/IExecutionResult.md)

#### Parameters

| Name | Type |
| :------ | :------ |
| `execution` | `any` |

#### Returns

[`IExecutionResult`](interfaces/IExecutionResult.md)

#### Defined in

[packages/bpmn-server/src/server/EngineService.ts:81](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/EngineService.ts#L81)

___

### engineCalls

▸ **engineCalls**(`server`): `Record`\<`string`, (...`args`: `any`[]) => `Promise`\<`any`\>\>

Everything outside the engine can ask of it, each answering data. It is the whole door, in this process or over the network:
what is not here can't be asked.

#### Parameters

| Name | Type |
| :------ | :------ |
| `server` | [`BPMNServer`](classes/BPMNServer.md) |

#### Returns

`Record`\<`string`, (...`args`: `any`[]) => `Promise`\<`any`\>\>

#### Defined in

[packages/bpmn-server/src/server/EngineService.ts:121](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/EngineService.ts#L121)

___

### startEngineService

▸ **startEngineService**(`server`, `«destructured»`): `Promise`\<`http.Server`\>

Serves `engineCalls` to the one who launched the server: POST /engine/call { method, args }, with the key in `x-engine-key`.
Private: it listens on this machine alone unless told otherwise, and no one but the host is to reach it.
`calls` adds to what can be asked (bpmn-web's tests): they run in here, and answer data as the rest do.

#### Parameters

| Name | Type | Default value |
| :------ | :------ | :------ |
| `server` | [`BPMNServer`](classes/BPMNServer.md) | `undefined` |
| `«destructured»` | `Object` | `undefined` |
| › `port?` | `number` | `3001` |
| › `host?` | `string` | `'127.0.0.1'` |
| › `key` | `string` | `undefined` |
| › `calls?` | (`server`: [`BPMNServer`](classes/BPMNServer.md)) => `Record`\<`string`, (...`args`: `any`[]) => `Promise`\<`any`\>\> | `undefined` |

#### Returns

`Promise`\<`http.Server`\>

#### Defined in

[packages/bpmn-server/src/server/EngineService.ts:263](https://github.com/bpmnServer/bpmn-server/blob/3ded4ec1df306f7a29d3b6bbc52acd0435c2c0ca/packages/bpmn-server/src/server/EngineService.ts#L263)

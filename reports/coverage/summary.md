# Test coverage

Written by `npm run test:coverage`: 2026-12-22T23:46:43.016Z, at commit 058e57c3. Tested lines ran during the tests; that does not say the tests checked them.

## The code

The server side of each package, from the suites server, scenario-coverage only (a partial run: the others' code counts as not run). The editor's browser code is not measured. The browsable report is in `coverage/` after a run.

| Package | Files | Lines | Functions | Branches |
| --- | ---: | ---: | ---: | ---: |
| bpmn-client | 17 | 76.7% | 100% | 0% |
| bpmn-mcp | 2 | 0% | 100% | 0% |
| bpmn-server | 110 | 94.7% | 90.7% | 90.2% |
| bpmn-web | 152 | 58.8% | 43.3% | 76.8% |

## The scenarios

What each model's saved scenarios reach, by the Test tab's rules: an element counts when a scenario that passed reached it. 76 of 95 models have scenarios. They ran with this report (2026-12-22T23:38:15.851Z).

| Model | Scenarios | Failed | Nodes | Flows | Not covered |
| --- | ---: | ---: | ---: | ---: | --- |
| Business Rules | 2 | 0 | 5 of 5 | 4 of 4 |  |
| Buy Used Car | 4 | 0 | 8 of 8 | 9 of 9 |  |
| Buy Used Car with Lanes | 3 | 0 | 8 of 8 | 9 of 9 |  |
| CallTask | 1 | 0 | 2 of 4 | 1 of 3 | Activity_1g1uoam, Event_1wxl4bq, Flow_0irf9tz, Flow_0qasnf8 |
| Cash Request | 2 | 0 | 7 of 7 | 6 of 6 |  |
| Complex Approval Process | 2 | 0 | 33 of 37 | 38 of 43 | Activity_18z97oo, Activity_1gk5jhf, Gateway_03v65v2, Activity_00kn6ul, Flow_1rbf43k, Flow_0fziheu, Flow_0jkr9x0, Flow_1bo5xkq, Flow_0nfxd8g |
| Error events | 8 | 0 | 28 of 28 | 22 of 22 |  |
| Event Based Gateway | 2 | 0 | 6 of 8 | 8 of 8 | event_signal, messageEvent |
| Flight Distruption | 2 | 0 | 13 of 13 | 14 of 14 |  |
| Hungry | 2 | 0 | 9 of 9 | 9 of 9 |  |
| Invoice | 7 | 0 | 10 of 14 | 10 of 13 | endEvent_managerProcess, Event_00lr1kl, Task_cancelByAdmin, StartEvent_Manager, SequenceFlow_1vs4h9e, Flow_0jtligs, Flow_17r5gaq |
| Leave Application | 1 | 0 | 6 of 9 | 5 of 8 | Event_02om8ew, Activity_1escddn, timer-event, Flow_1ef1q1u, Flow_0rvg1ym, Flow_00etx8n |
| Leave Application2 | 3 | 0 | 7 of 9 | 7 of 8 | Activity_1escddn, timer-event, Flow_00etx8n |
| Long Running Process | 1 | 0 | 6 of 6 | 4 of 4 |  |
| MsgCatch | 1 | 0 | 4 of 4 | 3 of 3 |  |
| Multi-Approval | 2 | 0 | 20 of 20 | 21 of 21 |  |
| Order on Hold | 3 | 0 | 11 of 11 | 8 of 8 |  |
| Property Insurance Claim | 1 | 0 | 5 of 9 | 4 of 8 | Task_AssessClaim, Event_PaymentConfirmed, Task_MarkSettled, EndEvent_Settled, Flow_Covered_Assign, Flow_Assess_PaymentWait, Flow_Payment_Settle, Flow_Settle_End |
| ReceiveTask | 1 | 0 | 3 of 3 | 2 of 2 |  |
| Restart | 2 | 0 | 6 of 6 | 4 of 4 |  |
| Signal | 2 | 0 | 13 of 13 | 13 of 13 |  |
| Standard Loop | 1 | 0 | 4 of 4 | 3 of 3 |  |
| SubProcess | 1 | 0 | 9 of 13 | 7 of 9 | Event_0eg36vn, Event_cancel, Event_02tmq93, Event_028rbrl, Flow_099idvs, Flow_04wphr7 |
| Trans | 3 | 0 | 20 of 23 | 15 of 17 | Event_comp_flight, Event_comp_hotel, Event_cancel_booking, Flow_0v0ewo6, Flow_0vky5lb |
| UT | 1 | 0 | 4 of 4 | 3 of 3 |  |
| UserInputDataObject | 1 | 0 | 3 of 3 | 2 of 2 |  |
| Users Vote | 1 | 0 | 6 of 10 | 5 of 9 | Activity_07nn5vf, Activity_B, Gateway_2, Event_sub_end, Flow_1f9o2vf, Flow_0djl39e, Flow_1jeu2cm, Flow_1x1fz0v |
| WebService | 1 | 0 | 3 of 3 | 2 of 2 |  |
| ad hoc | 1 | 0 | 10 of 12 | 5 of 7 | Event_0uishsm, Event_1j3vle5, Flow_1uslrr7, Flow_0y00zms |
| boundary-event | 1 | 0 | 5 of 10 | 4 of 9 | user_task, Reminder-Timer, Cancel-Message, process_request, task_2, flow_user_receive, flow_receive_end, Flow_0a5dhlj, Flow_17ss8eo, Flow_0ep8gow |
| buy-used-car | 2 | 0 | 7 of 8 | 7 of 9 | task_repair, flow_repair_gw2, flow_gw1_repair |
| employee-onboarding | 2 | 0 | 11 of 15 | 12 of 16 | enrol-leadership, grant-dev-tools, dev-ready, manager-ready, Flow_role-extras_grant-dev-tools, Flow_role-extras_enrol-leadership, Flow_grant-dev-tools_dev-ready, Flow_enrol-leadership_manager-ready |
| failing listener | 1 | 0 | 0 of 2 | 0 of 1 | start, end, Flow_1 |
| hello | 1 | 0 | 4 of 4 | 3 of 3 |  |
| leave-request | 2 | 0 | 7 of 7 | 6 of 6 |  |
| loop | 1 | 0 | 9 of 9 | 7 of 7 |  |
| loop 2 | 1 | 0 | 7 of 7 | 8 of 8 |  |
| loop1 | 1 | 0 | 9 of 9 | 6 of 6 |  |
| loop2 | 1 | 0 | 6 of 6 | 4 of 4 |  |
| messageFlow | 1 | 0 | 5 of 7 | 3 of 5 | StartEvent_1, Task_1, SequenceFlow_1ykyj20, SequenceFlow_1wtkpbe |
| msgThrow | 1 | 0 | 6 of 6 | 5 of 5 |  |
| multi-inst | 1 | 0 | 9 of 9 | 7 of 7 |  |
| multi-instanceErr | 1 | 0 | 10 of 11 | 8 of 9 | Event_01qez59, Flow_1fcbkt5 |
| multiStart | 1 | 0 | 6 of 9 | 5 of 8 | StartEvent_0tp966p, StartEvent_03f740y, StartEvent_09y5m9i, SequenceFlow_1gfmf6g, SequenceFlow_0d7mfls, SequenceFlow_1o63npk |
| scripts and services | 1 | 0 | 5 of 7 | 4 of 5 | Event_end_cancel, Event_catch_cancel, Flow_03fq1zc |
| sendTask | 1 | 0 | 4 of 4 | 3 of 3 |  |
| serviceTask | 1 | 0 | 5 of 5 | 4 of 4 |  |
| simple | 1 | 0 | 6 of 6 | 5 of 5 |  |
| t-catch-signals1 | 1 | 0 | 4 of 5 | 3 of 4 | StartEvent_1, Flow_1rzl3ui |
| t-catch-signals2 | 1 | 0 | 7 of 8 | 7 of 8 | StartEvent_1, Flow_1rzl3ui |
| t-throw-signals | 1 | 0 | 9 of 9 | 8 of 8 |  |
| test escalation level | 1 | 0 | 9 of 13 | 6 of 9 | Event_1ahd4sh, Event_15kuu3v, Activity_13jlixu, Event_0kgtnxu, Flow_1wspsdr, Flow_0xbak3s, Flow_081cahv |
| test-boundary-timer | 2 | 0 | 7 of 7 | 6 of 6 |  |
| test-catch | 1 | 0 | 6 of 6 | 5 of 5 |  |
| test-catch2 | 1 | 0 | 5 of 5 | 4 of 4 |  |
| test-concurrency | 2 | 0 | 10 of 10 | 10 of 10 |  |
| test-escalation | 2 | 0 | 10 of 10 | 8 of 8 |  |
| test-escalation2 | 1 | 0 | 5 of 13 | 3 of 10 | errorhandler, Event_1o6o4k2, Gateway_1lu1guo, Activity_correct, Event_1lr7684, Activity_raise_error, Event_1x43azn, Event_0aj41ll, Flow_1d8ccpw, Flow_10svhxa, Flow_1606zf2, Flow_0y37k10, Flow_0ujgdj5, Flow_0xn22s3, Flow_1haiaet |
| test-exclusive-gateway | 1 | 0 | 9 of 9 | 10 of 10 |  |
| test-import | 1 | 0 | 10 of 20 | 6 of 13 | Event_cancel_booking, Activity_after_trans, Activity_after_trans_cancel, Event_end, Trans1, Event_end_trans, Event_comp_flight, Event_comp_hotel, Activity_123wbxy, Event_0epqlgv, Flow_1qppfo8, Flow_0v0ewo6, Flow_0f8vmh4, Flow_0w5i569, Flow_1adnx4h, Flow_17axcuw, Flow_158r114 |
| test-onboarding | 1 | 0 | 9 of 10 | 9 of 10 | onboardingRejected, Flow_reject_end |
| test-service | 1 | 0 | 3 of 3 | 2 of 2 |  |
| test-service-input | 1 | 0 | 6 of 6 | 6 of 6 |  |
| test-throw | 1 | 0 | 7 of 7 | 6 of 6 |  |
| test-throw2 | 1 | 0 | 6 of 6 | 5 of 5 |  |
| test-wait-invoke | 1 | 0 | 5 of 5 | 4 of 4 |  |
| test_gateway1 | 1 | 0 | 15 of 16 | 17 of 19 | Activity_2_4_2, Flow_0ub0gls, Flow_110cmz7 |
| test_gateway2 | 1 | 0 | 14 of 14 | 14 of 14 |  |
| test_gateway3 | 2 | 0 | 10 of 13 | 9 of 13 | task_clean, Buy_Supplies, Event_1srpc8e, flow_gw1_clean, Flow_1kz788a, Flow_1sfiywa, Flow_07kuffb |
| test_gateway4 | 1 | 0 | 9 of 12 | 9 of 13 | T1, T2, Activity_0qpx7pq, Flow_0mp8abz, Flow_070ijsu, Flow_0owtuoq, Flow_10m3hh6 |
| test_gateway5 | 1 | 0 | 10 of 10 | 9 of 9 |  |
| timer-expression | 2 | 0 | 5 of 5 | 3 of 3 |  |
| timer-repeat | 1 | 0 | 6 of 6 | 4 of 4 |  |
| timer-sample | 1 | 0 | 4 of 4 | 3 of 3 |  |
| timer2 | 1 | 0 | 2 of 2 | 1 of 1 |  |
| timerBeforeUser | 1 | 0 | 5 of 5 | 4 of 4 |  |

Skipped, @integration (they need what is not here: a connector added on the server, the network): GitHub repository, Scenario 1.

Models with no scenarios: Buy Used Car-engine-test, Field Visit, GitHub repository, Issue 196, Issue 233, Issue 245, Issue124-1, Issue124-1A, Issue186, Issue186A, Issue193.bpmn.txt, Issue197, Issue197A.txt, Leave by Department, Policy Leave, Purchase Request, SubProcess-engine-test, boundary-event-engine-test, loop-engine-test.

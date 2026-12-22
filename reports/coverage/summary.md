# Test coverage

Written by `npm run test:coverage`: 2026-12-20T07:09:11.323Z, at commit 844600f3. Tested lines ran during the tests; that does not say the tests checked them.

## The code

The server side of each package, from all the suites. The editor's browser code is not measured. The browsable report is in `coverage/` after a run.

| Package | Files | Lines | Functions | Branches |
| --- | ---: | ---: | ---: | ---: |
| bpmn-client | 17 | 76.7% | 100% | 0% |
| bpmn-mcp | 2 | 0% | 100% | 0% |
| bpmn-server | 110 | 74.4% | 55.4% | 74.4% |
| bpmn-web | 152 | 82.4% | 11% | 65.2% |

## The scenarios

What each model's saved scenarios reach, by the Test tab's rules: an element counts when a scenario that passed reached it. 76 of 99 models have scenarios.

| Model | Scenarios | Failed | Nodes | Flows | Not covered |
| --- | ---: | ---: | ---: | ---: | --- |
| Business Rules | 2 | 2 | 0 of 5 | 0 of 4 | StartEvent_1, Activity_1jxktsd, Activity_0px5w2d, Activity_061gfg2, Event_0r9kgbc, Flow_1jn0zxy, Flow_1hdpbvm, Flow_1959fhr, Flow_1no7bl9 |
| Buy Used Car | 4 | 0 | 8 of 8 | 9 of 9 |  |
| Buy Used Car with Lanes | 3 | 0 | 8 of 8 | 9 of 9 |  |
| CallTask | 1 | 0 | 2 of 4 | 1 of 3 | Activity_1g1uoam, Event_1wxl4bq, Flow_0irf9tz, Flow_0qasnf8 |
| Cash Request | 2 | 0 | 7 of 7 | 6 of 6 |  |
| Complex Approval Process | 2 | 2 | 0 of 31 | 0 of 40 | StartEvent_1, Gateway_0gbs7z2, Gateway_1tdsxzb, Gateway_17193li, Gateway_03v65v2, Gateway_1eswbpa, Activity_18z97oo, Activity_1gk5jhf, Activity_1gw4tt4, Activity_1gn8sum, Activity_1f1t7or, Activity_1wcmz0j, Activity_1pheg12, Gateway_0ojpuz0, Gateway_0262f82, Gateway_1qskxxl, Gateway_0icgddk, Gateway_0mknkc5, Activity_1btxjnj, Activity_09gvlul, Activity_0cx8t07, Activity_0x3fp27, Gateway_0hqpn9b, Gateway_0xkzyv3, Gateway_08ht3yk, Activity_0uvbs3x, Activity_0vxl1xh, Event_0o32i9l, Activity_0kvr74a, Gateway_08ecmcz, Activity_00kn6ul, Flow_02lluax, Flow_03v4z21, Flow_0ed2xfk, Flow_1mintr6, Flow_0v43rog, Flow_088cp0m, Flow_16p2th1, Flow_0hw6rzi, Flow_1rbf43k, Flow_0fziheu, Flow_18z6g84, Flow_0cc127v, Flow_0jkr9x0, Flow_1awtitn, Flow_0pmkf86, Flow_1bo5xkq, Flow_09t0lvm, Flow_099vodp, Flow_16l2bar, Flow_0b8w3ms, Flow_0p91i29, Flow_070ba4z, Flow_1o6l9s5, Flow_148fl3z, Flow_0nfxd8g, Flow_0ts21td, Flow_1lj8ufn, Flow_0rqdpzv, Flow_1men2zn, Flow_0jkm3wc, Flow_0k4i1zi, Flow_0i6u84z, Flow_1tgnpt9, Flow_0mqowzd, Flow_1w6zm2a, Flow_1l8uswf, Flow_04wi3g6, Flow_0qopr13, Flow_1y6hj4j, Flow_0p5vyb3 |
| Error events | 8 | 0 | 28 of 28 | 22 of 22 |  |
| Event Based Gateway | 2 | 0 | 8 of 8 | 8 of 8 |  |
| Flight Distruption | 2 | 0 | 13 of 13 | 14 of 14 |  |
| GitHub repository | 1 | 1 | 0 of 5 | 0 of 3 | Asked, GetRepo, NoSuchRepo, Done, NotFound, toGet, toDone, toNotFound |
| Hungry | 2 | 0 | 9 of 9 | 9 of 9 |  |
| Invoice | 7 | 1 | 13 of 13 | 12 of 12 |  |
| Leave Application | 1 | 0 | 6 of 9 | 5 of 8 | Event_02om8ew, Activity_1escddn, timer-event, Flow_1ef1q1u, Flow_0rvg1ym, Flow_00etx8n |
| Leave Application2 | 3 | 3 | 0 of 9 | 0 of 8 | StartEvent_1, Request, Approve, Event_02om8ew, Event_1qg3mz1, Gateway_1kqewfd, Activity_1escddn, timer-event, Activity_1rx1txe, Flow_1ig8mx7, Flow_0xa1hl7, Flow_1my72g7, Flow_1un6mui, Flow_1ufmnuh, Flow_1ef1q1u, Flow_0rvg1ym, Flow_00etx8n |
| Long Running Process | 1 | 1 | 0 of 6 | 0 of 4 | StartEvent_1, Event_0i3zqoy, Activity_1xv67k3, Event_111exq5, Activity_0hpr7zr, Event_1kpurdg, Flow_0brrqnn, Flow_10usgh2, Flow_1ab97k8, Flow_0l2sf5v |
| MsgCatch | 1 | 1 | 0 of 4 | 0 of 3 | StartEvent_1w66wpl, catch_msg2, throw_confirm1, EndEvent_05lvru6, SequenceFlow_1t6mugs, SequenceFlow_1oglfsj, SequenceFlow_0jklb80 |
| Multi-Approval | 2 | 2 | 0 of 20 | 0 of 21 | StartEvent_1, Activity_1lg7box, Event_0xgks6j, Activity_0c3e5km, Event_1okfyie, Event_1wyu33h, Activity_19dwlw0, Activity_1933u7m, Activity_0kwhbk9, Gateway_0jvx355, Gateway_04swq36, Gateway_0mhsdzq, Gateway_000w0l0, Activity_0gti5wn, Activity_1i7eqt9, Activity_0eimdk4, Event_0u3u3xv, Activity_01735pj, Activity_0wk3rin, Event_0pw9ww4, Flow_0bqvsa8, Flow_1hozf68, Flow_1ceebqu, Flow_1go9te0, Flow_1sq88vb, Flow_0a9wf0h, Flow_03g004f, Flow_0x0gkkz, Flow_0vmdi4t, Flow_0jefexl, Flow_0e3n50k, Flow_0kqcowx, Flow_09r3p19, Flow_0vaays7, Flow_0epaz0e, Flow_1ywlhpz, Flow_09is5g6, Flow_1d6gfix, Flow_04xtu14, Flow_1hfhbki, Flow_1g27o2b |
| Property Insurance Claim | 1 | 0 | 5 of 9 | 4 of 8 | Task_AssessClaim, Event_PaymentConfirmed, Task_MarkSettled, EndEvent_Settled, Flow_Covered_Assign, Flow_Assess_PaymentWait, Flow_Payment_Settle, Flow_Settle_End |
| ReceiveTask | 1 | 1 | 0 of 3 | 0 of 2 | StartEvent_1, Event_07mfomy, Activity_0plk674, Flow_1p5ov43, Flow_0wcuilq |
| Restart | 2 | 0 | 6 of 6 | 4 of 4 |  |
| Signal | 2 | 2 | 0 of 13 | 0 of 13 | Gateway_1ch8c0y, StartEvent_1, Activity_0qilwzd, Event_0ttr7jq, Activity_1j0jypn, Event_16fgf0n, Activity_0h61osn, Event_1oat3ky, Gateway_01cljh1, Event_10xb9uo, Event_1pl691z, Event_0ih0dy6, Activity_1qc2lbd, Flow_1dli7j0, Flow_138zj5i, Flow_0igq537, Flow_1rp8y0x, Flow_1jwaeax, Flow_0lfvzqb, Flow_1halgts, Flow_05qtzob, Flow_1n5s7lt, Flow_1nh7yuy, Flow_1r0f98u, Flow_0nmpjg1, Flow_0v6qw4d |
| Standard Loop | 1 | 1 | 0 of 4 | 0 of 3 | StartEvent_1, Activity_0d5v1gg, Activity_1fk73pm, Event_1n7z8rm, Flow_1kt7hgv, Flow_1a2tuhy, Flow_1cqygaz |
| SubProcess | 1 | 1 | 0 of 13 | 0 of 9 | StartEvent_0wntki2, task_subProcess, sub_StartEvent, sub_endEvent, sub_task_1, sub_usertask_2, Task_design, EndEvent_08zhy2j, Activity_0hrqkhp, Event_0eg36vn, Event_cancel, Event_02tmq93, Event_028rbrl, SequenceFlow_1811kcu, SequenceFlow_0x4vp34, SequenceFlow_1e6hdeg, SequenceFlow_129vlnl, SequenceFlow_0664zm3, Flow_1dt9jvl, Flow_1qkp3z8, Flow_099idvs, Flow_04wphr7 |
| Trans | 3 | 3 | 0 of 23 | 0 of 17 | Trans1, Event_start_trans, Event_end_trans, Event_comp_flight, Event_comp_hotel, Activity_cancelFlight, Event_raise_errr_trans, Activity_confirm, Activity_bookFlight, Activity_bookHotel, Activity_123wbxy, Event_throwCancel, Activity_cancelHotel, Gateway_1iyjace, Event_error_catcher, Activity_after_trans, Event_end_error, StartEvent_1, Event_catch_cancel, Activity_after_trans_cancel, Event_cancel_booking, Gateway_1i9ewti, Event_end, Flow_1qppfo8, Flow_1psyauy, Flow_0v0ewo6, Flow_1evoeag, Flow_0f8vmh4, Flow_0ru2znn, Flow_0uwdaa3, Flow_0pwckwh, Flow_158r114, Flow_0fhzks0, Flow_10x958v, Flow_06hozjk, Flow_12fktou, Flow_14xsiu6, Flow_0vky5lb, Flow_1lm1ons, Flow_0xoiuoo |
| UT | 1 | 1 | 0 of 4 | 0 of 3 | StartEvent_1, Activity_093ctfm, Event_02qi62m, Activity_0z979th, Flow_1h3q4vw, Flow_1mg14wu, Flow_1wlo6yp |
| UserInputDataObject | 1 | 1 | 0 of 3 | 0 of 2 | StartEvent_0xrdlwp, Event_19kd4gd, Activity_04ihtpv, Flow_18btbov, Flow_0fpfpwn |
| Users Vote | 1 | 1 | 0 of 10 | 0 of 9 | StartEvent_1, Activity_07nn5vf, Event_sub_start, Activity_A, Activity_B, Gateway_2, Gateway_1, Event_sub_end, Event_End, Event_Escalation, Flow_0sgxmxn, Flow_00j772l, Flow_175h3ys, Flow_0by0ghj, Flow_1f9o2vf, Flow_0djl39e, Flow_1jeu2cm, Flow_1x1fz0v, Flow_0y39bfj |
| WebService | 1 | 1 | 0 of 3 | 0 of 2 | StartEvent_1, Event_0u2uwtq, Activity_1uty3n6, Flow_01uaxfv, Flow_04aacte |
| ad hoc | 1 | 0 | 11 of 12 | 6 of 7 | Event_1j3vle5, Flow_0y00zms |
| boundary-event | 1 | 0 | 6 of 10 | 4 of 9 | Reminder-Timer, Cancel-Message, process_request, task_2, flow_user_receive, flow_receive_end, Flow_0a5dhlj, Flow_17ss8eo, Flow_0ep8gow |
| buy-used-car | 2 | 2 | 0 of 8 | 0 of 9 | task_clean, gateway_2, task_repair, task_Drive, gateway_1, Event_19ebav7, task_Buy, StartEvent_158yep3, flow_start_buy, flow_buy_gw, flow_gw1_clean, flow_clean_gw2, flow_repair_gw2, flow_gw1_gw2, flow_gw2_drive, flow_gw1_repair, flow_drive_end |
| employee-onboarding | 2 | 0 | 11 of 15 | 11 of 16 | enrol-leadership, grant-dev-tools, dev-ready, manager-ready, Flow_provision-accounts_provisioned, Flow_role-extras_grant-dev-tools, Flow_role-extras_enrol-leadership, Flow_grant-dev-tools_dev-ready, Flow_enrol-leadership_manager-ready |
| failing listener | 1 | 1 | 0 of 2 | 0 of 1 | start, end, Flow_1 |
| hello | 1 | 1 | 0 of 4 | 0 of 3 | Start, Greet, Read, End, Flow_1, Flow_2, Flow_3 |
| leave-request | 2 | 2 | 0 of 7 | 0 of 6 | Requested, Submit, LongLeave, Approve, AutoApprove, Approved, AutoApproved, ToSubmit, ToGateway, ToApprove, ToAutoApprove, ToApproved, ToAutoApproved |
| loop | 1 | 1 | 0 of 9 | 0 of 7 | StartEvent_1ohx91b, script_task, service_task, Event_0bf16wv, Event_0m985mm, SubProcess, Event_0an0xl3, Event_1j62ljq, Sub_script, Flow_0s8ghrk, Flow_0xpjff0, Flow_18xinq3, Flow_1qyp7h6, Flow_0ez1frs, Flow_09jx33a, Flow_0yr8zl8 |
| loop 2 | 1 | 1 | 0 of 7 | 0 of 8 | Activity_046mi5n, Activity_0mkzuuo, Activity_1ifvldg, Gateway_0bmvpa6, StartEvent_1, Event_02zdzdq, Gateway_0x6f6j1, Flow_14f81o6, Flow_05b5c24, Flow_0ga9d1i, Flow_126d3la, Flow_1ftwo4t, Flow_1y9cvzs, Flow_1qmj85a, Flow_0q71nzc |
| loop1 | 1 | 1 | 0 of 9 | 0 of 6 | StartEvent_1, Event_09xuxyt, Activity_0mzmj08, Event_143uaru, Event_0ygnxva, Activity_18dzrjx, Event_0j6hydw, Event_08wtvbc, Activity_1qe2z25, Flow_10t4k8w, Flow_0z980hn, Flow_0aw9d19, Flow_1h9kmw7, Flow_1qv6q76, Flow_1wv8m8i |
| loop2 | 1 | 0 | 6 of 6 | 4 of 4 |  |
| messageFlow | 1 | 1 | 0 of 7 | 0 of 5 | EndEvent_second, StartEvent_2, Task_3, StartEvent_1, Task_1, EndEvent_prime, Task_2, SequenceFlow_1rseeb3, SequenceFlow_1gtrqla, SequenceFlow_1ykyj20, SequenceFlow_1wtkpbe, SequenceFlow_0zb21aa |
| msgThrow | 1 | 1 | 0 of 6 | 0 of 5 | EndEvent_016qedv, event_catch_confirm2, throw_msg1, event_throw_msg2, catch_confirm1, StartEvent_1, SequenceFlow_0bi5abv, SequenceFlow_0011qnj, SequenceFlow_0eersm2, SequenceFlow_0v5dt2n, SequenceFlow_0t3k59u |
| multi-inst | 1 | 1 | 0 of 9 | 0 of 7 | StartEvent_1, Activity_provide, Event_end, department, Event_startsub, Event_endsub, Activity_vote, Activity_read, Activity_summary, Flow_1l3c0w1, Flow_05e3vg6, Flow_0m5apq3, Flow_0ri93gq, Flow_1umlt4b, Flow_0gxv496, Flow_1ly2dyb |
| multi-instanceErr | 1 | 1 | 0 of 11 | 0 of 9 | StartEvent_1, Activity_1aw4w97, Event_1jag0kh, Activity_1mx9fl7, department, Event_03fca9f, Event_1w1p344, Activity_1olobi3, Activity_1waffa0, Gateway_0de07tv, Event_01qez59, Flow_1ly2dyb, Flow_1umlt4b, Flow_0ri93gq, Flow_0exycdh, Flow_0xopgyp, Flow_192384q, Flow_0hsbjmb, Flow_1pxwrcn, Flow_1fcbkt5 |
| multiStart | 1 | 1 | 0 of 9 | 0 of 8 | StartEvent_0tp966p, Event_0bf16wv, service_task, Gateway_0zsz6ak, script_task, Gateway_0ibniua, StartEvent_1ohx91b, StartEvent_03f740y, StartEvent_09y5m9i, Flow_0xpjff0, SequenceFlow_1gfmf6g, SequenceFlow_0d7mfls, Flow_0s8ghrk, SequenceFlow_1o63npk, Flow_0xht1rv, Flow_02ah0if, Flow_1uuua2x |
| scripts and services | 1 | 1 | 0 of 7 | 0 of 5 | StartEvent_0iay4ar, scriptTask, serviceTask, sendTask, Event_end, Event_end_cancel, Event_catch_cancel, Flow_159xzcz, Flow_0at2lca, Flow_1d90han, Flow_03fq1zc, Flow_01uwog7 |
| sendTask | 1 | 1 | 0 of 4 | 0 of 3 | StartEvent_1, Activity_0bl4lv9, Event_1jjxjld, Activity_0msx103, Flow_1ppqdrl, Flow_0bqavae, Flow_0qpyqwk |
| serviceTask | 1 | 1 | 0 of 5 | 0 of 4 | EndEvent_07q3k5v, Task_0xh2iwa, Activity_00ticbc, Task_1gpov6r, StartEvent_1, SequenceFlow_0lo0xqi, SequenceFlow_1q1veva, SequenceFlow_0cr3d6e, Flow_0xs04ww |
| simple | 1 | 1 | 0 of 6 | 0 of 5 | startEvent1, task1, task2, endEvent1, Gateway_1rptiy6, Activity_0df0iuv, flow2, flow3, flow1, Flow_1spobrl, Flow_1oxlr51 |
| t-catch-signals1 | 1 | 1 | 0 of 5 | 0 of 4 | Event_0l8efkv, StartEvent_1, Activity_0j772hc, Event_0c5xml3, Event_0f5gkmt, Flow_1rzl3ui, Flow_0ex807n, Flow_0kfjhvf, Flow_1u7k3fy |
| t-catch-signals2 | 1 | 1 | 0 of 8 | 0 of 8 | Event_0l8efkv, StartEvent_1, Gateway_16wv64o, Event_1s5dbgp, Gateway_1jftxsb, Activity_0j772hc, Event_0f5gkmt, Event_0c5xml3, Flow_1rzl3ui, Flow_0ex807n, Flow_07bbqtm, Flow_13thkt9, Flow_1osvtl9, Flow_130azly, Flow_04d7drc, Flow_0llcvra |
| t-throw-signals | 1 | 1 | 0 of 9 | 0 of 8 | Activity_0e7kv35, StartEvent_1, Event_07suegq, Event_14e4p87, Event_190dv7t, Event_1cb4pzi, Event_1caeuws, Event_029t7ee, Event_097goil, Flow_1plxf7i, Flow_0cdf82b, Flow_0uncxrt, Flow_18sqtjr, Flow_12vwsi3, Flow_1w9irs2, Flow_1sbizfa, Flow_09og6lr |
| test escalation level | 1 | 1 | 0 of 13 | 0 of 9 | StartEvent_1, Activity_066mxja, Event_1hmyoao, Activity_0j0cj0l, Event_0btnuzy, Event_1gdt347, Activity_1lmruof, Event_13q739u, Event_1ahd4sh, Event_15kuu3v, Activity_13jlixu, Event_0n55ro5, Event_0kgtnxu, Flow_19bx2vj, Flow_1bx7yp2, Flow_1wspsdr, Flow_0krf9dl, Flow_15zsthk, Flow_0bvc5r2, Flow_07ljwkz, Flow_0xbak3s, Flow_081cahv |
| test-boundary-timer | 2 | 2 | 0 of 7 | 0 of 6 | StartEvent_1, UT1, Activity_1wqv90b, UT2, Event_0cpyfc4, Activity_1pah88b, Event_wait1, Flow_4, Flow_0k7nlx3, Flow_0i4t6ff, Flow_04687rr, Flow_0a7bmrl, Flow_0c14h39 |
| test-catch | 1 | 1 | 0 of 6 | 0 of 5 | StartEvent_1, Event_1jxticj, Event_0rb320g, Event_0m0xe67, Event_1d1ctka, Event_1o4h7vy, Flow_05fc7p8, Flow_0deaukg, Flow_0d04skv, Flow_1itzdhz, Flow_07tjqvd |
| test-catch2 | 1 | 1 | 0 of 5 | 0 of 4 | welcome_guest, test_msg_catch_start, stay_period, check_out, test_msg_catch_end, Flow_0zw279a, Flow_0wxabew, Flow_08kw2ja, Flow_059u8la |
| test-concurrency | 2 | 2 | 0 of 10 | 0 of 10 | Gateway_0nbncf1, StartEvent_1, Event_0ln5o7o, Event_1ksidd8, UserLong, UserShort, Gateway_0wnqxtv, Activity_1h6j92e, Activity_0cmyj4z, Event_0ofhk6b, Flow_0d5rf71, Flow_0j6v1nl, Flow_07jtp89, Flow_0y711rn, Flow_02fl7z0, Flow_0h9prqp, Flow_0guri97, Flow_19l0swf, Flow_1u0e60s, Flow_0aps3ux |
| test-escalation | 2 | 2 | 0 of 10 | 0 of 8 | StartEvent_1, Activity_097d22s, Event_startSub, Event_endsub, Event_throw_escalation, Activity_userTask1, Event_catch_escalation, Gateway_08psqmz, Event_end, Activity_11tr5am, Flow_08krmot, Flow_0hv7t28, Flow_1q4rtfj, Flow_1kxyqvp, Flow_01z9e2g, Flow_1djz0p4, Flow_18tca3a, Flow_0s15d5j |
| test-escalation2 | 1 | 1 | 0 of 13 | 0 of 10 | teacheracknowledge, StartEvent_1, errorhandler, Event_1o6o4k2, Gateway_1lu1guo, Activity_correct, tryerror, Event_1lr7684, Activity_raise_error, Event_1x43azn, Event_0aj41ll, Event_1lzqbrc, Activity_0jsh4sw, Flow_1d8ccpw, Flow_10svhxa, Flow_1606zf2, Flow_0y37k10, Flow_1pg0fnn, Flow_0i8h61u, Flow_0ujgdj5, Flow_0xn22s3, Flow_1haiaet, Flow_0epng1n |
| test-exclusive-gateway | 1 | 1 | 0 of 9 | 0 of 10 | StartEvent_1, Activity_1faqlgg, Activity_02y07d5, Activity_03fpt80, Gateway_0cpbe5l, Activity_19ftcxo, Activity_1fem76t, Event_1a8ycn0, Gateway_1dyr0tt, Flow_0b5wj1j, Flow_1fc7qiq, Flow_0tj16xj, Flow_1rodujh, Flow_17cyi7z, Flow_02metuk, Flow_1hzbraa, Flow_0v8j0tj, Flow_02pdl48, Flow_1cqn58a |
| test-import | 1 | 1 | 0 of 20 | 0 of 13 | StartEvent_1, Event_cancel_booking, Activity_after_trans, Activity_after_trans_cancel, Event_end_error, Event_end, Trans1, Event_start_trans, Activity_1oflv3r, Event_end_trans, Event_comp_flight, Event_comp_hotel, Activity_1il1veo, Activity_bookFlight, Activity_cancelFlight, Event_raise_errr_trans, Activity_1r00y1z, Activity_123wbxy, Event_error_catcher, Event_0epqlgv, Flow_1qppfo8, Flow_1psyauy, Flow_0v0ewo6, Flow_1evoeag, Flow_0f8vmh4, Flow_0w5i569, Flow_0wr2wqs, Flow_1adnx4h, Flow_0ru2znn, Flow_0uwdaa3, Flow_0pwckwh, Flow_17axcuw, Flow_158r114 |
| test-onboarding | 1 | 0 | 9 of 10 | 9 of 10 | onboardingRejected, Flow_reject_end |
| test-service | 1 | 1 | 0 of 3 | 0 of 2 | StartEvent_1, Event_0w6ppgs, Activity_1xeb3js, Flow_0155hg3, Flow_132y35p |
| test-service-input | 1 | 1 | 0 of 6 | 0 of 6 | StartEvent_1, Gateway_0tlpjq4, Gateway_10vdgx2, Event_1f48ggo, service1, service2, Flow_0ubsmll, Flow_0sbm14h, Flow_07ak0nf, Flow_0o5hffr, Flow_0rf2jum, Flow_0n1oxht |
| test-throw | 1 | 1 | 0 of 7 | 0 of 6 | StartEvent_1, Event_1c2n6uf, Event_0a86ryr, Event_0q2bctn, Event_0mdlpc9, Event_1p5nwvf, Event_0sdcy6p, Flow_1u4s7n3, Flow_1pr1ix0, Flow_07cd6v6, Flow_0lh7tyb, Flow_0ssnujb, Flow_0kolke2 |
| test-throw2 | 1 | 1 | 0 of 6 | 0 of 5 | Event_04d5bzt, start_test_msg_throw, pick_hotel, end_test_msg_throw, request_review, hotel_stay_end, Flow_0o8o9p2, Flow_0k2hqc7, Flow_0mnkxzq, Flow_1psk1k8, Flow_06l4doj |
| test-wait-invoke | 1 | 1 | 0 of 5 | 0 of 4 | StartEvent_1, Event_0l6l5t8, Activity_0z113lq, Activity_1ato99x, Activity_1vjncec, Flow_0k3y0yj, Flow_07ku9dq, Flow_0pgikvx, Flow_0656hfp |
| test_gateway1 | 1 | 1 | 0 of 16 | 0 of 19 | Event_0l04zdk, Activity_2_1, Activity_2_2, Gateway_1, Activity_2_3, Activity_3, Activity_1, StartEvent_1, Gateway_4, Activity_2_4_1, Gateway_2, Gateway_3, Activity_2_4_2, Activity_4, Gateway_5, Event_1qptq2d, Flow_1xl4hqf, Flow_0l1gnu7, Flow_2_G4, Flow_0ytpqbo, Flow_1mpdouv, Flow_1_G4, Flow_to_act3, Flow_0z8mxn1, Flow_0m1mz5r, Flow_07gtiyg, Flow_0ub0gls, Flow_0stsdn2, Flow_110cmz7, Flow_g3_g4, Flow_1vvrwlq, Flow_3_G4, Flow_0ao1vrb, Flow_1829q78, Flow_1t9e8of |
| test_gateway2 | 1 | 1 | 0 of 14 | 0 of 14 | Event_0l04zdk, Activity_2_1, Gateway_1, Activity_3, Activity_1, StartEvent_1, Gateway_4, Sub-process, Event_17qhwyn, Activity_2_4_1, Activity_2_4_2, Gateway_3, Gateway_2, Event_0c1s50h, Flow_1xl4hqf, Flow_1mpdouv, Flow_1_G4, Flow_to_act3, Flow_0z8mxn1, Flow_1vvrwlq, Flow_from_sub, Flow_to_sub, Flow_0n28gzd, Flow_1t5sqib, Flow_103k182, Flow_0yvtafk, Flow_025rlsi, Flow_0e7dug7 |
| test_gateway3 | 2 | 2 | 0 of 13 | 0 of 13 | task_clean, task_repair, gateway_1, Event_19ebav7, task_Drive, gateway_2, Buy_Supplies, task_Buy, Event_1srpc8e, StartEvent_158yep3, Event_1nxart2, Get_Ready, Event_0xmjdgl, flow_start_buy, flow_buy_gw, flow_gw1_clean, flow_repair_gw2, flow_gw2_drive, flow_gw1_repair, flow_drive_end, Flow_g1_g2, Flow_1kz788a, Flow_1sfiywa, Flow_07kuffb, Flow_05hhk2p, Flow_10wgdzt |
| test_gateway4 | 1 | 1 | 0 of 12 | 0 of 13 | StartEvent_1, R1, R2, T1, T2, Gateway_08h9shm, Gateway_0gbzbip, Event_12xbecf, Activity_0prnt3u, Activity_0qpx7pq, Gateway_2, Gateway_1, Flow_0lgobif, Flow_0wwd6xw, Flow_0akd69d, Flow_1b3myy6, Flow_15g8vur, Flow_1c0cxh4, Flow_0mp8abz, Flow_070ijsu, Flow_111zusy, Flow_0owtuoq, Flow_0qdztva, Flow_10m3hh6, Flow_10u91mi |
| test_gateway5 | 1 | 1 | 0 of 10 | 0 of 9 | StartEvent_1, department, Event_0eaj5m6, Gateway_1wf6d9o, Gateway_1jwui8m, Event_1b19bas, Activity_1m6hqy8, Activity_19lw23s, Event_0971m83, Activity_1uh26d0, Flow_1ebw8v1, Flow_1haoj9i, Flow_0s0258g, Flow_14qxnbx, Flow_0iiyg0x, Flow_0hwtzyb, Flow_0mvzcjb, Flow_1o3evbv, Flow_0dtv8bm |
| timer-expression | 2 | 2 | 0 of 5 | 0 of 3 | StartEvent_1, Event_0gknofg, Activity_0cijuru, Event_0hx26qc, Activity_1sb18f9, Flow_0e9q2d8, Flow_17rfycc, Flow_1akv9q1 |
| timer-repeat | 1 | 1 | 0 of 6 | 0 of 4 | StartEvent_1, Activity_1fpjmlq, Activity_0scnn45, Event_0ppt5fw, Event_13eeake, Activity_00qabv3, Flow_1qr8vog, Flow_10x7hjx, Flow_0rnkjn3, Flow_0nzxls9 |
| timer-sample | 1 | 1 | 0 of 4 | 0 of 3 | StartEvent_09in9bz, Event_timer, Event_end, Activity_03i6maz, Flow_07jc6tg, Flow_1sg7v2d, Flow_1nku8og |
| timer2 | 1 | 1 | 0 of 2 | 0 of 1 | StartEvent_1, Event_0nhgjxv, Flow_1esa9hz |
| timerBeforeUser | 1 | 1 | 0 of 5 | 0 of 4 | StartEvent_09in9bz, Activity_03i6maz, Event_04w6u9w, Activity_0aftsbf, Event_17lwglu, Flow_07jc6tg, Flow_1sg7v2d, Flow_1gmqc6x, Flow_0t1k878 |

### Scenarios that failed

- **Business Rules**, The defaults: conditional approval, a tenth of the income: Cannot read properties of undefined (reading 'remove')
- **Business Rules**, A high score and income: approved: Cannot read properties of undefined (reading 'remove')
- **Complex Approval Process**, The executive first, then risk, the treasury head, and every final approver: Cannot read properties of undefined (reading 'remove')
- **Complex Approval Process**, Finance's two approvals first: the other first-stage branches are cancelled: Cannot read properties of undefined (reading 'remove')
- **GitHub repository**, Scenario 1: Starting failed: No connector 'github'
- **Invoice**, Paid in Full: Cannot read properties of undefined (reading 'remove')
- **Leave Application2**, Approved, then processed: Cannot read properties of undefined (reading 'remove')
- **Leave Application2**, Rejected: the process ends: Cannot read properties of undefined (reading 'remove')
- **Leave Application2**, More information required: back to the request: Cannot read properties of undefined (reading 'remove')
- **Long Running Process**, All four hundred rounds run to the end: Cannot read properties of undefined (reading 'remove')
- **MsgCatch**, Waits for msg2, then ends: Cannot read properties of undefined (reading 'remove')
- **Multi-Approval**, Path to B: Cannot read properties of undefined (reading 'remove')
- **Multi-Approval**, Path to Flow: Treasury → Gateway_04swq36: Cannot read properties of undefined (reading 'remove')
- **ReceiveTask**, The receive task waits, then is received: Cannot read properties of undefined (reading 'remove')
- **Signal**, The three tasks done, the parallel branch ends; Cancel ? still waits: Cannot read properties of undefined (reading 'remove')
- **Signal**, Cancel throws the signal; the tasks' boundary events end the instance: Cannot read properties of undefined (reading 'remove')
- **Standard Loop**, Two rounds done, the loop ends early: Cannot read properties of undefined (reading 'remove')
- **SubProcess**, The campaign designed, each client followed up, then finalized: Cannot read properties of undefined (reading 'remove')
- **Trans**, Confirmed: processed, then the final check succeeds: Cannot read properties of undefined (reading 'remove')
- **Trans**, An error in the transaction: caught on it, the process ends: Cannot read properties of undefined (reading 'remove')
- **Trans**, Cancelled: the cancellation is processed: Cannot read properties of undefined (reading 'remove')
- **UT**, Both done: Cannot read properties of undefined (reading 'remove')
- **UserInputDataObject**, The task done with its input: Cannot read properties of undefined (reading 'remove')
- **Users Vote**, Every user is asked; the first vote escalates: Cannot read properties of undefined (reading 'remove')
- **WebService**, The call answers: Cannot read properties of undefined (reading 'remove')
- **buy-used-car**, Nothing to clean: straight to driving: Cannot read properties of undefined (reading 'remove')
- **buy-used-car**, Cleaning needed: Cannot read properties of undefined (reading 'remove')
- **failing listener**, a failing process listener fails the start: Cannot read properties of undefined (reading 'remove')
- **hello**, A greeting for the name given: Cannot read properties of undefined (reading 'remove')
- **leave-request**, Three days: approved automatically: Cannot read properties of undefined (reading 'remove')
- **leave-request**, Eight days: a manager approves; staff can not: Cannot read properties of undefined (reading 'remove')
- **loop**, Every round runs, and both ends are reached: Cannot read properties of undefined (reading 'remove')
- **loop 2**, Path to Parallel: Cannot read properties of undefined (reading 'remove')
- **loop1**, nested loops key their items outer.inner: Cannot read properties of undefined (reading 'remove')
- **messageFlow**, The task done, both pools end: Cannot read properties of undefined (reading 'remove')
- **msgThrow**, Each confirmation it waits for, in turn: Cannot read properties of undefined (reading 'remove')
- **multi-inst**, Each department votes: Cannot read properties of undefined (reading 'remove')
- **multi-instanceErr**, The one department votes: Cannot read properties of undefined (reading 'remove')
- **multiStart**, Every round runs: Cannot read properties of undefined (reading 'remove')
- **scripts and services**, Every round runs, then the send task: Cannot read properties of undefined (reading 'remove')
- **sendTask**, The send task and the service task run: Cannot read properties of undefined (reading 'remove')
- **serviceTask**, add, add with a listener's input, then service1: Cannot read properties of undefined (reading 'remove')
- **simple**, The tasks run through to the end: Cannot read properties of undefined (reading 'remove')
- **t-catch-signals1**, Signal-103 arrives: Cannot read properties of undefined (reading 'remove')
- **t-catch-signals2**, Both arrive: Cannot read properties of undefined (reading 'remove')
- **t-throw-signals**, Both signals thrown; after the wait, the rest: Cannot read properties of undefined (reading 'remove')
- **test escalation level**, All four tasks done, every level ends: Cannot read properties of undefined (reading 'remove')
- **test-boundary-timer**, RT1 done in time: Cannot read properties of undefined (reading 'remove')
- **test-boundary-timer**, The timer first: RT1 is cancelled: Cannot read properties of undefined (reading 'remove')
- **test-catch**, The timers and msg2, then the end: Cannot read properties of undefined (reading 'remove')
- **test-catch2**, Welcome, stay, check out: Cannot read properties of undefined (reading 'remove')
- **test-concurrency**, Both branches done: Cannot read properties of undefined (reading 'remove')
- **test-concurrency**, STOP ends the process: Cannot read properties of undefined (reading 'remove')
- **test-escalation**, No escalation: the subprocess ends and so does the process: Cannot read properties of undefined (reading 'remove')
- **test-escalation**, Escalated: the follow-up task too: Cannot read properties of undefined (reading 'remove')
- **test-escalation2**, The escalation goes to the event subprocess, not to the error boundary event: Cannot read properties of undefined (reading 'remove')
- **test-exclusive-gateway**, UT2 done first: ST2 runs and the process ends: Cannot read properties of undefined (reading 'remove')
- **test-import**, The transaction's error ends the process: Cannot read properties of undefined (reading 'remove')
- **test-service**, The service runs: Cannot read properties of undefined (reading 'remove')
- **test-service-input**, Both run with their input: Cannot read properties of undefined (reading 'remove')
- **test-throw**, Each confirmation in turn: Cannot read properties of undefined (reading 'remove')
- **test-throw2**, The stay ends; the review is requested: Cannot read properties of undefined (reading 'remove')
- **test-wait-invoke**, The task done, both services run: Cannot read properties of undefined (reading 'remove')
- **test_gateway1**, Every branch done, the join goes on to Activity_3: Cannot read properties of undefined (reading 'remove')
- **test_gateway2**, The task and both of the subprocess's tasks, then Activity_3: Cannot read properties of undefined (reading 'remove')
- **test_gateway3**, Neither cleaning nor repairs: the default way to Drive: Cannot read properties of undefined (reading 'remove')
- **test_gateway3**, Repairs only: Cannot read properties of undefined (reading 'remove')
- **test_gateway4**, R1 done first goes on to the next task: Cannot read properties of undefined (reading 'remove')
- **test_gateway5**, A vote other than true counts a cycle and asks again: Cannot read properties of undefined (reading 'remove')
- **timer-expression**, The task done: Cannot read properties of undefined (reading 'remove')
- **timer-expression**, The reminder fires; the task still waits: Cannot read properties of undefined (reading 'remove')
- **timer-repeat**, A reminder, then the task done: Cannot read properties of undefined (reading 'remove')
- **timer-sample**, The inputs added, then the timer: Cannot read properties of undefined (reading 'remove')
- **timer2**, The timer waits, then fires: Cannot read properties of undefined (reading 'remove')
- **timerBeforeUser**, After the timer, the user task: Cannot read properties of undefined (reading 'remove')

Models with no scenarios: BusinessRules, Buy Used Car-engine-test, Issue 196, Issue 233, Issue 245, Issue124-1, Issue124-1A, Issue124.bpmn, Issue186, Issue186A, Issue193.bpmn.txt, Issue197, Issue197A.txt, Multi-level-Approval, Signal.bpmn, SubProcess-engine-test, boundary-event-engine-test, loop-engine-test, multi-inst.bpmn, pizza store example, test-system-crash, timer1, track-claim.bpmn.

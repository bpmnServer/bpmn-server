Feature: test-exclusive-gateway
  A service task, then three user tasks in parallel, merged by an exclusive gateway: each branch passes the merge by
  itself (BPMN), so ST2 runs once for each task done (before 3.8 the first went on and the others were cancelled).

  Scenario: UT2 done first: ST2 runs; the others still wait, and each runs ST2 again when done; then the process ends
    Given user:tester @login
    When @start process:test-exclusive-gateway as :i
    Then @check :i passed element:Activity_1faqlgg with status "end"
    When @invoke element:Activity_02y07d5 in :i
    Then @check :i passed element:Activity_1fem76t with status "end"
      And @check :i last element:Activity_03fpt80 status is "wait"
      And @check :i last element:Activity_19ftcxo status is "wait"
      And @check :i status is "running"
    When @invoke element:Activity_03fpt80 in :i
      And @invoke element:Activity_19ftcxo in :i
    Then @check :i has 3 items of element:Activity_1fem76t with status "end"
      And @check :i status is "end"

Feature: test_gateway4
  Two reviews in parallel, each with a one-minute timer, merged by an exclusive gateway: each review passes the merge
  by itself as it ends (BPMN; before 3.8 the first to arrive went on and the other was cancelled).

  Scenario: R1 done first goes on to the next task; R2 still waits, and passes the merge when done
    Given user:tester @login
    When @start process:test_gateway4 as :i
    Then @check :i last element:R1 status is "wait"
      And @check :i last element:R2 status is "wait"
    When @invoke element:R1 in :i
      And @invoke element:Activity_0prnt3u in :i
    Then @check :i passed element:Event_12xbecf
      And @check :i last element:R2 status is "wait"
      And @check :i status is "running"
    When @invoke element:R2 in :i
      And @invoke element:Activity_0prnt3u in :i
    Then @check :i status is "end"

Feature: msgThrow
  Throws msg1 (which starts MsgCatch), waits for confirm1, throws msg2, and waits for confirm2. Each message goes after its
  thrower's save, so MsgCatch's answers find msgThrow waiting: the conversation runs to its end.

  Scenario: The conversation with MsgCatch runs to its end: each confirmation comes back
    Given user:tester @login
    When @start process:msgThrow as :i
    Then @check :i passed element:throw_msg1 with status "end"
      And @check :i passed element:catch_confirm1 with status "end"
      And @check :i passed element:event_throw_msg2 with status "end"
      And @check :i passed element:event_catch_confirm2 with status "end"
      And @check :i status is "end"

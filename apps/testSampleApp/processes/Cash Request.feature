Feature: Cash Request

  Scenario: Scenario 1
    Given user:tester @login with role of "User"
    When @start process:"Cash Request" as :instance
    And @invoke element:Activity_03i6maz in :instance
    And user:tester @login with role of "Manager"
    And @invoke element:task_approval in :instance
      | approved | false |

  Scenario: Scenario 2
    Given user:tester @login with role of "User"
    When @start process:"Cash Request" as :instance
    And @invoke element:Activity_03i6maz in :instance
    And user:tester @login with role of "Manager"
    And @invoke element:task_approval in :instance
      | approved | true |

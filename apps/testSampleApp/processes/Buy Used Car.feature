Feature: Buy Used Car

  Scenario: Scenario 1
    Given user:Ralph @login
    When @start process:"Buy Used Car" as :instance
    And user:tester @login with role of "Driver"
    And @invoke element:task_Buy in :instance
      | needsRepairs | "No" |
      | needsCleaning | "No" |
    And user:Ralph @login
    And @invoke element:task_Drive in :instance

  Scenario: Scenario 2
    Given user:Ralph @login
    When @start process:"Buy Used Car" as :instance
    And user:tester @login with role of "Driver"
    And @invoke element:task_Buy in :instance
      | needsRepairs | "Yes" |
      | needsCleaning | "Yes" |
    And user:tester @login with role of "Mechanic"
    And @invoke element:task_repair in :instance
    And user:tester @login with role of "Cleaner"
    And @invoke element:task_clean in :instance
    And user:Ralph @login
    And @invoke element:task_Drive in :instance
    Then @check :instance passed element:gateway_2 with status "end"

  Scenario: Scenario 3
    Given user:Ralph @login
    When @start process:"Buy Used Car" as :instance
    And user:tester @login with role of "Driver"
    And @invoke element:task_Buy in :instance
      | needsRepairs | "Yes" |
      | needsCleaning | "No" |
    And user:tester @login with role of "Mechanic"
    And @invoke element:task_repair in :instance
    And user:Ralph @login
    And @invoke element:task_Drive in :instance

  Scenario: Scenario 4
    Given user:Ralph @login
    When @start process:"Buy Used Car" as :instance
    And user:tester @login with role of "Driver"
    And @invoke element:task_Buy in :instance
      | needsRepairs | "No" |
      | needsCleaning | "No" |
    And user:Ralph @login
    And @invoke element:task_Drive in :instance

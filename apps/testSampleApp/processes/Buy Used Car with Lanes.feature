Feature: Buy Used Car with Lanes

  Scenario: Path to Bye
    Given user:Ralph @login
    When @start process:"Buy Used Car with Lanes" as :instance
    And user:tester @login with role of "Driver"
    And @invoke element:task_Buy in :instance
      | needsRepairs | "No" |
      | needsCleaning | "No" |
    And user:Ralph @login
    And @invoke element:task_Drive in :instance

  Scenario: Path to Repair
    Given user:Ralph @login
    When @start process:"Buy Used Car with Lanes" as :instance
    And user:tester @login with role of "Driver"
    And @invoke element:task_Buy in :instance
      | needsRepairs | "Yes" |
      | needsCleaning | "No" |
    And user:tester @login with role of "Mechanic"
    And @invoke element:task_repair in :instance
    And user:Ralph @login
    And @invoke element:task_Drive in :instance

  Scenario: Path to Clean
    Given user:Ralph @login
    When @start process:"Buy Used Car with Lanes" as :instance
    And user:tester @login with role of "Driver"
    And @invoke element:task_Buy in :instance
      | needsRepairs | "No" |
      | needsCleaning | "Yes" |
    And user:tester @login with role of "Cleaner"
    And @invoke element:task_clean in :instance
    And user:Ralph @login
    And @invoke element:task_Drive in :instance

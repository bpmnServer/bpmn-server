Feature: test-onboarding

  Scenario: Scenario 1
    Given user:tester @login
    When @start process:test-onboarding as :instance
    And user:employee @login
    And @invoke element:submitDetails in :instance
      | employeeName | "" |
      | department | "" |
      | startDate | "" |
    And user:tester @login with role of "managers"
    And @invoke element:managerReview in :instance
      | approved | true |
    And user:tester @login with role of "it-support"
    And @invoke element:itSetup in :instance
    And user:tester @login with role of "hr"
    And @invoke element:hrSetup in :instance

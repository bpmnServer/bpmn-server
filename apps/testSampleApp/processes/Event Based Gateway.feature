Feature: Event Based Gateway

  @generated
  Scenario: Path to Reminder
    Given user:tester @login
    When @start process:"Event Based Gateway" as :instance
    And @invoke element:timerEvent in :instance
    And @invoke element:reminder in :instance

  @generated
  Scenario: Path to Flow: Receive Response → endEvent
    Given user:tester @login
    When @start process:"Event Based Gateway" as :instance
    And @invoke element:Task_receive in :instance

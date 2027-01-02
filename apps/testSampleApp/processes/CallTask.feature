Feature: CallTask

  @generated
  Scenario: Path to Call Task
    Given user:tester @login
    When @start process:CallTask as :instance

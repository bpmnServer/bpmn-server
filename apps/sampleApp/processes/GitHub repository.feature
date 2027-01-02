Feature: GitHub repository

  @integration
  Scenario: Scenario 1
    Given user:tester @login
    When @start process:"GitHub repository" as :instance
      | owner | "bpmnServer" |
      | repo | "bpmn-server" |

Feature: loop2

  Scenario: Scenario 1
    Given user:tester @login
    When @start process:loop2 as :instance

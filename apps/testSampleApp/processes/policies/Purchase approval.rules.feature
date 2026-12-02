Feature: Purchase approval policy
  Background:
    Given the resources:
      | name  | groups    | manager | credit limit |
      | Ann   | Employees | Bob     | 2500         |
      | Bob   | Managers  | Carol   | 10000        |
      | Fiona | Finance   | Carol   | 50000        |
      | Sam   | Finance   | Carol   | 5000         |
      | Carol | Managers  |         | 25000        |

  Scenario: A small purchase goes to the requester's manager
    Given a task with "actors.requestor" = "Ann" and "amount" = 1200
    When the task is created
    Then it is assigned to "Bob"
    And it is due in 3 working days

  Scenario: A large purchase goes to Finance with enough delegated authority
    Given a task with "actors.requestor" = "Ann" and "amount" = 12000
    When the task is created
    Then it is assigned to "Fiona"
    And it is high

  Scenario: A large purchase does not go to Finance without enough authority
    Given a task with "actors.requestor" = "Ann" and "amount" = 7000
    When the task is created
    Then it is assigned to "Fiona"
    And "Sam" asks to complete the task
    Then it is denied

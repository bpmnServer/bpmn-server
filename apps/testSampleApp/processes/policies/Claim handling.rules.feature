Feature: Claim handling policy
  Background:
    Given the resources:
      | name  | groups                  | manager | open tasks |
      | Maya  | ClaimsAssessors         | Noah    | 2          |
      | Noah  | Senior Claims Assessors | Carol   | 1          |
      | Sam   | ClaimsAssessors         | Noah    | 5          |
      | Carol | Managers                |         | 0          |

  Scenario: A normal claim goes to the least-busy claims assessor
    Given a task with "claimAmount" = 5000
    When the task is created
    Then it is assigned to "Maya"
    And it is due in 3 working days

  Scenario: A high-value claim goes to senior claims assessment
    Given a task with "claimAmount" = 25000
    When the task is created
    Then it is assigned to "Noah"
    And it is due in 2 working days

  Scenario: A person outside claims cannot complete the task
    Given a task with "claimAmount" = 5000
    When the task is created
    And "Carol" asks to complete the task
    Then it is denied

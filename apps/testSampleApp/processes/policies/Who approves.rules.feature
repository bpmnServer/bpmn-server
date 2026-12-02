Feature: Who approves policy
  Background:
    Given the resources:
      | name | groups         | manager |
      | Ann  | Staff          | Bob     |
      | Bob  | Managers       |         |
      | Sue  | Sales Managers |         |

  Scenario Outline: Who approves, by the first row that matches
    Given a task with "actors.requestor" = "Ann" and "days" = <days> and "department" = "<department>"
    And it is Monday 9:00
    When the task is created
    Then it is offered to <who>
    And it is <priority>
    And it is due <due>
    Examples:
      | days | department | who              | priority | due             |
      | 12   | Support    | "HR"             | high     | Tuesday 9:00    |
      | 3    | Sales      | "Sales Managers" | normal   | Wednesday 9:00  |

  Scenario: Otherwise the requester's manager
    Given a task with "actors.requestor" = "Ann" and "days" = 3 and "department" = "Support"
    When the task is created
    Then it is assigned to "Bob"
    And rule "Who approves, and by when" decided it

  Scenario: Reminded a day later, unless someone took it
    Given a task with "actors.requestor" = "Ann" and "days" = 3 and "department" = "Sales"
    And it is Monday 9:00
    When the task is created
    And 1 day passes
    Then "Sales Managers" is reminded

  Scenario: Claimed: no reminder
    Given a task with "actors.requestor" = "Ann" and "days" = 3 and "department" = "Sales"
    And it is Monday 9:00
    When the task is created
    And the task is claimed by "Sue"
    Then the Rationale says "cancelled by task.claimed"
    When 2 days pass
    Then nothing happened

  Scenario: Approved, a long leave: the requester and the team calendar are told
    Given a task with "actors.requestor" = "Ann" and "days" = 7 and "department" = "Support"
    When the task is created
    And the task is completed with "decision" = "approved"
    Then "Ann" is told "Your leave is approved"
    And "Team Calendar" is told "Ann is away"

  Scenario: Rejected: only the requester
    Given a task with "actors.requestor" = "Ann" and "days" = 2 and "department" = "Support"
    When the task is created
    And the task is completed with "decision" = "rejected"
    Then "Ann" is told "Your leave is not approved"

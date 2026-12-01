Feature: Approval policy
  Background:
    Given the people:
      | name  | groups   | manager |
      | Ann   | Staff    | Bob     |
      | Bob   | Managers | Carol   |
      | Carol | Managers |         |
      | Hana  | HR       | Carol   |
      | Dave  | Staff    | Bob     |

  Scenario: A short leave goes to the requester's manager, due in 2 working days
    Given a task with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task is created
    Then it is assigned to "Bob"
    And it is due Wednesday 9:00
    And rule "Approval goes to the manager" decided it

  Scenario: A long leave goes to HR, high priority (more conditions win)
    Given a task with "requester" = "Ann" and "days" = 12
    And it is Monday 9:00
    When the task is created
    Then it is assigned to "HR"
    And it is high
    And the Rationale says "the leave is long"

  Scenario: Reminded the day before, then escalated when late
    Given a task with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task is created
    And 1 day passes
    Then "Bob" is reminded
    When 1 day passes
    Then it is assigned to "Carol"
    And it was escalated 1 times
    And "Bob" is told "Your approval of Ann's leave was passed to Carol"

  Scenario: Completing it cancels its timers
    Given a task with "requester" = "Ann" and "days" = 3
    And it is Monday 9:00
    When the task is created
    Then 3 timers are waiting
    When the task is completed by "Bob"
    Then no timers are waiting
    And the Rationale says "cancelled by task.completed"
    When 5 days pass
    Then nothing happened

  Scenario: The last working day of the month reminds whoever has it
    Given a task with "requester" = "Ann" and "days" = 3
    And it is Thursday 29 January 9:00
    When the task is created
    And the task is reassigned to "Dave"
    And it is Friday 30 January 17:00
    Then "Dave" is reminded
    And it was escalated 0 times

  Scenario Outline: Who may complete it
    Given a task with "requester" = "Ann" and "days" = 3
    When the task is created
    And "<who>" asks to complete the task
    Then it is <answer>
    Examples:
      | who  | answer  |
      | Dave | denied  |
      | Ann  | denied  |

  Scenario: The assignee and HR are not refused
    Given a task with "requester" = "Ann" and "days" = 3
    When the task is created
    And "Bob" asks to complete the task
    Then the Rationale says "no rule answers"
    When "Hana" asks to complete the task
    Then the Rationale says "no rule answers"

Feature: Case watch policy
  Background:
    Given the resources:
      | name | groups   | manager |
      | Ann  | Staff    | Bob     |
      | Bob  | Managers |         |
      | Hana | HR       |         |
      | Dave | Staff    | Bob     |

  Scenario: Who sees a case: HR, the requester, who works on it; no one else
    Given a case with "actors.requestor" = "Ann"
    When the task is created
    And the task is assigned to "Bob"
    Then "Hana" can see the case
    And "Ann" can see the case
    And "Bob" can see the case
    And "Dave" cannot see the case

  Scenario: A cancelled case tells its requester
    Given a case with "actors.requestor" = "Ann"
    When the task is created
    And the case is cancelled
    Then "Ann" is told "Your request was cancelled"

  Scenario: A hung case tells the administrator
    Given a case with "actors.requestor" = "Ann" and "hungStep" = "Approve"
    When the case is hung
    Then "admin" is told "Case case-1 is stuck at Approve"

  Scenario: A case open five days, on its start item; its end cancels it
    Given a case with "actors.requestor" = "Ann"
    And it is Monday 9:00
    When the task is created
    And 5 days pass
    Then "HR" is told "Case case-1 is still open"

  Scenario: The case's end cancels every timer
    Given a case with "actors.requestor" = "Ann"
    And it is Monday 9:00
    When the task is created
    And the case ends
    Then no timers are waiting
    When 6 days pass
    Then nothing happened

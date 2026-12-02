Feature: Field service policy
  Background:
    Given the resources:
      | name | groups      | knows                 | licensed in | speaks           | open tasks |
      | Tom  | Technicians | gas boiler, heat pump | TX, OK      | English          | 4          |
      | Rosa | Technicians | gas boiler            | TX          | English, Spanish | 6          |
      | Lee  | Technicians | heat pump             | TX          | English          | 1          |
      | Ana  | Technicians | gas boiler            | NM          | Spanish          | 0          |
      | Sam  | Dispatch    |                       |             | English          | 2          |

  Scenario Outline: Who gets the visit
    Given a task with "skill" = "<skill>" and "state" = "<state>" and "language" = "<language>"
    When the task is created
    Then it is assigned to "<who>"
    Examples:
      | skill      | state | language | who      |
      | gas boiler | TX    |          | Tom      |
      | gas boiler | TX    | Spanish  | Rosa     |
      | heat pump  | TX    |          | Lee      |
      | gas boiler | NM    |          | Ana      |
      | heat pump  | NM    |          | Dispatch |

  Scenario: The Rationale says who qualified, who did not and why, and how one was chosen
    Given a task with "skill" = "gas boiler" and "state" = "TX"
    When the task is created
    Then it is assigned to "Tom"
    And the Rationale says "qualified: Tom, Rosa"
    And the Rationale says "Ana: licensedStates does not include TX"
    And the Rationale says "Lee: skills does not include gas boiler"
    And the Rationale says "fewest open tasks: Tom (4), Rosa (6)"

  Scenario: No one qualifies: Dispatch, high, and told
    Given a task with "skill" = "heat pump" and "state" = "NM"
    When the task is created
    Then it is assigned to "Dispatch"
    And it is high
    And "Dispatch" is told "No heat pump technician licensed in NM"

  Scenario: Skill without the state is not enough
    Given a task with "skill" = "gas boiler" and "state" = "TX"
    Then a qualified technician is not "Ana"
    When the task is created
    And "Lee" asks to complete the task
    Then it is denied
    When "Rosa" asks to complete the task
    Then the Rationale says "no rule answers"

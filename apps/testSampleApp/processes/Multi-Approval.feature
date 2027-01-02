Feature: Multi-Approval
  Teams Approval: Finance (two approvers), Operations and Treasury approve in parallel; an inclusive join waits for every team that
  was asked, then A, B and C run once (from 3.8 an exclusive merge there would run them once for each team).

  Scenario: Path to B: Operations first; A, B and C after the last team approves
    Given user:tester @login
    When @start process:Multi-Approval as :instance
    And @invoke element:Activity_1933u7m in :instance
    Then @check :instance has 0 items of element:Activity_0eimdk4 with status "wait"
    And user:tester @login with role of "Finance"
    When @invoke element:Activity_19dwlw0 key "0" in :instance
    And @invoke element:Activity_19dwlw0 key "1" in :instance
    And user:tester @login
    And @invoke element:Activity_0kwhbk9 in :instance
    Then @check :instance has 1 items of element:Activity_0eimdk4 with status "wait"
    When @invoke element:Activity_0eimdk4 in :instance
    And @invoke element:Activity_0gti5wn in :instance
    And @invoke first element:Activity_1i7eqt9 in :instance
    And @invoke first element:Activity_1i7eqt9 in :instance
    And @invoke first element:Activity_1i7eqt9 in :instance

  Scenario: Path to Flow: Treasury → Gateway_04swq36: Treasury first, then the others; A, B and C once
    Given user:tester @login
    When @start process:Multi-Approval as :instance
    And @invoke element:Activity_0kwhbk9 in :instance
    And @invoke element:Activity_1933u7m in :instance
    And user:tester @login with role of "Finance"
    And @invoke element:Activity_19dwlw0 key "0" in :instance
    Then @check :instance has 0 items of element:Activity_0eimdk4 with status "wait"
    When @invoke element:Activity_19dwlw0 key "1" in :instance
    Then @check :instance has 1 items of element:Activity_0eimdk4 with status "wait"
      And @check :instance has 1 items of element:Activity_0gti5wn with status "wait"
    And user:tester @login
    When @invoke element:Activity_0eimdk4 in :instance
    And @invoke element:Activity_0gti5wn in :instance
    And @invoke first element:Activity_1i7eqt9 in :instance
    And @invoke first element:Activity_1i7eqt9 in :instance
    And @invoke first element:Activity_1i7eqt9 in :instance

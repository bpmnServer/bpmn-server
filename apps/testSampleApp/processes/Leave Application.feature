Feature: Leave Application

  Scenario: Scenario 1
    Given user:tester @login with role of "Employee"
    When @start process:"Leave Application" as :instance
    And user:tester @login
    And @invoke element:Request in :instance
      | RequestReason | "" |
      | LeaveType | "" |
      | StartDate | "" |
      | EndDate | "" |
    And user:Supervisor @login
    And @invoke element:Approve in :instance
      | approval | "" |

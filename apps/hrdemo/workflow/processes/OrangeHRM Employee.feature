Feature: OrangeHRM Employee
  # These call OrangeHRM through the HR demo's bridge (/api/orangehrm): they need OrangeHRM running with the sample's 40
  # employees and the HR demo set up for it (ORANGEHRM_ENV_FILE, ORANGEHRM_SERVICE_KEY), so npm test skips them (@integration);
  # Run all in the model editor runs them.

  @integration
  Scenario: Ava Chen, found with her job and department
    Given user:tester @login
    When @start process:"OrangeHRM Employee" as :instance
      | empNumber | "2" |
    Then @check :instance passed element:Found with status "end"
    And @check :instance data.name is "Ava Chen"
    And @check :instance data.department is "Engineering"

  @integration
  Scenario: No such employee
    Given user:tester @login
    When @start process:"OrangeHRM Employee" as :instance
      | empNumber | "999" |
    Then @check :instance passed element:NotFound with status "end"

Feature: Services, one at a time
  # Each scenario calls ONE service with no model and no case, and checks what comes back. Run them with
  #   node --import tsx --test test/services.features.ts
  #
  # @call service:<name> as :<answer>   a method of src/appDelegate.ts ('greet', 'hr.managerOf'), or a connector's
  #                                     operation ('hr/listEmployees': the real application, so a test environment)
  # The input is a table (name | value) or a doc string of JSON. Who it is for: Given user:<userName> @login
  # (the one the person signs in with); none, and it is SYSTEM, as a timer's call is.
  # The answer is checked by name: ok, output, output.<field>, error.code, error.message.

  Scenario: Greets a person by name
    When @call service:greet as :greeting
      | name | "Ada" |
    Then @check :greeting ok is true
    And @check :greeting output is "Hello Ada, from a call with no case"

  Scenario: Greets nobody when there is no name
    When @call service:greet as :greeting
    Then @check :greeting output is "Hello there, from a call with no case"

  Scenario: A service that does not exist is said, not passed
    When @call service:nope as :answer
    Then @check :answer ok is false
    And @check :answer error.code is "NO_SERVICE"

  # An integration point, once its connector is made (Settings, Contract). One scenario for the input that works and one
  # for what the application must refuse; as the person it is for.
  #
  # Scenario: A manager reads their people
  #   Given user:sarah.chen@example.test @login
  #   When @call service:hr/listEmployees as :people
  #   Then @check :people ok is true
  #   And @check :people output.length > 0
  #
  # Scenario: A stranger is refused
  #   Given user:nobody @login
  #   When @call service:hr/listEmployees as :people
  #   Then @check :people ok is false
  #   And @check :people error.code is "HTTP_403"
  #
  # Scenario: The manager of an employee
  #   When @call service:managerOf as :manager
  #     """
  #     { "userName": "david.kim@example.test" }
  #     """
  #   Then @check :manager output.userName is "sarah.chen@example.test"

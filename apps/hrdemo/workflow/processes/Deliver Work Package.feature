Feature: Deliver Work Package
  A part of a project delivered: its Delivery Team designs, builds and tests it (any order), its Reviewer reviews it, its
  Business Owner accepts it; who each is, the HR application says for that part (the policy ProjectRole): set there or
  inherited from the parts above.

  Scenario: The web front end: offered to the Web Team, reviewed by its own reviewer, accepted by the project's owner
    Given user:tester @login
    When @start process:"Deliver Work Package" as :work
      | wbs | "PRJ-001/web-front-end" |
    Then @check :work last element:Design candidateGroups is ["team:web"]
      And @check :work last element:Build candidateGroups is ["team:web"]
      And @check :work last element:Test candidateGroups is ["team:web"]
    And user:tester @login with role of "team:web"
    When @invoke element:Design in :work
      And @invoke element:Build in :work
      And @invoke element:Test in :work
    Then @check :work last element:Review assignee is "maria.garcia"
    And user:maria.garcia @login
    When @invoke element:Review in :work
      | passed | yes |
    Then @check :work last element:Accept assignee is "sarah.chen"
    And user:sarah.chen @login
    When @invoke element:Accept in :work
    Then @check :work status is "end"

  Scenario: The core ledger inherits Build's team, and the project's reviewers (a group)
    Given user:tester @login
    When @start process:"Deliver Work Package" as :work
      | wbs | "PRJ-001/core-ledger" |
    Then @check :work last element:Build candidateGroups is ["team:core"]
    And user:tester @login with role of "team:core"
    When @invoke element:Design in :work
      And @invoke element:Build in :work
      And @invoke element:Test in :work
    Then @check :work last element:Review candidateGroups is ["Manager"]

  Scenario: Not passed: the team reworks it, then it is reviewed again
    Given user:tester @login
    When @start process:"Deliver Work Package" as :work
      | wbs | "PRJ-002/dashboards" |
    And user:tester @login with role of "team:web"
    When @invoke element:Design in :work
      And @invoke element:Build in :work
      And @invoke element:Test in :work
      And user:tester @login with role of "Manager"
      And @invoke element:Review in :work
        | passed | no |
    Then @check :work last element:Rework candidateGroups is ["team:web"]
    And user:tester @login with role of "team:web"
    When @invoke element:Rework in :work
    Then @check :work last element:Review status is "wait"

  Scenario: Started on a part chosen from the project's WBS: its project and part from the choice
    Given user:tester @login
    When @start process:"Deliver Work Package" as :work
      | wbs   | "PRJ-001/web-front-end" |
      | title | "From the WBS"          |
    Then @check :work data.projectId is "PRJ-001"
      And @check :work data.partId is "web-front-end"
      And @check :work last element:Design candidateGroups is ["team:web"]

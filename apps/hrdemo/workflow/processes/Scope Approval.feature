Feature: Scope Approval
  A project's scope: whoever is responsible for each step's role on the part (or above it) does it, as the HR application
  says (the policy ProjectRole, appServices.responsibleFor): the Business Owner approves, the Project Manager plans.

  Scenario: The business owner approves; the project manager plans
    When @start process:"Scope Approval" as :scope
      | projectId | "PRJ-001"       |
      | partId    | "web-front-end" |
      | title     | "New web front" |
    Then @check :scope last element:ApproveScope assignee is "sarah.chen"
    When @invoke element:ApproveScope in :scope
      | approved | yes |
    Then @check :scope last element:PlanWork assignee is "james.morgan"
    When @invoke element:PlanWork in :scope
    Then @check :scope status is "end"
      And @check :scope passed element:Planned 1 times

  Scenario: Go-live's own business owner, set on that part only
    When @start process:"Scope Approval" as :scope
      | projectId | "PRJ-001" |
      | partId    | "go-live" |
    Then @check :scope last element:ApproveScope assignee is "michael.brown"

  Scenario: Not approved: the work is not planned
    When @start process:"Scope Approval" as :scope
      | projectId | "PRJ-002" |
    When @invoke element:ApproveScope in :scope
      | approved | no |
    Then @check :scope status is "end"
      And @check :scope passed element:Rejected 1 times
      And @check :scope passed element:PlanWork 0 times

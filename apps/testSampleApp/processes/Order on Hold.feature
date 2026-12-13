Feature: Order on Hold
  An order waits for its stock, the customer is told when picking runs late, and a cancellation stops it:
  conditional events, fired when the case's data changes (@update), no task completed.

  Scenario: The order waits until the stock covers it
    When user:user1 @login
    And @start process:"Order on Hold" as :i
      | quantity | 5 |
      | stock    | 2 |
    And @check :i element:StockAvailable status is "wait"
    And @update :i
      | quantity | 4 |
    And @check :i element:StockAvailable status is "wait"
    And @update :i
      | stock | 6 |
    And @check :i element:StockAvailable status is "end"
    And @invoke element:Pick in :i
    And @invoke element:Ship in :i
    And @check :i status is "end"

  Scenario: Picking runs late: the customer is told, picking goes on
    When user:user1 @login
    And @start process:"Order on Hold" as :i
      | quantity | 1 |
      | stock    | 1 |
    And @update :i
      | delayDays | 5 |
    And @check :i element:TellCustomer status is "wait"
    And @check :i element:Pick status is "wait"
    And @invoke element:TellCustomer in :i
    And @invoke element:Pick in :i
    And @invoke element:Ship in :i
    And @check :i status is "end"

  Scenario: A cancellation stops the order and refunds
    When user:user1 @login
    And @start process:"Order on Hold" as :i
      | quantity | 1 |
      | stock    | 1 |
    And @update :i
      | cancelled | true |
    And @check :i element:Pick status is "cancelled"
    And @check :i element:Refund status is "wait"
    And @invoke element:Refund in :i
    And @check :i status is "end"

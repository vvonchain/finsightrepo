/**
 * Standardized Response Templates
 * Consistent messaging for common scenarios
 */

export class ResponseTemplates {
  
  /**
   * Standardized "No Data Found" response
   * Usage: When query executes successfully but returns zero rows
   */
  static readonly NO_DATA_FOUND = `No data found matching your criteria. This could mean: (1) the entity or time period doesn't exist in our system, (2) your filters are too restrictive, or (3) there's a data quality gap in this area. 

Try broadening your search (different time period, remove some filters) or visit the Data Explorer to see available dimensions and values.`

  /**
   * Input guardrail redirect (off-topic query)
   */
  static readonly OFF_TOPIC_REDIRECT = `I'm specialized in procurement and financial analytics. I can help you analyze spend data, track suppliers, identify savings opportunities, and provide insights on manufacturing overhead costs. 

Try asking about spend trends, vendor analysis, budget variances, or cost savings opportunities.`

  /**
   * Clarification needed (ambiguous query)
   */
  static readonly NEED_CLARIFICATION = `I need a bit more detail to help you. Could you specify:
- Which entity, supplier, commodity, or cost center you're interested in?
- What time period (fiscal year, quarter, or month)?
- What metric you want to see (total spend, variance, trends)?

For example: "Show Professional Services spend in Q4 2024" or "Top suppliers by spend in 2023"`

  /**
   * SQL execution error (generic)
   */
  static readonly QUERY_ERROR = `I encountered an issue executing your query. This might be a temporary database issue or a complex query that needs adjustment. 

Try rephrasing your question or simplifying the request. If this persists, contact support.`
}

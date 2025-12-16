/**
 * Comprehensive Month-Based Query Patterns and Examples
 * 60+ natural language patterns demonstrating month name support
 */

export const MONTH_QUERY_PATTERNS = {
  // Month names without explicit year default to 2024
  month_only: [
    { query: "spending for March", expected: "March 2024: $812,911.78 across 530 transactions (5.1% of annual)" },
    { query: "show me April spending", expected: "April 2024: $1,351,116.72 across 736 transactions (8.5% of annual)" },
    { query: "February numbers", expected: "February 2024: $976,888.52 across 457 transactions" },
    { query: "January results", expected: "January 2024: $1,515,802.04 across 514 transactions" },
    { query: "May spending", expected: "May 2024: $1,128,663.11 across 592 transactions" }
  ],

  // Month names with explicit year specification
  month_with_year: [
    { query: "spending for March 2024", expected: "March 2024: $812,911.78, top supplier ILENSYS $164.1K" },
    { query: "April 2023 spending", expected: "April 2023: $1,494,429.36 across 421 transactions" },
    { query: "June 2024 numbers", expected: "June 2024: $1,174,712.85 across 418 transactions" }
  ],

  // Month-based queries filtered by dimension
  month_with_dimension: [
    { query: "spend by supplier in March 2024", expected: "Top 10 suppliers in March 2024 with amounts and %" },
    { query: "commodity spending in April 2023", expected: "April 2023 commodity breakdown by category" },
    { query: "March spending by commodity", expected: "March 2024 commodities with Professional Services leading" }
  ],

  // Month abbreviations
  month_abbreviations: [
    { query: "spending for Mar 2024", expected: "March 2024 data" },
    { query: "Apr spending", expected: "April 2024 data" },
    { query: "Feb 2023 numbers", expected: "February 2023 data" }
  ]
}

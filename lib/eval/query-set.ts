import { EvalQuery } from './types'
import { EXPANDED_EVAL_QUERIES } from './expanded-query-set'

export const EVAL_QUERIES: EvalQuery[] = [
  // Entity Spend - Direct Questions
  { id: 1, query: "Total spend for LEAsheville FY2023-2024", category: "HFM Entity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 2, query: "LEAsheville spend FY2023 vs FY2024", category: "HFM Entity", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 3, query: "Spend by entity FY2024", category: "HFM Entity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 4, query: "LEAsheville top 10 cost centers", category: "HFM Entity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 5, query: "LEAsheville spend by cost group", category: "HFM Entity", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 6, query: "LEAsheville top commodities", category: "HFM Entity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 7, query: "LEAsheville top 10 suppliers", category: "HFM Entity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 8, query: "LEAsheville Manufacturing Overhead spend", category: "HFM Entity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 9, query: "LEAsheville Service Overhead total", category: "HFM Entity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 10, query: "LEAsheville FY2024 spend by quarter", category: "HFM Entity", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },

  // Cost Group Analysis - Direct Questions
  { id: 11, query: "Manufacturing Overhead total spend", category: "HFM Cost Group", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 12, query: "Manufacturing Overhead FY2023 vs FY2024", category: "HFM Cost Group", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 13, query: "Service Overhead by entity", category: "HFM Cost Group", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 14, query: "Manufacturing vs Service Overhead totals", category: "HFM Cost Group", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 15, query: "Manufacturing Overhead FY2024 quarterly", category: "HFM Cost Group", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 16, query: "Manufacturing Overhead top accounts", category: "HFM Cost Group", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 17, query: "R&D spend by supplier", category: "HFM Cost Group", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 18, query: "Manufacturing Overhead by entity FY2024", category: "HFM Cost Group", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },

  // Account Analysis - Direct Questions
  { id: 19, query: "Professional Fees total spend", category: "FIM Account", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 20, query: "Top 10 accounts by spend", category: "FIM Account", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 21, query: "Professional Fees FY2023 vs FY2024", category: "FIM Account", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 22, query: "Accounts under Manufacturing Overhead", category: "FIM Account", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 23, query: "Supplies - Office spend by entity", category: "FIM Account", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 24, query: "Professional Fees suppliers", category: "FIM Account", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },

  // Cost Center Analysis
  { id: 25, query: "Top 10 cost centers by spend", category: "Cost Center", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 26, query: "Show spending for cost center 1000", category: "Cost Center Code", mode: "quick", expectedQuality: "FAIR", isValid: false, excludeReason: "Cost center code query - may not exist in data" },
  { id: 27, query: "Cost center spend by entity", category: "Cost Center", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 28, query: "Cost centers with highest transaction count", category: "Cost Center", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },

  // GL Code (excluded)
  { id: 29, query: "Show spending by GL account code", category: "GL Code", mode: "quick", expectedQuality: "EXCELLENT", isValid: false, excludeReason: "GL code query - schema may not support" },
  { id: 30, query: "What is the top GL code by spend in 2024?", category: "GL Code", mode: "quick", expectedQuality: "EXCELLENT", isValid: false, excludeReason: "GL code query - schema may not support" },
  { id: 31, query: "Analyze GL code 61200 spending over time", category: "GL Code", mode: "pro", expectedQuality: "EXCELLENT", isValid: false, excludeReason: "GL code query - specific code may not exist" },

  // Commodity Analysis - Direct Questions
  { id: 32, query: "Top 10 commodities by spend", category: "Commodity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 33, query: "Professional Services commodity total", category: "Commodity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 34, query: "Commodity spend FY2023 vs FY2024", category: "Commodity", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 35, query: "Commodities with most transactions", category: "Commodity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 36, query: "IT Services commodity by entity", category: "Commodity", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },

  // Supplier Analysis - Direct Questions
  { id: 37, query: "Top 10 suppliers", category: "Supplier", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 38, query: "Amazon spend total", category: "Supplier", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 39, query: "Supplier spend by commodity", category: "Supplier", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 40, query: "Suppliers by entity count", category: "Supplier", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 41, query: "Supplier spend concentration", category: "Supplier", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 42, query: "Top suppliers FY2023 vs FY2024", category: "Supplier", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },

  // Temporal Analysis - Direct Questions
  { id: 43, query: "FY2023 vs FY2024 total spend", category: "Temporal", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 44, query: "FY2024 quarterly spend", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 45, query: "Q1 FY2024 vs Q1 FY2023", category: "Temporal", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 46, query: "FY2024 spend by month", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },

  // Insight Queries - Direct Questions
  { id: 47, query: "Insight #1 details", category: "Insight", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 48, query: "Professional Services Rationalization evidence", category: "Insight", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 49, query: "Top savings opportunities", category: "Insight", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 50, query: "Insight #1 validation", category: "Insight", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
]

export const ALL_QUERIES = [...EVAL_QUERIES, ...EXPANDED_EVAL_QUERIES]

export const VALID_EVAL_QUERIES = EVAL_QUERIES.filter(q => q.isValid)

export const ALL_VALID_QUERIES = ALL_QUERIES.filter(q => q.isValid)

export const EXCLUDED_QUERIES = EVAL_QUERIES.filter(q => !q.isValid)

export function getQueryById(id: number): EvalQuery | undefined {
  return ALL_QUERIES.find(q => q.id === id)
}

export function getQueriesByCategory(category: string): EvalQuery[] {
  return ALL_VALID_QUERIES.filter(q => q.category === category)
}

export function getCategoryStats(): Record<string, number> {
  return ALL_VALID_QUERIES.reduce((acc, q) => {
    acc[q.category] = (acc[q.category] || 0) + 1
    return acc
  }, {} as Record<string, number>)
}

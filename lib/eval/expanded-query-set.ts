import { EvalQuery } from './types'

export const EXPANDED_EVAL_QUERIES: EvalQuery[] = [
  { id: 51, query: "What is R&D spending by entity?", category: "Cross-Dimensional", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 52, query: "Show Manufacturing Overhead breakdown by supplier", category: "Cross-Dimensional", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 53, query: "Compare LEAsheville vs LETiger spending", category: "Entity Comparison", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 54, query: "What is our spending on Software-as-a-Service?", category: "Commodity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 55, query: "Show top 5 suppliers for Professional Services", category: "Commodity-Supplier", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 56, query: "What was Q4 2024 spending vs Q4 2023?", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 57, query: "Break down spending by fiscal quarter for 2024", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 58, query: "Which entity has the highest Manufacturing Overhead?", category: "Cross-Dimensional", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 59, query: "Show spending trends for ILENSYS TECHNOLOGIES", category: "Supplier", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 60, query: "What is the average transaction size by commodity?", category: "Commodity", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  
  { id: 61, query: "Show R&D spending by quarter", category: "Cost Group Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 62, query: "Compare supplier concentration across entities", category: "Supplier Analysis", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 63, query: "What commodities are growing fastest YoY?", category: "Commodity Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 64, query: "Show spending with CYIENT, INC.", category: "Supplier", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 65, query: "What is total IT Services spending by entity?", category: "Cross-Dimensional", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 66, query: "Compare Q1 vs Q2 spending for 2024", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 67, query: "Show all entities with their total spend", category: "HFM Entity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 68, query: "What is the breakdown of Selling cost group?", category: "HFM Cost Group", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 69, query: "Which suppliers have spend in multiple entities?", category: "Supplier Analysis", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 70, query: "Show monthly spend variance for Manufacturing Overhead", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  
  { id: 71, query: "What is LEAshevilleSvc total spend?", category: "HFM Entity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 72, query: "Compare Professional Services vs IT Services spending", category: "Commodity Comparison", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 73, query: "Show spending by month for 2024", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 74, query: "What is the G&A cost group breakdown?", category: "HFM Cost Group", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 75, query: "Which cost center has highest R&D spend?", category: "Cost Center", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 76, query: "Show top 3 commodities for Manufacturing Overhead", category: "Cross-Dimensional", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 77, query: "What is LEAshevilleOther spending on overhead?", category: "HFM Entity", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 78, query: "Compare supplier spend between FY2023 and FY2024", category: "Supplier Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 79, query: "Show commodities with declining spend", category: "Commodity Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 80, query: "What is the transaction count by supplier?", category: "Supplier", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  
  { id: 81, query: "Show entity-level breakdown of Service Overhead", category: "Cross-Dimensional", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 82, query: "What was the highest spending month in 2024?", category: "Temporal", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 83, query: "Compare R&D vs Selling cost group spending", category: "Cost Group Comparison", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 84, query: "Show supplier breakdown for LEAsheville", category: "Entity-Supplier", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 85, query: "What commodities does ILENSYS TECHNOLOGIES provide?", category: "Supplier-Commodity", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 86, query: "Show quarterly YoY variance for total spend", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 87, query: "What is the average spend per transaction?", category: "Summary", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 88, query: "Compare entity spending between Q3 and Q4 2024", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 89, query: "Show spending concentration by top 10 suppliers", category: "Supplier Analysis", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 90, query: "What is total overhead as percentage of spend?", category: "Summary", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  
  { id: 91, query: "Show FY2023 vs FY2024 spending by entity", category: "Entity Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 92, query: "What cost centers are under Manufacturing Overhead?", category: "Cost Center", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 93, query: "Compare commodity mix between entities", category: "Cross-Dimensional", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 94, query: "Show spending with PTC INC.", category: "Supplier", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 95, query: "What is the largest single transaction in 2024?", category: "Transaction Analysis", mode: "quick", expectedQuality: "EXCELLENT", isValid: true },
  { id: 96, query: "Compare supplier count across entities", category: "Supplier Analysis", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 97, query: "Show spending trends for Consultants account", category: "FIM Account", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 98, query: "What is monthly variance for Professional Services?", category: "Commodity Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 99, query: "Compare Q2 2024 vs Q2 2023 by cost group", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
  { id: 100, query: "Show year-end spending patterns by entity", category: "Temporal", mode: "pro", expectedQuality: "EXCELLENT", isValid: true },
]

export const ALL_EVAL_QUERIES = [...EXPANDED_EVAL_QUERIES]

export function getExpandedQueryById(id: number): EvalQuery | undefined {
  return ALL_EVAL_QUERIES.find(q => q.id === id)
}

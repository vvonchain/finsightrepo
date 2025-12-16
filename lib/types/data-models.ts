/**
 * Data Model Types for Baan and Coupa Datasets
 * 
 * This file defines TypeScript interfaces for database records and query results
 * used across the procurement analytics platform.
 */

export enum DataSource {
  BAAN = 'baan',
  COUPA = 'coupa',
  COMBINED = 'combined'
}

export interface BaanRecord {
  id: number
  invoice_created_date: Date | null
  year: number | null
  month: number | null
  quarter: string | null
  quarter_year: string | null
  commodity: string | null
  description: string | null
  supplier: string | null
  reporting_total: number | null
  po_ship_to_city: string | null
  chart_of_accounts: string | null
  accounting_currency: string | null
  invoice_number: string | null
  supplier_embedding?: number[]
  commodity_embedding?: number[]
  combined_text_embedding?: number[]
  search_text?: string
  created_at?: Date
  updated_at?: Date
}

export interface CoupaRecord {
  id: number
  fiscal_year_number: number | null
  fiscal_year_month: string | null
  fiscal_year_week: string | null
  fiscal_day: Date | null
  finalization_date: Date | null
  hfm_entity: string | null
  hfm_cost_group: string | null
  fim_account: string | null
  account_code: string | null
  account: string | null
  cost_center_code: string | null
  cost_center: string | null
  amount: number | null
  account_embedding_768?: number[]
  cost_center_embedding_768?: number[]
  combined_text_embedding_768?: number[]
  search_text?: string
  created_at?: Date
  updated_at?: Date
}

export interface QueryResult<T = any> {
  success: boolean
  data: T[]
  count: number
  source: DataSource
  query?: string
  executionTime?: number
  error?: string
}

export interface ValidationResult {
  isValid: boolean
  canonicalValue?: any
  error?: string
  suggestions?: string[]
}

export interface SupplierValidation extends ValidationResult {
  canonicalValue?: string
}

export interface DateRangeValidation extends ValidationResult {
  canonicalValue?: {
    startDate: Date
    endDate: Date
  }
}

export interface AmountValidation extends ValidationResult {
  canonicalValue?: number
}

export interface DatasetRouting {
  dataset: DataSource
  confidence: number
  reasoning: string
}

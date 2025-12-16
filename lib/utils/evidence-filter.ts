/**
 * Evidence Filter Utility
 * 
 * Provides server-side filtering functions to filter raw transaction data
 * based on insight context parameters.
 * 
 * @module evidence-filter
 */

/**
 * Context interface containing filter criteria from an insight
 * Supports both singular and plural forms for flexible usage
 */
export interface InsightContext {
  supplier?: string | string[]
  suppliers?: string[]
  commodity?: string | string[]
  commodities?: string[]
  hfm_entity?: string
  hfm_cost_group?: string | string[]
  hfm_cost_groups?: string[]
  fim_account?: string
  account?: string
  cost_center?: string
  fiscal_year?: string | number | number[]
  fiscal_quarter?: string | number
  year?: string | number | number[]
  quarter?: string | number
  [key: string]: any // Allow additional fields
}

/**
 * Generic transaction interface representing both Baan and Coupa data
 * Includes all filterable fields from procurement and financial systems
 */
export interface Transaction {
  // Baan fields
  supplier?: string
  commodity?: string
  reporting_total?: number
  year?: number | string
  quarter?: string
  invoice_created_date?: string | Date
  
  // Coupa fields
  hfm_entity?: string
  hfm_cost_group?: string
  fim_account?: string
  account?: string
  account_code?: string
  cost_center?: string
  cost_center_code?: string
  amount?: number | string
  fiscal_year_number?: number
  fiscal_year?: number | string
  fiscal_quarter?: number | string
  fiscal_quarter_number?: number
  
  // Common fields
  id?: number | string
  [key: string]: any // Allow additional fields
}

/**
 * Represents an active filter for display purposes
 */
export interface ActiveFilter {
  field: string
  value: string | string[]
  displayName?: string
}

/**
 * Normalizes a value for comparison: trims whitespace and converts to lowercase
 */
function normalizeValue(value: string | number | null | undefined): string {
  if (value == null) return ''
  return String(value).trim().toLowerCase()
}

/**
 * Checks if a transaction value matches a filter value (case-insensitive partial match)
 * 
 * @param transactionValue - The value from the transaction record
 * @param filterValue - The filter value to match against
 * @returns true if the values match (partial or exact)
 */
function matchesValue(
  transactionValue: string | number | null | undefined,
  filterValue: string | number
): boolean {
  const normalizedTransaction = normalizeValue(transactionValue)
  const normalizedFilter = normalizeValue(filterValue)
  
  if (!normalizedTransaction || !normalizedFilter) return false
  
  // Support partial matching for better UX
  // e.g., "ABC Corp" matches "ABC CORPORATION"
  return normalizedTransaction.includes(normalizedFilter) || 
         normalizedFilter.includes(normalizedTransaction)
}

/**
 * Checks if a transaction value matches any value in an array
 */
function matchesAnyValue(
  transactionValue: string | number | null | undefined,
  filterValues: (string | number)[]
): boolean {
  return filterValues.some(filterValue => matchesValue(transactionValue, filterValue))
}

/**
 * Normalizes filter values to always be an array
 */
function normalizeToArray(value: string | string[] | number | number[] | undefined): (string | number)[] {
  if (value == null) return []
  if (Array.isArray(value)) return value.filter(v => v != null)
  return [value]
}

/**
 * Gets the consolidated filter value for a field, handling both singular and plural forms
 */
function getConsolidatedFilter(
  context: InsightContext,
  singularKey: string,
  pluralKey: string
): (string | number)[] {
  const singular = context[singularKey]
  const plural = context[pluralKey]
  
  const values = new Set<string | number>()
  
  // Add values from singular form
  normalizeToArray(singular).forEach(v => values.add(v))
  
  // Add values from plural form
  normalizeToArray(plural).forEach(v => values.add(v))
  
  return Array.from(values)
}

/**
 * Filters transactions based on insight context criteria
 * 
 * Applies AND logic across all filters (all conditions must match).
 * For array values, uses IN logic (match any value in array).
 * Performs case-insensitive partial matching.
 * 
 * @param transactions - Array of transaction records to filter
 * @param context - Insight context containing filter criteria
 * @returns Filtered array of transactions
 * 
 * @example
 * ```typescript
 * const transactions = [
 *   { supplier: 'ACME Corp', commodity: 'IT Equipment', fiscal_year: 2024 },
 *   { supplier: 'Widget Inc', commodity: 'Office Supplies', fiscal_year: 2024 },
 *   { supplier: 'ACME Corporation', commodity: 'Software', fiscal_year: 2023 }
 * ]
 * 
 * const context = {
 *   supplier: 'ACME',
 *   fiscal_year: 2024
 * }
 * 
 * const filtered = filterTransactionsByInsightContext(transactions, context)
 * // Returns: [{ supplier: 'ACME Corp', commodity: 'IT Equipment', fiscal_year: 2024 }]
 * ```
 * 
 * @example
 * ```typescript
 * // Multiple suppliers with array syntax
 * const context = {
 *   suppliers: ['ACME', 'Widget'],
 *   commodity: 'IT Equipment'
 * }
 * 
 * const filtered = filterTransactionsByInsightContext(transactions, context)
 * // Returns transactions from either ACME or Widget with IT Equipment commodity
 * ```
 */
export function filterTransactionsByInsightContext(
  transactions: Transaction[],
  context: InsightContext
): Transaction[] {
  // If no context or empty context, return all transactions
  if (!context || Object.keys(context).length === 0) {
    return transactions
  }
  
  // Get consolidated filter values (merge singular and plural forms)
  const supplierFilters = getConsolidatedFilter(context, 'supplier', 'suppliers')
  const commodityFilters = getConsolidatedFilter(context, 'commodity', 'commodities')
  const hfmCostGroupFilters = getConsolidatedFilter(context, 'hfm_cost_group', 'hfm_cost_groups')
  const fiscalYearFilters = getConsolidatedFilter(context, 'fiscal_year', 'year')
  const fiscalQuarterFilters = getConsolidatedFilter(context, 'fiscal_quarter', 'quarter')
  
  // Single-value filters
  const hfmEntityFilter = context.hfm_entity
  const fimAccountFilter = context.fim_account
  const accountFilter = context.account
  const costCenterFilter = context.cost_center
  
  // Apply filters
  return transactions.filter(transaction => {
    // Supplier filter
    if (supplierFilters.length > 0) {
      if (!matchesAnyValue(transaction.supplier, supplierFilters)) {
        return false
      }
    }
    
    // Commodity filter
    if (commodityFilters.length > 0) {
      if (!matchesAnyValue(transaction.commodity, commodityFilters)) {
        return false
      }
    }
    
    // HFM Entity filter (exact or partial match)
    if (hfmEntityFilter) {
      if (!matchesValue(transaction.hfm_entity, hfmEntityFilter)) {
        return false
      }
    }
    
    // HFM Cost Group filter (can be array)
    if (hfmCostGroupFilters.length > 0) {
      if (!matchesAnyValue(transaction.hfm_cost_group, hfmCostGroupFilters)) {
        return false
      }
    }
    
    // FIM Account filter
    if (fimAccountFilter) {
      if (!matchesValue(transaction.fim_account, fimAccountFilter)) {
        return false
      }
    }
    
    // Account filter (GL account)
    if (accountFilter) {
      if (!matchesValue(transaction.account, accountFilter)) {
        return false
      }
    }
    
    // Cost Center filter
    if (costCenterFilter) {
      if (!matchesValue(transaction.cost_center, costCenterFilter)) {
        return false
      }
    }
    
    // Fiscal Year filter (handle both year and fiscal_year_number fields)
    if (fiscalYearFilters.length > 0) {
      const transactionYear = transaction.fiscal_year_number || 
                              transaction.fiscal_year || 
                              transaction.year
      
      // For year filtering, use exact match (not partial)
      const yearMatches = fiscalYearFilters.some(filterYear => {
        const normalizedTransactionYear = normalizeValue(transactionYear)
        const normalizedFilterYear = normalizeValue(filterYear)
        return normalizedTransactionYear === normalizedFilterYear
      })
      
      if (!yearMatches) {
        return false
      }
    }
    
    // Fiscal Quarter filter (handle both quarter and fiscal_quarter_number fields)
    if (fiscalQuarterFilters.length > 0) {
      const transactionQuarter = transaction.fiscal_quarter_number || 
                                 transaction.fiscal_quarter || 
                                 transaction.quarter
      
      // For quarter filtering, use exact or partial match
      // e.g., "Q1" matches "1" or "Q1"
      if (!matchesAnyValue(transactionQuarter, fiscalQuarterFilters)) {
        return false
      }
    }
    
    // All filters passed
    return true
  })
}

/**
 * Extracts and returns a list of active filters from the insight context
 * Useful for displaying filter summary in the UI
 * 
 * @param context - Insight context containing filter criteria
 * @returns Array of active filters with field names and values
 * 
 * @example
 * ```typescript
 * const context = {
 *   supplier: 'ACME Corp',
 *   fiscal_year: 2024,
 *   hfm_cost_groups: ['R&D', 'Manufacturing']
 * }
 * 
 * const filters = getActiveFilters(context)
 * // Returns:
 * // [
 * //   { field: 'supplier', value: 'ACME Corp', displayName: 'Supplier' },
 * //   { field: 'fiscal_year', value: 2024, displayName: 'Fiscal Year' },
 * //   { field: 'hfm_cost_group', value: ['R&D', 'Manufacturing'], displayName: 'HFM Cost Group' }
 * // ]
 * ```
 */
export function getActiveFilters(context: InsightContext): ActiveFilter[] {
  if (!context || Object.keys(context).length === 0) {
    return []
  }
  
  const filters: ActiveFilter[] = []
  
  // Helper to add filter with proper display name
  const addFilter = (
    field: string, 
    value: string | string[] | number | number[] | undefined,
    displayName: string
  ) => {
    if (value != null && value !== '' && (!Array.isArray(value) || value.length > 0)) {
      filters.push({
        field,
        value: Array.isArray(value) ? value.map(String) : String(value),
        displayName
      })
    }
  }
  
  // Consolidate singular and plural forms
  const supplierFilters = getConsolidatedFilter(context, 'supplier', 'suppliers')
  const commodityFilters = getConsolidatedFilter(context, 'commodity', 'commodities')
  const hfmCostGroupFilters = getConsolidatedFilter(context, 'hfm_cost_group', 'hfm_cost_groups')
  const fiscalYearFilters = getConsolidatedFilter(context, 'fiscal_year', 'year')
  const fiscalQuarterFilters = getConsolidatedFilter(context, 'fiscal_quarter', 'quarter')
  
  // Add consolidated filters
  if (supplierFilters.length > 0) {
    addFilter('supplier', supplierFilters.map(String), 'Supplier')
  }
  
  if (commodityFilters.length > 0) {
    addFilter('commodity', commodityFilters.map(String), 'Commodity')
  }
  
  if (hfmCostGroupFilters.length > 0) {
    addFilter('hfm_cost_group', hfmCostGroupFilters.map(String), 'HFM Cost Group')
  }
  
  if (fiscalYearFilters.length > 0) {
    addFilter('fiscal_year', fiscalYearFilters.map(String), 'Fiscal Year')
  }
  
  if (fiscalQuarterFilters.length > 0) {
    addFilter('fiscal_quarter', fiscalQuarterFilters.map(String), 'Fiscal Quarter')
  }
  
  // Add single-value filters
  addFilter('hfm_entity', context.hfm_entity, 'HFM Entity')
  addFilter('fim_account', context.fim_account, 'FIM Account')
  addFilter('account', context.account, 'Account')
  addFilter('cost_center', context.cost_center, 'Cost Center')
  
  return filters
}

/**
 * Gets a human-readable summary of active filters
 * 
 * @param context - Insight context containing filter criteria
 * @returns Formatted string describing active filters
 * 
 * @example
 * ```typescript
 * const context = {
 *   supplier: 'ACME Corp',
 *   fiscal_year: 2024
 * }
 * 
 * const summary = getFiltersSummary(context)
 * // Returns: "Supplier: ACME Corp | Fiscal Year: 2024"
 * ```
 */
export function getFiltersSummary(context: InsightContext): string {
  const filters = getActiveFilters(context)
  
  if (filters.length === 0) {
    return 'No filters applied'
  }
  
  return filters.map(filter => {
    const valueStr = Array.isArray(filter.value) 
      ? filter.value.join(', ')
      : filter.value
    return `${filter.displayName}: ${valueStr}`
  }).join(' | ')
}

/**
 * Counts how many transactions match the given context filters
 * Useful for showing "X of Y transactions match" messages
 * 
 * @param transactions - Array of transaction records
 * @param context - Insight context containing filter criteria
 * @returns Object with total count and filtered count
 * 
 * @example
 * ```typescript
 * const context = { supplier: 'ACME' }
 * const stats = getFilterStats(transactions, context)
 * // Returns: { total: 1000, filtered: 250, percentage: 25 }
 * ```
 */
export function getFilterStats(
  transactions: Transaction[],
  context: InsightContext
): {
  total: number
  filtered: number
  percentage: number
} {
  const total = transactions.length
  const filtered = filterTransactionsByInsightContext(transactions, context).length
  const percentage = total > 0 ? Math.round((filtered / total) * 100) : 0
  
  return {
    total,
    filtered,
    percentage
  }
}

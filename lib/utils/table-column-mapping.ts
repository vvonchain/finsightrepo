/**
 * Table Column Mapping Utility
 * 
 * Provides table-aware column name resolution to avoid hardcoded column references
 * that break when different tables use different schema conventions.
 * 
 * @module lib/utils/table-column-mapping
 */

/**
 * Get the correct spend/amount column name for a given table
 */
export function getSpendColumn(tableName: string): string {
  const lowerTable = tableName.toLowerCase()
  
  // Aggregation tables (mv_*) use total_spend
  if (lowerTable.startsWith('mv_')) {
    return 'total_spend'
  }
  
  // CRITICAL: Check coupa_directspend BEFORE generic coupa check
  if (lowerTable === 'coupa_directspend' || lowerTable.includes('directspend')) {
    return 'line_total'
  }
  
  // Table-specific column mapping
  if (lowerTable.includes('baan') || lowerTable === 'baanspending') {
    return 'reporting_total'
  }
  
  if (lowerTable.includes('coupa') || lowerTable === 'coupaspending') {
    return 'amount' // or reporting_total_usd for USD amounts
  }
  
  if (lowerTable.includes('fact_p2p') || lowerTable === 'fact_p2p_unified') {
    return 'amount'
  }
  
  // Default fallback
  return 'amount'
}

/**
 * Get the correct fiscal year column name for a given table
 */
export function getFiscalYearColumn(tableName: string): string {
  const lowerTable = tableName.toLowerCase()
  
  // CRITICAL: Check coupa_directspend BEFORE generic coupa check
  // coupa_directspend uses order_date, not fiscal_year columns
  if (lowerTable === 'coupa_directspend' || lowerTable.includes('directspend')) {
    return 'order_date' // Uses date field, not fiscal year
  }
  
  if (lowerTable.includes('baan') || lowerTable === 'baanspending') {
    return 'year'
  }
  
  if (lowerTable.includes('coupa') || lowerTable === 'coupaspending') {
    return 'fiscal_year_number'
  }
  
  if (lowerTable.includes('fact_p2p') || lowerTable === 'fact_p2p_unified') {
    return 'fiscal_year'
  }
  
  return 'fiscal_year'
}

/**
 * Table-specific column mappings
 */
export const TABLE_COLUMNS = {
  baanspending: {
    spend: 'reporting_total',
    fiscalYear: 'year',
    fiscalQuarter: 'fiscal_quarter',
    fiscalMonth: 'fiscal_month',
    supplier: 'supplier',
    commodity: 'commodity',
    location: 'location'
  },
  coupaspending: {
    spend: 'amount',
    fiscalYear: 'fiscal_year_number',
    fiscalQuarter: 'fiscal_quarter',
    fiscalMonth: 'fiscal_year_month',
    entity: 'hfm_entity',
    costCenter: 'cost_center',
    account: 'account'
  },
  coupa_directspend: {
    spend: 'line_total',
    dateColumn: 'order_date',
    poNumber: 'po_number',
    supplier: 'supplier',
    item: 'item',
    requestedBy: 'requested_by',
    quantity: 'qty',
    price: 'price',
    orderStatus: 'order_status',
    orderTransmissionStatus: 'order_transmission_status',
    uom: 'uom'
  },
  fact_p2p_unified: {
    spend: 'amount',
    fiscalYear: 'fiscal_year',
    fiscalQuarter: 'fiscal_quarter',
    fiscalMonth: 'fiscal_month',
    dataSource: 'data_source'
  }
} as const

/**
 * Get all column mappings for a table
 */
export function getTableColumns(tableName: string) {
  const lowerTable = tableName.toLowerCase()
  
  // CRITICAL: Check coupa_directspend BEFORE generic coupa check
  if (lowerTable === 'coupa_directspend' || lowerTable.includes('directspend')) {
    return TABLE_COLUMNS.coupa_directspend
  }
  
  if (lowerTable.includes('baan') || lowerTable === 'baanspending') {
    return TABLE_COLUMNS.baanspending
  }
  
  if (lowerTable.includes('coupa') || lowerTable === 'coupaspending') {
    return TABLE_COLUMNS.coupaspending
  }
  
  if (lowerTable.includes('fact_p2p') || lowerTable === 'fact_p2p_unified') {
    return TABLE_COLUMNS.fact_p2p_unified
  }
  
  // Return default baanspending schema
  return TABLE_COLUMNS.baanspending
}

/**
 * Check if a table is the direct spend orders table
 */
export function isDirectSpendTable(tableName: string): boolean {
  const lowerTable = tableName.toLowerCase()
  return lowerTable === 'coupa_directspend' || lowerTable.includes('directspend')
}

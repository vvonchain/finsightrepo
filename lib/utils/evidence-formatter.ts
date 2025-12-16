/**
 * Evidence Data Formatter
 * Formats evidence data for display in chat responses
 */

import { NumberFormatter } from './number-format'

interface EvidenceRow {
  [key: string]: any
}

/**
 * Format evidence data for chat display
 * - Currency columns: $3.2M, $1.5K (no decimals)
 * - Fiscal year/period: '2024' (string format, not '2,024')
 * - Other numbers: Keep as-is or format with commas
 */
export function formatEvidenceForDisplay(rows: EvidenceRow[]): EvidenceRow[] {
  if (!rows || rows.length === 0) return rows

  return rows.map(row => {
    const formattedRow: EvidenceRow = {}

    for (const [key, value] of Object.entries(row)) {
      formattedRow[key] = formatColumnValue(key, value)
    }

    return formattedRow
  })
}

/**
 * Format a single column value based on column name
 */
function formatColumnValue(columnName: string, value: any): any {
  // Handle null/undefined
  if (value === null || value === undefined || value === '') {
    return value
  }

  const lowerName = columnName.toLowerCase()

  // Fiscal year and period columns - format as strings
  if (isFiscalYearColumn(lowerName)) {
    return formatFiscalYear(value)
  }

  // Currency columns - format with abbreviations, no decimals
  if (isCurrencyColumn(lowerName)) {
    return formatCurrencyValue(value)
  }

  // Keep other values as-is
  return value
}

/**
 * Check if column is a fiscal year or period column
 */
function isFiscalYearColumn(columnName: string): boolean {
  return (
    columnName === 'fiscal_year' ||
    columnName === 'year' ||
    columnName === 'period' ||
    columnName === 'fiscal_year_number'
  )
}

/**
 * Check if column contains currency/monetary values
 */
function isCurrencyColumn(columnName: string): boolean {
  return (
    columnName.includes('total') ||
    columnName.includes('spend') ||
    columnName.includes('amount') ||
    columnName.includes('cost') ||
    columnName.includes('price') ||
    columnName.includes('revenue') ||
    columnName.includes('savings') ||
    columnName === 'baan_total' ||
    columnName === 'coupa_total' ||
    columnName === 'total_spend'
  )
}

/**
 * Format fiscal year as string (e.g., '2024' not '2,024')
 */
function formatFiscalYear(value: any): string {
  const numValue = typeof value === 'number' ? value : parseFloat(value)
  
  if (isNaN(numValue)) {
    return String(value)
  }

  // Return as plain string without commas
  return String(Math.round(numValue))
}

/**
 * Format currency value with abbreviations and no decimals for millions, 1 decimal for thousands
 * Examples: $3.2M, $1.5K, $500
 */
function formatCurrencyValue(value: any): string {
  const numValue = typeof value === 'number' ? value : parseFloat(value)
  
  if (isNaN(numValue)) {
    return String(value)
  }

  const absValue = Math.abs(numValue)

  // Millions - show 1 decimal, remove trailing .0
  if (absValue >= 1000000) {
    const millions = numValue / 1000000
    const formatted = millions.toFixed(1)
    return `$${formatted.replace(/\.0$/, '')}M`
  }
  
  // Thousands - show 1 decimal for precision, remove trailing .0
  if (absValue >= 1000) {
    const thousands = numValue / 1000
    const formatted = thousands.toFixed(1)
    return `$${formatted.replace(/\.0$/, '')}K`
  }
  
  // Under 1000 - no decimals
  return `$${Math.round(numValue).toLocaleString()}`
}

/**
 * Format entire evidence dataset (for batch processing)
 */
export function formatEvidenceDataset(data: {
  rows: EvidenceRow[]
  columns?: any[]
  [key: string]: any
}): typeof data {
  return {
    ...data,
    rows: formatEvidenceForDisplay(data.rows)
  }
}

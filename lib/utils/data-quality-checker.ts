/**
 * Data Quality Checker - Generates warnings for data quality issues
 * Alerts users about unclassified suppliers and incomplete time periods
 */

export interface DataQualityWarning {
  type: 'unclassified_suppliers' | 'incomplete_time_period' | 'data_coverage'
  message: string
  severity: 'warning' | 'info'
}

/**
 * Check if data has high percentage of unclassified suppliers
 * Warns if >50% is unclassified
 */
export function checkUnclassifiedSuppliers(data: any[]): DataQualityWarning | null {
  if (!Array.isArray(data) || data.length === 0) {
    return null
  }

  // Check for supplier classification fields
  const supplierField = data[0]?.supplier_name || data[0]?.supplier || data[0]?.vendor
  if (!supplierField) {
    return null // No supplier field detected
  }

  // Count unclassified suppliers
  const unclassifiedCount = data.filter(row => {
    const supplier = (row.supplier_name || row.supplier || row.vendor || '').toString().toLowerCase()
    return supplier.includes('unclassified') || supplier === '' || supplier === 'unknown'
  }).length

  const unclassifiedPercentage = (unclassifiedCount / data.length) * 100

  if (unclassifiedPercentage > 50) {
    return {
      type: 'unclassified_suppliers',
      message: `Data Quality Note: ${Math.round(unclassifiedPercentage)}% of spend is unclassified. Supplier classification recommended.`,
      severity: 'warning'
    }
  }

  return null
}

/**
 * Check if query mentions future time periods with incomplete data
 * Warns about incomplete 2025 data (only Q1-Q2 available)
 */
export function checkTimePeriodCompleteness(query: string, data: any[]): DataQualityWarning | null {
  if (!query) {
    return null
  }

  const normalized = query.toLowerCase()
  
  // Check if query mentions 2025
  const mentions2025 = /2025|fy2025|fiscal\s*year\s*2025/i.test(query)
  
  if (mentions2025) {
    // Check if data contains 2025 records
    const has2025Data = data.some(row => {
      const year = row.fiscal_year_number || row.year || row.fiscal_year
      return year === 2025 || year === '2025'
    })

    // Check for Q3/Q4 mentions
    const mentionsQ3Q4 = /q3|q4|quarter\s*3|quarter\s*4|third\s*quarter|fourth\s*quarter/i.test(query)

    if (has2025Data || mentionsQ3Q4) {
      return {
        type: 'incomplete_time_period',
        message: 'Time Period Note: 2025 data only available through Q2. Q3-Q4 projections not included.',
        severity: 'info'
      }
    }
  }

  return null
}

/**
 * Check for data coverage gaps
 */
export function checkDataCoverage(data: any[], query: string): DataQualityWarning | null {
  if (!Array.isArray(data) || data.length === 0) {
    return {
      type: 'data_coverage',
      message: 'Data Coverage Note: No records found matching query criteria. Try broader search parameters.',
      severity: 'warning'
    }
  }

  // Check for very small datasets that might indicate incomplete results
  if (data.length < 5 && query.length > 20) {
    return {
      type: 'data_coverage',
      message: `Data Coverage Note: Only ${data.length} records found. Results may be incomplete.`,
      severity: 'info'
    }
  }

  return null
}

/**
 * Generate all quality warnings for given data and query
 * Returns array of warning strings to display to user
 */
export function generateQualityWarnings(data: any[], query: string): string[] {
  const warnings: string[] = []

  // Check for unclassified suppliers
  const unclassifiedWarning = checkUnclassifiedSuppliers(data)
  if (unclassifiedWarning) {
    warnings.push(`⚠️ ${unclassifiedWarning.message}`)
  }

  // Check for incomplete time periods
  const timeWarning = checkTimePeriodCompleteness(query, data)
  if (timeWarning) {
    warnings.push(`⚠️ ${timeWarning.message}`)
  }

  // Check for data coverage gaps (only if not already caught by other checks)
  if (warnings.length === 0) {
    const coverageWarning = checkDataCoverage(data, query)
    if (coverageWarning && coverageWarning.severity === 'warning') {
      warnings.push(`⚠️ ${coverageWarning.message}`)
    }
  }

  return warnings
}

/**
 * Format warnings for display in Pro persona responses
 */
export function formatWarningsForPro(warnings: string[]): string {
  if (warnings.length === 0) {
    return ''
  }

  return warnings.join('\n') + '\n\n'
}

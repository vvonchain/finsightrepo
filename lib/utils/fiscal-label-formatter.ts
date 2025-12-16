/**
 * Fiscal Label Formatter
 * 
 * Provides consistent fiscal year labeling across all responses.
 * Resolves Issue #3: "Fiscal year labeling inconsistencies"
 * 
 * Standards:
 * - Always use "FY" prefix for fiscal years: FY2024, FY2023
 * - Use "Q1-Q4" with fiscal year: Q1 FY2024
 * - Use consistent date ranges for fiscal quarters
 */

export interface FiscalPeriod {
  year: number
  quarter?: number
  month?: number
  label: string
  shortLabel: string
  dateRange: { start: string; end: string }
}

/**
 * Format a fiscal year label consistently
 * Always returns "FY{YYYY}" format
 */
export function formatFiscalYear(year: number | string): string {
  const numYear = typeof year === 'string' ? parseInt(year, 10) : year
  if (isNaN(numYear)) return 'FY????'
  return `FY${numYear}`
}

/**
 * Format a fiscal quarter label consistently
 * Returns "Q{N} FY{YYYY}" format
 */
export function formatFiscalQuarter(year: number | string, quarter: number | string): string {
  const numYear = typeof year === 'string' ? parseInt(year, 10) : year
  const numQuarter = typeof quarter === 'string' ? parseInt(quarter, 10) : quarter
  
  if (isNaN(numYear) || isNaN(numQuarter)) return 'Q? FY????'
  if (numQuarter < 1 || numQuarter > 4) return `Q? FY${numYear}`
  
  return `Q${numQuarter} FY${numYear}`
}

/**
 * Format a fiscal month label
 * Returns "Month FY{YYYY}" format
 */
export function formatFiscalMonth(year: number | string, month: number | string): string {
  const numYear = typeof year === 'string' ? parseInt(year, 10) : year
  const numMonth = typeof month === 'string' ? parseInt(month, 10) : month
  
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 
                      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  
  if (isNaN(numYear) || isNaN(numMonth) || numMonth < 1 || numMonth > 12) {
    return `??? FY${numYear || '????'}`
  }
  
  return `${monthNames[numMonth - 1]} FY${numYear}`
}

/**
 * Get the last day of a given month
 */
function getLastDayOfMonth(year: number, month: number): number {
  // Months with 31 days: Jan(1), Mar(3), May(5), Jul(7), Aug(8), Oct(10), Dec(12)
  const thirtyOneDayMonths = [1, 3, 5, 7, 8, 10, 12]
  // Months with 30 days: Apr(4), Jun(6), Sep(9), Nov(11)
  const thirtyDayMonths = [4, 6, 9, 11]
  
  if (thirtyOneDayMonths.includes(month)) {
    return 31
  }
  
  if (thirtyDayMonths.includes(month)) {
    return 30
  }
  
  // February - check for leap year
  if (month === 2) {
    const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0)
    return isLeapYear ? 29 : 28
  }
  
  return 31 // Fallback
}

/**
 * Get fiscal period details including date ranges
 */
export function getFiscalPeriod(year: number, quarter?: number): FiscalPeriod {
  const fy = formatFiscalYear(year)
  
  if (quarter && quarter >= 1 && quarter <= 4) {
    const quarterStartMonths = [1, 4, 7, 10]
    const quarterEndMonths = [3, 6, 9, 12]
    const startMonth = quarterStartMonths[quarter - 1]
    const endMonth = quarterEndMonths[quarter - 1]
    const lastDay = getLastDayOfMonth(year, endMonth)
    
    return {
      year,
      quarter,
      label: `Q${quarter} ${fy}`,
      shortLabel: `Q${quarter} FY${year.toString().slice(-2)}`,
      dateRange: {
        start: `${year}-${startMonth.toString().padStart(2, '0')}-01`,
        end: `${year}-${endMonth.toString().padStart(2, '0')}-${lastDay.toString().padStart(2, '0')}`
      }
    }
  }
  
  return {
    year,
    label: fy,
    shortLabel: `FY${year.toString().slice(-2)}`,
    dateRange: {
      start: `${year}-01-01`,
      end: `${year}-12-31`
    }
  }
}

/**
 * Format year-over-year comparison label
 * Returns "FY{YYYY} vs FY{YYYY}" format
 */
export function formatYoYComparison(year1: number | string, year2: number | string): string {
  return `${formatFiscalYear(year1)} vs ${formatFiscalYear(year2)}`
}

/**
 * Format quarter-over-quarter comparison label
 * Returns "Q{N} FY{YYYY} vs Q{N} FY{YYYY}" format
 */
export function formatQoQComparison(
  year1: number | string, 
  quarter1: number | string,
  year2: number | string,
  quarter2: number | string
): string {
  return `${formatFiscalQuarter(year1, quarter1)} vs ${formatFiscalQuarter(year2, quarter2)}`
}

/**
 * Normalize fiscal year from various input formats
 * Handles: 2024, "2024", "FY2024", "FY24", "fiscal 2024"
 */
export function normalizeFiscalYear(input: any): number | null {
  if (typeof input === 'number') {
    return input >= 1900 && input <= 2100 ? input : null
  }
  
  if (typeof input === 'string') {
    const cleaned = input.replace(/[^0-9]/g, '')
    const num = parseInt(cleaned, 10)
    
    if (cleaned.length === 2) {
      return num >= 0 && num <= 99 ? 2000 + num : null
    }
    
    if (cleaned.length === 4 && num >= 1900 && num <= 2100) {
      return num
    }
  }
  
  return null
}

/**
 * Validate and format fiscal data in response
 * Ensures consistent labeling across all fiscal references
 */
export function ensureConsistentFiscalLabeling(data: any[]): any[] {
  return data.map(row => {
    const processed = { ...row }
    
    if (row.fiscal_year || row.fiscal_year_number || row.year) {
      const year = normalizeFiscalYear(row.fiscal_year || row.fiscal_year_number || row.year)
      if (year) {
        processed.fiscal_year_label = formatFiscalYear(year)
        processed.fiscal_year_value = year
      }
    }
    
    if (row.fiscal_quarter || row.fiscal_quarter_number || row.quarter) {
      const quarter = parseInt(row.fiscal_quarter || row.fiscal_quarter_number || row.quarter, 10)
      const year = normalizeFiscalYear(row.fiscal_year || row.fiscal_year_number || row.year)
      if (year && quarter >= 1 && quarter <= 4) {
        processed.fiscal_quarter_label = formatFiscalQuarter(year, quarter)
      }
    }
    
    return processed
  })
}

/**
 * Generate fiscal period header for tables
 */
export function generateFiscalTableHeaders(years: number[], includeQuarters: boolean = false): string[] {
  const headers: string[] = []
  
  for (const year of years.sort()) {
    if (includeQuarters) {
      for (let q = 1; q <= 4; q++) {
        headers.push(formatFiscalQuarter(year, q))
      }
    } else {
      headers.push(formatFiscalYear(year))
    }
  }
  
  return headers
}

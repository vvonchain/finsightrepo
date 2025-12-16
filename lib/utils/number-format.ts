/**
 * Number Formatting Utilities
 * 
 * Consistent number formatting throughout the application
 */

export class NumberFormatter {
  /**
   * Format currency with intelligent abbreviation
   * Examples: $1.2M, $345K, $89
   */
  static currency(amount: number, decimals?: number): string {
    if (isNaN(amount) || amount === null || amount === undefined) {
      return '$0'
    }

    const absAmount = Math.abs(amount)

    if (absAmount >= 1000000) {
      const millions = amount / 1000000
      return `$${millions.toFixed(decimals !== undefined ? decimals : 1)}M`
    } else if (absAmount >= 1000) {
      const thousands = amount / 1000
      return `$${Math.round(thousands)}K`
    } else {
      return `$${Math.round(amount).toLocaleString()}`
    }
  }

  /**
   * Format currency with full precision
   * Examples: $1,234,567.89, $123.45
   */
  static currencyFull(amount: number, decimals: number = 2): string {
    if (isNaN(amount) || amount === null || amount === undefined) {
      return '$0.00'
    }

    return `$${amount.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    })}`
  }

  /**
   * Format percentage
   * Examples: 6.2%, 15.5%, 100.0%
   */
  static percentage(value: number, decimals: number = 1): string {
    if (isNaN(value) || value === null || value === undefined) {
      return '0%'
    }

    return `${value.toFixed(decimals)}%`
  }

  /**
   * Format large numbers with commas
   * Examples: 1,234, 567,890
   */
  static number(value: number, decimals: number = 0): string {
    if (isNaN(value) || value === null || value === undefined) {
      return '0'
    }

    return value.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    })
  }

  /**
   * Format abbreviated numbers
   * Examples: 1.2M, 345K, 89
   */
  static abbreviated(value: number, decimals?: number): string {
    if (isNaN(value) || value === null || value === undefined) {
      return '0'
    }

    const absValue = Math.abs(value)

    if (absValue >= 1000000000) {
      return `${(value / 1000000000).toFixed(decimals !== undefined ? decimals : 1)}B`
    } else if (absValue >= 1000000) {
      return `${(value / 1000000).toFixed(decimals !== undefined ? decimals : 1)}M`
    } else if (absValue >= 1000) {
      return `${(value / 1000).toFixed(decimals !== undefined ? decimals : 0)}K`
    } else {
      return value.toFixed(decimals !== undefined ? decimals : 0)
    }
  }

  /**
   * Parse currency string to number
   * Examples: "$1.2M" -> 1200000, "$345K" -> 345000
   */
  static parseCurrency(value: string): number {
    if (!value) return 0

    const cleaned = value.replace(/[$,]/g, '')
    const multiplier = cleaned.includes('M') ? 1000000 : 
                      cleaned.includes('K') ? 1000 :
                      cleaned.includes('B') ? 1000000000 : 1
    
    const number = parseFloat(cleaned.replace(/[MKB]/g, ''))
    return isNaN(number) ? 0 : number * multiplier
  }

  /**
   * Format date range
   * Examples: "2023-2024", "Q1 2025", "Jan-Dec 2024"
   */
  static dateRange(start: string | Date, end: string | Date, format: 'year' | 'quarter' | 'month' = 'year'): string {
    const startDate = typeof start === 'string' ? new Date(start) : start
    const endDate = typeof end === 'string' ? new Date(end) : end

    if (format === 'year') {
      return `${startDate.getFullYear()}-${endDate.getFullYear()}`
    } else if (format === 'quarter') {
      const startQ = Math.floor(startDate.getMonth() / 3) + 1
      const endQ = Math.floor(endDate.getMonth() / 3) + 1
      return `Q${startQ} ${startDate.getFullYear()} - Q${endQ} ${endDate.getFullYear()}`
    } else {
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      return `${monthNames[startDate.getMonth()]} ${startDate.getFullYear()} - ${monthNames[endDate.getMonth()]} ${endDate.getFullYear()}`
    }
  }

  /**
   * Format variance (with sign and color indication)
   * Examples: "+$1.2M", "-$345K"
   */
  static variance(amount: number, showSign: boolean = true): string {
    if (isNaN(amount) || amount === null || amount === undefined) {
      return '$0'
    }

    const formatted = this.currency(Math.abs(amount))
    if (showSign) {
      return amount > 0 ? `+${formatted}` : amount < 0 ? `-${formatted}` : formatted
    }
    return formatted
  }
}

/**
 * Convenience exports
 */
export const formatCurrency = NumberFormatter.currency
export const formatCurrencyFull = NumberFormatter.currencyFull
export const formatPercentage = NumberFormatter.percentage
export const formatNumber = NumberFormatter.number
export const formatAbbreviated = NumberFormatter.abbreviated
export const parseCurrency = NumberFormatter.parseCurrency
export const formatDateRange = NumberFormatter.dateRange
export const formatVariance = NumberFormatter.variance

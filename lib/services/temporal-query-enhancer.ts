/**
 * Temporal Query Enhancer - Detects and enhances temporal comparison queries
 * Ensures year-over-year and multi-year queries retrieve data for ALL relevant years
 */

const MONTH_NAMES: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  jun: 6,
  jul: 7,
  aug: 8,
  sept: 9,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12
}

const MONTH_NUMBER_TO_NAME: Record<number, string> = {
  1: 'January',
  2: 'February',
  3: 'March',
  4: 'April',
  5: 'May',
  6: 'June',
  7: 'July',
  8: 'August',
  9: 'September',
  10: 'October',
  11: 'November',
  12: 'December'
}

export interface TemporalContext {
  isTemporalQuery: boolean
  comparisonType: 'yoy' | 'comparison' | 'single_period' | 'range' | 'month' | 'month_comparison'
  years: number[]
  periods?: string[]
  month?: number
  monthName?: string
  months?: Array<{ year: number; month: number; monthName: string }>
  timeframeFilter: string | null
  originalQuery: string
}

export class TemporalQueryEnhancer {
  /**
   * Detect if query is temporal and extract relevant years
   */
  static detectTemporalContext(query: string): TemporalContext {
    const normalized = query.toLowerCase().trim()
    
    // Year-over-Year patterns - includes growth rate queries
    const yoyPattern = /yoy|year[\s-]over[\s-]year|year[\s-]on[\s-]year|y[\s-]o[\s-]y|annual comparison|yearly comparison|growth\s+rate|year.*growth|growth.*year/i
    if (yoyPattern.test(query)) {
      return {
        isTemporalQuery: true,
        comparisonType: 'yoy',
        years: [2023, 2024], // Complete years with data
        timeframeFilter: `fiscal_day >= '2023-01-01'::date AND fiscal_day <= '2024-12-31'::date`,
        originalQuery: query
      }
    }
    
    // Explicit year comparisons: "2024 vs 2023", "compare 2024 to 2023", "2024 versus 2023"
    const comparisonPattern = /(\d{4})\s*(?:vs|versus|compared?\s+to|against|and)\s*(\d{4})/i
    const comparisonMatch = query.match(comparisonPattern)
    if (comparisonMatch) {
      const year1 = parseInt(comparisonMatch[1])
      const year2 = parseInt(comparisonMatch[2])
      const years = [Math.min(year1, year2), Math.max(year1, year2)]
      
      return {
        isTemporalQuery: true,
        comparisonType: 'comparison',
        years,
        timeframeFilter: `fiscal_day >= '${years[0]}-01-01'::date AND fiscal_day <= '${years[1]}-12-31'::date`,
        originalQuery: query
      }
    }
    
    // "This year vs last year" patterns
    const thisVsLastPattern = /(?:this|current)\s+year\s+(?:vs|versus|compared?\s+to)\s+(?:last|previous)\s+year/i
    if (thisVsLastPattern.test(query)) {
      const currentYear = new Date().getFullYear()
      return {
        isTemporalQuery: true,
        comparisonType: 'yoy',
        years: [currentYear - 1, currentYear],
        timeframeFilter: `fiscal_day >= '${currentYear - 1}-01-01'::date AND fiscal_day <= '${currentYear}-12-31'::date`,
        originalQuery: query
      }
    }
    
    // Quarter comparisons: "Q4 2024 vs Q4 2023", "Q1 2024 compared to Q1 2023"
    // ENHANCED: Issue #2 - Properly handle Q1 2023 comparative data
    const quarterComparisonPattern = /q([1-4])\s*(\d{4})\s*(?:vs|versus|compared?\s+to)\s*q([1-4])\s*(\d{4})/i
    const quarterMatch = query.match(quarterComparisonPattern)
    if (quarterMatch) {
      const q1 = parseInt(quarterMatch[1])
      const year1 = parseInt(quarterMatch[2])
      const q2 = parseInt(quarterMatch[3])
      const year2 = parseInt(quarterMatch[4])
      const years = [Math.min(year1, year2), Math.max(year1, year2)]
      
      // Create explicit quarter periods for proper filtering
      const periods = [
        `Q${q1} ${year1}`,
        `Q${q2} ${year2}`
      ]
      
      console.log(`[TemporalQueryEnhancer] Quarter comparison detected: ${periods.join(' vs ')}`)
      
      return {
        isTemporalQuery: true,
        comparisonType: 'comparison',
        years,
        periods,
        timeframeFilter: null, // Will be handled by generateTemporalFilter with quarter logic
        originalQuery: query
      }
    }
    
    // Single quarter query: "Q1 2023 spend", "spending in Q4 2024"
    const singleQuarterPattern = /q([1-4])\s*(\d{4})/i
    const singleQuarterMatch = query.match(singleQuarterPattern)
    if (singleQuarterMatch && !query.match(/q[1-4]\s*\d{4}\s*(?:vs|versus|compared?\s+to)/i)) {
      const quarter = parseInt(singleQuarterMatch[1])
      const year = parseInt(singleQuarterMatch[2])
      
      return {
        isTemporalQuery: true,
        comparisonType: 'single_period',
        years: [year],
        periods: [`Q${quarter} ${year}`],
        timeframeFilter: null, // Will be handled by generateTemporalFilter
        originalQuery: query
      }
    }
    
    // Month comparisons: "March 2024 vs April 2023"
    const monthComparisonPattern = /(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\s*(202[3-5])\s*(?:vs|versus|compared?\s+to)\s*(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\s*(202[3-5])/i
    const monthComparisonMatch = query.match(monthComparisonPattern)
    if (monthComparisonMatch) {
      const month1Str = monthComparisonMatch[1].toLowerCase()
      const year1 = parseInt(monthComparisonMatch[2])
      const month2Str = monthComparisonMatch[3].toLowerCase()
      const year2 = parseInt(monthComparisonMatch[4])
      
      const month1 = MONTH_NAMES[month1Str]
      const month2 = MONTH_NAMES[month2Str]
      
      if (month1 && month2) {
        // Use normalized full month names (not abbreviations)
        const month1Name = MONTH_NUMBER_TO_NAME[month1]
        const month2Name = MONTH_NUMBER_TO_NAME[month2]
        const years = year1 === year2 ? [year1] : [Math.min(year1, year2), Math.max(year1, year2)]
        
        return {
          isTemporalQuery: true,
          comparisonType: 'month_comparison',
          years,
          months: [
            { year: year1, month: month1, monthName: month1Name },
            { year: year2, month: month2, monthName: month2Name }
          ],
          monthName: `${month1Name} ${year1} vs ${month2Name} ${year2}`,
          periods: [`${month1Name} ${year1}`, `${month2Name} ${year2}`],
          timeframeFilter: null, // Will be handled by generateTemporalFilter
          originalQuery: query
        }
      }
    }
    
    // Single month patterns: "March 2024", "spending for April", "June 2023 data"
    // Exclude relative phrases like "last month", "this month"
    const hasRelativeMonth = /\b(last|this|next|previous)\s+month/i.test(query)
    if (!hasRelativeMonth) {
      const monthPattern = /(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\s*(202[3-5])?/i
      const monthMatch = query.match(monthPattern)
      
      if (monthMatch) {
        const monthStr = monthMatch[1].toLowerCase()
        const year = monthMatch[2] ? parseInt(monthMatch[2]) : 2024
        
        const monthNumber = MONTH_NAMES[monthStr]
        if (monthNumber) {
          // Use normalized full month name (not abbreviation)
          const monthName = MONTH_NUMBER_TO_NAME[monthNumber]
          
          return {
            isTemporalQuery: true,
            comparisonType: 'month',
            years: [year],
            month: monthNumber,
            monthName,
            timeframeFilter: `baan_year = ${year} AND baan_month = ${monthNumber}`,
            originalQuery: query
          }
        }
      }
    }
    
    // Range patterns: "2023-2024", "from 2023 to 2024"
    const rangePattern = /(?:from\s+)?(\d{4})[\s-]+(?:to\s+)?(\d{4})/i
    const rangeMatch = query.match(rangePattern)
    if (rangeMatch && rangeMatch[1] !== rangeMatch[2]) {
      const year1 = parseInt(rangeMatch[1])
      const year2 = parseInt(rangeMatch[2])
      const years = [Math.min(year1, year2), Math.max(year1, year2)]
      
      return {
        isTemporalQuery: true,
        comparisonType: 'range',
        years,
        timeframeFilter: `fiscal_day >= '${years[0]}-01-01'::date AND fiscal_day <= '${years[1]}-12-31'::date`,
        originalQuery: query
      }
    }
    
    // Single year patterns: "in 2024", "for 2024", "2024 spending"
    const singleYearPattern = /(?:in|for|during)\s+(\d{4})|(\d{4})\s+(?:spend|data|year)/i
    const singleYearMatch = query.match(singleYearPattern)
    if (singleYearMatch) {
      const year = parseInt(singleYearMatch[1] || singleYearMatch[2])
      return {
        isTemporalQuery: true,
        comparisonType: 'single_period',
        years: [year],
        timeframeFilter: `fiscal_day >= '${year}-01-01'::date AND fiscal_day <= '${year}-12-31'::date`,
        originalQuery: query
      }
    }
    
    // Not a temporal query - default to 2024 (our primary data year)
    return {
      isTemporalQuery: false,
      comparisonType: 'single_period',
      years: [2024], // Default to 2024 where we have complete data
      timeframeFilter: null,
      originalQuery: query
    }
  }
  
  /**
   * Generate SQL WHERE clause for temporal filtering
   * Auto-detects correct year column based on table name
   */
  static generateTemporalFilter(context: TemporalContext, tableAlias?: string, tableName?: string): string {
    // Auto-detect year column based on table name
    const yearColumnName = this.getYearColumnName(tableName || '')
    const monthColumnName = this.getMonthColumnName(tableName || '')
    const prefix = tableAlias ? `${tableAlias}.` : ''
    
    // Handle month comparison queries: "March 2024 vs April 2023"
    if (context.comparisonType === 'month_comparison' && context.months && context.months.length === 2) {
      // If table doesn't support month filtering, fall back to year-only
      if (!monthColumnName) {
        console.warn(`[TemporalQueryEnhancer] Table '${tableName}' doesn't support month filtering. Falling back to year-only filter.`)
        return `${prefix}${yearColumnName} IN (${context.years.join(', ')})`
      }
      const month1 = context.months[0]
      const month2 = context.months[1]
      return `((${prefix}${yearColumnName} = ${month1.year} AND ${prefix}${monthColumnName} = ${month1.month}) OR (${prefix}${yearColumnName} = ${month2.year} AND ${prefix}${monthColumnName} = ${month2.month}))`
    }
    
    // Handle single month queries: "March 2024", "spending for April"
    if (context.comparisonType === 'month' && context.month) {
      // If table doesn't support month filtering, fall back to year-only
      if (!monthColumnName) {
        console.warn(`[TemporalQueryEnhancer] Table '${tableName}' doesn't support month filtering. Falling back to year-only filter.`)
        return `${prefix}${yearColumnName} = ${context.years[0]}`
      }
      return `${prefix}${yearColumnName} = ${context.years[0]} AND ${prefix}${monthColumnName} = ${context.month}`
    }
    
    // Handle quarter comparison queries: "Q1 2024 vs Q1 2023"
    // FIXED: Must come before early return for null timeframeFilter
    if (context.comparisonType === 'comparison' && context.periods && context.periods.length > 0) {
      // Extract quarter numbers from periods like "Q1 2024", "Q1 2023"
      const quarterFilters: string[] = []
      const quarterColumnName = this.getQuarterColumnName(tableName || '')
      
      for (const period of context.periods) {
        const match = period.match(/Q([1-4])\s*(\d{4})/i)
        if (match) {
          const quarter = parseInt(match[1])
          const year = parseInt(match[2])
          if (quarterColumnName) {
            quarterFilters.push(`(${prefix}${yearColumnName} = ${year} AND ${prefix}${quarterColumnName} = ${quarter})`)
          } else {
            // Fallback to month-based quarter calculation
            const startMonth = (quarter - 1) * 3 + 1
            const endMonth = quarter * 3
            if (monthColumnName) {
              quarterFilters.push(`(${prefix}${yearColumnName} = ${year} AND ${prefix}${monthColumnName} BETWEEN ${startMonth} AND ${endMonth})`)
            } else {
              // Table doesn't support quarter/month, just use year
              quarterFilters.push(`${prefix}${yearColumnName} = ${year}`)
            }
          }
        }
      }
      
      if (quarterFilters.length > 0) {
        return `(${quarterFilters.join(' OR ')})`
      }
    }
    
    // For comparison/yoy queries, use yearColumnName IN (year1, year2)
    // FIXED: Check this BEFORE early return for null timeframeFilter
    if (context.comparisonType === 'comparison' || context.comparisonType === 'yoy') {
      return `${prefix}${yearColumnName} IN (${context.years.join(', ')})`
    }
    
    if (!context.isTemporalQuery || !context.timeframeFilter) {
      // Default to current year for non-temporal queries
      return `${prefix}${yearColumnName} = ${context.years[0]}`
    }
    
    // For range queries, use BETWEEN
    if (context.comparisonType === 'range' && context.years.length === 2) {
      return `${prefix}${yearColumnName} BETWEEN ${context.years[0]} AND ${context.years[1]}`
    }
    
    // Single year
    return `${prefix}${yearColumnName} = ${context.years[0]}`
  }
  
  /**
   * Get correct year column name based on table
   */
  static getYearColumnName(tableName: string): string {
    const table = tableName.toLowerCase()
    
    if (table.includes('baan')) return 'year'
    if (table.includes('coupa')) return 'fiscal_year_number'
    if (table.includes('procurement_to_pay') || table.includes('p2p')) {
      // For procurement_to_pay, use baan year for month-based queries
      return 'baan_year'
    }
    
    // Default fallback
    return 'fiscal_year_number'
  }
  
  /**
   * Get correct month column name based on table
   * Returns null if table doesn't have a month column
   */
  static getMonthColumnName(tableName: string): string | null {
    const table = tableName.toLowerCase()
    
    if (table.includes('baan') && !table.includes('coupa')) return 'month'
    if (table.includes('coupaspending') || table === 'coupa') return 'fiscal_year_month'
    if (table.includes('procurement_to_pay') || table.includes('p2p')) {
      // For procurement_to_pay, use baan month
      return 'baan_month'
    }
    
    // Return null if table doesn't have a recognized month column
    // This will trigger fallback to year-only filtering
    return null
  }
  
  /**
   * Get correct quarter column name based on table
   * Returns null if table doesn't have a quarter column
   */
  static getQuarterColumnName(tableName: string): string | null {
    const table = tableName.toLowerCase()
    
    if (table.includes('coupa')) return 'fiscal_quarter_number'
    if (table.includes('procurement_to_pay') || table.includes('p2p')) return 'fiscal_quarter'
    if (table.includes('baan')) return null // baanspending doesn't have quarter column
    
    // Default fallback for tables with quarter column
    return 'fiscal_quarter_number'
  }
  
  /**
   * Check if table supports month-level filtering
   */
  static tableSupportsMonthFiltering(tableName: string): boolean {
    const monthColumn = this.getMonthColumnName(tableName)
    return monthColumn !== null
  }
  
  /**
   * Check if query needs year-over-year aggregation
   */
  static needsYoYAggregation(context: TemporalContext): boolean {
    // For month comparisons, only enable YoY if years are different
    if (context.comparisonType === 'month_comparison') {
      return context.years.length > 1
    }
    
    return context.isTemporalQuery && 
           (context.comparisonType === 'yoy' || 
            context.comparisonType === 'comparison' ||
            (context.comparisonType === 'range' && context.years.length === 2)) && // Range with 2 years is YoY
           context.years.length > 1
  }
  
  /**
   * Generate year-over-year SQL query template
   * UPDATED: Uses procurement_to_pay for temporal analysis
   * Supports 'total' dimension for aggregate totals without grouping
   */
  static generateYoYSQLTemplate(dimension: 'supplier' | 'cost_center' | 'commodity' | 'hfm_entity' | 'total', context: TemporalContext): string {
    // Use procurement_to_pay for P2P reconciliation temporal queries
    const table = 'procurement_to_pay'
    const amountColumn = 'baan_reporting_total'
    const yearColumn = 'baan_year'
    
    // FIXED: Add quarter filter if query mentions Q1/Q2/Q3/Q4
    let whereClause = `WHERE ${yearColumn} IN (${context.years.join(', ')})`
    if (context.originalQuery && /Q([1-4])/i.test(context.originalQuery)) {
      const quarterMatch = context.originalQuery.match(/Q([1-4])/i)
      if (quarterMatch) {
        const quarter = quarterMatch[1]
        whereClause += ` AND fiscal_quarter = ${quarter}`
        console.log(`[YoY SQL] Adding quarter filter: fiscal_quarter = ${quarter}`)
      }
    }
    
    // FIXED: Handle 'total' dimension - aggregate without grouping
    if (dimension === 'total') {
      return `
        SELECT 
          '${context.originalQuery.substring(0, 50)}' as comparison_label,
          SUM(CASE WHEN ${yearColumn} = ${context.years[0]} THEN ${amountColumn} ELSE 0 END) as year_${context.years[0]}_spend,
          SUM(CASE WHEN ${yearColumn} = ${context.years[1] || context.years[0]} THEN ${amountColumn} ELSE 0 END) as year_${context.years[1] || context.years[0]}_spend,
          SUM(CASE WHEN ${yearColumn} = ${context.years[1] || context.years[0]} THEN ${amountColumn} ELSE 0 END) - 
          SUM(CASE WHEN ${yearColumn} = ${context.years[0]} THEN ${amountColumn} ELSE 0 END) as change_amount,
          CASE 
            WHEN SUM(CASE WHEN ${yearColumn} = ${context.years[0]} THEN ${amountColumn} ELSE 0 END) > 0 THEN 
              ROUND(((SUM(CASE WHEN ${yearColumn} = ${context.years[1] || context.years[0]} THEN ${amountColumn} ELSE 0 END) - 
                      SUM(CASE WHEN ${yearColumn} = ${context.years[0]} THEN ${amountColumn} ELSE 0 END)) / 
                      SUM(CASE WHEN ${yearColumn} = ${context.years[0]} THEN ${amountColumn} ELSE 0 END)) * 100, 2)
            ELSE 0
          END as change_percentage,
          COUNT(DISTINCT CASE WHEN ${yearColumn} = ${context.years[0]} THEN id END) as year_${context.years[0]}_count,
          COUNT(DISTINCT CASE WHEN ${yearColumn} = ${context.years[1] || context.years[0]} THEN id END) as year_${context.years[1] || context.years[0]}_count
        FROM ${table}
        ${whereClause}
      `
    }
    
    // Regular dimension-based breakdown
    const dimensionColumn = dimension === 'hfm_entity' ? 'hfm_entity' : 
                           dimension === 'cost_center' ? 'cost_center' :
                           dimension === 'commodity' ? 'commodity' : 'supplier'
    
    return `
      WITH yearly_data AS (
        SELECT 
          ${dimensionColumn},
          ${yearColumn},
          SUM(${amountColumn}) as total_spend,
          COUNT(*) as transaction_count
        FROM ${table}
        ${whereClause}
        GROUP BY ${dimensionColumn}, ${yearColumn}
      ),
      comparison AS (
        SELECT 
          ${dimensionColumn},
          MAX(CASE WHEN ${yearColumn} = ${context.years[0]} THEN total_spend END) as year_${context.years[0]}_spend,
          MAX(CASE WHEN ${yearColumn} = ${context.years[1] || context.years[0]} THEN total_spend END) as year_${context.years[1] || context.years[0]}_spend,
          MAX(CASE WHEN ${yearColumn} = ${context.years[0]} THEN transaction_count END) as year_${context.years[0]}_count,
          MAX(CASE WHEN ${yearColumn} = ${context.years[1] || context.years[0]} THEN transaction_count END) as year_${context.years[1] || context.years[0]}_count
        FROM yearly_data
        GROUP BY ${dimensionColumn}
      )
      SELECT 
        ${dimensionColumn},
        year_${context.years[0]}_spend,
        year_${context.years[1] || context.years[0]}_spend,
        COALESCE(year_${context.years[1] || context.years[0]}_spend, 0) - COALESCE(year_${context.years[0]}_spend, 0) as change_amount,
        CASE 
          WHEN year_${context.years[0]}_spend > 0 THEN 
            ROUND(((COALESCE(year_${context.years[1] || context.years[0]}_spend, 0) - year_${context.years[0]}_spend) / year_${context.years[0]}_spend) * 100, 2)
          ELSE 0
        END as change_percentage,
        year_${context.years[0]}_count,
        year_${context.years[1] || context.years[0]}_count
      FROM comparison
      WHERE year_${context.years[0]}_spend IS NOT NULL OR year_${context.years[1] || context.years[0]}_spend IS NOT NULL
      ORDER BY COALESCE(year_${context.years[1] || context.years[0]}_spend, 0) + COALESCE(year_${context.years[0]}_spend, 0) DESC
      LIMIT 20
    `
  }
}

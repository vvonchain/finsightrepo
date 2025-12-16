/**
 * Professional SQL Formatter Utility
 * Formats SQL queries with proper indentation, documentation, and comments
 * for display in the FinSight platform
 */

export interface SQLFormatterOptions {
  addComments?: boolean
  addDocumentation?: boolean
  highlightFilters?: boolean
  includeContext?: {
    insightTitle?: string
    commodity?: string
    supplier?: string
    hfmEntity?: string
    costGroup?: string
    fiscalYears?: number[]
    location?: string
  }
}

interface FilterInfo {
  column: string
  value: string | number
  paramIndex: number
}

const SQL_KEYWORDS = [
  'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'JOIN', 'LEFT JOIN', 'RIGHT JOIN', 
  'INNER JOIN', 'OUTER JOIN', 'ON', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT',
  'OFFSET', 'AS', 'IN', 'NOT', 'NULL', 'IS', 'LIKE', 'BETWEEN', 'DISTINCT',
  'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'WITH', 'CTE', 'UNION', 'EXCEPT', 'INTERSECT', 'DESC', 'ASC', 'COALESCE',
  'CAST', 'EXTRACT', 'DATE', 'TIMESTAMP', 'INTERVAL'
]

/**
 * Interpolates SQL parameters ($1, $2, etc.) with actual filter values
 * Uses context-aware pattern matching to correctly identify parameter meanings
 */
export function interpolateSQLParameters(
  sql: string, 
  filters?: SQLFormatterOptions['includeContext']
): string {
  if (!sql || !filters) return sql
  
  let result = sql
  
  const paramMatches = sql.match(/\$\d+/g) || []
  const maxParam = paramMatches.length > 0 
    ? Math.max(...paramMatches.map(p => parseInt(p.slice(1))))
    : 0
  
  if (maxParam === 0) return sql
  
  const paramMap: Record<number, string | number> = {}
  
  // Pattern: year IN ($1, $2) - fiscal years
  const yearInMatch = sql.match(/year\s+IN\s*\(\s*\$(\d+)\s*,\s*\$(\d+)/i)
  if (yearInMatch && filters.fiscalYears && filters.fiscalYears.length >= 2) {
    paramMap[parseInt(yearInMatch[1])] = filters.fiscalYears[0]
    paramMap[parseInt(yearInMatch[2])] = filters.fiscalYears[1]
  } else if (filters.fiscalYears && filters.fiscalYears.length > 0) {
    const singleYearMatch = sql.match(/year\s*=\s*\$(\d+)/i)
    if (singleYearMatch) {
      paramMap[parseInt(singleYearMatch[1])] = filters.fiscalYears[0]
    }
  }
  
  // Pattern: fiscal_year_number IN ($X, $Y)
  const fiscalYearInMatch = sql.match(/fiscal_year_number\s+IN\s*\(\s*\$(\d+)\s*,\s*\$(\d+)/i)
  if (fiscalYearInMatch && filters.fiscalYears && filters.fiscalYears.length >= 2) {
    paramMap[parseInt(fiscalYearInMatch[1])] = filters.fiscalYears[0]
    paramMap[parseInt(fiscalYearInMatch[2])] = filters.fiscalYears[1]
  }
  
  // Pattern: location = $X
  const locationMatch = sql.match(/location\s*=\s*\$(\d+)/i)
  if (locationMatch && filters.location) {
    paramMap[parseInt(locationMatch[1])] = filters.location
  }
  
  // Pattern: hfm_entity = $X
  const entityMatch = sql.match(/(?:hfm_)?entity\s*=\s*\$(\d+)/i)
  if (entityMatch && filters.hfmEntity) {
    paramMap[parseInt(entityMatch[1])] = filters.hfmEntity
  }
  
  // Pattern: hfm_cost_group = $X
  const costGroupMatch = sql.match(/(?:hfm_)?cost_group\s*=\s*\$(\d+)/i)
  if (costGroupMatch && filters.costGroup) {
    paramMap[parseInt(costGroupMatch[1])] = filters.costGroup
  }
  
  // Pattern: commodity = $X
  const commodityMatch = sql.match(/commodity\s*=\s*\$(\d+)/i)
  if (commodityMatch && filters.commodity) {
    paramMap[parseInt(commodityMatch[1])] = filters.commodity
  }
  
  // Pattern: supplier = $X
  const supplierMatch = sql.match(/supplier\s*=\s*\$(\d+)/i)
  if (supplierMatch && filters.supplier) {
    paramMap[parseInt(supplierMatch[1])] = filters.supplier
  }
  
  // Pattern: LIMIT $X
  const limitMatch = sql.match(/LIMIT\s*\$(\d+)/i)
  if (limitMatch) {
    paramMap[parseInt(limitMatch[1])] = 10
  }
  
  // Replace parameters from highest to lowest
  for (let i = maxParam; i >= 1; i--) {
    if (paramMap[i] !== undefined) {
      const value = paramMap[i]
      const placeholder = new RegExp(`\\$${i}(?![0-9])`, 'g')
      const replacement = typeof value === 'string' ? `'${value}'` : String(value)
      result = result.replace(placeholder, replacement)
    }
  }
  
  return result
}

/**
 * Formats SQL with proper indentation and structure
 */
export function formatSQLStructure(sql: string): string {
  let formatted = sql
    .replace(/\s+/g, ' ')
    .trim()
  
  // Add newlines before major clauses
  formatted = formatted
    .replace(/\bSELECT\b/gi, '\nSELECT')
    .replace(/\bFROM\b/gi, '\nFROM')
    .replace(/\bWHERE\b/gi, '\nWHERE')
    .replace(/\bAND\b/gi, '\n  AND')
    .replace(/\bOR\b/gi, '\n  OR')
    .replace(/\bGROUP BY\b/gi, '\nGROUP BY')
    .replace(/\bORDER BY\b/gi, '\nORDER BY')
    .replace(/\bHAVING\b/gi, '\nHAVING')
    .replace(/\bLIMIT\b/gi, '\nLIMIT')
    .replace(/\bJOIN\b/gi, '\nJOIN')
    .replace(/\bLEFT JOIN\b/gi, '\nLEFT JOIN')
    .replace(/\bRIGHT JOIN\b/gi, '\nRIGHT JOIN')
    .replace(/\bINNER JOIN\b/gi, '\nINNER JOIN')
    .replace(/\bON\b/gi, '\n  ON')
    .replace(/\bWITH\b/gi, 'WITH\n')
    .replace(/\)\s*SELECT/gi, ')\n\nSELECT')
  
  // Handle CTE formatting
  formatted = formatted.replace(/,\s*(\w+)\s+AS\s*\(/gi, ',\n$1 AS (')
  
  // Indent SELECT columns
  formatted = formatted.replace(/SELECT\s+/gi, 'SELECT\n  ')
  formatted = formatted.replace(/,\s*(?=\w)/g, ',\n  ')
  
  return formatted.trim()
}

/**
 * Generates documentation header for SQL query
 */
export function generateSQLDocumentation(
  sql: string,
  context?: SQLFormatterOptions['includeContext']
): string {
  const lines: string[] = []
  
  lines.push('/*')
  lines.push(' * FinSight Analytics Query')
  lines.push(' * Generated: ' + new Date().toISOString().split('T')[0])
  
  if (context?.insightTitle) {
    lines.push(' * Insight: ' + context.insightTitle)
  }
  
  lines.push(' *')
  lines.push(' * Purpose: Retrieve filtered procurement data for analysis')
  
  // Document applied filters
  const filters: string[] = []
  if (context?.commodity) filters.push(`Commodity: ${context.commodity}`)
  if (context?.supplier) filters.push(`Supplier: ${context.supplier}`)
  if (context?.hfmEntity) filters.push(`HFM Entity: ${context.hfmEntity}`)
  if (context?.costGroup) filters.push(`Cost Group: ${context.costGroup}`)
  if (context?.fiscalYears?.length) {
    filters.push(`Fiscal Years: ${context.fiscalYears.map(y => `FY${y}`).join(', ')}`)
  }
  if (context?.location) filters.push(`Location: ${context.location}`)
  
  if (filters.length > 0) {
    lines.push(' *')
    lines.push(' * Applied Filters:')
    filters.forEach(f => lines.push(' *   - ' + f))
  }
  
  // Identify data source
  const source = sql.toLowerCase().includes('baanspending') 
    ? 'baanspending (Purchase Orders)'
    : sql.toLowerCase().includes('coupaspending')
    ? 'coupaspending (Invoices)'
    : sql.toLowerCase().includes('baan_coupa_matched')
    ? 'baan_coupa_matched (Matched Transactions)'
    : 'Unknown'
  
  lines.push(' *')
  lines.push(' * Data Source: ' + source)
  lines.push(' */')
  
  return lines.join('\n')
}

/**
 * Adds inline comments to SQL explaining key operations
 */
export function addInlineComments(sql: string): string {
  let commented = sql
  
  // Add comments for aggregate functions
  commented = commented.replace(
    /SUM\(([^)]+)\)/gi, 
    'SUM($1) /* Total spend amount */'
  )
  commented = commented.replace(
    /COUNT\(\*\)/gi, 
    'COUNT(*) /* Number of transactions */'
  )
  commented = commented.replace(
    /COUNT\(DISTINCT\s+([^)]+)\)/gi, 
    'COUNT(DISTINCT $1) /* Unique count */'
  )
  commented = commented.replace(
    /AVG\(([^)]+)\)/gi, 
    'AVG($1) /* Average value */'
  )
  
  // Add comments for common filter patterns
  commented = commented.replace(
    /WHERE.*year.*IN/gi,
    match => match + ' /* Fiscal year filter */'
  )
  
  return commented
}

/**
 * Main formatter function - produces professionally formatted SQL
 */
export function formatSQL(
  sql: string,
  options: SQLFormatterOptions = {}
): string {
  const {
    addComments = true,
    addDocumentation = true,
    includeContext
  } = options
  
  // Step 1: Interpolate parameters with actual values
  let formatted = interpolateSQLParameters(sql, includeContext)
  
  // Step 2: Format structure
  formatted = formatSQLStructure(formatted)
  
  // Step 3: Add inline comments
  if (addComments) {
    formatted = addInlineComments(formatted)
  }
  
  // Step 4: Add documentation header
  if (addDocumentation && includeContext) {
    const docs = generateSQLDocumentation(sql, includeContext)
    formatted = docs + '\n\n' + formatted
  }
  
  return formatted
}

/**
 * Creates a downloadable SQL file content with full documentation
 */
export function createSQLFileContent(
  sql: string,
  context?: SQLFormatterOptions['includeContext'],
  evidenceData?: any[]
): string {
  const lines: string[] = []
  
  // Header
  lines.push('-- ================================================================')
  lines.push('-- FinSight Analytics - SQL Evidence Export')
  lines.push('-- Generated: ' + new Date().toISOString())
  lines.push('-- ================================================================')
  lines.push('')
  
  if (context?.insightTitle) {
    lines.push('-- Insight: ' + context.insightTitle)
    lines.push('')
  }
  
  // Data summary
  if (evidenceData && evidenceData.length > 0) {
    lines.push('-- Data Summary:')
    lines.push(`--   Total Records: ${evidenceData.length.toLocaleString()}`)
    
    // Calculate totals if amount column exists
    const amountCol = Object.keys(evidenceData[0]).find(k => 
      k.toLowerCase().includes('amount') || 
      k.toLowerCase().includes('total') ||
      k.toLowerCase().includes('spend')
    )
    if (amountCol) {
      const total = evidenceData.reduce((sum, row) => sum + (Number(row[amountCol]) || 0), 0)
      lines.push(`--   Total Amount: $${total.toLocaleString('en-US', { minimumFractionDigits: 2 })}`)
    }
    lines.push('')
  }
  
  // Filter documentation
  lines.push('-- Applied Filters:')
  if (context?.commodity) lines.push(`--   Commodity: ${context.commodity}`)
  if (context?.supplier) lines.push(`--   Supplier: ${context.supplier}`)
  if (context?.hfmEntity) lines.push(`--   HFM Entity: ${context.hfmEntity}`)
  if (context?.costGroup) lines.push(`--   Cost Group: ${context.costGroup}`)
  if (context?.fiscalYears?.length) {
    lines.push(`--   Fiscal Years: ${context.fiscalYears.map(y => `FY${y}`).join(', ')}`)
  }
  if (context?.location) lines.push(`--   Location: ${context.location}`)
  lines.push('')
  
  // The formatted query
  lines.push('-- ================================================================')
  lines.push('-- QUERY')
  lines.push('-- ================================================================')
  lines.push('')
  lines.push(formatSQL(sql, { addComments: true, addDocumentation: false, includeContext: context }))
  lines.push('')
  lines.push('-- ================================================================')
  lines.push('-- END OF FILE')
  lines.push('-- ================================================================')
  
  return lines.join('\n')
}

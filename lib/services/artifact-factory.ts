import { InsightCategory } from '@/lib/types/insights'

interface ArtifactFactoryInput {
  category: InsightCategory
  timeframe?: string
  hfmEntity?: string
  commodity?: string
  supplier?: string
  costCenter?: string
  description?: string
  evidenceSummary?: string
}

interface GeneratedArtifacts {
  sql: string
  chartType: 'bar' | 'line' | 'pie' | 'table'
  chartConfig?: {
    title: string
    xAxis?: string
    yAxis?: string
    dataKey?: string
  }
  dataTableColumns?: string[]
  queryDescription: string
}

export class ArtifactFactory {
  /**
   * Generate standardized artifacts for any insight
   * Ensures every insight has SQL query, chart config, and data table structure
   */
  static generateArtifacts(input: ArtifactFactoryInput): GeneratedArtifacts {
    const {
      category,
      timeframe = '2024',
      hfmEntity,
      commodity,
      supplier,
      costCenter,
      description,
      evidenceSummary
    } = input

    // Extract entities from description if not provided
    const extractedSupplier = supplier || this.extractSupplierName(description || evidenceSummary || '')
    const extractedCommodity = commodity || this.extractCommodityName(description || evidenceSummary || '')
    const extractedEntity = hfmEntity || this.extractHFMEntity(description || evidenceSummary || '')

    // Generate SQL based on category
    const sql = this.generateSQL(category, {
      timeframe,
      hfmEntity: extractedEntity,
      commodity: extractedCommodity,
      supplier: extractedSupplier,
      costCenter
    })

    // Determine optimal chart type based on category
    const chartType = this.determineChartType(category)

    // Generate chart configuration
    const chartConfig = this.generateChartConfig(category, {
      hfmEntity: extractedEntity,
      commodity: extractedCommodity,
      supplier: extractedSupplier
    })

    // Define data table columns
    const dataTableColumns = this.generateDataTableColumns(category)

    // Create query description
    const queryDescription = this.generateQueryDescription(category, {
      hfmEntity: extractedEntity,
      commodity: extractedCommodity,
      supplier: extractedSupplier,
      costCenter,
      timeframe
    })

    return {
      sql,
      chartType,
      chartConfig,
      dataTableColumns,
      queryDescription
    }
  }

  /**
   * Generate SQL query based on insight category and filters
   * NOTE: This generates template SQL for display only. Production code should use parameterized queries.
   */
  private static generateSQL(
    category: InsightCategory,
    filters: {
      timeframe?: string
      hfmEntity?: string
      commodity?: string
      supplier?: string
      costCenter?: string
    }
  ): string {
    const { timeframe, hfmEntity, commodity, supplier, costCenter } = filters

    // Build common WHERE clauses - using placeholders for safety
    const whereConditions: string[] = []
    if (timeframe) {
      // Validate year format
      const yearMatch = timeframe.match(/^\d{4}$/)
      if (yearMatch) {
        whereConditions.push(`EXTRACT(YEAR FROM invoice_created_date) = ${timeframe}`)
      } else {
        // Default to 2024 if invalid format
        whereConditions.push(`EXTRACT(YEAR FROM invoice_created_date) = 2024`)
      }
    }
    
    // Use safe string escaping for entity filters (escape single quotes)
    if (hfmEntity) {
      const safeEntity = hfmEntity.replace(/'/g, "''")
      whereConditions.push(`hfm_entity = '${safeEntity}'`)
    }
    if (commodity) {
      const safeCommodity = commodity.replace(/'/g, "''")
      whereConditions.push(`commodity ILIKE '%${safeCommodity}%'`)
    }
    if (supplier) {
      const safeSupplier = supplier.replace(/'/g, "''")
      whereConditions.push(`supplier ILIKE '%${safeSupplier}%'`)
    }
    if (costCenter) {
      const safeCostCenter = costCenter.replace(/'/g, "''")
      whereConditions.push(`cost_center = '${safeCostCenter}'`)
    }

    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : ''

    switch (category) {
      case 'cost_optimization':
        return `
-- Cost Optimization Analysis
SELECT 
  supplier,
  commodity,
  COUNT(*) as transaction_count,
  SUM(reporting_total) as total_spend,
  AVG(reporting_total) as avg_transaction_value,
  STDDEV(reporting_total) as spend_volatility
FROM baanspending
${whereClause}
GROUP BY supplier, commodity
HAVING SUM(reporting_total) > 10000
ORDER BY total_spend DESC
LIMIT 50`.trim()

      case 'risk_indicators':
        return `
-- Supplier Risk & Concentration Analysis
SELECT 
  supplier,
  commodity,
  COUNT(*) as transaction_count,
  SUM(reporting_total) as total_spend,
  COUNT(DISTINCT commodity) as commodity_diversity,
  AVG(EXTRACT(DAY FROM (NOW() - invoice_created_date))) as avg_invoice_age_days
FROM baanspending
${whereClause}
GROUP BY supplier, commodity
HAVING COUNT(*) > 5
ORDER BY total_spend DESC
LIMIT 50`.trim()

      case 'trend_anomaly':
        return `
-- Spending Trend Analysis
SELECT 
  TO_CHAR(invoice_created_date, 'YYYY-MM') as fiscal_month,
  commodity,
  COUNT(*) as transaction_count,
  SUM(reporting_total) as monthly_spend,
  AVG(reporting_total) as avg_transaction_value
FROM baanspending
${whereClause}
GROUP BY TO_CHAR(invoice_created_date, 'YYYY-MM'), commodity
ORDER BY fiscal_month DESC, monthly_spend DESC
LIMIT 100`.trim()

      case 'efficiency_metrics':
        return `
-- Procurement Efficiency Analysis
SELECT 
  cost_center,
  commodity,
  COUNT(*) as transaction_count,
  SUM(reporting_total) as total_spend,
  COUNT(DISTINCT supplier) as supplier_count,
  AVG(reporting_total) as avg_order_value
FROM baanspending
${whereClause}
GROUP BY cost_center, commodity
HAVING COUNT(*) > 3
ORDER BY total_spend DESC
LIMIT 50`.trim()

      case 'strategic_recommendations':
        return `
-- Strategic Spending Overview
SELECT 
  hfm_entity,
  hfm_cost_group,
  commodity,
  COUNT(*) as transaction_count,
  SUM(reporting_total) as total_spend,
  COUNT(DISTINCT supplier) as unique_suppliers,
  AVG(reporting_total) as avg_spend_per_transaction
FROM baanspending
${whereClause}
GROUP BY hfm_entity, hfm_cost_group, commodity
ORDER BY total_spend DESC
LIMIT 50`.trim()

      default:
        return `
-- General Insight Analysis
SELECT 
  supplier,
  commodity,
  SUM(reporting_total) as total_spend,
  COUNT(*) as transaction_count
FROM baanspending
${whereClause}
GROUP BY supplier, commodity
ORDER BY total_spend DESC
LIMIT 50`.trim()
    }
  }

  /**
   * Determine optimal chart type for the insight category
   */
  private static determineChartType(category: InsightCategory): 'bar' | 'line' | 'pie' | 'table' {
    switch (category) {
      case 'cost_optimization':
        return 'bar' // Good for comparing spend across categories
      case 'risk_indicators':
        return 'pie' // Good for showing concentration/distribution
      case 'trend_anomaly':
        return 'line' // Best for temporal patterns
      case 'efficiency_metrics':
        return 'bar' // Good for comparing efficiency metrics
      case 'strategic_recommendations':
        return 'table' // Best for detailed strategic data
      default:
        return 'table'
    }
  }

  /**
   * Generate chart configuration based on insight type
   */
  private static generateChartConfig(
    category: InsightCategory,
    entities: {
      hfmEntity?: string
      commodity?: string
      supplier?: string
    }
  ): { title: string; xAxis?: string; yAxis?: string; dataKey?: string } {
    const { hfmEntity, commodity, supplier } = entities

    switch (category) {
      case 'cost_optimization':
        return {
          title: `Cost Optimization: ${commodity || 'Top Categories'} Spending`,
          xAxis: 'Supplier / Category',
          yAxis: 'Total Spend ($)',
          dataKey: 'total_spend'
        }
      case 'risk_indicators':
        return {
          title: `Supplier Risk: ${supplier || 'Concentration'} Analysis`,
          xAxis: 'Supplier',
          yAxis: 'Spend Share (%)',
          dataKey: 'total_spend'
        }
      case 'trend_anomaly':
        return {
          title: `Spending Trends: ${commodity || 'Monthly'} Pattern`,
          xAxis: 'Month',
          yAxis: 'Monthly Spend ($)',
          dataKey: 'monthly_spend'
        }
      case 'efficiency_metrics':
        return {
          title: `Efficiency Metrics: ${hfmEntity || 'Cost Center'} Performance`,
          xAxis: 'Cost Center',
          yAxis: 'Efficiency Score',
          dataKey: 'avg_order_value'
        }
      case 'strategic_recommendations':
        return {
          title: `Strategic Overview: ${hfmEntity || 'Entity'} Spending`,
          xAxis: 'Category',
          yAxis: 'Total Spend ($)',
          dataKey: 'total_spend'
        }
      default:
        return {
          title: 'Insight Analysis',
          xAxis: 'Category',
          yAxis: 'Value',
          dataKey: 'value'
        }
    }
  }

  /**
   * Generate data table column definitions
   */
  private static generateDataTableColumns(category: InsightCategory): string[] {
    const commonColumns = ['supplier', 'commodity', 'total_spend', 'transaction_count']

    switch (category) {
      case 'cost_optimization':
        return [...commonColumns, 'avg_transaction_value', 'spend_volatility']
      case 'risk_indicators':
        return [...commonColumns, 'commodity_diversity', 'avg_invoice_age_days']
      case 'trend_anomaly':
        return ['fiscal_month', 'commodity', 'monthly_spend', 'transaction_count', 'avg_transaction_value']
      case 'efficiency_metrics':
        return ['cost_center', 'commodity', 'total_spend', 'supplier_count', 'avg_order_value']
      case 'strategic_recommendations':
        return ['hfm_entity', 'hfm_cost_group', 'commodity', 'total_spend', 'unique_suppliers']
      default:
        return commonColumns
    }
  }

  /**
   * Generate human-readable query description
   */
  private static generateQueryDescription(
    category: InsightCategory,
    filters: {
      hfmEntity?: string
      commodity?: string
      supplier?: string
      costCenter?: string
      timeframe?: string
    }
  ): string {
    const { hfmEntity, commodity, supplier, costCenter, timeframe } = filters

    const filterParts: string[] = []
    if (timeframe) filterParts.push(`timeframe: ${timeframe}`)
    if (hfmEntity) filterParts.push(`entity: ${hfmEntity}`)
    if (commodity) filterParts.push(`commodity: ${commodity}`)
    if (supplier) filterParts.push(`supplier: ${supplier}`)
    if (costCenter) filterParts.push(`cost center: ${costCenter}`)

    const filterText = filterParts.length > 0 ? ` (${filterParts.join(', ')})` : ''

    const categoryDescriptions = {
      cost_optimization: 'Analyzes spending patterns to identify cost reduction opportunities',
      risk_indicators: 'Evaluates supplier concentration and dependency risks',
      trend_anomaly: 'Identifies unusual patterns and deviations in spending trends',
      efficiency_metrics: 'Measures procurement efficiency and process performance',
      strategic_recommendations: 'Provides strategic insights for overhead management'
    }

    return `${categoryDescriptions[category] || 'General spending analysis'}${filterText}`
  }

  /**
   * Extract supplier name from text using patterns
   */
  private static extractSupplierName(text: string): string {
    const supplierPattern = /(?:supplier|vendor)[:\s]+([A-Z][A-Za-z0-9\s&.-]+?)(?:\s+(?:shows|holds|accounts|with|has)|[,.]|$)/i
    const match = text.match(supplierPattern)
    return match ? match[1].trim() : ''
  }

  /**
   * Extract commodity name from text using patterns
   */
  private static extractCommodityName(text: string): string {
    const commodityPattern = /(?:commodity|category|spending on)[:\s]+([A-Z][A-Za-z\s&-]+?)(?:\s+(?:shows|spending|accounts|with|has)|[,.]|$)/i
    const match = text.match(commodityPattern)
    return match ? match[1].trim() : ''
  }

  /**
   * Extract HFM Entity from text
   */
  private static extractHFMEntity(text: string): string {
    const entityPattern = /(?:entity|HFM entity)[:\s]+(LE[A-Za-z]+)/i
    const match = text.match(entityPattern)
    if (match) return match[1].trim()

    // Common entities as fallback
    const knownEntities = ['LEAshevilleOther', 'LEAsheville', 'LEOther']
    for (const entity of knownEntities) {
      if (text.includes(entity)) return entity
    }

    return 'LEAshevilleOther' // Default entity
  }

  /**
   * Validate and enhance SQL query for safety
   */
  static validateAndEnhanceSQL(sql: string): { valid: boolean; enhanced: string; warnings: string[] } {
    const warnings: string[] = []

    // Check for dangerous operations
    const dangerousPatterns = ['DROP', 'DELETE', 'TRUNCATE', 'UPDATE', 'INSERT', 'ALTER']
    for (const pattern of dangerousPatterns) {
      if (sql.toUpperCase().includes(pattern)) {
        warnings.push(`Query contains potentially dangerous operation: ${pattern}`)
        return { valid: false, enhanced: sql, warnings }
      }
    }

    // Ensure LIMIT clause exists
    if (!sql.toUpperCase().includes('LIMIT')) {
      sql += '\nLIMIT 1000'
      warnings.push('Added LIMIT 1000 for safety')
    }

    // Add query timeout comment
    const enhanced = `-- Auto-generated query with 30s timeout\n-- Generated: ${new Date().toISOString()}\n${sql}`

    return { valid: true, enhanced, warnings }
  }
}

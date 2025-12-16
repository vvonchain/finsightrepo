import { Database } from '@/lib/database'
import { 
  getValidationPivotsForInsight, 
  ValidationPivot, 
  PivotDimensionType 
} from '@/lib/constants/validation-pivot-map'
import { PivotData } from '@/components/insights/PivotValidationCard'

export interface ExecutedPivot {
  title: string
  purpose: string
  chartType: string
  data: PivotData[]
  total: number
  transactionCount: number
}

export class ValidationPivotExecutor {
  /**
   * Execute validation pivots for an insight
   */
  static async executeValidationPivots(insightId: number): Promise<ExecutedPivot[]> {
    // Get pivot configuration
    const pivotConfig = getValidationPivotsForInsight(insightId)
    if (!pivotConfig) {
      throw new Error(`No validation pivot configuration found for insight ${insightId}`)
    }

    // Fetch insight evidence filter criteria
    const insight = await this.fetchInsightFilters(insightId)
    if (!insight) {
      throw new Error(`Insight ${insightId} not found`)
    }

    // Execute both pivots
    const [pivot1Data, pivot2Data] = await Promise.all([
      this.executePivot(insight, pivotConfig.pivots[0]),
      this.executePivot(insight, pivotConfig.pivots[1])
    ])

    return [
      {
        title: pivotConfig.pivots[0].title,
        purpose: pivotConfig.pivots[0].purpose,
        chartType: pivotConfig.pivots[0].chartType,
        data: pivot1Data.rows,
        total: pivot1Data.total,
        transactionCount: pivot1Data.transactionCount
      },
      {
        title: pivotConfig.pivots[1].title,
        purpose: pivotConfig.pivots[1].purpose,
        chartType: pivotConfig.pivots[1].chartType,
        data: pivot2Data.rows,
        total: pivot2Data.total,
        transactionCount: pivot2Data.transactionCount
      }
    ]
  }

  /**
   * Fetch insight filter criteria
   */
  private static async fetchInsightFilters(insightId: number): Promise<any> {
    const result = await Database.query(
      `SELECT 
        id,
        evidence_filter_criteria,
        evidence_sql
      FROM ai_insights
      WHERE id = $1`,
      [insightId]
    )

    return result.rows[0] || null
  }

  /**
   * Execute a single pivot SQL query
   */
  private static async executePivot(
    insight: any,
    pivot: ValidationPivot
  ): Promise<{ rows: PivotData[]; total: number; transactionCount: number }> {
    // Build SQL query based on dimension type
    const sql = this.buildPivotSQL(insight, pivot)

    console.log(`[ValidationPivot] Executing ${pivot.title} for insight ${insight.id}`)

    const result = await Database.query(sql)

    // Transform results to PivotData format
    const rows: PivotData[] = result.rows.map((row: any) => ({
      dimension: row.dimension_value || row.name || 'Unknown',
      spend: parseFloat(row.total_spend || row.spend || 0),
      transactions: parseInt(row.transaction_count || row.transactions || 0),
      percentage: parseFloat(row.pct_of_total || row.percentage || 0)
    }))

    const total = rows.reduce((sum, row) => sum + row.spend, 0)
    const transactionCount = rows.reduce((sum, row) => sum + row.transactions, 0)

    return { rows, total, transactionCount }
  }

  /**
   * Build SQL query for pivot based on dimension type
   */
  private static buildPivotSQL(insight: any, pivot: ValidationPivot): string {
    // Extract WHERE clause and table alias from evidence_sql
    const { whereClause, tableAlias } = this.extractWhereClauseWithAlias(insight.evidence_sql)

    // Build GROUP BY column based on dimension type (with alias)
    const { groupByColumn, columnName } = this.getGroupByColumn(pivot.dimensionType, tableAlias)

    // Use same spend calculation as evidence_sql to avoid double-counting
    const spendCalculation = `
      CASE
        WHEN ${tableAlias}.is_matched THEN COALESCE(${tableAlias}.baan_reporting_total, ${tableAlias}.coupa_amount)
        ELSE COALESCE(${tableAlias}.baan_reporting_total, 0) + COALESCE(${tableAlias}.coupa_amount, 0)
      END
    `

    // Build base query with proper table alias
    let sql = `
      SELECT 
        ${groupByColumn} as dimension_value,
        ROUND(SUM(${spendCalculation})::numeric, 2) as total_spend,
        COUNT(*) as transaction_count,
        ROUND((SUM(${spendCalculation}) / SUM(SUM(${spendCalculation})) OVER ()) * 100, 1) as pct_of_total
      FROM procurement_to_pay ${tableAlias}
      WHERE ${whereClause}
        AND ${groupByColumn} IS NOT NULL
        AND ${groupByColumn} != ''
      GROUP BY ${groupByColumn}
      ORDER BY total_spend DESC
    `

    // Apply limit if specified
    if (pivot.limit) {
      sql += ` LIMIT ${pivot.limit}`
    }

    return sql
  }

  /**
   * Extract WHERE clause and table alias from evidence SQL
   */
  private static extractWhereClauseWithAlias(evidenceSQL: string): {
    whereClause: string
    tableAlias: string
  } {
    if (!evidenceSQL) {
      throw new Error('Evidence SQL is required for validation pivot generation. Cannot determine correct filters.')
    }

    // Extract table alias (e.g., "FROM procurement_to_pay ptp" -> "ptp")
    // If no alias exists, default to empty string (no alias used)
    const aliasMatch = evidenceSQL.match(/FROM\s+procurement_to_pay\s+(\w+)/i)
    const tableAlias = aliasMatch ? aliasMatch[1] : ''

    // Try to extract WHERE clause
    const whereMatch = evidenceSQL.match(/WHERE\s+([\s\S]*?)(?:GROUP BY|ORDER BY|LIMIT|$)/i)
    if (whereMatch && whereMatch[1]) {
      let whereClause = whereMatch[1].trim()
      
      // If original SQL has no alias but WHERE clause references columns without table prefix,
      // we need to add the alias to column references for the pivot query
      if (!tableAlias && whereClause) {
        // This WHERE clause will be used with an aliased table in pivot query
        // Column references without prefixes are assumed to be from procurement_to_pay
        
        // Validate that we have a real filter, not just "1=1" or empty
        if (whereClause && whereClause !== '1=1' && whereClause !== '1 = 1') {
          return { 
            whereClause, 
            tableAlias: 'ptp' // Use default alias for pivot query
          }
        }
      }
      
      // Validate that we have a real filter, not just "1=1" or empty
      if (whereClause && whereClause !== '1=1' && whereClause !== '1 = 1') {
        return { 
          whereClause, 
          tableAlias: tableAlias || 'ptp' // Use tableAlias if exists, otherwise 'ptp'
        }
      }
    }

    // If we can't extract a valid WHERE clause, fail gracefully
    throw new Error('Could not extract valid WHERE clause from evidence SQL. Cannot generate accurate validation pivots.')
  }

  /**
   * Get GROUP BY column based on dimension type (with table alias)
   */
  private static getGroupByColumn(dimensionType: PivotDimensionType, alias: string = 'ptp'): {
    groupByColumn: string
    columnName: string
  } {
    switch (dimensionType) {
      case 'supplier':
        return {
          groupByColumn: `COALESCE(${alias}.baan_supplier, ${alias}.coupa_supplier_name)`,
          columnName: 'Supplier'
        }
      case 'commodity':
        return {
          groupByColumn: `COALESCE(${alias}.baan_commodity, ${alias}.coupa_commodity_name)`,
          columnName: 'Commodity'
        }
      case 'account':
        return {
          groupByColumn: `COALESCE(${alias}.coupa_account, ${alias}.coupa_fim_account)`,
          columnName: 'Account'
        }
      case 'entity':
        return {
          groupByColumn: `COALESCE(${alias}.coupa_hfm_entity, ${alias}.baan_hfm_entity)`,
          columnName: 'HFM Entity'
        }
      case 'costGroup':
        return {
          groupByColumn: `COALESCE(${alias}.coupa_hfm_cost_group, ${alias}.baan_hfm_cost_group)`,
          columnName: 'Cost Group'
        }
      case 'month':
        return {
          groupByColumn: `
            CASE 
              WHEN ${alias}.baan_year IS NOT NULL AND ${alias}.baan_month IS NOT NULL THEN 
                ${alias}.baan_year::text || '-' || 
                CASE ${alias}.baan_month
                  WHEN 1 THEN 'Jan' WHEN 2 THEN 'Feb' WHEN 3 THEN 'Mar'
                  WHEN 4 THEN 'Apr' WHEN 5 THEN 'May' WHEN 6 THEN 'Jun'
                  WHEN 7 THEN 'Jul' WHEN 8 THEN 'Aug' WHEN 9 THEN 'Sep'
                  WHEN 10 THEN 'Oct' WHEN 11 THEN 'Nov' WHEN 12 THEN 'Dec'
                END
              WHEN ${alias}.coupa_fiscal_year_month IS NOT NULL AND LENGTH(${alias}.coupa_fiscal_year_month) = 6 THEN 
                SUBSTRING(${alias}.coupa_fiscal_year_month FROM 1 FOR 4) || '-' ||
                CASE SUBSTRING(${alias}.coupa_fiscal_year_month FROM 5 FOR 2)
                  WHEN '01' THEN 'Jan' WHEN '02' THEN 'Feb' WHEN '03' THEN 'Mar'
                  WHEN '04' THEN 'Apr' WHEN '05' THEN 'May' WHEN '06' THEN 'Jun'
                  WHEN '07' THEN 'Jul' WHEN '08' THEN 'Aug' WHEN '09' THEN 'Sep'
                  WHEN '10' THEN 'Oct' WHEN '11' THEN 'Nov' WHEN '12' THEN 'Dec'
                  ELSE SUBSTRING(${alias}.coupa_fiscal_year_month FROM 5 FOR 2)
                END
              ELSE 'Unknown'
            END
          `,
          columnName: 'Month'
        }
      case 'quarter':
        return {
          groupByColumn: `
            CASE 
              WHEN ${alias}.baan_year IS NOT NULL AND ${alias}.baan_quarter IS NOT NULL THEN 
                ${alias}.baan_year::text || '-Q' || ${alias}.baan_quarter::text
              WHEN ${alias}.coupa_fiscal_year IS NOT NULL AND ${alias}.coupa_fiscal_quarter_number IS NOT NULL THEN 
                ${alias}.coupa_fiscal_year::text || '-Q' || ${alias}.coupa_fiscal_quarter_number::text
              ELSE 'Unknown'
            END
          `,
          columnName: 'Quarter'
        }
      case 'entityCostGroupMatrix':
        return {
          groupByColumn: `
            COALESCE(${alias}.coupa_hfm_entity, ${alias}.baan_hfm_entity, 'Unknown Entity') || ' - ' || 
            COALESCE(${alias}.coupa_hfm_cost_group, ${alias}.baan_hfm_cost_group, 'Unknown Cost Group')
          `,
          columnName: 'Entity × Cost Group'
        }
      default:
        return {
          groupByColumn: `COALESCE(${alias}.baan_supplier, ${alias}.coupa_supplier_name)`,
          columnName: 'Category'
        }
    }
  }
}

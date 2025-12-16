/**
 * Cross-Source Evidence Fetcher
 * 
 * Queries all 6 tables for comprehensive insight evidence:
 * 1. baanspending (Baan transactions)
 * 2. coupaspending (Coupa transactions)
 * 3. procurement_to_pay (joined P2P data)
 * 4. supplier_performance_metrics (aggregated supplier stats)
 * 5. cost_center_efficiency_metrics (aggregated cost center stats)
 * 6. temporal_spend_trends (aggregated temporal patterns)
 * 
 * Enforces MIN_ROWS ≥ 10,000 for transaction tables to ensure statistical significance.
 */

import { Database } from '../database'

export const MIN_TRANSACTION_ROWS = 10000

export interface TableEvidence {
  tableName: string
  rowCount: number
  data: any[]
  query: string
  meetsMinimum: boolean
  aggregationType?: 'transaction' | 'aggregated'
}

export interface MultiSourceEvidence {
  baanspending: TableEvidence
  coupaspending: TableEvidence
  procurement_to_pay: TableEvidence
  supplier_performance_metrics: TableEvidence
  cost_center_efficiency_metrics: TableEvidence
  temporal_spend_trends: TableEvidence
  totalRowCount: number
  sourceCoverage: number // 0-100% - how many tables have data
  meetsMinimumThreshold: boolean
  timestamp: string
}

export interface EvidenceFetchParams {
  supplier?: string
  commodity?: string
  hfmEntity?: string
  costCenter?: string
  fiscalYear?: number
  limit?: number
}

export class CrossSourceEvidenceFetcher {
  
  /**
   * Fetch evidence from all 6 tables
   */
  static async fetchMultiSourceEvidence(
    params: EvidenceFetchParams
  ): Promise<MultiSourceEvidence> {
    const client = await Database.getClient()
    
    try {
      // CFO-grade audit trail requirement: Capture ALL transaction data
      // Increased from 1000 to 100000 to ensure complete evidence coverage
      const limit = params.limit || 100000
      
      // Build WHERE clause for transaction tables (supports all filters)
      // Each table uses different fiscal year column names, so we parameterize it
      const buildTransactionWhereClause = (tableAlias: string = '', fiscalYearColumn?: string): string => {
        const conditions: string[] = []
        const prefix = tableAlias ? `${tableAlias}.` : ''
        
        if (params.supplier) {
          conditions.push(`${prefix}supplier ILIKE '%${params.supplier}%'`)
        }
        if (params.commodity) {
          conditions.push(`${prefix}commodity ILIKE '%${params.commodity}%'`)
        }
        if (params.hfmEntity) {
          conditions.push(`${prefix}hfm_entity = '${params.hfmEntity}'`)
        }
        if (params.costCenter) {
          conditions.push(`${prefix}cost_center = '${params.costCenter}'`)
        }
        if (params.fiscalYear && fiscalYearColumn) {
          conditions.push(`${prefix}${fiscalYearColumn} = ${params.fiscalYear}`)
        }
        
        return conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
      }
      
      // Build WHERE clause for aggregated tables (relaxed filters - only dimensions they materialize)
      const buildAggregatedWhereClause = (tableType: 'supplier' | 'cost_center' | 'temporal'): string => {
        const conditions: string[] = []
        
        if (tableType === 'supplier') {
          // supplier_performance_metrics has: supplier, commodity
          if (params.supplier) {
            conditions.push(`supplier ILIKE '%${params.supplier}%'`)
          }
          if (params.commodity) {
            conditions.push(`commodity ILIKE '%${params.commodity}%'`)
          }
        } else if (tableType === 'cost_center') {
          // cost_center_efficiency_metrics has: hfm_entity, cost_center, hfm_cost_group, fim_account
          if (params.hfmEntity) {
            conditions.push(`hfm_entity = '${params.hfmEntity}'`)
          }
          if (params.costCenter) {
            conditions.push(`cost_center = '${params.costCenter}'`)
          }
        } else if (tableType === 'temporal') {
          // temporal_spend_trends has: fiscal_year_month, hfm_entity, commodity
          if (params.hfmEntity) {
            conditions.push(`hfm_entity = '${params.hfmEntity}'`)
          }
          if (params.commodity) {
            conditions.push(`commodity ILIKE '%${params.commodity}%'`)
          }
        }
        
        return conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
      }
      
      // 1. Fetch from baanspending (transaction table - uses 'year' column)
      const baanQuery = `
        SELECT 
          id, 
          invoice_created_date,
          year,
          quarter,
          commodity,
          supplier,
          reporting_total,
          po_ship_to_city,
          invoice_number
        FROM baanspending
        ${buildTransactionWhereClause('', 'year')}
        ORDER BY reporting_total DESC
        LIMIT ${limit}
      `
      const baanCountQuery = `
        SELECT COUNT(*) as count 
        FROM baanspending 
        ${buildTransactionWhereClause('', 'year')}
      `
      
      const [baanData, baanCount] = await Promise.all([
        client.query(baanQuery),
        client.query(baanCountQuery)
      ])
      
      const baanEvidence: TableEvidence = {
        tableName: 'baanspending',
        rowCount: parseInt(baanCount.rows[0].count),
        data: baanData.rows,
        query: baanQuery,
        meetsMinimum: parseInt(baanCount.rows[0].count) >= MIN_TRANSACTION_ROWS,
        aggregationType: 'transaction'
      }
      
      // 2. Fetch from coupaspending (transaction table - uses 'fiscal_year_number' column)
      const coupaQuery = `
        SELECT 
          id,
          fiscal_day,
          fiscal_year_number,
          fiscal_year_month,
          account as supplier,
          commodity,
          hfm_entity,
          cost_center,
          hfm_cost_group,
          fim_account,
          amount,
          description
        FROM coupaspending
        ${buildTransactionWhereClause('', 'fiscal_year_number')}
        ORDER BY amount DESC
        LIMIT ${limit}
      `
      const coupaCountQuery = `
        SELECT COUNT(*) as count 
        FROM coupaspending 
        ${buildTransactionWhereClause('', 'fiscal_year_number')}
      `
      
      const [coupaData, coupaCount] = await Promise.all([
        client.query(coupaQuery),
        client.query(coupaCountQuery)
      ])
      
      const coupaEvidence: TableEvidence = {
        tableName: 'coupaspending',
        rowCount: parseInt(coupaCount.rows[0].count),
        data: coupaData.rows,
        query: coupaQuery,
        meetsMinimum: parseInt(coupaCount.rows[0].count) >= MIN_TRANSACTION_ROWS,
        aggregationType: 'transaction'
      }
      
      // 3. Fetch from procurement_to_pay (joined P2P data - uses 'fiscal_year' column)
      const p2pQuery = `
        SELECT 
          id,
          supplier_name,
          commodity,
          hfm_entity,
          cost_center,
          transaction_date,
          amount,
          fiscal_year,
          fiscal_quarter
        FROM procurement_to_pay
        ${buildTransactionWhereClause('', 'fiscal_year')}
        ORDER BY amount DESC
        LIMIT ${limit}
      `
      const p2pCountQuery = `
        SELECT COUNT(*) as count 
        FROM procurement_to_pay 
        ${buildTransactionWhereClause('', 'fiscal_year')}
      `
      
      const [p2pData, p2pCount] = await Promise.all([
        client.query(p2pQuery),
        client.query(p2pCountQuery)
      ])
      
      const p2pEvidence: TableEvidence = {
        tableName: 'procurement_to_pay',
        rowCount: parseInt(p2pCount.rows[0].count),
        data: p2pData.rows,
        query: p2pQuery,
        meetsMinimum: parseInt(p2pCount.rows[0].count) >= MIN_TRANSACTION_ROWS,
        aggregationType: 'transaction'
      }
      
      // 4. Fetch from supplier_performance_metrics (aggregated)
      const supplierMetricsQuery = `
        SELECT 
          supplier,
          commodity,
          total_spend,
          transaction_count,
          avg_spend_per_transaction,
          invoice_aging_days,
          yoy_spend_growth,
          supplier_concentration,
          recurring_po_rate,
          source_row_ids
        FROM supplier_performance_metrics
        ${buildAggregatedWhereClause('supplier')}
        ORDER BY total_spend DESC
        LIMIT ${limit}
      `
      const supplierMetricsCountQuery = `
        SELECT COUNT(*) as count 
        FROM supplier_performance_metrics 
        ${buildAggregatedWhereClause('supplier')}
      `
      
      const [supplierMetricsData, supplierMetricsCount] = await Promise.all([
        client.query(supplierMetricsQuery),
        client.query(supplierMetricsCountQuery)
      ])
      
      const supplierMetricsEvidence: TableEvidence = {
        tableName: 'supplier_performance_metrics',
        rowCount: parseInt(supplierMetricsCount.rows[0].count),
        data: supplierMetricsData.rows,
        query: supplierMetricsQuery,
        meetsMinimum: true, // Aggregated tables don't need 10K threshold
        aggregationType: 'aggregated'
      }
      
      // 5. Fetch from cost_center_efficiency_metrics (aggregated)
      const costCenterMetricsQuery = `
        SELECT 
          hfm_entity,
          cost_center,
          hfm_cost_group,
          fim_account,
          total_spend,
          transaction_count,
          spend_per_transaction,
          budget_variance,
          yoy_spend_growth,
          commodity_alignment,
          source_row_ids
        FROM cost_center_efficiency_metrics
        ${buildAggregatedWhereClause('cost_center')}
        ORDER BY total_spend DESC
        LIMIT ${limit}
      `
      const costCenterMetricsCountQuery = `
        SELECT COUNT(*) as count 
        FROM cost_center_efficiency_metrics 
        ${buildAggregatedWhereClause('cost_center')}
      `
      
      const [costCenterMetricsData, costCenterMetricsCount] = await Promise.all([
        client.query(costCenterMetricsQuery),
        client.query(costCenterMetricsCountQuery)
      ])
      
      const costCenterMetricsEvidence: TableEvidence = {
        tableName: 'cost_center_efficiency_metrics',
        rowCount: parseInt(costCenterMetricsCount.rows[0].count),
        data: costCenterMetricsData.rows,
        query: costCenterMetricsQuery,
        meetsMinimum: true, // Aggregated tables don't need 10K threshold
        aggregationType: 'aggregated'
      }
      
      // 6. Fetch from temporal_spend_trends (aggregated)
      const temporalTrendsQuery = `
        SELECT 
          fiscal_year_month,
          hfm_entity,
          commodity,
          total_spend,
          transaction_count,
          avg_transaction_size,
          month_over_month_growth,
          year_over_year_growth,
          spend_volatility,
          source_row_ids
        FROM temporal_spend_trends
        ${buildAggregatedWhereClause('temporal')}
        ORDER BY total_spend DESC
        LIMIT ${limit}
      `
      const temporalTrendsCountQuery = `
        SELECT COUNT(*) as count 
        FROM temporal_spend_trends 
        ${buildAggregatedWhereClause('temporal')}
      `
      
      const [temporalTrendsData, temporalTrendsCount] = await Promise.all([
        client.query(temporalTrendsQuery),
        client.query(temporalTrendsCountQuery)
      ])
      
      const temporalTrendsEvidence: TableEvidence = {
        tableName: 'temporal_spend_trends',
        rowCount: parseInt(temporalTrendsCount.rows[0].count),
        data: temporalTrendsData.rows,
        query: temporalTrendsQuery,
        meetsMinimum: true, // Aggregated tables don't need 10K threshold
        aggregationType: 'aggregated'
      }
      
      // Calculate overall metrics
      const allEvidence = [
        baanEvidence,
        coupaEvidence,
        p2pEvidence,
        supplierMetricsEvidence,
        costCenterMetricsEvidence,
        temporalTrendsEvidence
      ]
      
      const totalRowCount = allEvidence.reduce((sum, ev) => sum + ev.rowCount, 0)
      const tablesWithData = allEvidence.filter(ev => ev.rowCount > 0).length
      const sourceCoverage = (tablesWithData / 6) * 100
      
      // Check if transaction tables meet minimum threshold
      const transactionTables = [baanEvidence, coupaEvidence, p2pEvidence]
      const meetsMinimumThreshold = transactionTables.every(ev => ev.meetsMinimum)
      
      return {
        baanspending: baanEvidence,
        coupaspending: coupaEvidence,
        procurement_to_pay: p2pEvidence,
        supplier_performance_metrics: supplierMetricsEvidence,
        cost_center_efficiency_metrics: costCenterMetricsEvidence,
        temporal_spend_trends: temporalTrendsEvidence,
        totalRowCount,
        sourceCoverage,
        meetsMinimumThreshold,
        timestamp: new Date().toISOString()
      }
    } catch (error) {
      console.error('❌ Multi-source evidence fetch failed:', error)
      throw error
    } finally {
      client.release()
    }
  }
  
  /**
   * Get evidence summary for reporting
   */
  static getEvidenceSummary(evidence: MultiSourceEvidence): string {
    const lines: string[] = []
    
    lines.push(`Multi-Source Evidence Summary (${evidence.timestamp})`)
    lines.push(`Total Rows: ${evidence.totalRowCount.toLocaleString()}`)
    lines.push(`Source Coverage: ${evidence.sourceCoverage.toFixed(1)}%`)
    lines.push(`Meets Minimum Threshold: ${evidence.meetsMinimumThreshold ? 'YES' : 'NO'}`)
    lines.push('')
    
    const tables = [
      evidence.baanspending,
      evidence.coupaspending,
      evidence.procurement_to_pay,
      evidence.supplier_performance_metrics,
      evidence.cost_center_efficiency_metrics,
      evidence.temporal_spend_trends
    ]
    
    for (const table of tables) {
      const status = table.meetsMinimum ? '✅' : '⚠️'
      lines.push(
        `${status} ${table.tableName}: ${table.rowCount.toLocaleString()} rows (${table.aggregationType})`
      )
    }
    
    return lines.join('\n')
  }
  
  /**
   * Validate evidence quality
   */
  static validateEvidence(evidence: MultiSourceEvidence): {
    isValid: boolean
    errors: string[]
    warnings: string[]
  } {
    const errors: string[] = []
    const warnings: string[] = []
    
    // Check minimum threshold for transaction tables
    if (!evidence.meetsMinimumThreshold) {
      const transactionTables = [
        evidence.baanspending,
        evidence.coupaspending,
        evidence.procurement_to_pay
      ]
      
      for (const table of transactionTables) {
        if (!table.meetsMinimum) {
          errors.push(
            `${table.tableName} has only ${table.rowCount.toLocaleString()} rows (minimum: ${MIN_TRANSACTION_ROWS.toLocaleString()})`
          )
        }
      }
    }
    
    // Check source coverage
    if (evidence.sourceCoverage < 50) {
      warnings.push(
        `Low source coverage: ${evidence.sourceCoverage.toFixed(1)}% (less than 3 of 6 tables have data)`
      )
    }
    
    // Check total row count
    if (evidence.totalRowCount === 0) {
      errors.push('No data found in any source table')
    }
    
    return {
      isValid: errors.length === 0,
      errors,
      warnings
    }
  }
}

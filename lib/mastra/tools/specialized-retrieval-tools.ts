/**
 * Specialized Retrieval Tools
 * 
 * Advanced data retrieval functions: INSIGHTS_CONTEXT, FORECASTING, VARIANCE_ANALYSIS, SUMMARY_METRICS, COST_SAVINGS.
 * Previously used @mastra/core createTool - now plain TypeScript.
 * 
 * @module lib/mastra/tools/specialized-retrieval-tools
 * @dependencies lib/database
 */

import { z } from 'zod'

function createTool<T extends z.ZodType>(config: {
  id: string
  description: string
  inputSchema: T
  outputSchema?: z.ZodType
  execute: (context: { input: z.infer<T> }) => Promise<any>
}) {
  return {
    id: config.id,
    description: config.description,
    execute: async (input: z.infer<T>) => {
      const parsed = config.inputSchema.safeParse(input)
      if (!parsed.success) {
        throw new Error(`Invalid input: ${parsed.error.message}`)
      }
      return config.execute({ input: parsed.data })
    }
  }
}
import Database from '@/lib/database'

// ==================== INSIGHTS_CONTEXT Tool ====================
const InsightsContextSchema = z.object({
  query: z.string().describe('User query about insights, savings, or recommendations'),
  insightId: z.number().optional().describe('Specific insight ID to retrieve'),
  category: z.string().optional().describe('Filter by insight category'),
  minSavings: z.number().optional().describe('Minimum savings amount filter')
})

export const insightsContextTool = createTool({
  id: 'INSIGHTS_CONTEXT',
  description: `Retrieves AI-generated insights, savings opportunities, and verification reports.
  Use for: insights portfolio, savings recommendations, verification status, confidence scores, evidence lookup.
  Returns: Insight details with evidence, verification reports, and governance status`,
  inputSchema: InsightsContextSchema,
  execute: async (context: any) => {
    const { query, insightId, category, minSavings } = context.input
    const startTime = Date.now()
    
    const client = await Database.getClient()
    
    try {
      let sql = ''
      const params: any[] = []
      let paramIndex = 0
      
      // Specific insight lookup
      if (insightId) {
        sql = `
          SELECT 
            i.id,
            i.title,
            i.category,
            i.savings_amount,
            i.annualized_baseline,
            i.confidence_score,
            i.status,
            i.governance_status,
            i.executive_summary,
            i.assumptions,
            i.calculation_methodology,
            v.verification_status,
            v.confidence_score as verification_confidence,
            v.evidence_count,
            COUNT(DISTINCT e.id) as evidence_file_count
          FROM ai_insights i
          LEFT JOIN verification_reports v ON i.id = v.insight_id
          LEFT JOIN insight_evidence_files e ON i.id = e.insight_id
          WHERE i.id = $1
          GROUP BY i.id, v.verification_status, v.confidence_score, v.evidence_count
        `
        params.push(insightId)
      }
      // Category or savings filter
      else {
        const whereFilters = ["i.status = 'active'"]
        
        if (category) {
          paramIndex++
          whereFilters.push(`i.category = $${paramIndex}`)
          params.push(category)
        }
        
        if (minSavings) {
          paramIndex++
          whereFilters.push(`i.savings_amount >= $${paramIndex}`)
          params.push(minSavings)
        }
        
        sql = `
          SELECT 
            i.id,
            i.title,
            i.category,
            i.savings_amount,
            i.confidence_score,
            i.status,
            i.governance_status,
            i.executive_summary,
            COUNT(DISTINCT e.id) as evidence_file_count
          FROM ai_insights i
          LEFT JOIN insight_evidence_files e ON i.id = e.insight_id
          WHERE ${whereFilters.join(' AND ')}
          GROUP BY i.id
          ORDER BY i.savings_amount DESC
          LIMIT 10
        `
      }
      
      const result = await client.query(sql, params)
      
      return {
        sql,
        data: result.rows,
        rowCount: result.rows.length,
        confidence: 0.95,
        appliedFilters: { category, minSavings },
        dataSource: 'insights' as const,
        executionTime: Date.now() - startTime,
        strategy: 'INSIGHTS_CONTEXT'
      }
      
    } catch (error: any) {
      console.error('[INSIGHTS_CONTEXT Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: {},
        dataSource: 'insights' as const,
        executionTime: Date.now() - startTime,
        strategy: 'INSIGHTS_CONTEXT'
      }
    } finally {
      client.release()
    }
  }
})

// ==================== FORECASTING Tool ====================
const ForecastingSchema = z.object({
  query: z.string().describe('Query about future spending, projections, or estimates'),
  dimensionType: z.string().optional().describe('Dimension to forecast (supplier, cost_center, commodity)'),
  dimensionValue: z.string().optional().describe('Specific dimension value'),
  forecastPeriod: z.string().optional().describe('Forecast period (month, quarter, year)')
})

export const forecastingTool = createTool({
  id: 'FORECASTING',
  description: `Retrieves AI-generated spending forecasts with confidence intervals.
  Use for: future spending predictions, budget planning, projection queries, "what will spend be".
  Returns: Forecasted values with confidence intervals and accuracy scores`,
  inputSchema: ForecastingSchema,
  execute: async (context: any) => {
    const { query, dimensionType, dimensionValue, forecastPeriod } = context.input
    const startTime = Date.now()
    
    const client = await Database.getClient()
    
    try {
      const whereFilters = ['forecast_date > CURRENT_DATE']
      const params: any[] = []
      let paramIndex = 0
      
      if (dimensionType) {
        paramIndex++
        whereFilters.push(`dimension_type = $${paramIndex}`)
        params.push(dimensionType)
      }
      
      if (dimensionValue) {
        paramIndex++
        whereFilters.push(`dimension_value ILIKE $${paramIndex}`)
        params.push(`%${dimensionValue}%`)
      }
      
      if (forecastPeriod) {
        paramIndex++
        whereFilters.push(`period = $${paramIndex}`)
        params.push(forecastPeriod)
      }
      
      const sql = `
        SELECT 
          forecast_date,
          dimension_type,
          dimension_value,
          period,
          forecasted_spend,
          confidence_lower,
          confidence_upper,
          model_used,
          accuracy_score,
          seasonality_factor,
          created_at
        FROM temporal_forecasts
        WHERE ${whereFilters.join(' AND ')}
        ORDER BY forecast_date ASC
        LIMIT 50
      `
      
      const result = await client.query(sql, params)
      
      return {
        sql,
        data: result.rows,
        rowCount: result.rows.length,
        confidence: 0.85,
        appliedFilters: { dimensionType, dimensionValue, forecastPeriod },
        dataSource: 'forecasting' as const,
        executionTime: Date.now() - startTime,
        strategy: 'FORECASTING'
      }
      
    } catch (error: any) {
      console.error('[FORECASTING Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: {},
        dataSource: 'forecasting' as const,
        executionTime: Date.now() - startTime,
        strategy: 'FORECASTING'
      }
    } finally {
      client.release()
    }
  }
})

// ==================== COST_SAVINGS Tool ====================
const CostSavingsSchema = z.object({
  query: z.string().describe('Query about cost savings, reduction opportunities, or optimization'),
  fiscalYear: z.number().optional().describe('Fiscal year for analysis (default: current year)'),
  minSavingsAmount: z.number().optional().describe('Minimum savings threshold'),
  analysisType: z.enum(['supplier_consolidation', 'variance', 'supplier_savings', 'all']).optional().describe('Type of savings analysis')
})

export const costSavingsTool = createTool({
  id: 'COST_SAVINGS',
  description: `Analyzes spending data to identify cost savings opportunities.
  Use for: cost reduction, savings opportunities, spending optimization, "show cost savings", "reduce costs".
  Returns: Savings opportunities from supplier consolidation, variance analysis, and spending patterns`,
  inputSchema: CostSavingsSchema,
  execute: async (context: any) => {
    const { query, fiscalYear, minSavingsAmount = 10000, analysisType = 'all' } = context.input
    const startTime = Date.now()
    const year = fiscalYear || new Date().getFullYear()
    
    const client = await Database.getClient()
    
    try {
      let results: any[] = []
      
      // Analysis 1: Supplier Consolidation Opportunities
      if (analysisType === 'supplier_consolidation' || analysisType === 'all') {
        const consolidationSQL = `
          WITH commodity_suppliers AS (
            SELECT 
              baan_commodity as commodity,
              COUNT(DISTINCT baan_supplier) as supplier_count,
              SUM(coupa_amount) as total_spend,
              STRING_AGG(DISTINCT baan_supplier, ', ' ORDER BY baan_supplier) as suppliers
            FROM procurement_to_pay
            WHERE coupa_fiscal_year_number = $1
              AND coupa_amount IS NOT NULL
              AND baan_commodity IS NOT NULL
            GROUP BY baan_commodity
            HAVING COUNT(DISTINCT baan_supplier) > 1
              AND SUM(coupa_amount) > $2
          )
          SELECT 
            'Supplier Consolidation' as opportunity_type,
            commodity,
            supplier_count,
            total_spend,
            ROUND(total_spend * 0.05, 2) as estimated_savings,
            'Consolidate ' || supplier_count || ' suppliers for ' || commodity as recommendation,
            suppliers
          FROM commodity_suppliers
          ORDER BY total_spend DESC
          LIMIT 10
        `
        
        const consolidationResult = await client.query(consolidationSQL, [year, minSavingsAmount])
        results.push(...consolidationResult.rows)
      }
      
      // Analysis 2: Year-over-Year Spend Increases
      if (analysisType === 'variance' || analysisType === 'all') {
        const varianceSQL = `
          WITH yoy_comparison AS (
            SELECT 
              coupa_cost_center as cost_center,
              SUM(CASE WHEN coupa_fiscal_year_number = $1 THEN coupa_amount ELSE 0 END) as current_year_spend,
              SUM(CASE WHEN coupa_fiscal_year_number = $1 - 1 THEN coupa_amount ELSE 0 END) as prior_year_spend
            FROM procurement_to_pay
            WHERE coupa_fiscal_year_number IN ($1, $1 - 1)
              AND coupa_amount IS NOT NULL
              AND coupa_cost_center IS NOT NULL
            GROUP BY coupa_cost_center
          )
          SELECT 
            'YoY Spend Increase' as opportunity_type,
            cost_center,
            current_year_spend,
            prior_year_spend,
            ROUND(current_year_spend - prior_year_spend, 2) as variance_amount,
            ROUND(((current_year_spend - prior_year_spend) / NULLIF(prior_year_spend, 0)) * 100, 2) as variance_pct,
            ROUND((current_year_spend - prior_year_spend) * 0.1, 2) as estimated_savings,
            'Investigate ' || cost_center || ' spend increase of ' || ROUND(((current_year_spend - prior_year_spend) / NULLIF(prior_year_spend, 0)) * 100, 1) || '%' as recommendation
          FROM yoy_comparison
          WHERE current_year_spend > prior_year_spend
            AND (current_year_spend - prior_year_spend) > $2
          ORDER BY variance_amount DESC
          LIMIT 10
        `
        
        const varianceResult = await client.query(varianceSQL, [year, minSavingsAmount])
        results.push(...varianceResult.rows)
      }
      
      // Analysis 3: Supplier-Level Savings (YoY Variance)
      if (analysisType === 'supplier_savings' || analysisType === 'all') {
        const supplierSavingsSQL = `
          WITH supplier_yearly_spend AS (
            SELECT 
              baan_supplier as supplier,
              coupa_fiscal_year_number as fiscal_year,
              SUM(coupa_amount) as total_spend
            FROM procurement_to_pay
            WHERE coupa_fiscal_year_number IN ($1, $1 - 1)
              AND coupa_amount IS NOT NULL
              AND baan_supplier IS NOT NULL
              AND baan_supplier != ''
            GROUP BY baan_supplier, coupa_fiscal_year_number
          ),
          supplier_comparison AS (
            SELECT 
              supplier,
              SUM(CASE WHEN fiscal_year = $1 THEN total_spend ELSE 0 END) as current_year_spend,
              SUM(CASE WHEN fiscal_year = $1 - 1 THEN total_spend ELSE 0 END) as prior_year_spend
            FROM supplier_yearly_spend
            GROUP BY supplier
          )
          SELECT 
            'Supplier Savings (YoY)' as opportunity_type,
            supplier,
            ROUND(current_year_spend, 2) as current_year_spend,
            ROUND(prior_year_spend, 2) as prior_year_spend,
            ROUND(current_year_spend - prior_year_spend, 2) as variance_amount,
            ROUND(((current_year_spend - prior_year_spend) / NULLIF(prior_year_spend, 0)) * 100, 2) as variance_pct,
            ROUND(ABS(current_year_spend - prior_year_spend) * 0.05, 2) as estimated_savings,
            CASE 
              WHEN current_year_spend > prior_year_spend THEN 
                'Negotiate reduction based on ' || ROUND(((current_year_spend - prior_year_spend) / NULLIF(prior_year_spend, 0)) * 100, 1) || '% spend increase from FY' || ($1 - 1) || ' to FY' || $1
              WHEN current_year_spend < prior_year_spend THEN 
                'Leverage ' || ROUND(((prior_year_spend - current_year_spend) / NULLIF(prior_year_spend, 0)) * 100, 1) || '% spend decrease to negotiate better terms'
              ELSE 
                'Stable spend - review for optimization opportunities'
            END as recommendation,
            $1 as fiscal_year_current,
            $1 - 1 as fiscal_year_prior
          FROM supplier_comparison
          WHERE (ABS(current_year_spend - prior_year_spend) > $2)
            AND prior_year_spend > 0
          ORDER BY ABS(variance_amount) DESC
          LIMIT 20
        `
        
        const supplierSavingsResult = await client.query(supplierSavingsSQL, [year, minSavingsAmount])
        results.push(...supplierSavingsResult.rows)
      }
      
      // Calculate total potential savings
      const totalSavings = results.reduce((sum, row) => sum + (parseFloat(row.estimated_savings) || 0), 0)
      
      return {
        sql: 'Cost savings analysis - multiple queries',
        data: results,
        rowCount: results.length,
        confidence: results.length > 0 ? 0.85 : 0.3,
        appliedFilters: { fiscalYear: year, minSavingsAmount, analysisType },
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'COST_SAVINGS',
        metadata: {
          totalPotentialSavings: totalSavings,
          analysisYear: year
        }
      }
      
    } catch (error: any) {
      console.error('[COST_SAVINGS Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: {},
        dataSource: 'combined' as const,
        executionTime: Date.now() - startTime,
        strategy: 'COST_SAVINGS'
      }
    } finally {
      client.release()
    }
  }
})

// ==================== VARIANCE_ANALYSIS Tool ====================
const VarianceAnalysisSchema = z.object({
  query: z.string().describe('Query about variances, changes, or differences'),
  period: z.string().optional().describe('Time period for variance analysis'),
  dimension: z.string().optional().describe('Dimension to analyze (supplier, cost_center, commodity)'),
  minVariancePct: z.number().optional().describe('Minimum variance percentage threshold')
})

export const varianceAnalysisTool = createTool({
  id: 'VARIANCE_ANALYSIS',
  description: `Analyzes spending variances with root cause attribution.
  Use for: budget vs actual, variance explanations, "why did X change", trend breaks, anomalies.
  Returns: Variance amounts, percentages, and attribution factors`,
  inputSchema: VarianceAnalysisSchema,
  execute: async (context: any) => {
    const { query, period, dimension, minVariancePct } = context.input
    const startTime = Date.now()
    
    const client = await Database.getClient()
    
    try {
      // Try variance_attribution table first
      let sql = ''
      const params: any[] = []
      let paramIndex = 0
      const whereFilters: string[] = []
      
      if (period) {
        paramIndex++
        whereFilters.push(`period = $${paramIndex}`)
        params.push(period)
      }
      
      if (dimension) {
        paramIndex++
        whereFilters.push(`dimension ILIKE $${paramIndex}`)
        params.push(`%${dimension}%`)
      }
      
      if (minVariancePct) {
        paramIndex++
        whereFilters.push(`ABS(variance_pct) >= $${paramIndex}`)
        params.push(minVariancePct)
      }
      
      const whereClause = whereFilters.length > 0 ? `WHERE ${whereFilters.join(' AND ')}` : ''
      
      sql = `
        SELECT 
          period,
          dimension,
          variance_amount,
          variance_pct,
          attribution_factors,
          created_at
        FROM variance_attribution
        ${whereClause}
        ORDER BY ABS(variance_amount) DESC
        LIMIT 50
      `
      
      let result = await client.query(sql, params)
      
      // Fallback to dimensional_trends for MoM/YoY analysis
      if (result.rows.length === 0) {
        const trendFilters: string[] = []
        const trendParams: any[] = []
        let trendParamIndex = 0
        
        if (dimension) {
          trendParamIndex++
          trendFilters.push(`primary_dimension ILIKE $${trendParamIndex}`)
          trendParams.push(`%${dimension}%`)
        }
        
        const trendWhereClause = trendFilters.length > 0 ? `WHERE ${trendFilters.join(' AND ')}` : ''
        
        sql = `
          SELECT 
            primary_dimension,
            primary_value,
            period,
            metric_value,
            mom_change,
            yoy_change,
            trend_direction
          FROM dimensional_trends
          ${trendWhereClause}
          ORDER BY ABS(COALESCE(yoy_change, mom_change, 0)) DESC
          LIMIT 50
        `
        
        result = await client.query(sql, trendParams)
      }
      
      return {
        sql,
        data: result.rows,
        rowCount: result.rows.length,
        confidence: 0.85,
        appliedFilters: { period, dimension, minVariancePct },
        dataSource: 'variance' as const,
        executionTime: Date.now() - startTime,
        strategy: 'VARIANCE_ANALYSIS'
      }
      
    } catch (error: any) {
      console.error('[VARIANCE_ANALYSIS Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: {},
        dataSource: 'variance' as const,
        executionTime: Date.now() - startTime,
        strategy: 'VARIANCE_ANALYSIS'
      }
    } finally {
      client.release()
    }
  }
})

// ==================== SUMMARY_METRICS Tool ====================
const SummaryMetricsSchema = z.object({
  query: z.string().describe('Query for pre-computed summaries or quick totals'),
  summaryType: z.enum(['supplier', 'hfm_entity', 'cost_center', 'commodity', 'p2p', 'cube']).describe('Type of summary'),
  fiscalYear: z.number().optional().describe('Fiscal year filter'),
  topN: z.number().optional().describe('Return top N results (default 10)')
})

export const summaryMetricsTool = createTool({
  id: 'SUMMARY_METRICS',
  description: `Retrieves pre-computed summary metrics from aggregated tables.
  Use for: quick totals, rankings, "top 5/10 X", summary overviews, fast lookups.
  Returns: Pre-aggregated totals from summary tables (50ms response time)`,
  inputSchema: SummaryMetricsSchema,
  execute: async (context: any) => {
    const { query, summaryType, fiscalYear, topN = 10 } = context.input
    const startTime = Date.now()
    
    const client = await Database.getClient()
    
    try {
      let sql = ''
      let tableName = ''
      const params: any[] = []
      let paramIndex = 0
      
      // Route to appropriate summary table
      switch (summaryType) {
        case 'supplier':
          tableName = 'supplier_spend_summary'
          sql = `
            SELECT 
              supplier,
              total_spend,
              fiscal_year
            FROM supplier_spend_summary
            ${fiscalYear ? `WHERE fiscal_year = $${++paramIndex}` : ''}
            ORDER BY total_spend DESC
            LIMIT $${++paramIndex}
          `
          if (fiscalYear) params.push(fiscalYear)
          params.push(topN)
          break
          
        case 'hfm_entity':
          tableName = 'hfm_entity_spend_summary'
          sql = `
            SELECT 
              hfm_entity,
              total_spend,
              fiscal_year
            FROM hfm_entity_spend_summary
            ${fiscalYear ? `WHERE fiscal_year = $${++paramIndex}` : ''}
            ORDER BY total_spend DESC
            LIMIT $${++paramIndex}
          `
          if (fiscalYear) params.push(fiscalYear)
          params.push(topN)
          break
          
        case 'cost_center':
          tableName = 'cost_center_spend_summary'
          sql = `
            SELECT 
              cost_center,
              total_spend,
              fiscal_year
            FROM cost_center_spend_summary
            ${fiscalYear ? `WHERE fiscal_year = $${++paramIndex}` : ''}
            ORDER BY total_spend DESC
            LIMIT $${++paramIndex}
          `
          if (fiscalYear) params.push(fiscalYear)
          params.push(topN)
          break
          
        case 'commodity':
          tableName = 'commodity_spend_summary'
          sql = `
            SELECT 
              commodity,
              total_spend,
              fiscal_year
            FROM commodity_spend_summary
            ${fiscalYear ? `WHERE fiscal_year = $${++paramIndex}` : ''}
            ORDER BY total_spend DESC
            LIMIT $${++paramIndex}
          `
          if (fiscalYear) params.push(fiscalYear)
          params.push(topN)
          break
          
        case 'p2p':
          tableName = 'p2p_match_metrics_summary'
          sql = `
            SELECT 
              match_type,
              match_count,
              avg_confidence
            FROM p2p_match_metrics_summary
            ORDER BY match_count DESC
            LIMIT $${++paramIndex}
          `
          params.push(topN)
          break
          
        case 'cube':
          tableName = 'spend_cube_summary'
          sql = `
            SELECT 
              dimension1,
              dimension2,
              dimension3,
              total_spend
            FROM spend_cube_summary
            ORDER BY total_spend DESC
            LIMIT $${++paramIndex}
          `
          params.push(topN)
          break
      }
      
      const result = await client.query(sql, params)
      
      return {
        sql,
        data: result.rows,
        rowCount: result.rows.length,
        confidence: 0.95,
        appliedFilters: { summaryType, fiscalYear, topN },
        dataSource: 'summary' as const,
        executionTime: Date.now() - startTime,
        strategy: 'SUMMARY_METRICS',
        metadata: {
          tableName,
          performanceTier: 'pre_computed'
        }
      }
      
    } catch (error: any) {
      console.error('[SUMMARY_METRICS Tool] Error:', error.message)
      return {
        sql: '',
        data: [],
        rowCount: 0,
        confidence: 0,
        appliedFilters: {},
        dataSource: 'summary' as const,
        executionTime: Date.now() - startTime,
        strategy: 'SUMMARY_METRICS'
      }
    } finally {
      client.release()
    }
  }
})

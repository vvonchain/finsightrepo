import { tool } from 'ai'
import { z } from 'zod'
import { Database } from '@/lib/database'

const periodOverPeriodComparisonParams = z.object({
  comparisonType: z.enum(['mom', 'qoq', 'yoy', 'custom']).describe('Type of period comparison'),
  dimension: z.enum(['commodity', 'supplier', 'cost_center', 'hfm_entity', 'overall']).describe('Dimension to analyze'),
  dimensionValue: z.string().optional().describe('Specific value to filter by (optional for overall)'),
  customPeriod1: z.string().optional().describe('First period for custom comparison (e.g., "2024-Q3")'),
  customPeriod2: z.string().optional().describe('Second period for custom comparison (e.g., "2024-Q4")')
})

type PeriodOverPeriodComparisonParams = z.infer<typeof periodOverPeriodComparisonParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const periodOverPeriodComparison = tool({
  description: 'Universal period comparison (MoM, QoQ, YoY, custom) for any dimension',
  parameters: periodOverPeriodComparisonParams,
  execute: async (args: z.infer<typeof periodOverPeriodComparisonParams>) => {
    const { comparisonType, dimension, dimensionValue, customPeriod1, customPeriod2 } = args
    let period1Query = ''
    let period2Query = ''
    
    // Determine periods based on comparison type
    if (comparisonType === 'custom' && customPeriod1 && customPeriod2) {
      const p1Match = customPeriod1.match(/Q([1-4])/) 
      const p2Match = customPeriod2.match(/Q([1-4])/)
      
      if (p1Match && p2Match) {
        // Quarter comparison
        period1Query = `quarter = 'Q${p1Match[1]}' AND quarter_year LIKE '${customPeriod1.match(/202[0-9]/)?.[0]}%'`
        period2Query = `quarter = 'Q${p2Match[1]}' AND quarter_year LIKE '${customPeriod2.match(/202[0-9]/)?.[0]}%'`
      } else {
        // Month comparison
        period1Query = `TO_CHAR(invoice_created_date, 'YYYY-MM') = '${customPeriod1}'`
        period2Query = `TO_CHAR(invoice_created_date, 'YYYY-MM') = '${customPeriod2}'`
      }
    } else if (comparisonType === 'qoq') {
      // Q4 vs Q3 of current year
      period1Query = `quarter = 'Q3' AND quarter_year LIKE '2024%'`
      period2Query = `quarter = 'Q4' AND quarter_year LIKE '2024%'`
    } else if (comparisonType === 'yoy') {
      // Q4 2024 vs Q4 2023
      period1Query = `quarter = 'Q4' AND quarter_year LIKE '2023%'`
      period2Query = `quarter = 'Q4' AND quarter_year LIKE '2024%'`
    } else if (comparisonType === 'mom') {
      // Last 2 months
      period1Query = `invoice_created_date >= CURRENT_DATE - INTERVAL '2 months' AND invoice_created_date < CURRENT_DATE - INTERVAL '1 month'`
      period2Query = `invoice_created_date >= CURRENT_DATE - INTERVAL '1 month'`
    }

    const dimensionField = dimension === 'overall' ? "'Total'" : dimension
    const whereClause = dimensionValue ? `AND ${dimension} ILIKE '%${dimensionValue}%'` : ''

    const query = `
      WITH period1_data AS (
        SELECT 
          ${dimensionField} as dimension_value,
          SUM(reporting_total) as total_spend,
          COUNT(*) as transaction_count,
          AVG(reporting_total) as avg_transaction
        FROM baanspending
        WHERE ${period1Query} ${whereClause}
        GROUP BY ${dimensionField}
      ),
      period2_data AS (
        SELECT 
          ${dimensionField} as dimension_value,
          SUM(reporting_total) as total_spend,
          COUNT(*) as transaction_count,
          AVG(reporting_total) as avg_transaction
        FROM baanspending
        WHERE ${period2Query} ${whereClause}
        GROUP BY ${dimensionField}
      )
      SELECT 
        COALESCE(p1.dimension_value, p2.dimension_value) as dimension_value,
        COALESCE(p1.total_spend, 0) as period1_spend,
        COALESCE(p2.total_spend, 0) as period2_spend,
        COALESCE(p2.total_spend, 0) - COALESCE(p1.total_spend, 0) as change_abs,
        CASE 
          WHEN COALESCE(p1.total_spend, 0) > 0 
          THEN ((COALESCE(p2.total_spend, 0) - COALESCE(p1.total_spend, 0)) / p1.total_spend) * 100
          ELSE NULL
        END as change_pct,
        p1.transaction_count as period1_transactions,
        p2.transaction_count as period2_transactions
      FROM period1_data p1
      FULL OUTER JOIN period2_data p2 ON p1.dimension_value = p2.dimension_value
      ORDER BY ABS(COALESCE(p2.total_spend, 0) - COALESCE(p1.total_spend, 0)) DESC
      LIMIT 20
    `

    const result = await Database.query(query)
    return {
      comparison_type: comparisonType,
      dimension,
      record_count: result.rows.length,
      comparisons: result.rows.map(row => ({
        dimension_value: row.dimension_value,
        period1_spend: parseFloat(row.period1_spend || 0),
        period2_spend: parseFloat(row.period2_spend || 0),
        change_abs: parseFloat(row.change_abs || 0),
        change_pct: row.change_pct ? parseFloat(row.change_pct).toFixed(1) : null,
        trend: row.change_pct > 0 ? 'increase' : row.change_pct < 0 ? 'decrease' : 'stable'
      }))
    }
  }
})

const multiPeriodTrendlineParams = z.object({
  dimension: z.enum(['commodity', 'supplier', 'cost_center', 'hfm_entity']),
  dimensionValue: z.string().describe('Specific value to analyze'),
  periods: z.number().default(12).describe('Number of periods to analyze'),
  periodType: z.enum(['month', 'quarter']).default('month'),
  includeRegression: z.boolean().default(true)
})

type MultiPeriodTrendlineParams = z.infer<typeof multiPeriodTrendlineParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const multiPeriodTrendline = tool({
  description: 'Generate trendlines across multiple periods with regression analysis',
  parameters: multiPeriodTrendlineParams,
  execute: async (args: z.infer<typeof multiPeriodTrendlineParams>) => {
    const { dimension, dimensionValue, periods, periodType, includeRegression } = args
    const groupBy = periodType === 'month' 
      ? "TO_CHAR(invoice_created_date, 'YYYY-MM')"
      : "quarter_year"

    const query = `
      SELECT 
        ${groupBy} as period,
        SUM(reporting_total) as total_spend,
        COUNT(*) as transactions
      FROM baanspending
      WHERE ${dimension} ILIKE '%${dimensionValue}%'
        AND invoice_created_date >= CURRENT_DATE - INTERVAL '${periods} ${periodType}s'
      GROUP BY ${groupBy}
      ORDER BY period ASC
      LIMIT ${periods}
    `

    const result = await Database.query(query)
    const data = result.rows.map(row => ({
      period: row.period,
      spend: parseFloat(row.total_spend || 0),
      transactions: parseInt(row.transactions || 0)
    }))

    // Simple linear regression if requested
    let trendline = null
    if (includeRegression && data.length > 1) {
      const n = data.length
      const sumX = data.reduce((sum, _, i) => sum + i, 0)
      const sumY = data.reduce((sum, d) => sum + d.spend, 0)
      const sumXY = data.reduce((sum, d, i) => sum + (i * d.spend), 0)
      const sumXX = data.reduce((sum, _, i) => sum + (i * i), 0)
      
      const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX)
      const intercept = (sumY - slope * sumX) / n
      
      const predicted = data.map((_, i) => slope * i + intercept)
      const actual = data.map(d => d.spend)
      const meanY = sumY / n
      const ssRes = predicted.reduce((sum, pred, i) => sum + Math.pow(actual[i] - pred, 2), 0)
      const ssTot = actual.reduce((sum, act) => sum + Math.pow(act - meanY, 2), 0)
      const rSquared = 1 - (ssRes / ssTot)

      trendline = {
        slope: parseFloat(slope.toFixed(2)),
        intercept: parseFloat(intercept.toFixed(2)),
        r_squared: parseFloat(rSquared.toFixed(4)),
        direction: slope > 0 ? 'increasing' : slope < 0 ? 'decreasing' : 'stable',
        projected_next_3: [
          { period: n, spend: parseFloat((slope * n + intercept).toFixed(2)) },
          { period: n + 1, spend: parseFloat((slope * (n + 1) + intercept).toFixed(2)) },
          { period: n + 2, spend: parseFloat((slope * (n + 2) + intercept).toFixed(2)) }
        ]
      }
    }

    return {
      dimension,
      dimension_value: dimensionValue,
      period_type: periodType,
      data_points: data,
      trendline
    }
  }
})

export const comparativeTools = [
  periodOverPeriodComparison,
  multiPeriodTrendline
]

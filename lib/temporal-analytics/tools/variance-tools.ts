import { tool } from 'ai'
import { z } from 'zod'
import { Database } from '@/lib/database'

const varianceAttributionParams = z.object({
  dimension: z.enum(['commodity', 'supplier', 'cost_center']),
  period1: z.string().describe('Base period (e.g., "2024-01" or "Q3-2024")'),
  period2: z.string().describe('Comparison period (e.g., "2024-02" or "Q4-2024")')
})

type VarianceAttributionParams = z.infer<typeof varianceAttributionParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const varianceAttribution = tool({
  description: 'Decompose variance into price, volume, and mix effects',
  parameters: varianceAttributionParams,
  execute: async (args: z.infer<typeof varianceAttributionParams>) => {
    const { dimension, period1, period2 } = args
    // Parse periods (support both month and quarter formats)
    const parseFilter = (period: string) => {
      const qMatch = period.match(/Q([1-4])-(\d{4})/)
      if (qMatch) {
        return `quarter = 'Q${qMatch[1]}' AND quarter_year LIKE '${qMatch[2]}%'`
      }
      return `TO_CHAR(invoice_created_date, 'YYYY-MM') = '${period}'`
    }

    const query = `
      WITH period1_data AS (
        SELECT 
          ${dimension},
          SUM(reporting_total) as total_spend,
          COUNT(*) as volume,
          AVG(reporting_total) as avg_price
        FROM baanspending
        WHERE ${parseFilter(period1)}
        GROUP BY ${dimension}
      ),
      period2_data AS (
        SELECT 
          ${dimension},
          SUM(reporting_total) as total_spend,
          COUNT(*) as volume,
          AVG(reporting_total) as avg_price
        FROM baanspending
        WHERE ${parseFilter(period2)}
        GROUP BY ${dimension}
      )
      SELECT 
        COALESCE(p1.${dimension}, p2.${dimension}) as dimension_value,
        COALESCE(p1.total_spend, 0) as period1_spend,
        COALESCE(p2.total_spend, 0) as period2_spend,
        COALESCE(p1.volume, 0) as period1_volume,
        COALESCE(p2.volume, 0) as period2_volume,
        COALESCE(p1.avg_price, 0) as period1_price,
        COALESCE(p2.avg_price, 0) as period2_price,
        COALESCE(p2.total_spend, 0) - COALESCE(p1.total_spend, 0) as total_variance
      FROM period1_data p1
      FULL OUTER JOIN period2_data p2 ON p1.${dimension} = p2.${dimension}
      WHERE COALESCE(p1.total_spend, 0) > 1000 OR COALESCE(p2.total_spend, 0) > 1000
      ORDER BY ABS(COALESCE(p2.total_spend, 0) - COALESCE(p1.total_spend, 0)) DESC
      LIMIT 20
    `

    const result = await Database.query(query)
    
    const attributions = result.rows.map(row => {
      const p1Price = parseFloat(row.period1_price || 0)
      const p2Price = parseFloat(row.period2_price || 0)
      const p1Volume = parseInt(row.period1_volume || 0)
      const p2Volume = parseInt(row.period2_volume || 0)
      
      // Price-Volume-Mix decomposition
      const priceEffect = (p2Price - p1Price) * p1Volume
      const volumeEffect = (p2Volume - p1Volume) * p1Price
      const mixEffect = (p2Price - p1Price) * (p2Volume - p1Volume)
      const totalVar = parseFloat(row.total_variance || 0)
      
      return {
        dimension_value: row.dimension_value,
        total_variance: totalVar,
        price_effect: parseFloat(priceEffect.toFixed(2)),
        volume_effect: parseFloat(volumeEffect.toFixed(2)),
        mix_effect: parseFloat(mixEffect.toFixed(2)),
        price_effect_pct: totalVar !== 0 ? ((priceEffect / totalVar) * 100).toFixed(1) : '0',
        volume_effect_pct: totalVar !== 0 ? ((volumeEffect / totalVar) * 100).toFixed(1) : '0',
        mix_effect_pct: totalVar !== 0 ? ((mixEffect / totalVar) * 100).toFixed(1) : '0',
        primary_driver: Math.abs(priceEffect) > Math.abs(volumeEffect) ? 'price' : 'volume'
      }
    })

    return {
      dimension,
      period1,
      period2,
      total_items_analyzed: attributions.length,
      attributions
    }
  }
})

const budgetVsForecastAnalysisParams = z.object({
  dimension: z.enum(['cost_center', 'commodity', 'overall']),
  dimensionValue: z.string().optional(),
  period: z.string().describe('Period to analyze (e.g., "2024-Q4" or "2024-12")')
})

type BudgetVsForecastAnalysisParams = z.infer<typeof budgetVsForecastAnalysisParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const budgetVsForecastAnalysis = tool({
  description: 'Compare actual vs budget vs forecast with explanations',
  parameters: budgetVsForecastAnalysisParams,
  execute: async (args: z.infer<typeof budgetVsForecastAnalysisParams>) => {
    const { dimension, dimensionValue, period } = args
    const parseFilter = (period: string) => {
      const qMatch = period.match(/Q([1-4])-(\d{4})/)
      if (qMatch) {
        return `quarter = 'Q${qMatch[1]}' AND quarter_year LIKE '${qMatch[2]}%'`
      }
      return `TO_CHAR(invoice_created_date, 'YYYY-MM') = '${period}'`
    }

    const whereClause = dimensionValue ? `AND ${dimension} ILIKE '%${dimensionValue}%'` : ''

    // Get actuals
    const actualsQuery = `
      SELECT 
        ${dimension === 'overall' ? "'Total'" : dimension} as dim_value,
        SUM(reporting_total) as actual_spend,
        COUNT(*) as transactions
      FROM baanspending
      WHERE ${parseFilter(period)} ${whereClause}
      GROUP BY ${dimension === 'overall' ? "'Total'" : dimension}
    `

    const actualsResult = await Database.query(actualsQuery)
    
    // For now, use YoY as "budget" proxy (same period last year)
    const lastYearPeriod = period.replace(/202[0-9]/, (match) => String(parseInt(match) - 1))
    const budgetQuery = `
      SELECT 
        ${dimension === 'overall' ? "'Total'" : dimension} as dim_value,
        SUM(reporting_total) as budget_amount
      FROM baanspending
      WHERE ${parseFilter(lastYearPeriod)} ${whereClause}
      GROUP BY ${dimension === 'overall' ? "'Total'" : dimension}
    `

    const budgetResult = await Database.query(budgetQuery)
    
    const comparison = actualsResult.rows.map(actual => {
      const budget = budgetResult.rows.find(b => b.dim_value === actual.dim_value)
      const actualSpend = parseFloat(actual.actual_spend || 0)
      const budgetAmount = parseFloat(budget?.budget_amount || actualSpend)
      const variance = actualSpend - budgetAmount
      const variancePct = budgetAmount !== 0 ? (variance / budgetAmount) * 100 : 0

      return {
        dimension_value: actual.dim_value,
        actual_spend: actualSpend,
        budget_amount: budgetAmount,
        variance_abs: parseFloat(variance.toFixed(2)),
        variance_pct: parseFloat(variancePct.toFixed(1)),
        status: variancePct > 5 ? 'over_budget' : variancePct < -5 ? 'under_budget' : 'on_track',
        transactions: parseInt(actual.transactions)
      }
    })

    return {
      dimension,
      period,
      analysis_type: 'actual_vs_budget',
      budget_note: 'Using prior year same period as budget proxy',
      items_analyzed: comparison.length,
      comparisons: comparison
    }
  }
})

const anomalyExplainerParams = z.object({
  dimension: z.enum(['commodity', 'supplier', 'cost_center']),
  anomalyPeriod: z.string().describe('Period with anomaly (e.g., "2024-Q4")'),
  threshold: z.number().default(2).describe('Standard deviations from mean to flag anomaly')
})

type AnomalyExplainerParams = z.infer<typeof anomalyExplainerParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const anomalyExplainer = tool({
  description: 'Explain why spending anomalies occurred in a given period',
  parameters: anomalyExplainerParams,
  execute: async (args: z.infer<typeof anomalyExplainerParams>) => {
    const { dimension, anomalyPeriod, threshold } = args
    const parseFilter = (period: string) => {
      const qMatch = period.match(/Q([1-4])-(\d{4})/)
      if (qMatch) {
        return `quarter = 'Q${qMatch[1]}' AND quarter_year LIKE '${qMatch[2]}%'`
      }
      return `TO_CHAR(invoice_created_date, 'YYYY-MM') = '${period}'`
    }

    // Get historical average and stddev
    const statsQuery = `
      WITH historical AS (
        SELECT 
          ${dimension},
          TO_CHAR(invoice_created_date, 'YYYY-MM') as period,
          SUM(reporting_total) as monthly_spend
        FROM baanspending
        WHERE invoice_created_date >= CURRENT_DATE - INTERVAL '12 months'
          AND invoice_created_date < CURRENT_DATE - INTERVAL '1 month'
        GROUP BY ${dimension}, TO_CHAR(invoice_created_date, 'YYYY-MM')
      )
      SELECT 
        ${dimension},
        AVG(monthly_spend) as avg_spend,
        STDDEV(monthly_spend) as stddev_spend
      FROM historical
      GROUP BY ${dimension}
    `

    const statsResult = await Database.query(statsQuery)

    // Get anomaly period data
    const anomalyQuery = `
      SELECT 
        ${dimension},
        SUM(reporting_total) as period_spend,
        COUNT(*) as transactions,
        STRING_AGG(DISTINCT supplier, ', ') as suppliers
      FROM baanspending
      WHERE ${parseFilter(anomalyPeriod)}
      GROUP BY ${dimension}
    `

    const anomalyResult = await Database.query(anomalyQuery)

    const anomalies = anomalyResult.rows.map(anom => {
      const stats = statsResult.rows.find(s => s[dimension] === anom[dimension])
      if (!stats) return null

      const avgSpend = parseFloat(stats.avg_spend || 0)
      const stddevSpend = parseFloat(stats.stddev_spend || 0)
      const periodSpend = parseFloat(anom.period_spend || 0)
      const zScore = stddevSpend !== 0 ? (periodSpend - avgSpend) / stddevSpend : 0

      if (Math.abs(zScore) >= threshold) {
        return {
          dimension_value: anom[dimension],
          period_spend: periodSpend,
          historical_avg: avgSpend,
          deviation: parseFloat((periodSpend - avgSpend).toFixed(2)),
          z_score: parseFloat(zScore.toFixed(2)),
          anomaly_type: zScore > 0 ? 'spike' : 'drop',
          severity: Math.abs(zScore) > 3 ? 'severe' : Math.abs(zScore) > 2 ? 'moderate' : 'mild',
          likely_cause: zScore > 0 ? 'Increased spending or large one-time purchase' : 'Reduced activity or delayed invoicing',
          evidence: `${anom.transactions} transactions in period, involving ${anom.suppliers}`
        }
      }
      return null
    }).filter(Boolean)

    return {
      dimension,
      anomaly_period: anomalyPeriod,
      threshold_stddev: threshold,
      anomalies_detected: anomalies.length,
      anomalies: anomalies.slice(0, 10)
    }
  }
})

export const varianceTools = [
  varianceAttribution,
  budgetVsForecastAnalysis,
  anomalyExplainer
]

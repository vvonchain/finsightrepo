import { tool } from 'ai'
import { z } from 'zod'
import { Database } from '@/lib/database'

const timeSeriesForecastParams = z.object({
  dimension: z.enum(['commodity', 'supplier', 'cost_center', 'overall']),
  dimensionValue: z.string().optional().describe('Specific value to forecast (required unless dimension is overall)'),
  periods: z.number().default(3).describe('Number of periods ahead to forecast'),
  periodType: z.enum(['month', 'quarter']).default('month'),
  includeConfidenceInterval: z.boolean().default(true)
})

type TimeSeriesForecastParams = z.infer<typeof timeSeriesForecastParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const timeSeriesForecast = tool({
  description: 'Generate statistical forecasts using time series analysis with confidence intervals',
  parameters: timeSeriesForecastParams,
  execute: async (args: z.infer<typeof timeSeriesForecastParams>) => {
    const { dimension, dimensionValue, periods, periodType, includeConfidenceInterval } = args
    const whereClause = dimension === 'overall' 
      ? ''
      : dimensionValue 
      ? `WHERE ${dimension} ILIKE '%${dimensionValue}%'`
      : ''

    const groupBy = periodType === 'month'
      ? "TO_CHAR(invoice_created_date, 'YYYY-MM')"
      : 'quarter_year'

    const lookbackPeriods = periodType === 'month' ? 18 : 8

    const query = `
      SELECT 
        ${groupBy} as period,
        SUM(reporting_total) as total_spend
      FROM baanspending
      ${whereClause}
      ${whereClause ? 'AND' : 'WHERE'} invoice_created_date >= CURRENT_DATE - INTERVAL '${lookbackPeriods} ${periodType}s'
      GROUP BY ${groupBy}
      ORDER BY period ASC
    `

    const result = await Database.query(query)
    const historical = result.rows.map(r => parseFloat(r.total_spend || 0))

    if (historical.length < 3) {
      return {
        error: 'Insufficient historical data for forecasting',
        periods_available: historical.length,
        periods_required: 3
      }
    }

    // Simple exponential smoothing
    const alpha = 0.3 // Smoothing parameter
    let smoothed = [historical[0]]
    for (let i = 1; i < historical.length; i++) {
      smoothed.push(alpha * historical[i] + (1 - alpha) * smoothed[i - 1])
    }

    // Calculate trend
    const n = historical.length
    const recentTrend = (historical[n - 1] - historical[n - 3]) / 3

    // Generate forecasts
    const lastValue = smoothed[smoothed.length - 1]
    const forecasts = []
    
    for (let i = 1; i <= periods; i++) {
      const forecast = lastValue + (recentTrend * i)
      
      // Calculate confidence interval (±15% of forecast)
      const confidenceLower = forecast * 0.85
      const confidenceUpper = forecast * 1.15

      forecasts.push({
        period: i,
        forecasted_spend: parseFloat(forecast.toFixed(2)),
        confidence_lower: includeConfidenceInterval ? parseFloat(confidenceLower.toFixed(2)) : null,
        confidence_upper: includeConfidenceInterval ? parseFloat(confidenceUpper.toFixed(2)) : null
      })
    }

    // Detect seasonality
    const avgSpend = historical.reduce((sum, val) => sum + val, 0) / historical.length
    const seasonalityScore = historical.reduce((sum, val) => sum + Math.abs(val - avgSpend), 0) / historical.length / avgSpend

    return {
      dimension,
      dimension_value: dimensionValue || 'overall',
      period_type: periodType,
      historical_periods: historical.length,
      forecasts,
      model_info: {
        method: 'exponential_smoothing',
        smoothing_parameter: alpha,
        trend_detected: recentTrend > 0 ? 'increasing' : recentTrend < 0 ? 'decreasing' : 'stable',
        seasonality_score: parseFloat((seasonalityScore * 100).toFixed(1)),
        seasonality_detected: seasonalityScore > 0.2
      }
    }
  }
})

const seasonalityDetectorParams = z.object({
  dimension: z.enum(['commodity', 'supplier', 'cost_center', 'overall']),
  dimensionValue: z.string().optional(),
  lookbackMonths: z.number().default(24).describe('Months of history to analyze')
})

type SeasonalityDetectorParams = z.infer<typeof seasonalityDetectorParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const seasonalityDetector = tool({
  description: 'Detect seasonal patterns in spending data',
  parameters: seasonalityDetectorParams,
  execute: async (args: z.infer<typeof seasonalityDetectorParams>) => {
    const { dimension, dimensionValue, lookbackMonths } = args
    const whereClause = dimension === 'overall'
      ? ''
      : dimensionValue
      ? `WHERE ${dimension} ILIKE '%${dimensionValue}%'`
      : ''

    const query = `
      SELECT 
        EXTRACT(MONTH FROM invoice_created_date) as month_num,
        TO_CHAR(invoice_created_date, 'Mon') as month_name,
        AVG(reporting_total) as avg_spend,
        STDDEV(reporting_total) as stddev_spend,
        COUNT(DISTINCT EXTRACT(YEAR FROM invoice_created_date)) as years_observed
      FROM baanspending
      ${whereClause}
      ${whereClause ? 'AND' : 'WHERE'} invoice_created_date >= CURRENT_DATE - INTERVAL '${lookbackMonths} months'
      GROUP BY EXTRACT(MONTH FROM invoice_created_date), TO_CHAR(invoice_created_date, 'Mon')
      ORDER BY month_num
    `

    const result = await Database.query(query)
    
    if (result.rows.length < 12) {
      return {
        seasonal_pattern: 'insufficient_data',
        months_available: result.rows.length
      }
    }

    const monthlyData = result.rows.map(row => ({
      month: row.month_name,
      avg_spend: parseFloat(row.avg_spend || 0),
      variability: parseFloat(row.stddev_spend || 0),
      years_observed: parseInt(row.years_observed)
    }))

    // Find peak and trough months
    const avgSpend = monthlyData.reduce((sum, m) => sum + m.avg_spend, 0) / monthlyData.length
    const sorted = [...monthlyData].sort((a, b) => b.avg_spend - a.avg_spend)
    const peakMonths = sorted.slice(0, 3).map(m => m.month)
    const troughMonths = sorted.slice(-3).reverse().map(m => m.month)

    return {
      dimension,
      dimension_value: dimensionValue || 'overall',
      seasonal_pattern: 'detected',
      peak_months: peakMonths,
      trough_months: troughMonths,
      avg_monthly_spend: parseFloat(avgSpend.toFixed(2)),
      monthly_breakdown: monthlyData,
      seasonality_strength: sorted[0].avg_spend / sorted[sorted.length - 1].avg_spend > 1.3 ? 'strong' : 'moderate'
    }
  }
})

const scenarioModelerParams = z.object({
  baselinePeriod: z.string().describe('Baseline period (e.g., "2024-Q4")'),
  scenario: z.object({
    dimension: z.enum(['commodity', 'supplier', 'cost_center']),
    dimensionValue: z.string(),
    changePercent: z.number().describe('Percentage change to model (e.g., 10 for +10%, -15 for -15%)'),
  })
})

type ScenarioModelerParams = z.infer<typeof scenarioModelerParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const scenarioModeler = tool({
  description: 'Model what-if scenarios for spending changes',
  parameters: scenarioModelerParams,
  execute: async (args: z.infer<typeof scenarioModelerParams>) => {
    const { baselinePeriod, scenario } = args
    const parseFilter = (period: string) => {
      const qMatch = period.match(/Q([1-4])-(\d{4})/)
      if (qMatch) {
        return `quarter = 'Q${qMatch[1]}' AND quarter_year LIKE '${qMatch[2]}%'`
      }
      return `TO_CHAR(invoice_created_date, 'YYYY-MM') = '${period}'`
    }

    // Get baseline data
    const baselineQuery = `
      SELECT 
        ${scenario.dimension},
        SUM(reporting_total) as total_spend,
        COUNT(*) as transactions
      FROM baanspending
      WHERE ${parseFilter(baselinePeriod)}
        AND ${scenario.dimension} ILIKE '%${scenario.dimensionValue}%'
      GROUP BY ${scenario.dimension}
    `

    const baselineResult = await Database.query(baselineQuery)
    
    if (baselineResult.rows.length === 0) {
      return {
        error: 'No baseline data found',
        period: baselinePeriod,
        dimension: scenario.dimension,
        value: scenario.dimensionValue
      }
    }

    const baseline = baselineResult.rows[0]
    const baselineSpend = parseFloat(baseline.total_spend || 0)
    const projectedSpend = baselineSpend * (1 + scenario.changePercent / 100)
    const impact = projectedSpend - baselineSpend

    // Get total period spend for context
    const totalQuery = `
      SELECT SUM(reporting_total) as total
      FROM baanspending
      WHERE ${parseFilter(baselinePeriod)}
    `
    const totalResult = await Database.query(totalQuery)
    const totalSpend = parseFloat(totalResult.rows[0]?.total || baselineSpend)

    return {
      baseline_period: baselinePeriod,
      scenario: {
        dimension: scenario.dimension,
        dimension_value: scenario.dimensionValue,
        change_percent: scenario.changePercent
      },
      baseline_spend: baselineSpend,
      projected_spend: parseFloat(projectedSpend.toFixed(2)),
      absolute_impact: parseFloat(impact.toFixed(2)),
      impact_on_total_spend_pct: parseFloat(((impact / totalSpend) * 100).toFixed(2)),
      baseline_transactions: parseInt(baseline.transactions),
      scenario_interpretation: scenario.changePercent > 0 
        ? 'Spend increase scenario' 
        : scenario.changePercent < 0 
        ? 'Cost reduction scenario' 
        : 'No change scenario'
    }
  }
})

export const forecastingTools = [
  timeSeriesForecast,
  seasonalityDetector,
  scenarioModeler
]

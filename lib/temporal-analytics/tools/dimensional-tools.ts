import { tool } from 'ai'
import { z } from 'zod'
import { Database } from '@/lib/database'

const dimensionalTrendAnalysisParams = z.object({
  primaryDimension: z.enum(['hfm_entity', 'hfm_cost_group', 'cost_center', 'supplier', 'commodity']),
  secondaryDimension: z.enum(['hfm_entity', 'hfm_cost_group', 'cost_center', 'supplier', 'commodity']).optional(),
  timeGranularity: z.enum(['monthly', 'quarterly', 'yearly']).default('monthly'),
  metric: z.enum(['spend', 'transaction_count', 'avg_transaction']).default('spend'),
  periods: z.number().default(12)
})

type DimensionalTrendAnalysisParams = z.infer<typeof dimensionalTrendAnalysisParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const dimensionalTrendAnalysis = tool({
  description: 'Analyze temporal trends across PN5 hierarchy dimensions',
  parameters: dimensionalTrendAnalysisParams,
  execute: async (args: z.infer<typeof dimensionalTrendAnalysisParams>) => {
    const { primaryDimension, secondaryDimension, timeGranularity, metric, periods } = args
    const timeField = timeGranularity === 'monthly' 
      ? "TO_CHAR(invoice_created_date, 'YYYY-MM')"
      : timeGranularity === 'quarterly'
      ? 'quarter_year'
      : "EXTRACT(YEAR FROM invoice_created_date)::TEXT"

    const metricCalc = metric === 'spend' 
      ? 'SUM(reporting_total)'
      : metric === 'transaction_count'
      ? 'COUNT(*)'
      : 'AVG(reporting_total)'

    const selectFields = secondaryDimension
      ? `${timeField} as period, ${primaryDimension}, ${secondaryDimension}, ${metricCalc} as metric_value`
      : `${timeField} as period, ${primaryDimension}, ${metricCalc} as metric_value`

    const groupBy = secondaryDimension
      ? `${timeField}, ${primaryDimension}, ${secondaryDimension}`
      : `${timeField}, ${primaryDimension}`

    const query = `
      SELECT ${selectFields}
      FROM baanspending
      WHERE invoice_created_date >= CURRENT_DATE - INTERVAL '${periods} ${timeGranularity === 'monthly' ? 'months' : timeGranularity === 'quarterly' ? 'quarters' : 'years'}'
      GROUP BY ${groupBy}
      ORDER BY period DESC, metric_value DESC
      LIMIT 100
    `

    const result = await Database.query(query)
    return {
      primary_dimension: primaryDimension,
      secondary_dimension: secondaryDimension || null,
      time_granularity: timeGranularity,
      metric: metric,
      record_count: result.rows.length,
      trends: result.rows.map(row => ({
        period: row.period,
        primary_value: row[primaryDimension],
        secondary_value: secondaryDimension ? row[secondaryDimension] : null,
        metric_value: parseFloat(row.metric_value || 0)
      }))
    }
  }
})

const crossDimensionalCorrelationParams = z.object({
  dimension1: z.enum(['commodity', 'supplier', 'cost_center']),
  dimension2: z.enum(['commodity', 'supplier', 'cost_center']),
  timeframe: z.string().default('12 months')
})

type CrossDimensionalCorrelationParams = z.infer<typeof crossDimensionalCorrelationParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const crossDimensionalCorrelation = tool({
  description: 'Find correlations between dimensional trends',
  parameters: crossDimensionalCorrelationParams,
  execute: async (args: z.infer<typeof crossDimensionalCorrelationParams>) => {
    const { dimension1, dimension2, timeframe } = args
    const query = `
      SELECT 
        ${dimension1},
        ${dimension2},
        COUNT(*) as co_occurrence,
        SUM(reporting_total) as total_spend,
        AVG(reporting_total) as avg_spend
      FROM baanspending
      WHERE invoice_created_date >= CURRENT_DATE - INTERVAL '${timeframe}'
      GROUP BY ${dimension1}, ${dimension2}
      HAVING COUNT(*) > 5
      ORDER BY co_occurrence DESC
      LIMIT 50
    `

    const result = await Database.query(query)
    return {
      dimension1,
      dimension2,
      timeframe,
      correlations: result.rows.map(row => ({
        dimension1_value: row[dimension1],
        dimension2_value: row[dimension2],
        co_occurrence: parseInt(row.co_occurrence),
        total_spend: parseFloat(row.total_spend || 0),
        correlation_strength: row.co_occurrence > 20 ? 'strong' : row.co_occurrence > 10 ? 'moderate' : 'weak'
      }))
    }
  }
})

const supplierCommodityEvolutionParams = z.object({
  supplier: z.string().optional(),
  commodity: z.string().optional(),
  lookbackMonths: z.number().default(12)
})

type SupplierCommodityEvolutionParams = z.infer<typeof supplierCommodityEvolutionParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const supplierCommodityEvolution = tool({
  description: 'Track supplier-commodity relationship changes over time',
  parameters: supplierCommodityEvolutionParams,
  execute: async (args: z.infer<typeof supplierCommodityEvolutionParams>) => {
    const { supplier, commodity, lookbackMonths } = args
    let whereClause = `invoice_created_date >= CURRENT_DATE - INTERVAL '${lookbackMonths} months'`
    if (supplier) whereClause += ` AND supplier ILIKE '%${supplier}%'`
    if (commodity) whereClause += ` AND commodity ILIKE '%${commodity}%'`

    const query = `
      SELECT 
        supplier,
        commodity,
        TO_CHAR(invoice_created_date, 'YYYY-MM') as month,
        SUM(reporting_total) as monthly_spend,
        COUNT(*) as transactions,
        AVG(reporting_total) as avg_transaction_size
      FROM baanspending
      WHERE ${whereClause}
      GROUP BY supplier, commodity, TO_CHAR(invoice_created_date, 'YYYY-MM')
      ORDER BY month DESC, monthly_spend DESC
      LIMIT 100
    `

    const result = await Database.query(query)
    
    // Calculate trends
    const grouped = result.rows.reduce((acc: any, row) => {
      const key = `${row.supplier}|${row.commodity}`
      if (!acc[key]) acc[key] = []
      acc[key].push({
        month: row.month,
        spend: parseFloat(row.monthly_spend || 0),
        transactions: parseInt(row.transactions)
      })
      return acc
    }, {})

    const relationships = Object.entries(grouped).map(([key, months]: [string, any]) => {
      const [supplier, commodity] = key.split('|')
      const sortedMonths = months.sort((a: any, b: any) => a.month.localeCompare(b.month))
      const firstMonth = sortedMonths[0]
      const lastMonth = sortedMonths[sortedMonths.length - 1]
      const trend = lastMonth.spend > firstMonth.spend ? 'increasing' : lastMonth.spend < firstMonth.spend ? 'decreasing' : 'stable'
      
      return {
        supplier,
        commodity,
        months_tracked: months.length,
        total_spend: months.reduce((sum: number, m: any) => sum + m.spend, 0),
        trend,
        price_trend: lastMonth.spend / lastMonth.transactions > firstMonth.spend / firstMonth.transactions ? 'increasing' : 'decreasing'
      }
    })

    return {
      lookback_months: lookbackMonths,
      relationships_found: relationships.length,
      relationships: relationships.slice(0, 20)
    }
  }
})

const hierarchicalDecompositionParams = z.object({
  entity: z.string().describe('HFM Entity to analyze'),
  period1: z.string().describe('First period (e.g., "2024-Q3")'),
  period2: z.string().describe('Second period (e.g., "2024-Q4")'),
  decomposeToLevel: z.enum(['cost_center', 'commodity', 'supplier']).default('cost_center')
})

type HierarchicalDecompositionParams = z.infer<typeof hierarchicalDecompositionParams>

// @ts-ignore - AI SDK v5.x tool() type definition mismatch
export const hierarchicalDecomposition = tool({
  description: 'Decompose temporal changes through PN5 hierarchy',
  parameters: hierarchicalDecompositionParams,
  execute: async (args: z.infer<typeof hierarchicalDecompositionParams>) => {
    const { entity, period1, period2, decomposeToLevel } = args
    // Parse periods
    const p1Match = period1.match(/Q([1-4])/)
    const p2Match = period2.match(/Q([1-4])/)
    
    const p1Filter = p1Match 
      ? `quarter = 'Q${p1Match[1]}' AND quarter_year LIKE '${period1.match(/202[0-9]/)?.[0]}%'`
      : `TO_CHAR(invoice_created_date, 'YYYY-MM') = '${period1}'`
    
    const p2Filter = p2Match
      ? `quarter = 'Q${p2Match[1]}' AND quarter_year LIKE '${period2.match(/202[0-9]/)?.[0]}%'`
      : `TO_CHAR(invoice_created_date, 'YYYY-MM') = '${period2}'`

    const query = `
      WITH period1 AS (
        SELECT ${decomposeToLevel}, SUM(reporting_total) as spend
        FROM baanspending
        WHERE ${p1Filter}
        GROUP BY ${decomposeToLevel}
      ),
      period2 AS (
        SELECT ${decomposeToLevel}, SUM(reporting_total) as spend
        FROM baanspending
        WHERE ${p2Filter}
        GROUP BY ${decomposeToLevel}
      )
      SELECT 
        COALESCE(p1.${decomposeToLevel}, p2.${decomposeToLevel}) as level_value,
        COALESCE(p1.spend, 0) as period1_spend,
        COALESCE(p2.spend, 0) as period2_spend,
        COALESCE(p2.spend, 0) - COALESCE(p1.spend, 0) as change_abs,
        CASE 
          WHEN COALESCE(p1.spend, 0) > 0 
          THEN ((COALESCE(p2.spend, 0) - COALESCE(p1.spend, 0)) / p1.spend) * 100
          ELSE NULL
        END as change_pct
      FROM period1 p1
      FULL OUTER JOIN period2 p2 ON p1.${decomposeToLevel} = p2.${decomposeToLevel}
      ORDER BY ABS(COALESCE(p2.spend, 0) - COALESCE(p1.spend, 0)) DESC
      LIMIT 20
    `

    const result = await Database.query(query)
    
    const totalChange = result.rows.reduce((sum, row) => sum + parseFloat(row.change_abs || 0), 0)

    return {
      entity,
      period1,
      period2,
      decomposition_level: decomposeToLevel,
      total_change: totalChange,
      breakdowns: result.rows.map(row => ({
        level_value: row.level_value,
        period1_spend: parseFloat(row.period1_spend || 0),
        period2_spend: parseFloat(row.period2_spend || 0),
        change_abs: parseFloat(row.change_abs || 0),
        change_pct: row.change_pct ? parseFloat(row.change_pct).toFixed(1) : null,
        contribution_to_total: totalChange !== 0 ? ((parseFloat(row.change_abs || 0) / totalChange) * 100).toFixed(1) : '0'
      }))
    }
  }
})

export const dimensionalTools = [
  dimensionalTrendAnalysis,
  crossDimensionalCorrelation,
  supplierCommodityEvolution,
  hierarchicalDecomposition
]

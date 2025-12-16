/**
 * Year-over-Year Trend Generator
 * 
 * PHASE 2A/2B: Resolves critical issues:
 * #7, #9, #12, #14, #18, #22, #24, #31, #35 - Missing YoY analysis
 * 
 * Auto-injects YoY/QoQ trend sections into insights
 * Enforces minimum 2-period comparisons
 */

import { formatFiscalYear, formatYoYComparison, formatFiscalQuarter } from './fiscal-label-formatter'

export interface TrendData {
  period: string
  value: number
  year?: number
  quarter?: number
}

export interface TrendAnalysis {
  currentPeriod: string
  previousPeriod: string
  currentValue: number
  previousValue: number
  absoluteChange: number
  percentChange: number
  trend: 'increase' | 'decrease' | 'stable'
  trendIcon: string
  narrative: string
}

export interface MultiPeriodTrend {
  periods: TrendData[]
  overallTrend: 'increasing' | 'decreasing' | 'volatile' | 'stable'
  averageValue: number
  cagr: number | null
  narrative: string
}

const STABILITY_THRESHOLD = 2 // +/- 2% is considered stable

/**
 * Calculate year-over-year trend analysis
 */
export function calculateYoYTrend(
  currentYear: number,
  currentValue: number,
  previousYear: number,
  previousValue: number
): TrendAnalysis {
  const absoluteChange = currentValue - previousValue
  const percentChange = previousValue !== 0 
    ? ((currentValue - previousValue) / previousValue) * 100 
    : 0
  
  let trend: 'increase' | 'decrease' | 'stable'
  let trendIcon: string
  
  if (Math.abs(percentChange) <= STABILITY_THRESHOLD) {
    trend = 'stable'
    trendIcon = '➡️'
  } else if (percentChange > 0) {
    trend = 'increase'
    trendIcon = '📈'
  } else {
    trend = 'decrease'
    trendIcon = '📉'
  }
  
  const currentPeriod = formatFiscalYear(currentYear)
  const previousPeriod = formatFiscalYear(previousYear)
  
  const narrative = generateYoYNarrative(
    currentPeriod, 
    previousPeriod, 
    currentValue, 
    previousValue, 
    percentChange, 
    trend
  )
  
  return {
    currentPeriod,
    previousPeriod,
    currentValue,
    previousValue,
    absoluteChange,
    percentChange,
    trend,
    trendIcon,
    narrative
  }
}

/**
 * Calculate quarter-over-quarter trend analysis
 */
export function calculateQoQTrend(
  currentYear: number,
  currentQuarter: number,
  currentValue: number,
  previousYear: number,
  previousQuarter: number,
  previousValue: number
): TrendAnalysis {
  const absoluteChange = currentValue - previousValue
  const percentChange = previousValue !== 0 
    ? ((currentValue - previousValue) / previousValue) * 100 
    : 0
  
  let trend: 'increase' | 'decrease' | 'stable'
  let trendIcon: string
  
  if (Math.abs(percentChange) <= STABILITY_THRESHOLD) {
    trend = 'stable'
    trendIcon = '➡️'
  } else if (percentChange > 0) {
    trend = 'increase'
    trendIcon = '📈'
  } else {
    trend = 'decrease'
    trendIcon = '📉'
  }
  
  const currentPeriod = formatFiscalQuarter(currentYear, currentQuarter)
  const previousPeriod = formatFiscalQuarter(previousYear, previousQuarter)
  
  const narrative = generateQoQNarrative(
    currentPeriod, 
    previousPeriod, 
    currentValue, 
    previousValue, 
    percentChange, 
    trend
  )
  
  return {
    currentPeriod,
    previousPeriod,
    currentValue,
    previousValue,
    absoluteChange,
    percentChange,
    trend,
    trendIcon,
    narrative
  }
}

/**
 * Analyze multi-period trend (requires minimum 2 periods)
 */
export function analyzeMultiPeriodTrend(data: TrendData[]): MultiPeriodTrend | null {
  if (data.length < 2) {
    return null // Enforce minimum 2 periods
  }
  
  // Sort by period (assuming format like "FY2023", "FY2024")
  const sorted = [...data].sort((a, b) => a.period.localeCompare(b.period))
  
  // Calculate average
  const averageValue = sorted.reduce((sum, d) => sum + d.value, 0) / sorted.length
  
  // Calculate period-over-period changes
  const changes: number[] = []
  for (let i = 1; i < sorted.length; i++) {
    const prevValue = sorted[i - 1].value
    const currValue = sorted[i].value
    const pctChange = prevValue !== 0 ? ((currValue - prevValue) / prevValue) * 100 : 0
    changes.push(pctChange)
  }
  
  // Determine overall trend
  const positiveChanges = changes.filter(c => c > STABILITY_THRESHOLD).length
  const negativeChanges = changes.filter(c => c < -STABILITY_THRESHOLD).length
  const stableChanges = changes.filter(c => Math.abs(c) <= STABILITY_THRESHOLD).length
  
  let overallTrend: 'increasing' | 'decreasing' | 'volatile' | 'stable'
  
  if (stableChanges === changes.length) {
    overallTrend = 'stable'
  } else if (positiveChanges > negativeChanges && positiveChanges >= changes.length * 0.6) {
    overallTrend = 'increasing'
  } else if (negativeChanges > positiveChanges && negativeChanges >= changes.length * 0.6) {
    overallTrend = 'decreasing'
  } else {
    overallTrend = 'volatile'
  }
  
  // Calculate CAGR if we have year data
  let cagr: number | null = null
  if (sorted.length >= 2 && sorted[0].year && sorted[sorted.length - 1].year) {
    const years = sorted[sorted.length - 1].year! - sorted[0].year!
    if (years > 0 && sorted[0].value > 0) {
      cagr = (Math.pow(sorted[sorted.length - 1].value / sorted[0].value, 1 / years) - 1) * 100
    }
  }
  
  const narrative = generateMultiPeriodNarrative(sorted, overallTrend, averageValue, cagr)
  
  return {
    periods: sorted,
    overallTrend,
    averageValue,
    cagr,
    narrative
  }
}

/**
 * Generate YoY trend section for insight
 */
export function generateYoYTrendSection(analysis: TrendAnalysis): string {
  const lines: string[] = []
  
  lines.push('### Year-over-Year Analysis')
  lines.push('')
  lines.push(`${analysis.trendIcon} **${analysis.currentPeriod} vs ${analysis.previousPeriod}**`)
  lines.push('')
  lines.push(`| Metric | ${analysis.previousPeriod} | ${analysis.currentPeriod} | Change |`)
  lines.push('|--------|--------------|--------------|--------|')
  lines.push(`| Spend | $${formatNumber(analysis.previousValue)} | $${formatNumber(analysis.currentValue)} | ${formatChange(analysis.percentChange)} |`)
  lines.push('')
  lines.push(analysis.narrative)
  lines.push('')
  
  return lines.join('\n')
}

/**
 * Generate multi-period trend section
 */
export function generateMultiPeriodTrendSection(analysis: MultiPeriodTrend): string {
  const lines: string[] = []
  
  const trendIcons = {
    increasing: '📈',
    decreasing: '📉',
    volatile: '📊',
    stable: '➡️'
  }
  
  lines.push('### Historical Trend Analysis')
  lines.push('')
  lines.push(`${trendIcons[analysis.overallTrend]} **Overall Trend: ${analysis.overallTrend.charAt(0).toUpperCase() + analysis.overallTrend.slice(1)}**`)
  lines.push('')
  
  // Period table
  lines.push('| Period | Spend | Change |')
  lines.push('|--------|-------|--------|')
  
  for (let i = 0; i < analysis.periods.length; i++) {
    const period = analysis.periods[i]
    let change = '-'
    if (i > 0) {
      const prevValue = analysis.periods[i - 1].value
      const pctChange = prevValue !== 0 ? ((period.value - prevValue) / prevValue) * 100 : 0
      change = formatChange(pctChange)
    }
    lines.push(`| ${period.period} | $${formatNumber(period.value)} | ${change} |`)
  }
  
  lines.push('')
  lines.push(`**Average:** $${formatNumber(analysis.averageValue)}`)
  
  if (analysis.cagr !== null) {
    lines.push(`**CAGR:** ${analysis.cagr >= 0 ? '+' : ''}${analysis.cagr.toFixed(1)}%`)
  }
  
  lines.push('')
  lines.push(analysis.narrative)
  lines.push('')
  
  return lines.join('\n')
}

/**
 * Check if insight has sufficient YoY comparison (minimum 2 periods)
 */
export function hasMinimumPeriodComparison(data: TrendData[]): boolean {
  return data.length >= 2
}

/**
 * Extract trend data from evidence data
 */
export function extractTrendDataFromEvidence(
  evidenceData: any[],
  valueField: string = 'total_spend',
  periodField: string = 'fiscal_year'
): TrendData[] {
  const periodMap = new Map<string, number>()
  
  for (const row of evidenceData) {
    const period = row[periodField]?.toString() || ''
    const value = parseFloat(row[valueField]?.toString() || '0')
    
    if (period && !isNaN(value)) {
      const existing = periodMap.get(period) || 0
      periodMap.set(period, existing + value)
    }
  }
  
  const result: TrendData[] = []
  for (const [period, value] of periodMap) {
    const yearMatch = period.match(/\d{4}/)
    const year = yearMatch ? parseInt(yearMatch[0]) : undefined
    
    result.push({
      period: formatFiscalYear(year || parseInt(period)),
      value,
      year
    })
  }
  
  return result.sort((a, b) => (a.year || 0) - (b.year || 0))
}

// Helper functions

function generateYoYNarrative(
  currentPeriod: string,
  previousPeriod: string,
  currentValue: number,
  previousValue: number,
  percentChange: number,
  trend: 'increase' | 'decrease' | 'stable'
): string {
  const changeAmount = Math.abs(currentValue - previousValue)
  const changeFormatted = `$${formatNumber(changeAmount)}`
  const pctFormatted = `${Math.abs(percentChange).toFixed(1)}%`
  
  switch (trend) {
    case 'increase':
      return `Spending increased by ${changeFormatted} (${pctFormatted}) from ${previousPeriod} to ${currentPeriod}. This upward trend warrants investigation to identify cost drivers and assess whether the increase aligns with business growth or represents an area for optimization.`
    case 'decrease':
      return `Spending decreased by ${changeFormatted} (${pctFormatted}) from ${previousPeriod} to ${currentPeriod}. This reduction may reflect successful cost optimization initiatives or changes in operational requirements that should be validated.`
    case 'stable':
      return `Spending remained relatively stable between ${previousPeriod} and ${currentPeriod}, with only ${pctFormatted} variance. This consistency suggests predictable cost patterns that support accurate budget forecasting.`
  }
}

function generateQoQNarrative(
  currentPeriod: string,
  previousPeriod: string,
  currentValue: number,
  previousValue: number,
  percentChange: number,
  trend: 'increase' | 'decrease' | 'stable'
): string {
  const changeAmount = Math.abs(currentValue - previousValue)
  const changeFormatted = `$${formatNumber(changeAmount)}`
  const pctFormatted = `${Math.abs(percentChange).toFixed(1)}%`
  
  switch (trend) {
    case 'increase':
      return `Quarter-over-quarter spending increased by ${changeFormatted} (${pctFormatted}) from ${previousPeriod} to ${currentPeriod}. Consider seasonality factors and project-driven spending in this assessment.`
    case 'decrease':
      return `Quarter-over-quarter spending decreased by ${changeFormatted} (${pctFormatted}) from ${previousPeriod} to ${currentPeriod}. This may indicate cyclical patterns or successful mid-year cost controls.`
    case 'stable':
      return `Quarterly spending remained consistent between ${previousPeriod} and ${currentPeriod}, supporting predictable cash flow planning.`
  }
}

function generateMultiPeriodNarrative(
  periods: TrendData[],
  trend: 'increasing' | 'decreasing' | 'volatile' | 'stable',
  averageValue: number,
  cagr: number | null
): string {
  const periodCount = periods.length
  const firstPeriod = periods[0].period
  const lastPeriod = periods[periods.length - 1].period
  
  let narrative = `Analysis of ${periodCount} fiscal periods from ${firstPeriod} to ${lastPeriod} reveals `
  
  switch (trend) {
    case 'increasing':
      narrative += `a consistent upward trend in spending. `
      if (cagr !== null) {
        narrative += `The compound annual growth rate (CAGR) of ${cagr.toFixed(1)}% suggests systematic cost growth that should be evaluated against business expansion metrics.`
      }
      break
    case 'decreasing':
      narrative += `a consistent downward trend in spending. `
      if (cagr !== null) {
        narrative += `The compound annual reduction rate of ${Math.abs(cagr).toFixed(1)}% may indicate successful optimization initiatives or shifts in operational strategy.`
      }
      break
    case 'volatile':
      narrative += `significant variability in spending patterns. This volatility may reflect project-based spending, seasonal factors, or inconsistent cost management. Further investigation is recommended to identify root causes and improve forecasting accuracy.`
      break
    case 'stable':
      narrative += `consistent spending patterns with minimal year-over-year variation. This stability supports reliable budget forecasting and indicates mature cost management processes.`
      break
  }
  
  return narrative
}

function formatNumber(num: number): string {
  return num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function formatChange(percentChange: number): string {
  const sign = percentChange >= 0 ? '+' : ''
  return `${sign}${percentChange.toFixed(1)}%`
}

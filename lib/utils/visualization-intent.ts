export type ChartType = 'bar' | 'line' | 'area' | 'pie' | 'scatter' | 'horizontalBar' | 'stackedBar' | 'bigNumber'

export interface VisualizationIntent {
  chartType: ChartType
  confidence: number
  alternativeTypes: ChartType[]
  reason: string
}

export interface DataCharacteristics {
  hasDateColumn: boolean
  hasTimeSequence: boolean
  categoryCount: number
  hasMultipleMeasures: boolean
  isSingleValue: boolean
  hasRankingPattern: boolean
  hasPercentageColumn: boolean
  columnNames: string[]
  rowCount: number
}

export function analyzeDataCharacteristics(data: any[], config: any): DataCharacteristics {
  if (!data || data.length === 0) {
    return {
      hasDateColumn: false,
      hasTimeSequence: false,
      categoryCount: 0,
      hasMultipleMeasures: false,
      isSingleValue: false,
      hasRankingPattern: false,
      hasPercentageColumn: false,
      columnNames: [],
      rowCount: 0
    }
  }

  const columnNames = Object.keys(data[0] || {})
  const xAxisKey = config.xAxis || config.nameKey || columnNames[0]
  
  const datePatterns = /date|year|quarter|month|period|fy\d{4}|q[1-4]/i
  const hasDateColumn = columnNames.some(col => datePatterns.test(col))
  
  const hasTimeSequence = hasDateColumn && data.length > 1 && data.every((row, i) => {
    if (i === 0) return true
    const curr = row[xAxisKey]
    const prev = data[i-1][xAxisKey]
    return curr && prev
  })
  
  const uniqueCategories = new Set(data.map(row => row[xAxisKey])).size
  
  const measureColumns = columnNames.filter(col => {
    const val = data[0][col]
    return typeof val === 'number' || !isNaN(parseFloat(val))
  })
  
  const percentagePatterns = /percent|pct|rate|share|ratio/i
  const hasPercentageColumn = columnNames.some(col => percentagePatterns.test(col))
  
  const rankingPatterns = /rank|top|supplier|vendor|category|entity/i
  const hasRankingPattern = columnNames.some(col => rankingPatterns.test(col)) || 
    (xAxisKey && rankingPatterns.test(xAxisKey))

  return {
    hasDateColumn,
    hasTimeSequence,
    categoryCount: uniqueCategories,
    hasMultipleMeasures: measureColumns.length > 1,
    isSingleValue: data.length === 1 && measureColumns.length === 1,
    hasRankingPattern,
    hasPercentageColumn,
    columnNames,
    rowCount: data.length
  }
}

export function detectVisualizationIntent(
  data: any[], 
  config: any,
  queryContext?: string
): VisualizationIntent {
  const characteristics = analyzeDataCharacteristics(data, config)
  
  if (characteristics.isSingleValue) {
    return {
      chartType: 'bigNumber',
      confidence: 0.95,
      alternativeTypes: ['bar'],
      reason: 'Single metric value - display as big number'
    }
  }
  
  if (characteristics.hasTimeSequence && characteristics.rowCount > 2) {
    const isSpendTrend = queryContext?.toLowerCase().includes('trend') || 
      queryContext?.toLowerCase().includes('over time')
    
    return {
      chartType: isSpendTrend ? 'area' : 'line',
      confidence: 0.9,
      alternativeTypes: ['area', 'bar'],
      reason: 'Time series data detected - line/area chart recommended'
    }
  }
  
  if (characteristics.hasPercentageColumn && characteristics.categoryCount <= 8) {
    return {
      chartType: 'pie',
      confidence: 0.85,
      alternativeTypes: ['bar', 'horizontalBar'],
      reason: 'Percentage/share breakdown - pie chart recommended'
    }
  }
  
  const isBreakdownQuery = queryContext?.toLowerCase().includes('breakdown') ||
    queryContext?.toLowerCase().includes('by category') ||
    queryContext?.toLowerCase().includes('by entity') ||
    queryContext?.toLowerCase().includes('share')
  
  if (isBreakdownQuery && characteristics.categoryCount <= 8) {
    return {
      chartType: 'pie',
      confidence: 0.8,
      alternativeTypes: ['bar', 'horizontalBar'],
      reason: 'Categorical breakdown with few categories - pie chart recommended'
    }
  }
  
  if (characteristics.hasRankingPattern || 
      (queryContext?.toLowerCase().includes('top') && characteristics.categoryCount <= 15)) {
    return {
      chartType: 'horizontalBar',
      confidence: 0.85,
      alternativeTypes: ['bar'],
      reason: 'Ranking/top-N query - horizontal bar chart recommended'
    }
  }
  
  if (characteristics.categoryCount > 8 || characteristics.hasRankingPattern) {
    return {
      chartType: 'horizontalBar',
      confidence: 0.75,
      alternativeTypes: ['bar'],
      reason: 'Many categories - horizontal bar chart for readability'
    }
  }
  
  if (characteristics.hasMultipleMeasures && characteristics.rowCount > 1) {
    return {
      chartType: 'stackedBar',
      confidence: 0.7,
      alternativeTypes: ['bar', 'line'],
      reason: 'Multiple measures - stacked bar for comparison'
    }
  }
  
  return {
    chartType: 'bar',
    confidence: 0.6,
    alternativeTypes: ['horizontalBar', 'line'],
    reason: 'Default visualization - bar chart'
  }
}

export function getChartTypeLabel(chartType: ChartType): string {
  const labels: Record<ChartType, string> = {
    bar: 'Bar Chart',
    line: 'Line Chart',
    area: 'Area Chart',
    pie: 'Pie Chart',
    scatter: 'Scatter Plot',
    horizontalBar: 'Horizontal Bar',
    stackedBar: 'Stacked Bar',
    bigNumber: 'Big Number'
  }
  return labels[chartType] || chartType
}

import { TEMPORAL_FEATURES, isTemporalFeatureEnabled } from '@/lib/feature-flags'
import { 
  periodOverPeriodComparison, 
  multiPeriodTrendline,
  comparativeTools 
} from './tools/comparative-tools'
import { 
  dimensionalTrendAnalysis,
  crossDimensionalCorrelation,
  supplierCommodityEvolution,
  hierarchicalDecomposition,
  dimensionalTools 
} from './tools/dimensional-tools'
import { 
  varianceAttribution,
  budgetVsForecastAnalysis,
  anomalyExplainer,
  varianceTools 
} from './tools/variance-tools'
import { 
  timeSeriesForecast,
  seasonalityDetector,
  scenarioModeler,
  forecastingTools 
} from './tools/forecasting-tools'

interface TemporalQuery {
  query: string
  type: 'comparison' | 'forecast' | 'variance' | 'trend' | 'dimensional' | 'unknown'
  params: any
}

export class TemporalIntegration {
  private detectQueryType(query: string): TemporalQuery {
    const lowerQuery = query.toLowerCase()
    
    // Comparison patterns (Q3 vs Q4, MoM, YoY, etc.)
    if (
      /q[1-4]\s*vs\s*q[1-4]|quarter.*compar|mom|month.*month|yoy|year.*year|compare.*period/i.test(query)
    ) {
      return {
        query,
        type: 'comparison',
        params: this.parseComparisonParams(query)
      }
    }
    
    // Forecasting patterns
    if (
      /forecast|predict|next.*month|next.*quarter|project|future.*spend/i.test(query)
    ) {
      return {
        query,
        type: 'forecast',
        params: this.parseForecastParams(query)
      }
    }
    
    // Variance patterns
    if (
      /variance|why.*change|what.*driv|attribution|anomal|spike|drop/i.test(query)
    ) {
      return {
        query,
        type: 'variance',
        params: this.parseVarianceParams(query)
      }
    }
    
    // Multi-dimensional patterns
    if (
      /by.*and|across.*dimension|hfm.*entity.*commodity|supplier.*commodity.*trend/i.test(query)
    ) {
      return {
        query,
        type: 'dimensional',
        params: this.parseDimensionalParams(query)
      }
    }
    
    // Trend patterns
    if (
      /trend|pattern|seasonalit|evolution|over.*time/i.test(query)
    ) {
      return {
        query,
        type: 'trend',
        params: this.parseTrendParams(query)
      }
    }
    
    return { query, type: 'unknown', params: {} }
  }

  private parseComparisonParams(query: string): any {
    const qMatch = query.match(/Q([1-4])\s*vs\s*Q([1-4])\s*(\d{4})/i)
    if (qMatch) {
      return {
        comparisonType: 'custom',
        customPeriod1: `${qMatch[3]}-Q${qMatch[1]}`,
        customPeriod2: `${qMatch[3]}-Q${qMatch[2]}`
      }
    }
    
    if (/mom|month.*month/i.test(query)) {
      return { comparisonType: 'mom' }
    }
    
    if (/yoy|year.*year/i.test(query)) {
      return { comparisonType: 'yoy' }
    }
    
    if (/qoq|quarter.*quarter/i.test(query)) {
      return { comparisonType: 'qoq' }
    }
    
    return { comparisonType: 'qoq' }
  }

  private parseForecastParams(query: string): any {
    const periodMatch = query.match(/next\s+(\d+)\s+(month|quarter)/i)
    return {
      periods: periodMatch ? parseInt(periodMatch[1]) : 3,
      periodType: periodMatch?.[2] === 'quarter' ? 'quarter' : 'month'
    }
  }

  private parseVarianceParams(query: string): any {
    // Try to find two periods for comparison
    const periodsMatch = query.match(/Q([1-4])\s*vs\s*Q([1-4])\s*(\d{4})/i)
    if (periodsMatch) {
      return {
        period1: `Q${periodsMatch[1]}-${periodsMatch[3]}`,
        period2: `Q${periodsMatch[2]}-${periodsMatch[3]}`
      }
    }
    
    // Single period mentioned - compare to previous quarter
    const singlePeriod = query.match(/Q([1-4])\s*(\d{4})/i)
    if (singlePeriod) {
      const quarter = parseInt(singlePeriod[1])
      const year = parseInt(singlePeriod[2])
      const prevQuarter = quarter > 1 ? quarter - 1 : 4
      const prevYear = quarter > 1 ? year : year - 1
      
      return {
        period1: `Q${prevQuarter}-${prevYear}`,
        period2: `Q${quarter}-${year}`
      }
    }
    
    // Default: compare Q3 vs Q4 2024
    return {
      period1: 'Q3-2024',
      period2: 'Q4-2024'
    }
  }

  private parseDimensionalParams(query: string): any {
    return {
      timeGranularity: /monthly|month/i.test(query) ? 'monthly' : 'quarterly'
    }
  }

  private parseTrendParams(query: string): any {
    return {
      periods: 12,
      periodType: /quarter/i.test(query) ? 'quarter' : 'month'
    }
  }

  async handleTemporalQuery(query: string, existingResult?: any): Promise<any> {
    // Check if new temporal features are enabled
    if (!isTemporalFeatureEnabled('ADVANCED_TEMPORAL')) {
      return null // Fallback to existing system
    }

    const parsed = this.detectQueryType(query)
    
    try {
      let result = null

      switch (parsed.type) {
        case 'comparison':
          result = await this.handleComparison(parsed)
          break
        case 'forecast':
          if (!isTemporalFeatureEnabled('FORECASTING')) return null
          result = await this.handleForecast(parsed)
          break
        case 'variance':
          if (!isTemporalFeatureEnabled('VARIANCE_ATTRIBUTION')) return null
          result = await this.handleVariance(parsed)
          break
        case 'dimensional':
          if (!isTemporalFeatureEnabled('MULTI_DIMENSIONAL_TRENDS')) return null
          result = await this.handleDimensional(parsed)
          break
        case 'trend':
          result = await this.handleTrend(parsed)
          break
        default:
          return null // Use existing system
      }

      return result
    } catch (error) {
      console.error('Temporal query error:', error)
      return null // Fallback to existing system
    }
  }

  private async handleComparison(parsed: TemporalQuery): Promise<any> {
    const tool = periodOverPeriodComparison
    const result = await (tool.execute as any)({
      comparisonType: parsed.params.comparisonType || 'qoq',
      dimension: 'commodity',
      customPeriod1: parsed.params.customPeriod1,
      customPeriod2: parsed.params.customPeriod2
    })
    return result
  }

  private async handleForecast(parsed: TemporalQuery): Promise<any> {
    const tool = timeSeriesForecast
    const result = await (tool.execute as any)({
      dimension: 'overall',
      periods: parsed.params.periods || 3,
      periodType: parsed.params.periodType || 'month',
      includeConfidenceInterval: true
    })
    return result
  }

  private async handleVariance(parsed: TemporalQuery): Promise<any> {
    const tool = varianceAttribution
    const result = await (tool.execute as any)({
      dimension: 'commodity',
      period1: parsed.params.period1 || 'Q3-2024',
      period2: parsed.params.period2 || 'Q4-2024'
    })
    return result
  }

  private async handleDimensional(parsed: TemporalQuery): Promise<any> {
    const tool = dimensionalTrendAnalysis
    const result = await (tool.execute as any)({
      primaryDimension: 'commodity',
      timeGranularity: parsed.params.timeGranularity || 'monthly',
      metric: 'spend',
      periods: 12
    })
    return result
  }

  private async handleTrend(parsed: TemporalQuery): Promise<any> {
    // Keep original query for extraction (preserve casing)
    const query = parsed.query
    const queryLower = query.toLowerCase()
    
    // Determine dimension type
    let dimension: 'commodity' | 'supplier' | 'cost_center' | 'hfm_entity' = 'commodity'
    let dimensionValue = 'Overall'
    
    if (/supplier/i.test(queryLower)) {
      dimension = 'supplier'
      // Try to extract supplier name (handles both "supplier: Name" and "Name supplier")
      let supplierMatch = query.match(/supplier[:\s]+([A-Za-z\s&]+?)(?:\s+trend|\s+over|\s+spending|$)/i)
      if (!supplierMatch) {
        // Try name-before-keyword pattern: "Professional Services supplier"
        supplierMatch = query.match(/([A-Z][A-Za-z\s&]+?)\s+supplier/i)
      }
      if (supplierMatch) dimensionValue = supplierMatch[1].trim()
    } else if (/cost.?center/i.test(queryLower)) {
      dimension = 'cost_center'
      const ccMatch = query.match(/cost.?center[:\s]+([A-Za-z0-9\s-]+?)(?:\s+trend|\s+over|\s+spending|$)/i)
      if (ccMatch) dimensionValue = ccMatch[1].trim()
    } else if (/hfm|entity/i.test(queryLower)) {
      dimension = 'hfm_entity'
      const entityMatch = query.match(/(?:hfm\s+)?entity[:\s]+([A-Za-z\s]+?)(?:\s+trend|\s+over|\s+spending|$)/i)
      if (entityMatch) dimensionValue = entityMatch[1].trim()
    } else {
      // Try to extract commodity name
      const commodityMatch = query.match(/(?:commodity|for)\s+([A-Za-z\s&]+?)(?:\s+trend|\s+over|\s+spending|$)/i)
      if (commodityMatch) {
        dimensionValue = commodityMatch[1].trim()
      } else {
        // Use first capitalized phrase as potential commodity
        const capitalMatch = query.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\b/)
        if (capitalMatch) dimensionValue = capitalMatch[1]
      }
    }
    
    const tool = multiPeriodTrendline
    const result = await (tool.execute as any)({
      dimension,
      dimensionValue,
      periods: parsed.params.periods || 12,
      periodType: parsed.params.periodType || 'month',
      includeRegression: true
    })
    return result
  }

  shouldUseNewSystem(query: string): boolean {
    if (!TEMPORAL_FEATURES.ADVANCED_TEMPORAL) return false
    
    const temporalKeywords = [
      /q[1-4]\s*vs\s*q[1-4]/i,
      /month.*month|mom/i,
      /year.*year|yoy/i,
      /forecast|predict/i,
      /variance|what.*driv/i,
      /trend.*over.*time/i
    ]
    
    return temporalKeywords.some(pattern => pattern.test(query))
  }

  async compareWithOldSystem(query: string, newResult: any): Promise<void> {
    // Log comparison for validation (can be expanded for A/B testing)
    console.log(`[Temporal Comparison] Query: "${query}"`)
    console.log(`[Temporal Comparison] New system returned:`, newResult ? 'SUCCESS' : 'FALLBACK')
  }
}

export const temporalIntegration = new TemporalIntegration()

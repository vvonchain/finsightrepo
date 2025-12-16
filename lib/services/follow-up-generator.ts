/**
 * Follow-up Question Generator v2.0
 * Generates data-specific adjacent queries based on actual query context
 * 
 * Design: Create simple, similar, adjacent queries - NO generic suggestions
 * - If query shows Professional Services → suggest adjacent commodities from data
 * - If query shows FY2024 → suggest FY2023, Q4 2024, etc.
 * - If query shows Entity → suggest drill-down to cost centers
 * - If query shows top 10 → suggest by supplier, by quarter, etc.
 */

export interface FollowUpSuggestion {
  question: string
  category: 'drill_down' | 'adjacent_entity' | 'temporal_shift' | 'cross_dimension'
  priority: 'high' | 'medium' | 'low'
}

interface QueryContext {
  entities: {
    commodity?: string
    supplier?: string
    costCenter?: string
    account?: string
    entity?: string
  }
  temporalContext: {
    fiscalYear?: string
    quarter?: string
    hasTimeReference: boolean
  }
  aggregationType?: 'sum' | 'count' | 'top_n' | 'trend'
  hasGroupBy: boolean
}

export class FollowUpGenerator {
  private static readonly MAX_QUESTIONS = 4 // Keep it simple - 4 suggestions max
  
  /**
   * Generate 3-4 data-specific follow-up questions
   * Focus: Adjacent entities, drill-downs, temporal shifts, cross-dimensional views
   */
  static generate(
    originalQuery: string, 
    data: any[], 
    queryAnalysis?: any
  ): FollowUpSuggestion[] {
    if (data.length === 0) {
      return this.generateNoDataFollowUps(originalQuery)
    }
    
    const context = this.extractQueryContext(originalQuery, data)
    const suggestions: FollowUpSuggestion[] = []
    
    // Strategy 1: Adjacent entities from actual data
    suggestions.push(...this.generateAdjacentEntityQueries(context, data))
    
    // Strategy 2: Drill-down on same entity
    suggestions.push(...this.generateDrillDownQueries(context, data))
    
    // Strategy 3: Temporal shifts (different time periods)
    suggestions.push(...this.generateTemporalShiftQueries(context, originalQuery))
    
    // Strategy 4: Cross-dimensional views
    suggestions.push(...this.generateCrossDimensionQueries(context, data))
    
    // GUARANTEE: Always return 3-4 suggestions minimum
    if (suggestions.length < 3) {
      suggestions.push(...this.generateFallbackSuggestions(originalQuery, data, context))
    }
    
    // Return top 4 suggestions
    const sorted = suggestions
      .sort((a, b) => {
        const priorityOrder = { high: 0, medium: 1, low: 2 }
        return priorityOrder[a.priority] - priorityOrder[b.priority]
      })
      .slice(0, this.MAX_QUESTIONS)
    
    // Final safety: If still less than 3, add generic fallbacks
    if (sorted.length < 3) {
      sorted.push(...this.generateGenericFallbacks().slice(0, 4 - sorted.length))
    }
    
    return sorted
  }
  
  /**
   * Extract context from query and data
   */
  private static extractQueryContext(query: string, data: any[]): QueryContext {
    const queryLower = query.toLowerCase()
    const firstRow = data[0] || {}
    const columns = Object.keys(firstRow)
    
    // Extract entities
    const entities: QueryContext['entities'] = {}
    
    // Check for commodity in query or data
    if (columns.some(c => c.includes('commodity')) || queryLower.includes('commodity')) {
      entities.commodity = this.extractEntityValue(data, ['commodity'])
    }
    
    // Check for supplier
    if (columns.some(c => c.includes('supplier') || c.includes('vendor')) || queryLower.includes('supplier')) {
      entities.supplier = this.extractEntityValue(data, ['supplier', 'vendor'])
    }
    
    // Check for cost center
    if (columns.some(c => c.includes('cost_center')) || queryLower.includes('cost center')) {
      entities.costCenter = this.extractEntityValue(data, ['cost_center'])
    }
    
    // Check for account
    if (columns.some(c => c.includes('account')) || queryLower.includes('account')) {
      entities.account = this.extractEntityValue(data, ['account', 'fim_account'])
    }
    
    // Check for entity
    if (columns.some(c => c.includes('entity')) || queryLower.includes('entity')) {
      entities.entity = this.extractEntityValue(data, ['hfm_entity', 'entity'])
    }
    
    // Extract temporal context
    const temporalContext: QueryContext['temporalContext'] = {
      hasTimeReference: queryLower.includes('fy') || queryLower.includes('20') || 
                        queryLower.includes('quarter') || queryLower.includes('q1') ||
                        queryLower.includes('q2') || queryLower.includes('q3') || queryLower.includes('q4')
    }
    
    if (queryLower.match(/fy\s*20\d{2}/) || queryLower.match(/20\d{2}/)) {
      const yearMatch = query.match(/20\d{2}/)
      temporalContext.fiscalYear = yearMatch ? yearMatch[0] : undefined
    }
    
    if (queryLower.match(/q[1-4]/)) {
      const quarterMatch = query.match(/q[1-4]/i)
      temporalContext.quarter = quarterMatch ? quarterMatch[0].toUpperCase() : undefined
    }
    
    // Detect aggregation type
    let aggregationType: QueryContext['aggregationType'] = 'sum'
    if (queryLower.includes('top') || queryLower.includes('highest')) {
      aggregationType = 'top_n'
    } else if (queryLower.includes('trend') || queryLower.includes('over time')) {
      aggregationType = 'trend'
    } else if (queryLower.includes('count') || queryLower.includes('number of')) {
      aggregationType = 'count'
    }
    
    return {
      entities,
      temporalContext,
      aggregationType,
      hasGroupBy: data.length > 1
    }
  }
  
  /**
   * Extract entity value from data
   */
  private static extractEntityValue(data: any[], columnNames: string[]): string | undefined {
    const firstRow = data[0]
    if (!firstRow) return undefined
    
    for (const columnName of columnNames) {
      const matchingKey = Object.keys(firstRow).find(key => 
        key.toLowerCase().includes(columnName.toLowerCase())
      )
      if (matchingKey && firstRow[matchingKey]) {
        return firstRow[matchingKey]
      }
    }
    
    return undefined
  }
  
  /**
   * Generate adjacent entity queries
   * Example: If showing Professional Services → suggest next commodity in the list
   */
  private static generateAdjacentEntityQueries(context: QueryContext, data: any[]): FollowUpSuggestion[] {
    const suggestions: FollowUpSuggestion[] = []
    
    // Get other entities from the data (top 2 adjacent ones for simplicity)
    const adjacentEntities = this.getAdjacentEntities(data, context)
    
    for (const entity of adjacentEntities.slice(0, 2)) {
      const cleanName = this.cleanEntityName(entity.value)
      suggestions.push({
        question: `Show ${cleanName}`,
        category: 'adjacent_entity',
        priority: 'high'
      })
    }
    
    return suggestions
  }
  
  /**
   * Generate drill-down queries on same entity
   * Example: If showing commodity total → suggest by suppliers or by quarter
   * UPDATED: More detailed, visualization-focused queries
   */
  private static generateDrillDownQueries(context: QueryContext, data: any[]): FollowUpSuggestion[] {
    const suggestions: FollowUpSuggestion[] = []
    
    // Drill down by supplier with year comparison
    if (context.entities.commodity && !context.entities.supplier) {
      const commodityName = this.cleanEntityName(context.entities.commodity)
      suggestions.push({
        question: `Show ${commodityName} top 10 suppliers with 2023 vs 2024 spend comparison`,
        category: 'drill_down',
        priority: 'high'
      })
    }
    
    // Drill down by cost center with visualization
    if (context.entities.entity && !context.entities.costCenter) {
      const entityName = this.cleanEntityName(context.entities.entity)
      suggestions.push({
        question: `Create a detailed breakdown of ${entityName} by cost center showing quarterly trends`,
        category: 'drill_down',
        priority: 'high'
      })
    }
    
    // Drill down by quarter with visualization
    if (context.temporalContext.fiscalYear && !context.temporalContext.quarter) {
      suggestions.push({
        question: `Visualize ${context.temporalContext.fiscalYear} quarterly spending with month-over-month growth rates`,
        category: 'drill_down',
        priority: 'high'
      })
    }
    
    // Add entity-level drill-down for multi-entity queries
    if (data.length > 1 && data[0].hfm_entity) {
      suggestions.push({
        question: `Compare top 3 entities by total spend with detailed account breakdown`,
        category: 'drill_down',
        priority: 'high'
      })
    }
    
    return suggestions
  }
  
  /**
   * Generate temporal shift queries
   * Example: If showing FY2024 → suggest FY2023, Q4 2024, etc.
   */
  private static generateTemporalShiftQueries(context: QueryContext, originalQuery: string): FollowUpSuggestion[] {
    const suggestions: FollowUpSuggestion[] = []
    
    if (context.temporalContext.fiscalYear) {
      const year = parseInt(context.temporalContext.fiscalYear)
      const previousYear = year - 1
      
      // Suggest previous year
      const queryWithPreviousYear = originalQuery.replace(
        context.temporalContext.fiscalYear,
        previousYear.toString()
      )
      suggestions.push({
        question: queryWithPreviousYear,
        category: 'temporal_shift',
        priority: 'high'
      })
    }
    
    if (context.temporalContext.quarter && context.temporalContext.fiscalYear) {
      // Suggest same quarter previous year
      const year = parseInt(context.temporalContext.fiscalYear)
      suggestions.push({
        question: originalQuery.replace(
          context.temporalContext.fiscalYear,
          (year - 1).toString()
        ),
        category: 'temporal_shift',
        priority: 'medium'
      })
    }
    
    // If no time reference, suggest adding one
    if (!context.temporalContext.hasTimeReference) {
      suggestions.push({
        question: `${originalQuery} in FY2024`,
        category: 'temporal_shift',
        priority: 'low'
      })
    }
    
    return suggestions
  }
  
  /**
   * Generate cross-dimensional queries
   * Example: If showing commodity → suggest by supplier view
   * UPDATED: More visualization and detailed analysis focus
   */
  private static generateCrossDimensionQueries(context: QueryContext, data: any[]): FollowUpSuggestion[] {
    const suggestions: FollowUpSuggestion[] = []
    
    // If showing commodity data, suggest supplier concentration analysis
    if (context.entities.commodity && data.length > 0) {
      suggestions.push({
        question: `Analyze top 20 suppliers by spend with concentration percentage and year-over-year growth`,
        category: 'cross_dimension',
        priority: 'medium'
      })
    }
    
    // If showing supplier data, suggest commodity mix analysis
    if (context.entities.supplier && data.length > 0) {
      const supplierName = this.cleanEntityName(context.entities.supplier)
      suggestions.push({
        question: `Show ${supplierName} commodity mix with spend distribution chart and variance analysis`,
        category: 'cross_dimension',
        priority: 'medium'
      })
    }
    
    // Add cost group to entity cross-dimension
    if (context.entities.entity && data.length > 0) {
      suggestions.push({
        question: `Break down spending by cost group and account with budget variance visualization`,
        category: 'cross_dimension',
        priority: 'medium'
      })
    }
    
    return suggestions
  }
  
  /**
   * Get adjacent entities from data
   */
  private static getAdjacentEntities(data: any[], context: QueryContext): Array<{field: string, value: string}> {
    const entities: Array<{field: string, value: string}> = []
    
    // Find dimension columns
    const dimensionColumns = ['commodity', 'supplier', 'vendor', 'cost_center', 'account', 'fim_account']
    
    for (const row of data.slice(1, 4)) { // Get 2-3 adjacent entities
      for (const column of dimensionColumns) {
        const matchingKey = Object.keys(row).find(key => 
          key.toLowerCase().includes(column)
        )
        
        if (matchingKey && row[matchingKey]) {
          entities.push({
            field: column,
            value: row[matchingKey]
          })
        }
      }
    }
    
    return entities
  }
  
  /**
   * Clean entity name for display
   */
  private static cleanEntityName(name: string): string {
    if (!name) return name
    
    // Remove IDs and clean up
    let cleaned = name.replace(/_\d+$/, '')
    cleaned = cleaned.replace(/_(US|UK|CA|EU|NA|INC|LLC|LTD|CORP)(?=_|$)/gi, '')
    cleaned = cleaned.replace(/_/g, ' ')
    
    // Capitalize properly
    const words = cleaned.toLowerCase().split(' ')
    cleaned = words.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
    
    // Limit length
    if (words.length > 3) {
      cleaned = words.slice(0, 3).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
    }
    
    return cleaned.trim()
  }
  
  /**
   * Generate follow-ups when no data found
   */
  private static generateNoDataFollowUps(originalQuery: string): FollowUpSuggestion[] {
    return [
      {
        question: 'Show total spend for FY2024',
        category: 'adjacent_entity',
        priority: 'high'
      },
      {
        question: 'Show top 10 suppliers by spend',
        category: 'adjacent_entity',
        priority: 'high'
      },
      {
        question: 'Show spend by commodity group',
        category: 'adjacent_entity',
        priority: 'medium'
      },
      {
        question: 'Show quarterly spending trends for 2024',
        category: 'temporal_shift',
        priority: 'medium'
      }
    ]
  }
  
  /**
   * Generate fallback suggestions when strategies return few results
   */
  private static generateFallbackSuggestions(
    originalQuery: string,
    data: any[],
    context: QueryContext
  ): FollowUpSuggestion[] {
    const fallbacks: FollowUpSuggestion[] = []
    
    // Add quarterly breakdown if not already time-focused
    if (!context.temporalContext.quarter) {
      fallbacks.push({
        question: 'Show by quarter',
        category: 'drill_down',
        priority: 'medium'
      })
    }
    
    // Add supplier breakdown if not supplier-focused
    if (!context.entities.supplier) {
      fallbacks.push({
        question: 'Show top 5 suppliers',
        category: 'drill_down',
        priority: 'medium'
      })
    }
    
    // Add year-over-year if no temporal shift suggested
    if (context.temporalContext.fiscalYear) {
      const currentYear = parseInt(context.temporalContext.fiscalYear)
      fallbacks.push({
        question: `Compare ${currentYear} vs ${currentYear - 1}`,
        category: 'temporal_shift',
        priority: 'medium'
      })
    }
    
    return fallbacks
  }
  
  /**
   * Generic fallbacks as last resort - simple, actionable
   */
  private static generateGenericFallbacks(): FollowUpSuggestion[] {
    return [
      {
        question: 'Show by entity',
        category: 'adjacent_entity',
        priority: 'low'
      },
      {
        question: 'Show quarterly trends',
        category: 'temporal_shift',
        priority: 'low'
      },
      {
        question: 'Show by cost center',
        category: 'cross_dimension',
        priority: 'low'
      },
      {
        question: 'Show top 5 suppliers',
        category: 'adjacent_entity',
        priority: 'low'
      }
    ]
  }
  
  /**
   * Generate insight-specific follow-up questions
   * Used in Insight Mode for evidence-grounded queries
   */
  static generateInsightSpecific(
    insightData: any,
    evidenceManifest?: any[]
  ): FollowUpSuggestion[] {
    const suggestions: FollowUpSuggestion[] = []
    
    if (!insightData) {
      return this.generateGenericFallbacks()
    }
    
    // 1. Evidence-based follow-ups
    if (evidenceManifest && evidenceManifest.length > 0) {
      suggestions.push({
        question: `Show the detailed evidence data for this insight`,
        category: 'drill_down',
        priority: 'high'
      })
    }
    
    // 2. Variance analysis follow-up
    if (insightData.savings_amount) {
      suggestions.push({
        question: `What are the key drivers behind the $${parseFloat(insightData.savings_amount).toLocaleString()} savings opportunity?`,
        category: 'drill_down',
        priority: 'high'
      })
    }
    
    // 3. Recommendations follow-up
    if (insightData.recommendations && insightData.recommendations.length > 0) {
      suggestions.push({
        question: `How can we implement the recommended actions for this insight?`,
        category: 'adjacent_entity',
        priority: 'medium'
      })
    }
    
    // 4. Related insights follow-up
    if (insightData.category) {
      suggestions.push({
        question: `Show other ${insightData.category} insights for comparison`,
        category: 'adjacent_entity',
        priority: 'medium'
      })
    }
    
    // 5. Timeline/history follow-up
    if (insightData.hfm_entity || insightData.hfm_cost_groups) {
      const entity = insightData.hfm_entity || 
        (Array.isArray(insightData.hfm_cost_groups) ? insightData.hfm_cost_groups[0] : insightData.hfm_cost_groups)
      suggestions.push({
        question: `What is the historical trend for ${entity}?`,
        category: 'temporal_shift',
        priority: 'medium'
      })
    }
    
    // Guarantee at least 3 suggestions
    if (suggestions.length < 3) {
      suggestions.push({
        question: 'What similar insights exist in the catalog?',
        category: 'adjacent_entity',
        priority: 'low'
      })
      suggestions.push({
        question: 'Show the methodology used to calculate this insight',
        category: 'drill_down',
        priority: 'low'
      })
    }
    
    return suggestions.slice(0, 4)
  }
}

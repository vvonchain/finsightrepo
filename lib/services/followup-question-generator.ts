/**
 * Follow-up Question Generator for Pro Mode
 * 
 * Generates SIMPLE, DATA-DRIVEN follow-up questions
 * based on query context and results.
 * 
 * UPDATED: Questions are now shorter (8-12 words), actionable,
 * and designed to produce working queries with good responses.
 */

interface DataRow {
  [key: string]: any
}

export interface FollowUpQuestion {
  question: string
  category: 'procurement' | 'finance' | 'analytical' | 'operational'
  relevanceScore: number
}

export class FollowUpQuestionGenerator {
  
  /**
   * Generate 3-4 SIMPLE, ACTIONABLE follow-up questions
   * Questions should be short (8-12 words) and produce working queries
   */
  static generateQuestions(
    originalQuery: string,
    data: DataRow[],
    queryIntent?: string
  ): FollowUpQuestion[] {
    const questions: FollowUpQuestion[] = []
    const query = originalQuery.toLowerCase()
    
    // Extract specific values from data for personalized questions
    const extractedValues = this.extractKeyValues(data)
    
    // Detect context from query and data
    const hasSupplierData = this.hasColumn(data, ['supplier', 'vendor'])
    const hasCommodityData = this.hasColumn(data, ['commodity', 'category'])
    const hasTemporalData = this.hasColumn(data, ['fiscal_year', 'quarter', 'month', 'period', 'year'])
    const hasCostCenterData = this.hasColumn(data, ['cost_center'])
    const hasEntityData = this.hasColumn(data, ['hfm_entity', 'entity'])
    const hasCostGroupData = this.hasColumn(data, ['hfm_cost_group', 'cost_group'])
    
    // Generate context-aware drill-down questions
    if (hasSupplierData && extractedValues.topSupplier) {
      questions.push(...this.getSupplierDrillDowns(extractedValues.topSupplier, query))
    }
    
    if (hasCommodityData && extractedValues.topCommodity) {
      questions.push(...this.getCommodityDrillDowns(extractedValues.topCommodity, query))
    }
    
    if (hasEntityData && extractedValues.topEntity) {
      questions.push(...this.getEntityDrillDowns(extractedValues.topEntity, query))
    }
    
    // Add temporal comparisons if year data exists
    if (hasTemporalData) {
      questions.push(...this.getSimpleTemporalQuestions(query))
    }
    
    // Add adjacent dimension questions
    questions.push(...this.getAdjacentDimensionQuestions(query, hasSupplierData, hasCommodityData, hasEntityData, hasCostGroupData))
    
    // CRITICAL: Always return at least 3 questions - add fallbacks if needed
    if (questions.length < 3) {
      questions.push(...this.getDefaultFallbackQuestions(query))
    }
    
    // Sort by relevance and return top 4
    return questions
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, 4)
  }
  
  /**
   * Default fallback questions when context is insufficient
   * These are simple, always-working queries
   */
  private static getDefaultFallbackQuestions(query: string): FollowUpQuestion[] {
    const queryLower = query.toLowerCase()
    const questions: FollowUpQuestion[] = []
    
    // Add multi-year comparison if not already about years
    if (!queryLower.includes('2023') || !queryLower.includes('2024')) {
      questions.push({
        question: 'Compare 2023 vs 2024',
        category: 'analytical',
        relevanceScore: 0.6
      })
    }
    
    // Add quarterly breakdown
    if (!queryLower.includes('quarter')) {
      questions.push({
        question: 'Break down by quarter',
        category: 'analytical',
        relevanceScore: 0.55
      })
    }
    
    // Add supplier view if not supplier query
    if (!queryLower.includes('supplier') && !queryLower.includes('vendor')) {
      questions.push({
        question: 'Show top 5 suppliers',
        category: 'procurement',
        relevanceScore: 0.5
      })
    }
    
    // Add entity view if not entity query
    if (!queryLower.includes('entity') && !queryLower.includes('leasheville')) {
      questions.push({
        question: 'Show spending by entity',
        category: 'finance',
        relevanceScore: 0.45
      })
    }
    
    // Always add commodity as last resort
    if (!queryLower.includes('commodity')) {
      questions.push({
        question: 'Break down by commodity',
        category: 'procurement',
        relevanceScore: 0.4
      })
    }
    
    return questions
  }
  
  /**
   * Extract key values from data for personalized questions
   */
  private static extractKeyValues(data: DataRow[]): {
    topSupplier?: string
    topCommodity?: string
    topEntity?: string
    topCostGroup?: string
  } {
    if (!data || data.length === 0) return {}
    
    const firstRow = data[0]
    return {
      topSupplier: firstRow.supplier || firstRow.vendor,
      topCommodity: firstRow.commodity || firstRow.category,
      topEntity: firstRow.hfm_entity || firstRow.entity,
      topCostGroup: firstRow.hfm_cost_group || firstRow.cost_group
    }
  }
  
  /**
   * Supplier drill-down questions (simple, actionable)
   */
  private static getSupplierDrillDowns(topSupplier: string, query: string): FollowUpQuestion[] {
    return [
      {
        question: `Show ${topSupplier} spending by quarter`,
        category: 'procurement',
        relevanceScore: 0.95
      },
      {
        question: `What commodities does ${topSupplier} supply?`,
        category: 'procurement',
        relevanceScore: 0.9
      }
    ]
  }
  
  /**
   * Commodity drill-down questions (simple, actionable)
   */
  private static getCommodityDrillDowns(topCommodity: string, query: string): FollowUpQuestion[] {
    return [
      {
        question: `Show top 5 suppliers for ${topCommodity}`,
        category: 'procurement',
        relevanceScore: 0.95
      },
      {
        question: `${topCommodity} spending trend by year`,
        category: 'analytical',
        relevanceScore: 0.9
      }
    ]
  }
  
  /**
   * Entity drill-down questions (simple, actionable)
   */
  private static getEntityDrillDowns(topEntity: string, query: string): FollowUpQuestion[] {
    return [
      {
        question: `Show ${topEntity} spending by cost group`,
        category: 'finance',
        relevanceScore: 0.95
      },
      {
        question: `Compare ${topEntity} spending 2023 vs 2024`,
        category: 'analytical',
        relevanceScore: 0.9
      }
    ]
  }
  
  /**
   * Simple temporal comparison questions
   */
  private static getSimpleTemporalQuestions(query: string): FollowUpQuestion[] {
    const questions: FollowUpQuestion[] = []
    
    if (query.includes('2024') && !query.includes('2023')) {
      questions.push({
        question: 'Compare this to 2023',
        category: 'analytical',
        relevanceScore: 0.85
      })
    } else if (query.includes('2023') && !query.includes('2024')) {
      questions.push({
        question: 'Show 2024 data for comparison',
        category: 'analytical',
        relevanceScore: 0.85
      })
    }
    
    if (query.includes('q1') || query.includes('q2') || query.includes('q3') || query.includes('q4')) {
      questions.push({
        question: 'Show all quarters for comparison',
        category: 'analytical',
        relevanceScore: 0.8
      })
    } else {
      questions.push({
        question: 'Break this down by quarter',
        category: 'analytical',
        relevanceScore: 0.8
      })
    }
    
    return questions
  }
  
  /**
   * Adjacent dimension questions based on what's NOT in current query
   */
  private static getAdjacentDimensionQuestions(
    query: string, 
    hasSupplier: boolean, 
    hasCommodity: boolean, 
    hasEntity: boolean,
    hasCostGroup: boolean
  ): FollowUpQuestion[] {
    const questions: FollowUpQuestion[] = []
    
    // Suggest exploring adjacent dimensions not in current results
    if (!hasSupplier && (hasCommodity || hasEntity)) {
      questions.push({
        question: 'Show top 5 suppliers',
        category: 'procurement',
        relevanceScore: 0.75
      })
    }
    
    if (!hasCommodity && (hasSupplier || hasEntity)) {
      questions.push({
        question: 'Break down by commodity',
        category: 'procurement',
        relevanceScore: 0.75
      })
    }
    
    if (!hasEntity && (hasSupplier || hasCommodity)) {
      questions.push({
        question: 'Show spending by entity',
        category: 'finance',
        relevanceScore: 0.75
      })
    }
    
    if (!hasCostGroup && hasEntity) {
      questions.push({
        question: 'Show spending by cost group',
        category: 'finance',
        relevanceScore: 0.7
      })
    }
    
    return questions
  }
  
  /**
   * Check if data has specific columns
   */
  private static hasColumn(data: DataRow[], columnNames: string[]): boolean {
    if (!data || data.length === 0) return false
    const columns = Object.keys(data[0])
    return columnNames.some(name => 
      columns.some(col => col.toLowerCase().includes(name.toLowerCase()))
    )
  }
  
  /**
   * Get domain-specific glossary terms for context injection
   */
  static getProcurementFinanceGlossary(): string {
    return `
**Procurement & Finance Terminology:**
- **Tail Spend**: Purchases from the bottom 80% of suppliers by volume (typically high fragmentation, low value)
- **Maverick Buying**: Off-contract purchases that bypass approved suppliers or negotiated rates
- **Supplier Consolidation**: Reducing the number of suppliers to improve leverage and reduce costs
- **Overhead Rate**: Manufacturing overhead costs as a percentage of direct labor or materials
- **Budget Variance**: Difference between actual spend and budgeted amount (favorable or unfavorable)
- **Cost Allocation**: Distribution of overhead costs across cost centers or business units
- **Procure-to-Pay (P2P)**: End-to-end process from requisition to payment
- **Spend Concentration**: Percentage of total spend with top N suppliers (risk metric)
- **Contract Compliance**: Percentage of spend with approved/contracted suppliers
- **YoY/QoQ/MoM**: Year-over-Year, Quarter-over-Quarter, Month-over-Month variance
`.trim()
  }
}

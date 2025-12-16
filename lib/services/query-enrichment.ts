// TODO: Consolidation - mastra/orchestrator service removed
import Database from '@/lib/database'

export interface EnrichedQuery {
  originalQuery: string
  enrichedQuery: string
  context: {
    location: string
    timeframe?: string
    department?: string
    costCenter?: string
  }
  metadata: {
    expandedTerms: Record<string, string>
    relatedFields: string[]
    suggestedFilters: string[]
  }
  confidence: number
}

export class QueryEnrichmentService {
  
  async enrichQuery(query: string, threadId?: string): Promise<EnrichedQuery> {
    // TODO: Consolidation - service removed
    // const queryContext = await orchestrator.buildQueryContext(query, threadId)
    // const classification = await orchestrator.classifyQuery(query, queryContext)
    const queryContext = { entities: {}, defaults: { location: 'Asheville NC' } }
    const classification = { intent: '', entities: {}, confidence: 0.8 }
    
    const expandedTerms = this.expandAbbreviations(query)
    
    const relatedFields = await this.findRelatedFields(query, classification.intent)
    
    const entities = {
      ...queryContext.entities,
      ...classification.entities
    }
    
    const location = entities.location || queryContext.defaults?.location || 'Asheville NC'
    const timeframe = entities.time_period
    const department = entities.department
    const costCenter = entities.cost_center
    
    let enrichedQuery = query
    
    if (!query.toLowerCase().includes('asheville') && !query.toLowerCase().includes('location')) {
      enrichedQuery += ` for ${location}`
    }
    
    if (timeframe && !query.includes(timeframe)) {
      enrichedQuery += ` in ${timeframe}`
    }
    
    if (department && !query.includes(department)) {
      enrichedQuery += ` - ${department} department`
    }
    
    const suggestedFilters = []
    if (!timeframe && (classification.intent.includes('analysis') || classification.intent.includes('spend'))) {
      suggestedFilters.push('Consider specifying a time period (e.g., Q1 2024, YTD, Last 12 months)')
    }
    if (!department && classification.intent.includes('departmental')) {
      suggestedFilters.push('Specify department: Production, Quality, Maintenance, Purchasing, or Warehouse')
    }
    
    return {
      originalQuery: query,
      enrichedQuery,
      context: {
        location,
        timeframe,
        department,
        costCenter
      },
      metadata: {
        expandedTerms,
        relatedFields,
        suggestedFilters
      },
      confidence: classification.confidence
    }
  }

  private expandAbbreviations(query: string): Record<string, string> {
    const abbrevMap: Record<string, string> = {
      'moh': 'Manufacturing Overhead',
      'opex': 'Operating Expenses',
      'capex': 'Capital Expenditures',
      'mro': 'Maintenance, Repair, and Operations',
      'ytd': 'Year to Date',
      'yoy': 'Year over Year',
      'qoq': 'Quarter over Quarter',
      'gl': 'General Ledger',
      'po': 'Purchase Order',
      'roi': 'Return on Investment',
      'dpo': 'Days Payable Outstanding'
    }
    
    const expanded: Record<string, string> = {}
    const lowerQuery = query.toLowerCase()
    
    for (const [abbrev, fullTerm] of Object.entries(abbrevMap)) {
      if (lowerQuery.includes(abbrev)) {
        expanded[abbrev.toUpperCase()] = fullTerm
      }
    }
    
    return expanded
  }

  private async findRelatedFields(query: string, intent: string): Promise<string[]> {
    const fieldSuggestions: Record<string, string[]> = {
      'overhead_analysis': ['amount', 'account_category', 'cost_center', 'department', 'fiscal_period'],
      'supplier_spend': ['supplier', 'reporting_total', 'commodity', 'invoice_created_date'],
      'cost_variance': ['amount', 'budget_amount', 'variance', 'cost_center', 'fiscal_period'],
      'departmental_analysis': ['department', 'cost_center', 'amount', 'account_category'],
      'trend_analysis': ['fiscal_period', 'quarter_year', 'amount', 'reporting_total']
    }
    
    return fieldSuggestions[intent] || []
  }

  async searchMetadataForContext(query: string): Promise<{
    fields: any[]
    terms: any[]
    patterns: any[]
  }> {
    // TODO: Consolidation - service removed
    // const [fields, terms, patterns] = await Promise.all([
    //   orchestrator.searchMetadata(query, 'field'),
    //   orchestrator.searchMetadata(query, 'glossary'),
    //   orchestrator.searchMetadata(query, 'pattern')
    // ])
    
    return { fields: [], terms: [], patterns: [] }
  }

  async validateQueryFeasibility(query: string, threadId?: string): Promise<{
    feasible: boolean
    dataAvailable: boolean
    missingData: string[]
    suggestions: string[]
  }> {
    const enriched = await this.enrichQuery(query, threadId)
    // TODO: Consolidation - service removed
    // const classification = await orchestrator.classifyQuery(query)
    const classification = { intent: '', confidence: 0.8 }
    
    const missingData: string[] = []
    const suggestions: string[] = []
    
    const location = enriched.context.location
    if (!location.toLowerCase().includes('asheville')) {
      missingData.push(`Data only available for Asheville NC. Requested: ${location}`)
      suggestions.push('Focus query on Asheville NC facility data')
    }
    
    if (!enriched.context.timeframe && classification.intent.includes('analysis')) {
      suggestions.push('Specify time period for more accurate analysis')
    }
    
    const dataAvailable = missingData.length === 0
    const feasible = dataAvailable && classification.confidence > 0.5
    
    return {
      feasible,
      dataAvailable,
      missingData,
      suggestions: [...suggestions, ...enriched.metadata.suggestedFilters]
    }
  }
}

export const queryEnrichment = new QueryEnrichmentService()

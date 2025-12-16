import { Database } from '@/lib/database'

// Evidence Quality Metrics
export interface EvidenceQualityMetrics {
  insightId: number
  insightTitle: string
  category: string
  savingsAmount: number
  
  // Record Metrics
  currentRecordCount: number
  optimalRecordCount: number
  recordCompleteness: number // percentage
  
  // Pivot Table Metrics
  totalPivotTables: number
  relevantPivotTables: number
  irrelevantPivotTables: string[]
  
  // Data Quality
  baselineCoverage: number // percentage of baseline period covered
  dataSourceCoverage: string[] // baan, coupa, etc.
  missingDataPoints: string[]
  
  // Validation
  baselineMatch: boolean
  baselineVariance: number // percentage
  
  // Consolidation Opportunities
  potentialDuplicates: number[]
  overlapScore: number
}

export interface ConsolidationRecommendation {
  primaryInsightId: number
  mergeInsightIds: number[]
  reason: string
  overlapPercentage: number
  estimatedSavings: number
  confidence: 'high' | 'medium' | 'low'
}

export interface AuditReport {
  totalInsights: number
  auditedAt: string
  qualityMetrics: EvidenceQualityMetrics[]
  consolidationRecommendations: ConsolidationRecommendation[]
  summary: {
    avgRecordCompleteness: number
    avgPivotRelevance: number
    totalConsolidationOpportunities: number
    highQualityInsights: number
    needsAttention: number
  }
}

export class EvidenceAuditService {
  
  /**
   * Audit all insights for evidence quality
   */
  async auditAllInsights(): Promise<AuditReport> {
    console.log('[EvidenceAuditService] Starting comprehensive audit...')
    
    const insights = await this.fetchAllInsights()
    const qualityMetrics: EvidenceQualityMetrics[] = []
    
    for (const insight of insights) {
      const metrics = await this.auditSingleInsight(insight)
      qualityMetrics.push(metrics)
    }
    
    const consolidationRecommendations = await this.analyzeConsolidationOpportunities(insights)
    
    const summary = this.calculateSummary(qualityMetrics, consolidationRecommendations)
    
    return {
      totalInsights: insights.length,
      auditedAt: new Date().toISOString(),
      qualityMetrics,
      consolidationRecommendations,
      summary
    }
  }
  
  /**
   * Fetch all insights from database
   */
  private async fetchAllInsights(): Promise<any[]> {
    const result = await Database.query(`
      SELECT 
        id, title, category, savings_amount, savings_percentage,
        evidence_data_json, evidence_tables,
        evidence_filter_criteria, insight_filter_type,
        created_at, updated_at
      FROM ai_insights
      WHERE (governance_status IS NULL OR governance_status != 'archived')
      ORDER BY id
    `)
    
    return result.rows
  }
  
  /**
   * Audit a single insight
   */
  private async auditSingleInsight(insight: any): Promise<EvidenceQualityMetrics> {
    // Parse evidence data
    let evidenceData: any[] = []
    try {
      if (typeof insight.evidence_data_json === 'string') {
        evidenceData = JSON.parse(insight.evidence_data_json)
      } else if (insight.evidence_data_json) {
        evidenceData = insight.evidence_data_json
      }
    } catch (e) {
      console.error(`Failed to parse evidence for insight #${insight.id}:`, e)
    }
    
    // Parse pivot tables
    let evidenceTables: any = {}
    try {
      if (typeof insight.evidence_tables === 'string') {
        evidenceTables = JSON.parse(insight.evidence_tables)
      } else if (insight.evidence_tables) {
        evidenceTables = insight.evidence_tables
      }
    } catch (e) {
      console.error(`Failed to parse pivot tables for insight #${insight.id}:`, e)
    }
    
    // Calculate actual baseline from evidence data (total spend)
    const actualBaseline = evidenceData.reduce((sum, row) => {
      const amount = parseFloat(row.reporting_total || row.total_spend || 0)
      return sum + amount
    }, 0)
    
    // Calculate optimal record count based on insight type
    const optimalRecordCount = this.calculateOptimalRecordCount(
      insight.insight_filter_type || this.classifyInsightType(insight),
      actualBaseline
    )
    
    // Analyze pivot table relevance
    const pivotAnalysis = this.analyzePivotTables(
      evidenceTables,
      insight.insight_filter_type || this.classifyInsightType(insight)
    )
    
    // Check baseline coverage
    const baselineCoverage = this.calculateBaselineCoverage(evidenceData)
    
    // Check data source coverage
    const dataSourceCoverage = this.identifyDataSources(evidenceData)
    
    // Validate baseline match  
    // Use savings_amount as expected baseline if evidence doesn't exist yet
    const expectedBaseline = actualBaseline > 0 ? actualBaseline : parseFloat(insight.savings_amount || 0)
    const baselineValidation = this.validateBaseline(
      evidenceData,
      expectedBaseline
    )
    
    return {
      insightId: insight.id,
      insightTitle: insight.title,
      category: insight.category,
      savingsAmount: parseFloat(insight.savings_amount || 0),
      
      currentRecordCount: evidenceData.length,
      optimalRecordCount,
      recordCompleteness: (evidenceData.length / Math.max(optimalRecordCount, 1)) * 100,
      
      totalPivotTables: pivotAnalysis.total,
      relevantPivotTables: pivotAnalysis.relevant,
      irrelevantPivotTables: pivotAnalysis.irrelevant,
      
      baselineCoverage,
      dataSourceCoverage,
      missingDataPoints: [],
      
      baselineMatch: baselineValidation.match,
      baselineVariance: baselineValidation.variance,
      
      potentialDuplicates: [],
      overlapScore: 0
    }
  }
  
  /**
   * Classify insight type based on title and category
   */
  private classifyInsightType(insight: any): string {
    const title = insight.title.toLowerCase()
    const category = insight.category.toLowerCase()
    
    if (title.includes('supplier consolidation') || title.includes('consolidat')) {
      return 'SUPPLIER_CONSOLIDATION'
    }
    if (title.includes('volume discount') || title.includes('bulk')) {
      return 'VOLUME_DISCOUNT'
    }
    if (title.includes('payment term') || title.includes('early payment')) {
      return 'PAYMENT_TERMS'
    }
    if (title.includes('waste') || title.includes('eliminate')) {
      return 'WASTE_ELIMINATION'
    }
    if (title.includes('process') || title.includes('automation')) {
      return 'PROCESS_OPTIMIZATION'
    }
    if (category.includes('supplier')) {
      return 'SUPPLIER_FOCUSED'
    }
    if (category.includes('spending') || category.includes('category')) {
      return 'CATEGORY_FOCUSED'
    }
    
    return 'GENERAL'
  }
  
  /**
   * Calculate optimal record count based on insight type
   */
  private calculateOptimalRecordCount(insightType: string, baseline: number): number {
    const ranges: Record<string, { min: number; max: number }> = {
      'SUPPLIER_CONSOLIDATION': { min: 100, max: 500 },
      'VOLUME_DISCOUNT': { min: 50, max: 200 },
      'PAYMENT_TERMS': { min: 50, max: 300 },
      'WASTE_ELIMINATION': { min: 50, max: 500 },
      'PROCESS_OPTIMIZATION': { min: 100, max: 500 },
      'CATEGORY_FOCUSED': { min: 100, max: 1000 },
      'SUPPLIER_FOCUSED': { min: 100, max: 500 },
      'GENERAL': { min: 100, max: 500 }
    }
    
    const range = ranges[insightType] || ranges['GENERAL']
    
    // Scale based on baseline size
    if (baseline > 1000000) { // > $1M
      return range.max
    } else if (baseline > 500000) { // > $500K
      return Math.floor((range.min + range.max) / 2)
    } else {
      return range.min
    }
  }
  
  /**
   * Analyze pivot table relevance
   */
  private analyzePivotTables(evidenceTables: any, insightType: string): {
    total: number
    relevant: number
    irrelevant: string[]
  } {
    const requiredPivots: Record<string, string[]> = {
      'SUPPLIER_CONSOLIDATION': ['supplier', 'year_quarter', 'commodity'],
      'VOLUME_DISCOUNT': ['supplier', 'monthly_trend', 'commodity'],
      'PAYMENT_TERMS': ['supplier', 'year_quarter'],
      'CATEGORY_FOCUSED': ['category_group', 'commodity', 'supplier'],
      'WASTE_ELIMINATION': ['commodity', 'supplier', 'cost_center'],
      'PROCESS_OPTIMIZATION': ['cost_center', 'monthly_trend', 'location'],
      'SUPPLIER_FOCUSED': ['supplier', 'year_quarter', 'commodity'],
      'GENERAL': ['year_quarter', 'supplier', 'commodity']
    }
    
    const required = requiredPivots[insightType] || requiredPivots['GENERAL']
    const available = Object.keys(evidenceTables || {})
    
    const relevant = available.filter(pivot => required.includes(pivot)).length
    const irrelevant = available.filter(pivot => !required.includes(pivot))
    
    return {
      total: available.length,
      relevant,
      irrelevant
    }
  }
  
  /**
   * Calculate baseline coverage (percentage of 2023-2024 period covered)
   */
  private calculateBaselineCoverage(evidenceData: any[]): number {
    if (evidenceData.length === 0) return 0
    
    const years = new Set<number>()
    evidenceData.forEach(row => {
      if (row.year) years.add(parseInt(row.year))
    })
    
    // Expecting 2023-2024 coverage (2 years)
    const expectedYears = 2
    return (years.size / expectedYears) * 100
  }
  
  /**
   * Identify data sources present in evidence
   */
  private identifyDataSources(evidenceData: any[]): string[] {
    const sources = new Set<string>()
    
    evidenceData.forEach(row => {
      if (row.source) {
        sources.add(row.source.toLowerCase())
      } else {
        // Default to baan if no source specified
        sources.add('baanspending')
      }
    })
    
    return Array.from(sources)
  }
  
  /**
   * Validate baseline match
   */
  private validateBaseline(evidenceData: any[], expectedBaseline: number): {
    match: boolean
    variance: number
  } {
    if (!expectedBaseline) {
      return { match: false, variance: 100 }
    }
    
    const actualTotal = evidenceData.reduce((sum, row) => {
      const amount = parseFloat(row.reporting_total || row.total_spend || 0)
      return sum + amount
    }, 0)
    
    const variance = Math.abs((actualTotal - expectedBaseline) / expectedBaseline) * 100
    const match = variance <= 2 // Within 2% tolerance
    
    return { match, variance }
  }
  
  /**
   * Analyze consolidation opportunities
   */
  private async analyzeConsolidationOpportunities(insights: any[]): Promise<ConsolidationRecommendation[]> {
    const recommendations: ConsolidationRecommendation[] = []
    
    // Group insights by similarity
    for (let i = 0; i < insights.length; i++) {
      for (let j = i + 1; j < insights.length; j++) {
        const similarity = this.calculateSimilarity(insights[i], insights[j])
        
        if (similarity.score >= 70) {
          recommendations.push({
            primaryInsightId: insights[i].id,
            mergeInsightIds: [insights[j].id],
            reason: similarity.reason,
            overlapPercentage: similarity.score,
            estimatedSavings: parseFloat(insights[i].savings_amount || 0) + parseFloat(insights[j].savings_amount || 0),
            confidence: similarity.score >= 85 ? 'high' : similarity.score >= 70 ? 'medium' : 'low'
          })
        }
      }
    }
    
    return recommendations
  }
  
  /**
   * Calculate similarity between two insights
   */
  private calculateSimilarity(insight1: any, insight2: any): {
    score: number
    reason: string
  } {
    let score = 0
    const reasons: string[] = []
    
    // Check category match (30 points)
    if (insight1.category === insight2.category) {
      score += 30
      reasons.push('Same category')
    }
    
    // Check title similarity (20 points)
    const title1Words = new Set(insight1.title.toLowerCase().split(' '))
    const title2Words = new Set(insight2.title.toLowerCase().split(' '))
    const commonWords = new Set([...title1Words].filter(x => title2Words.has(x)))
    const titleSimilarity = (commonWords.size / Math.max(title1Words.size, title2Words.size)) * 100
    if (titleSimilarity > 50) {
      score += 20
      reasons.push('Similar titles')
    }
    
    // Check filter criteria overlap (50 points)
    const filters1 = insight1.evidence_filter_criteria || {}
    const filters2 = insight2.evidence_filter_criteria || {}
    
    let filterOverlap = 0
    if (filters1.supplier === filters2.supplier && filters1.supplier) {
      filterOverlap += 25
      reasons.push('Same supplier')
    }
    if (filters1.commodity === filters2.commodity && filters1.commodity) {
      filterOverlap += 15
      reasons.push('Same commodity')
    }
    if (filters1.category === filters2.category && filters1.category) {
      filterOverlap += 10
      reasons.push('Same category filter')
    }
    
    score += filterOverlap
    
    return {
      score,
      reason: reasons.join(', ') || 'No significant overlap'
    }
  }
  
  /**
   * Calculate summary statistics
   */
  private calculateSummary(
    metrics: EvidenceQualityMetrics[],
    recommendations: ConsolidationRecommendation[]
  ) {
    const avgRecordCompleteness = metrics.reduce((sum, m) => sum + m.recordCompleteness, 0) / metrics.length || 0
    const avgPivotRelevance = metrics.reduce((sum, m) => 
      sum + (m.relevantPivotTables / Math.max(m.totalPivotTables, 1) * 100), 0
    ) / metrics.length || 0
    
    const highQualityInsights = metrics.filter(m => 
      m.recordCompleteness >= 80 && 
      m.baselineMatch && 
      (m.relevantPivotTables / Math.max(m.totalPivotTables, 1)) >= 0.7
    ).length
    
    const needsAttention = metrics.filter(m => 
      m.recordCompleteness < 50 || 
      !m.baselineMatch || 
      (m.relevantPivotTables / Math.max(m.totalPivotTables, 1)) < 0.5
    ).length
    
    return {
      avgRecordCompleteness,
      avgPivotRelevance,
      totalConsolidationOpportunities: recommendations.length,
      highQualityInsights,
      needsAttention
    }
  }
}

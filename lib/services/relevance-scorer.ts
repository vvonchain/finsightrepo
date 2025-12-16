import { Database } from '@/lib/database'

export interface RelevanceScore {
  recordId: string
  totalScore: number
  directMatch: number        // 40 pts: Exact supplier/commodity/category match
  temporalAlignment: number  // 20 pts: Within baseline period
  spendSignificance: number  // 20 pts: Top quartile by spend
  frequencyRelevance: number // 10 pts: Recurring transactions
  completenessBonus: number  // 10 pts: Has all required fields
  breakdown: {
    directMatch: string
    temporalAlignment: string
    spendSignificance: string
    frequencyRelevance: string
    completenessBonus: string
  }
}

export interface ScoringCriteria {
  targetSupplier?: string
  targetCommodity?: string
  targetCategory?: string
  targetCostCenter?: string
  baselineStartDate?: string
  baselineEndDate?: string
  insightType: string
}

export class RelevanceScorer {
  
  /**
   * Score a single transaction record for relevance
   */
  scoreRecord(record: any, criteria: ScoringCriteria, allRecords: any[]): RelevanceScore {
    const scores = {
      directMatch: this.calculateDirectMatch(record, criteria),
      temporalAlignment: this.calculateTemporalAlignment(record, criteria),
      spendSignificance: this.calculateSpendSignificance(record, allRecords),
      frequencyRelevance: this.calculateFrequencyRelevance(record, allRecords),
      completenessBonus: this.calculateCompletenessBonus(record)
    }
    
    const totalScore = Object.values(scores).reduce((sum, score) => sum + score.points, 0)
    
    return {
      recordId: record.id || record.invoice_number || `${record.supplier}_${record.year}`,
      totalScore,
      directMatch: scores.directMatch.points,
      temporalAlignment: scores.temporalAlignment.points,
      spendSignificance: scores.spendSignificance.points,
      frequencyRelevance: scores.frequencyRelevance.points,
      completenessBonus: scores.completenessBonus.points,
      breakdown: {
        directMatch: scores.directMatch.reason,
        temporalAlignment: scores.temporalAlignment.reason,
        spendSignificance: scores.spendSignificance.reason,
        frequencyRelevance: scores.frequencyRelevance.reason,
        completenessBonus: scores.completenessBonus.reason
      }
    }
  }
  
  /**
   * Score all records and return only those meeting threshold
   */
  async scoreAndFilterRecords(
    records: any[],
    criteria: ScoringCriteria,
    threshold: number = 70
  ): Promise<{
    scoredRecords: Array<any & { relevanceScore: RelevanceScore }>
    filteredRecords: Array<any & { relevanceScore: RelevanceScore }>
    stats: {
      total: number
      aboveThreshold: number
      belowThreshold: number
      avgScore: number
      medianScore: number
    }
  }> {
    console.log(`[RelevanceScorer] Scoring ${records.length} records with threshold ${threshold}`)
    
    // Score all records
    const scoredRecords = records.map(record => ({
      ...record,
      relevanceScore: this.scoreRecord(record, criteria, records)
    }))
    
    // Filter by threshold
    const filteredRecords = scoredRecords.filter(r => r.relevanceScore.totalScore >= threshold)
    
    // Calculate statistics
    const scores = scoredRecords.map(r => r.relevanceScore.totalScore)
    scores.sort((a, b) => a - b)
    
    const stats = {
      total: records.length,
      aboveThreshold: filteredRecords.length,
      belowThreshold: scores.filter(s => s < threshold).length,
      avgScore: scores.reduce((sum, s) => sum + s, 0) / scores.length || 0,
      medianScore: scores[Math.floor(scores.length / 2)] || 0
    }
    
    // Log detailed breakdown of first few records for debugging
    if (scoredRecords.length > 0) {
      const sampleScore = scoredRecords[0].relevanceScore
      console.log(`[RelevanceScorer] Sample score breakdown:`, {
        total: sampleScore.totalScore,
        directMatch: `${sampleScore.directMatch}pts (${sampleScore.breakdown.directMatch})`,
        temporalAlignment: `${sampleScore.temporalAlignment}pts (${sampleScore.breakdown.temporalAlignment})`,
        spendSignificance: `${sampleScore.spendSignificance}pts (${sampleScore.breakdown.spendSignificance})`,
        frequencyRelevance: `${sampleScore.frequencyRelevance}pts (${sampleScore.breakdown.frequencyRelevance})`,
        completenessBonus: `${sampleScore.completenessBonus}pts (${sampleScore.breakdown.completenessBonus})`
      })
      console.log(`[RelevanceScorer] Sample record fields:`, {
        category: scoredRecords[0].category || 'none',
        commodity: scoredRecords[0].commodity || 'none',
        supplier: scoredRecords[0].supplier || 'none',
        year: scoredRecords[0].year,
        source: scoredRecords[0].source
      })
    }
    
    console.log(`[RelevanceScorer] Results: ${stats.aboveThreshold} records above threshold (avg score: ${stats.avgScore.toFixed(1)})`)
    
    return {
      scoredRecords,
      filteredRecords,
      stats
    }
  }
  
  /**
   * Calculate direct match score (40 points max)
   */
  private calculateDirectMatch(record: any, criteria: ScoringCriteria): {
    points: number
    reason: string
  } {
    let points = 0
    const matches: string[] = []
    
    // Supplier match (15 points)
    if (criteria.targetSupplier && 
        record.supplier?.toLowerCase().includes(criteria.targetSupplier.toLowerCase())) {
      points += 15
      matches.push('supplier')
    }
    
    // Commodity match (15 points)
    if (criteria.targetCommodity && 
        record.commodity?.toLowerCase().includes(criteria.targetCommodity.toLowerCase())) {
      points += 15
      matches.push('commodity')
    }
    
    // Category match (10 points) - check BOTH record.category AND derived category
    if (criteria.targetCategory) {
      const recordCategory = record.category || this.getCommodityCategory(record.commodity)
      if (recordCategory?.toLowerCase().includes(criteria.targetCategory.toLowerCase())) {
        points += 10
        matches.push('category')
      }
    }
    
    const reason = matches.length > 0 
      ? `Matches: ${matches.join(', ')}` 
      : 'No direct matches'
    
    return { points, reason }
  }
  
  /**
   * Calculate temporal alignment score (20 points max)
   */
  private calculateTemporalAlignment(record: any, criteria: ScoringCriteria): {
    points: number
    reason: string
  } {
    const recordYear = parseInt(record.year || record.fiscal_year || '0')
    const recordQuarter = record.quarter || record.fiscal_quarter || ''
    
    // Default baseline: 2023-2024
    const startYear = criteria.baselineStartDate ? new Date(criteria.baselineStartDate).getFullYear() : 2023
    const endYear = criteria.baselineEndDate ? new Date(criteria.baselineEndDate).getFullYear() : 2024
    
    if (recordYear >= startYear && recordYear <= endYear) {
      // Full points for being in baseline period
      return {
        points: 20,
        reason: `Within baseline period (${startYear}-${endYear})`
      }
    } else if (recordYear === startYear - 1 || recordYear === endYear + 1) {
      // Partial points for adjacent years
      return {
        points: 10,
        reason: `Adjacent to baseline period`
      }
    }
    
    return {
      points: 0,
      reason: `Outside baseline period (${recordYear})`
    }
  }
  
  /**
   * Calculate spend significance score (20 points max)
   */
  private calculateSpendSignificance(record: any, allRecords: any[]): {
    points: number
    reason: string
  } {
    const recordSpend = parseFloat(record.reporting_total || record.total_spend || record.amount || '0')
    
    if (allRecords.length === 0) {
      return { points: 0, reason: 'No records to compare' }
    }
    
    // Calculate quartiles
    const spends = allRecords
      .map(r => parseFloat(r.reporting_total || r.total_spend || r.amount || '0'))
      .sort((a, b) => a - b)
    
    const q1 = spends[Math.floor(spends.length * 0.25)]
    const q2 = spends[Math.floor(spends.length * 0.50)]
    const q3 = spends[Math.floor(spends.length * 0.75)]
    
    if (recordSpend >= q3) {
      return { points: 20, reason: 'Top 25% by spend' }
    } else if (recordSpend >= q2) {
      return { points: 15, reason: 'Top 50% by spend' }
    } else if (recordSpend >= q1) {
      return { points: 10, reason: 'Top 75% by spend' }
    }
    
    return { points: 5, reason: 'Bottom 25% by spend' }
  }
  
  /**
   * Calculate frequency relevance score (10 points max)
   */
  private calculateFrequencyRelevance(record: any, allRecords: any[]): {
    points: number
    reason: string
  } {
    const supplier = record.supplier
    const commodity = record.commodity
    
    if (!supplier && !commodity) {
      return { points: 0, reason: 'No supplier or commodity' }
    }
    
    // Count occurrences of this supplier/commodity combination
    const matches = allRecords.filter(r => 
      (r.supplier === supplier || !supplier) && 
      (r.commodity === commodity || !commodity)
    )
    
    const frequency = matches.length
    
    if (frequency >= 10) {
      return { points: 10, reason: `Recurring ${frequency}+ times` }
    } else if (frequency >= 5) {
      return { points: 7, reason: `Recurring ${frequency} times` }
    } else if (frequency >= 2) {
      return { points: 4, reason: `Recurring ${frequency} times` }
    }
    
    return { points: 2, reason: 'Single occurrence' }
  }
  
  /**
   * Calculate completeness bonus (10 points max)
   */
  private calculateCompletenessBonus(record: any): {
    points: number
    reason: string
  } {
    const requiredFields = [
      'supplier',
      'commodity',
      'reporting_total',
      'year',
      'quarter'
    ]
    
    const optionalFields = [
      'chart_of_accounts',
      'po_ship_to_city',
      'invoice_number',
      'invoice_date'
    ]
    
    let points = 0
    const present: string[] = []
    const missing: string[] = []
    
    // Required fields (2 points each)
    requiredFields.forEach(field => {
      if (record[field] !== null && record[field] !== undefined && record[field] !== '') {
        points += 2
        present.push(field)
      } else {
        missing.push(field)
      }
    })
    
    // Cap at 10 points
    points = Math.min(points, 10)
    
    const reason = missing.length === 0 
      ? 'All required fields present' 
      : `Missing: ${missing.join(', ')}`
    
    return { points, reason }
  }
  
  /**
   * Get commodity category from commodity name
   */
  private getCommodityCategory(commodity: string): string | null {
    if (!commodity) return null
    
    const lower = commodity.toLowerCase()
    
    if (lower.includes('office') || lower.includes('supplies')) return 'Office Supplies'
    if (lower.includes('travel') || lower.includes('hotel')) return 'Travel & Entertainment'
    if (lower.includes('it') || lower.includes('software') || lower.includes('computer')) return 'IT Services'
    if (lower.includes('professional') || lower.includes('consulting')) return 'Professional Services'
    if (lower.includes('market') || lower.includes('advertis')) return 'Marketing & Advertising'
    if (lower.includes('freight') || lower.includes('shipping')) return 'Freight & Logistics'
    if (lower.includes('facilit') || lower.includes('maintenance')) return 'Facilities'
    if (lower.includes('legal')) return 'Legal Services'
    
    return 'Other'
  }
  
  /**
   * Generate relevance report for debugging
   */
  generateReport(scoredRecords: Array<any & { relevanceScore: RelevanceScore }>): string {
    const report = [
      '=== RELEVANCE SCORING REPORT ===',
      `Total Records: ${scoredRecords.length}`,
      '',
      'Top 10 Records by Score:',
      ...scoredRecords
        .sort((a, b) => b.relevanceScore.totalScore - a.relevanceScore.totalScore)
        .slice(0, 10)
        .map((r, i) => {
          return [
            `${i + 1}. Score: ${r.relevanceScore.totalScore}/100`,
            `   Supplier: ${r.supplier || 'N/A'}`,
            `   Commodity: ${r.commodity || 'N/A'}`,
            `   Spend: $${parseFloat(r.reporting_total || r.total_spend || 0).toLocaleString()}`,
            `   Breakdown:`,
            `     - Direct Match: ${r.relevanceScore.directMatch}/40 (${r.relevanceScore.breakdown.directMatch})`,
            `     - Temporal: ${r.relevanceScore.temporalAlignment}/20 (${r.relevanceScore.breakdown.temporalAlignment})`,
            `     - Spend: ${r.relevanceScore.spendSignificance}/20 (${r.relevanceScore.breakdown.spendSignificance})`,
            `     - Frequency: ${r.relevanceScore.frequencyRelevance}/10 (${r.relevanceScore.breakdown.frequencyRelevance})`,
            `     - Completeness: ${r.relevanceScore.completenessBonus}/10 (${r.relevanceScore.breakdown.completenessBonus})`
          ].join('\n')
        }),
      '',
      'Score Distribution:',
      `  90-100: ${scoredRecords.filter(r => r.relevanceScore.totalScore >= 90).length}`,
      `  80-89:  ${scoredRecords.filter(r => r.relevanceScore.totalScore >= 80 && r.relevanceScore.totalScore < 90).length}`,
      `  70-79:  ${scoredRecords.filter(r => r.relevanceScore.totalScore >= 70 && r.relevanceScore.totalScore < 80).length}`,
      `  60-69:  ${scoredRecords.filter(r => r.relevanceScore.totalScore >= 60 && r.relevanceScore.totalScore < 70).length}`,
      `  <60:    ${scoredRecords.filter(r => r.relevanceScore.totalScore < 60).length}`
    ]
    
    return report.join('\n')
  }
}

/**
 * Confidence Scoring Service
 * Calculates confidence scores based on data completeness and quality metrics
 */

export interface ConfidenceMetrics {
  totalRecords: number
  nullValues: number
  missingMappings: number
  outlierCount: number
  incompletePeriods: number
  lowMatchRate: number
}

export interface ConfidenceScore {
  score: number
  level: 'high' | 'good' | 'moderate' | 'low'
  description: string
}

export class ConfidenceScoringService {
  /**
   * Calculate overall confidence score based on data quality metrics
   * 
   * Scoring logic:
   * - 95%+: Complete data, no issues, high match rate
   * - 85-94%: Minor gaps (< 5% missing), acceptable quality
   * - 70-84%: Moderate issues (5-15% missing), usable with caveats
   * - <70%: Significant data quality concerns, results may be unreliable
   */
  static calculateConfidence(metrics: ConfidenceMetrics): ConfidenceScore {
    let score = 100
    
    if (metrics.totalRecords === 0) {
      return {
        score: 0,
        level: 'low',
        description: 'No data available'
      }
    }

    // Deduct for null values (max -10%)
    const nullPercentage = (metrics.nullValues / metrics.totalRecords) * 100
    if (nullPercentage > 0) {
      score -= Math.min(nullPercentage * 2, 10)
    }

    // Deduct for missing mappings (max -15%)
    const missingPercentage = (metrics.missingMappings / metrics.totalRecords) * 100
    if (missingPercentage > 0) {
      score -= Math.min(missingPercentage * 3, 15)
    }

    // Deduct for outliers (max -5%)
    const outlierPercentage = (metrics.outlierCount / metrics.totalRecords) * 100
    if (outlierPercentage > 5) {
      score -= Math.min(outlierPercentage, 5)
    }

    // Deduct for incomplete periods (max -10%)
    if (metrics.incompletePeriods > 0) {
      score -= Math.min(metrics.incompletePeriods * 2.5, 10)
    }

    // Deduct for low match rates (max -15%)
    if (metrics.lowMatchRate > 0) {
      const matchRateImpact = (1 - metrics.lowMatchRate) * 15
      score -= matchRateImpact
    }

    // Ensure score is between 0 and 100
    score = Math.max(0, Math.min(100, score))

    // Determine confidence level
    let level: 'high' | 'good' | 'moderate' | 'low'
    let description: string

    if (score >= 95) {
      level = 'high'
      description = 'Complete data with no significant quality issues'
    } else if (score >= 85) {
      level = 'good'
      description = 'Minor data gaps, acceptable quality for analysis'
    } else if (score >= 70) {
      level = 'moderate'
      description = 'Moderate data quality issues, use results with caution'
    } else {
      level = 'low'
      description = 'Significant data quality concerns, results may be unreliable'
    }

    return {
      score: Math.round(score),
      level,
      description
    }
  }

  /**
   * Extract confidence metrics from query results
   */
  static extractMetrics(data: any[], sqlQuery?: string): ConfidenceMetrics {
    const totalRecords = data.length
    let nullValues = 0
    let missingMappings = 0
    let outlierCount = 0

    if (totalRecords === 0) {
      return {
        totalRecords: 0,
        nullValues: 0,
        missingMappings: 0,
        outlierCount: 0,
        incompletePeriods: 0,
        lowMatchRate: 1.0
      }
    }

    // Count null values and missing mappings
    for (const record of data) {
      // Check for null/undefined values in key fields
      const keyFields = ['supplier', 'commodity', 'cost_center', 'hfm_entity', 'reporting_total', 'total_amount']
      for (const field of keyFields) {
        if (record[field] === null || record[field] === undefined || record[field] === '') {
          nullValues++
        }
      }

      // Check for missing supplier mappings
      if (record.supplier === null || record.supplier === undefined || record.supplier === '' || 
          record.supplier === 'UNKNOWN' || record.supplier === 'N/A') {
        missingMappings++
      }

      // Check for missing commodity mappings
      if (record.commodity === null || record.commodity === undefined || record.commodity === '' ||
          record.commodity === 'UNKNOWN' || record.commodity === 'N/A') {
        missingMappings++
      }
    }

    // Detect outliers in spending data
    const spendingValues = data
      .map(r => r.reporting_total || r.total_amount || r.amount || r.total_spend || 0)
      .filter(v => v > 0)

    if (spendingValues.length > 0) {
      const mean = spendingValues.reduce((a, b) => a + b, 0) / spendingValues.length
      const variance = spendingValues.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / spendingValues.length
      const stdDev = Math.sqrt(variance)
      const threshold = mean + (3 * stdDev)

      outlierCount = spendingValues.filter(v => v > threshold).length
    }

    // Check for incomplete time periods
    const incompletePeriods = this.detectIncompletePeriods(data)

    // Calculate P2P match rate (if applicable)
    const lowMatchRate = this.calculateMatchRate(data)

    return {
      totalRecords,
      nullValues,
      missingMappings,
      outlierCount,
      incompletePeriods,
      lowMatchRate
    }
  }

  /**
   * Detect incomplete time periods (missing quarters)
   */
  private static detectIncompletePeriods(data: any[]): number {
    const quarters = new Set<string>()
    
    for (const record of data) {
      if (record.quarter || record.fiscal_quarter) {
        quarters.add(record.quarter || record.fiscal_quarter)
      }
    }

    // If we have quarter data, check for completeness
    if (quarters.size > 0 && quarters.size < 4) {
      return 4 - quarters.size
    }

    return 0
  }

  /**
   * Calculate P2P match rate
   */
  private static calculateMatchRate(data: any[]): number {
    let matchedRecords = 0
    let totalRecords = 0

    for (const record of data) {
      if (record.p2p_match !== undefined) {
        totalRecords++
        if (record.p2p_match === true || record.p2p_match === 1) {
          matchedRecords++
        }
      }
    }

    if (totalRecords === 0) {
      return 1.0 // No P2P data, assume 100% match
    }

    const matchRate = matchedRecords / totalRecords
    return matchRate < 0.75 ? matchRate : 1.0
  }
}

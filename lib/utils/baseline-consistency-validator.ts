/**
 * BUG-013 PREVENTION: Baseline vs Annual Spend Consistency Validator
 * 
 * Ensures Executive Summary baseline and Evidence Yearly Breakdown are consistent.
 * Detects when annualized baseline differs from actual evidence totals and provides clear warnings.
 */

export interface BaselineValidationResult {
  isConsistent: boolean
  executiveSummaryBaseline: number
  evidenceYearlyTotal: number
  variancePercent: number
  isAnnualized: boolean
  periodCovered: string
  warnings: string[]
}

export class BaselineConsistencyValidator {
  
  /**
   * Validate consistency between annualized_baseline and evidence yearly totals
   */
  static validateBaseline(
    annualizedBaseline: number,
    evidenceDataJson: any
  ): BaselineValidationResult {
    const warnings: string[] = []
    
    // Parse evidence data
    let evidenceData: any[] = []
    if (typeof evidenceDataJson === 'string') {
      try {
        evidenceData = JSON.parse(evidenceDataJson)
      } catch (e) {
        evidenceData = []
      }
    } else if (Array.isArray(evidenceDataJson)) {
      evidenceData = evidenceDataJson
    }
    
    // Calculate actual yearly totals from evidence
    const yearTotals = this.calculateYearlyTotals(evidenceData)
    const evidenceYearlyTotal = Object.values(yearTotals).reduce((sum: number, val: number) => sum + val, 0)
    
    // Detect if data is for partial year
    const quartersCovered = this.detectQuartersCovered(evidenceData)
    const isPartialYear = quartersCovered.length < 4
    const isAnnualized = isPartialYear && annualizedBaseline > evidenceYearlyTotal * 1.1
    
    // Calculate variance
    const variancePercent = annualizedBaseline > 0 
      ? Math.abs(((evidenceYearlyTotal - annualizedBaseline) / annualizedBaseline) * 100)
      : 0
    
    // Check consistency (allow 5% tolerance)
    const isConsistent = variancePercent <= 5
    
    // Generate warnings
    if (!isConsistent && isAnnualized) {
      warnings.push(
        `Executive Summary shows annualized baseline (${this.formatCurrency(annualizedBaseline)}) ` +
        `but Evidence shows actual spend (${this.formatCurrency(evidenceYearlyTotal)}) from ${quartersCovered.length} quarters. ` +
        `Consider adding "(Annualized)" label to Executive Summary or using actual spend instead.`
      )
    } else if (!isConsistent) {
      warnings.push(
        `Baseline mismatch: Executive Summary ${this.formatCurrency(annualizedBaseline)} vs ` +
        `Evidence ${this.formatCurrency(evidenceYearlyTotal)} (${variancePercent.toFixed(1)}% variance)`
      )
    }
    
    const periodCovered = isPartialYear 
      ? `Partial year (${quartersCovered.join(', ')})`
      : 'Full year (Q1-Q4)'
    
    return {
      isConsistent,
      executiveSummaryBaseline: annualizedBaseline,
      evidenceYearlyTotal,
      variancePercent,
      isAnnualized,
      periodCovered,
      warnings
    }
  }
  
  /**
   * Calculate yearly totals from evidence data
   */
  private static calculateYearlyTotals(evidenceData: any[]): Record<string, number> {
    const yearTotals: Record<string, number> = {}
    
    for (const record of evidenceData) {
      const year = String(record.year || record.Year || record.fiscal_year || '')
      const amount = parseFloat(record.reporting_total || record.total || record.amount || 0)
      
      if (year && !isNaN(amount)) {
        yearTotals[year] = (yearTotals[year] || 0) + amount
      }
    }
    
    return yearTotals
  }
  
  /**
   * Detect which quarters are covered in evidence data
   */
  private static detectQuartersCovered(evidenceData: any[]): string[] {
    const quarters = new Set<string>()
    
    for (const record of evidenceData) {
      const quarter = record.quarter || record.Quarter || record.fiscal_quarter || ''
      if (quarter) {
        const normalizedQuarter = String(quarter).replace(/[^1-4]/g, '')
        if (normalizedQuarter >= '1' && normalizedQuarter <= '4') {
          quarters.add(`Q${normalizedQuarter}`)
        }
      }
    }
    
    return Array.from(quarters).sort()
  }
  
  private static formatCurrency(amount: number): string {
    return amount.toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    })
  }
}

/**
 * Data Quality Analyzer
 * Surfaces data quality issues, warnings, and anomalies
 */

export interface DataQualityIssue {
  type: 'warning' | 'error' | 'info'
  category: 'missing_data' | 'outliers' | 'incomplete_periods' | 'low_match_rate' | 'data_anomaly'
  message: string
  affectedRecords: number
  percentage: number
  severity: 'critical' | 'high' | 'medium' | 'low'
}

export interface DataQualityReport {
  issues: DataQualityIssue[]
  overallQuality: 'excellent' | 'good' | 'fair' | 'poor'
  summary: string
}

export class DataQualityAnalyzer {
  /**
   * Analyze data for quality issues and generate report
   */
  static analyze(data: any[], sqlQuery?: string): DataQualityReport {
    const issues: DataQualityIssue[] = []
    const totalRecords = data.length

    if (totalRecords === 0) {
      return {
        issues: [{
          type: 'error',
          category: 'missing_data',
          message: 'No data found matching your query',
          affectedRecords: 0,
          percentage: 100,
          severity: 'critical'
        }],
        overallQuality: 'poor',
        summary: 'No data available for analysis'
      }
    }

    // Check for missing supplier mappings
    const missingSuppliers = data.filter(r => 
      !r.supplier || r.supplier === '' || r.supplier === 'UNKNOWN' || r.supplier === 'N/A'
    ).length

    if (missingSuppliers > 0) {
      const percentage = (missingSuppliers / totalRecords) * 100
      issues.push({
        type: percentage > 10 ? 'warning' : 'info',
        category: 'missing_data',
        message: `${missingSuppliers} records missing supplier mapping (${percentage.toFixed(1)}% of total)`,
        affectedRecords: missingSuppliers,
        percentage,
        severity: percentage > 10 ? 'high' : percentage > 5 ? 'medium' : 'low'
      })
    }

    // Check for missing commodity mappings
    const missingCommodities = data.filter(r => 
      !r.commodity || r.commodity === '' || r.commodity === 'UNKNOWN' || r.commodity === 'N/A'
    ).length

    if (missingCommodities > 0) {
      const percentage = (missingCommodities / totalRecords) * 100
      issues.push({
        type: percentage > 10 ? 'warning' : 'info',
        category: 'missing_data',
        message: `${missingCommodities} records missing commodity mapping (${percentage.toFixed(1)}% of total)`,
        affectedRecords: missingCommodities,
        percentage,
        severity: percentage > 10 ? 'high' : percentage > 5 ? 'medium' : 'low'
      })
    }

    // Detect spending outliers
    const outliers = this.detectSpendingOutliers(data)
    if (outliers.count > 0) {
      issues.push({
        type: 'info',
        category: 'outliers',
        message: `${outliers.count} spending outliers detected (>3σ from mean: $${this.formatCurrency(outliers.threshold)})`,
        affectedRecords: outliers.count,
        percentage: (outliers.count / totalRecords) * 100,
        severity: 'low'
      })
    }

    // Check for incomplete time periods
    const incompletePeriods = this.detectIncompletePeriods(data)
    if (incompletePeriods.missing.length > 0) {
      issues.push({
        type: 'warning',
        category: 'incomplete_periods',
        message: `Missing quarters: ${incompletePeriods.missing.join(', ')}`,
        affectedRecords: incompletePeriods.missing.length,
        percentage: (incompletePeriods.missing.length / 4) * 100,
        severity: 'medium'
      })
    }

    // Check P2P match rate
    const matchRate = this.calculateMatchRate(data)
    if (matchRate.hasData && matchRate.percentage < 75) {
      issues.push({
        type: 'warning',
        category: 'low_match_rate',
        message: `Low P2P match rate: ${matchRate.percentage.toFixed(1)}% (${matchRate.matched}/${matchRate.total} records)`,
        affectedRecords: matchRate.total - matchRate.matched,
        percentage: 100 - matchRate.percentage,
        severity: matchRate.percentage < 50 ? 'high' : 'medium'
      })
    }

    // Check for zero or negative values
    const invalidValues = data.filter(r => {
      const amount = r.reporting_total || r.total_amount || r.amount || r.total_spend || 0
      return amount <= 0
    }).length

    if (invalidValues > 0) {
      const percentage = (invalidValues / totalRecords) * 100
      issues.push({
        type: 'warning',
        category: 'data_anomaly',
        message: `${invalidValues} records with zero or negative spending values (${percentage.toFixed(1)}% of total)`,
        affectedRecords: invalidValues,
        percentage,
        severity: percentage > 10 ? 'high' : 'medium'
      })
    }

    // Determine overall quality
    const overallQuality = this.determineOverallQuality(issues)
    const summary = this.generateSummary(issues, overallQuality)

    return {
      issues,
      overallQuality,
      summary
    }
  }

  /**
   * Detect spending outliers using 3-sigma rule
   */
  private static detectSpendingOutliers(data: any[]): { count: number; threshold: number } {
    const spendingValues = data
      .map(r => r.reporting_total || r.total_amount || r.amount || r.total_spend || 0)
      .filter(v => v > 0)

    if (spendingValues.length === 0) {
      return { count: 0, threshold: 0 }
    }

    const mean = spendingValues.reduce((a, b) => a + b, 0) / spendingValues.length
    const variance = spendingValues.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / spendingValues.length
    const stdDev = Math.sqrt(variance)
    const threshold = mean + (3 * stdDev)

    const count = spendingValues.filter(v => v > threshold).length

    return { count, threshold }
  }

  /**
   * Detect incomplete time periods
   */
  private static detectIncompletePeriods(data: any[]): { present: string[]; missing: string[] } {
    const quarters = new Set<string>()
    const allQuarters = ['Q1', 'Q2', 'Q3', 'Q4']
    
    for (const record of data) {
      const quarter = record.quarter || record.fiscal_quarter
      if (quarter) {
        quarters.add(quarter.toString().toUpperCase())
      }
    }

    if (quarters.size === 0) {
      return { present: [], missing: [] }
    }

    const present = Array.from(quarters)
    const missing = allQuarters.filter(q => !quarters.has(q))

    return { present, missing }
  }

  /**
   * Calculate P2P match rate
   */
  private static calculateMatchRate(data: any[]): { 
    hasData: boolean; 
    matched: number; 
    total: number; 
    percentage: number 
  } {
    let matchedRecords = 0
    let totalRecords = 0

    for (const record of data) {
      if (record.p2p_match !== undefined && record.p2p_match !== null) {
        totalRecords++
        if (record.p2p_match === true || record.p2p_match === 1) {
          matchedRecords++
        }
      }
    }

    if (totalRecords === 0) {
      return { hasData: false, matched: 0, total: 0, percentage: 100 }
    }

    const percentage = (matchedRecords / totalRecords) * 100

    return { 
      hasData: true, 
      matched: matchedRecords, 
      total: totalRecords, 
      percentage 
    }
  }

  /**
   * Determine overall quality based on issues
   */
  private static determineOverallQuality(issues: DataQualityIssue[]): 'excellent' | 'good' | 'fair' | 'poor' {
    if (issues.length === 0) {
      return 'excellent'
    }

    const criticalIssues = issues.filter(i => i.severity === 'critical').length
    const highIssues = issues.filter(i => i.severity === 'high').length
    const mediumIssues = issues.filter(i => i.severity === 'medium').length

    if (criticalIssues > 0 || highIssues >= 2) {
      return 'poor'
    }

    if (highIssues > 0 || mediumIssues >= 3) {
      return 'fair'
    }

    if (mediumIssues > 0 || issues.length >= 3) {
      return 'good'
    }

    return 'excellent'
  }

  /**
   * Generate summary message
   */
  private static generateSummary(issues: DataQualityIssue[], quality: string): string {
    if (issues.length === 0) {
      return 'Data quality is excellent with no significant issues detected'
    }

    const criticalCount = issues.filter(i => i.severity === 'critical').length
    const highCount = issues.filter(i => i.severity === 'high').length

    if (criticalCount > 0) {
      return `Critical data quality issues detected (${criticalCount} critical, ${highCount} high priority)`
    }

    if (highCount > 0) {
      return `${highCount} high priority data quality issue(s) detected`
    }

    return `${issues.length} data quality issue(s) detected, review warnings for details`
  }

  /**
   * Format currency for display
   */
  private static formatCurrency(amount: number): string {
    if (amount >= 1000000) {
      return `${(amount / 1000000).toFixed(1)}M`
    }
    if (amount >= 1000) {
      return `${(amount / 1000).toFixed(1)}K`
    }
    return amount.toFixed(2)
  }
}

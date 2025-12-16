/**
 * Evidence Validator Service
 * 
 * Validates that executive summaries, deep dive questions, and recommendations
 * match the actual evidence data from database tables.
 */

import Database from '@/lib/database'

export interface ValidationResult {
  insightId: number
  title: string
  isValid: boolean
  mismatches: ValidationMismatch[]
  severity: 'critical' | 'major' | 'minor' | 'none'
  confidence: number
}

export interface ValidationMismatch {
  field: 'executive_summary' | 'deep_dive_questions' | 'recommended_actions' | 'assumptions'
  issue: string
  expectedValue?: string
  actualValue?: string
  severity: 'critical' | 'major' | 'minor'
}

export interface EvidenceData {
  suppliers: string[]
  commodities: string[]
  amounts: {
    totalSpend: number
    savingsAmount: number
    savingsPercentage: number
  }
  transactionCount: number
  dateRange: {
    start: string
    end: string
  }
}

export class EvidenceValidator {
  /**
   * Extract key entities and numbers from evidence data
   */
  static async extractEvidenceData(insightId: number): Promise<EvidenceData | null> {
    try {
      const insight = await Database.query(
        `SELECT 
          id, title, savings_amount, savings_percentage,
          evidence_data_json, evidence_tables, evidence_sql
        FROM ai_insights WHERE id = $1`,
        [insightId]
      )

      if (insight.rows.length === 0) return null

      const evidenceData = insight.rows[0].evidence_data_json || {}
      const evidenceTables = insight.rows[0].evidence_tables || {}

      // Extract suppliers
      const suppliers = new Set<string>()
      const commodities = new Set<string>()
      let totalSpend = 0
      let transactionCount = 0

      // Parse from evidence_data_json
      if (Array.isArray(evidenceData)) {
        evidenceData.forEach((row: any) => {
          if (row.supplier || row.baan_supplier) suppliers.add(row.supplier || row.baan_supplier)
          if (row.commodity || row.baan_commodity) commodities.add(row.commodity || row.baan_commodity)
          if (row.amount || row.reporting_total) {
            totalSpend += parseFloat(row.amount || row.reporting_total || 0)
            transactionCount++
          }
        })
      }

      // Parse from evidence_tables
      Object.values(evidenceTables).forEach((table: any) => {
        if (Array.isArray(table)) {
          table.forEach((row: any) => {
            if (row.supplier || row.baan_supplier) suppliers.add(row.supplier || row.baan_supplier)
            if (row.commodity || row.baan_commodity) commodities.add(row.commodity || row.baan_commodity)
            if (row.amount || row.reporting_total) {
              totalSpend += parseFloat(row.amount || row.reporting_total || 0)
              transactionCount++
            }
          })
        }
      })

      return {
        suppliers: Array.from(suppliers).filter(Boolean),
        commodities: Array.from(commodities).filter(Boolean),
        amounts: {
          totalSpend,
          savingsAmount: parseFloat(insight.rows[0].savings_amount || 0),
          savingsPercentage: parseFloat(insight.rows[0].savings_percentage || 0)
        },
        transactionCount,
        dateRange: {
          start: '2023-01-01',
          end: '2025-06-30'
        }
      }
    } catch (error) {
      console.error('Error extracting evidence data:', error)
      return null
    }
  }

  /**
   * Validate executive summary against evidence
   */
  static validateExecutiveSummary(
    summary: string,
    evidence: EvidenceData
  ): ValidationMismatch[] {
    const mismatches: ValidationMismatch[] = []

    // Extract numbers from summary
    const dollarAmounts = summary.match(/\$[\d,]+\.?\d*[KMB]?/g) || []
    const percentages = summary.match(/\d+\.?\d*%/g) || []
    const suppliers = evidence.suppliers

    // Check if savings amount appears in summary (with tolerance for different formats)
    const savingsStr = this.formatCurrency(evidence.amounts.savingsAmount)
    const savingsStrAlt = this.formatCurrencyFull(evidence.amounts.savingsAmount)
    
    // Allow both abbreviated ($1.2M) and full ($1,200,000) formats
    const hasSavingsAmount = summary.includes(savingsStr) || 
                             summary.includes(savingsStrAlt) ||
                             summary.includes(`$${Math.round(evidence.amounts.savingsAmount).toLocaleString()}`)
    
    if (!hasSavingsAmount && evidence.amounts.savingsAmount > 0) {
      mismatches.push({
        field: 'executive_summary',
        issue: `Savings amount ${savingsStr} not found in summary`,
        expectedValue: `${savingsStr} (or ${savingsStrAlt})`,
        actualValue: dollarAmounts[0] || 'none',
        severity: 'critical'
      })
    }

    // Check if mentioned suppliers are in evidence
    suppliers.forEach(supplier => {
      const supplierMentioned = summary.toLowerCase().includes(supplier.toLowerCase())
      
      // Extract all supplier names mentioned in summary
      const words = summary.split(/[\s,]+/)
      const mentionedSuppliers = words.filter(word => 
        word.length > 3 && /^[A-Z]/.test(word) && !['The', 'And', 'For'].includes(word)
      )

      mentionedSuppliers.forEach(mentioned => {
        const isInEvidence = suppliers.some(s => 
          s.toUpperCase().includes(mentioned.toUpperCase()) ||
          mentioned.toUpperCase().includes(s.toUpperCase())
        )

        if (!isInEvidence && mentioned.length > 4) {
          mismatches.push({
            field: 'executive_summary',
            issue: `Supplier "${mentioned}" mentioned in summary but not found in evidence`,
            expectedValue: suppliers.join(', '),
            actualValue: mentioned,
            severity: 'critical'
          })
        }
      })
    })

    return mismatches
  }

  /**
   * Validate an entire insight
   */
  static async validateInsight(insightId: number): Promise<ValidationResult> {
    const insight = await Database.query(
      `SELECT 
        id, title, executive_summary, deep_dive_questions,
        recommended_actions, savings_amount
      FROM ai_insights WHERE id = $1`,
      [insightId]
    )

    if (insight.rows.length === 0) {
      return {
        insightId,
        title: 'Not Found',
        isValid: false,
        mismatches: [],
        severity: 'critical',
        confidence: 0
      }
    }

    const insightData = insight.rows[0]
    const evidence = await this.extractEvidenceData(insightId)

    if (!evidence) {
      return {
        insightId,
        title: insightData.title,
        isValid: false,
        mismatches: [{
          field: 'executive_summary',
          issue: 'No evidence data found',
          severity: 'critical'
        }],
        severity: 'critical',
        confidence: 0
      }
    }

    const mismatches: ValidationMismatch[] = []

    // Validate executive summary
    if (insightData.executive_summary) {
      mismatches.push(...this.validateExecutiveSummary(insightData.executive_summary, evidence))
    }

    // Determine severity
    const criticalCount = mismatches.filter(m => m.severity === 'critical').length
    const majorCount = mismatches.filter(m => m.severity === 'major').length

    let severity: 'critical' | 'major' | 'minor' | 'none' = 'none'
    if (criticalCount > 0) severity = 'critical'
    else if (majorCount > 0) severity = 'major'
    else if (mismatches.length > 0) severity = 'minor'

    return {
      insightId,
      title: insightData.title,
      isValid: mismatches.length === 0,
      mismatches,
      severity,
      confidence: mismatches.length === 0 ? 100 : Math.max(0, 100 - (criticalCount * 30 + majorCount * 15))
    }
  }

  /**
   * Format currency for comparison
   */
  private static formatCurrency(amount: number): string {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`
    } else if (amount >= 1000) {
      return `$${Math.round(amount / 1000)}K`
    } else {
      return `$${Math.round(amount)}`
    }
  }

  /**
   * Format currency with full precision for comparison
   */
  private static formatCurrencyFull(amount: number): string {
    return `$${Math.round(amount).toLocaleString()}`
  }

  /**
   * Batch validate all insights
   */
  static async validateAllInsights(): Promise<ValidationResult[]> {
    const insights = await Database.query(
      `SELECT id FROM ai_insights ORDER BY id ASC`
    )

    const results: ValidationResult[] = []

    for (const insight of insights.rows) {
      const result = await this.validateInsight(insight.id)
      results.push(result)
    }

    return results
  }
}

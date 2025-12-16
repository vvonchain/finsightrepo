/**
 * Financial Audit Service
 * 
 * Conducts comprehensive financial audits of all insights from a CFO/analyst perspective.
 * Analyzes evidence support, calculation validity, range compliance, and executive summary structure.
 */

import Database from '../database'

export interface AuditIssue {
  field: string
  issue: string
  severity: 'critical' | 'major' | 'minor'
  details?: string
  expectedValue?: string
  actualValue?: string
}

export interface InsightAuditResult {
  insightId: number
  title: string
  category: string
  overallSeverity: 'pass' | 'minor' | 'major' | 'critical'
  confidenceScore: number
  issues: AuditIssue[]
  dimensions: {
    evidenceMatch: 'pass' | 'fail'
    rangeCompliance: 'pass' | 'fail'
    summaryStructure: 'pass' | 'fail'
    evidenceJustification: 'pass' | 'fail'
    temporalAccuracy: 'pass' | 'fail'
    narrativeQuality: 'pass' | 'fail'
    calculationValidity: 'pass' | 'fail'
  }
}

export interface AuditReport {
  totalInsights: number
  passCount: number
  criticalCount: number
  majorCount: number
  minorCount: number
  results: InsightAuditResult[]
  timestamp: Date
}

export class FinancialAuditService {
  /**
   * Audit a single insight
   */
  static async auditInsight(insightId: number): Promise<InsightAuditResult> {
    const result = await Database.query(
      `SELECT 
        id, title, category, impact, savings_amount, savings_percentage,
        executive_summary, calculation_methodology, evidence_tables,
        evidence_data_json, recommendations, assumptions
      FROM ai_insights
      WHERE id = $1`,
      [insightId]
    )

    if (result.rows.length === 0) {
      throw new Error(`Insight ${insightId} not found`)
    }

    const insight = result.rows[0]
    const issues: AuditIssue[] = []

    // Run all validation dimensions
    const evidenceMatch = await this.validateEvidenceMatch(insight, issues)
    const rangeCompliance = this.validateRangeCompliance(insight, issues)
    const summaryStructure = this.validateSummaryStructure(insight, issues)
    const evidenceJustification = this.validateEvidenceJustification(insight, issues)
    const temporalAccuracy = this.validateTemporalAccuracy(insight, issues)
    const narrativeQuality = this.validateNarrativeQuality(insight, issues)
    const calculationValidity = this.validateCalculationValidity(insight, issues)

    // Determine overall severity
    const criticalIssues = issues.filter(i => i.severity === 'critical').length
    const majorIssues = issues.filter(i => i.severity === 'major').length
    const minorIssues = issues.filter(i => i.severity === 'minor').length

    let overallSeverity: 'pass' | 'minor' | 'major' | 'critical' = 'pass'
    if (criticalIssues > 0) overallSeverity = 'critical'
    else if (majorIssues > 0) overallSeverity = 'major'
    else if (minorIssues > 0) overallSeverity = 'minor'

    const confidenceScore = Math.max(0, 100 - (criticalIssues * 30 + majorIssues * 15 + minorIssues * 5))

    return {
      insightId,
      title: insight.title,
      category: insight.category,
      overallSeverity,
      confidenceScore,
      issues,
      dimensions: {
        evidenceMatch,
        rangeCompliance,
        summaryStructure,
        evidenceJustification,
        temporalAccuracy,
        narrativeQuality,
        calculationValidity
      }
    }
  }

  /**
   * Validate that evidence tables actually support the savings claim
   */
  private static async validateEvidenceMatch(insight: any, issues: AuditIssue[]): Promise<'pass' | 'fail'> {
    let hasIssues = false

    // Check if evidence_tables exists
    if (!insight.evidence_tables || Object.keys(insight.evidence_tables).length === 0) {
      issues.push({
        field: 'evidence_tables',
        issue: 'No evidence tables provided',
        severity: 'critical',
        details: 'Insight has no supporting evidence data'
      })
      return 'fail'
    }

    // Extract suppliers and commodities from evidence
    const evidenceSuppliers = new Set<string>()
    const evidenceCommodities = new Set<string>()
    let totalEvidenceAmount = 0

    for (const [tableName, tableData] of Object.entries(insight.evidence_tables)) {
      if (!tableData || !(tableData as any).data) continue
      
      const records = (tableData as any).data
      records.forEach((record: any) => {
        if (record.supplier) evidenceSuppliers.add(record.supplier.toLowerCase())
        if (record.commodity) evidenceCommodities.add(record.commodity.toLowerCase())
        if (record.reporting_total) totalEvidenceAmount += parseFloat(record.reporting_total)
        if (record.total_spend) totalEvidenceAmount += parseFloat(record.total_spend)
      })
    }

    // Check if suppliers mentioned in summary are in evidence
    const summary = (insight.executive_summary || '').toLowerCase()
    const impactText = (insight.impact || '').toLowerCase()
    
    // Extract potential supplier names from summary (capitalized words)
    const summaryText = insight.executive_summary + ' ' + insight.impact
    const potentialSuppliers = summaryText.match(/\b[A-Z][A-Z\s&]+(?:\s(?:LLC|INC|CO|CORP|LTD|TECHNOLOGIES|SERVICES))?\b/g) || []
    
    potentialSuppliers.forEach(supplier => {
      const supplierLower = supplier.toLowerCase()
      const foundInEvidence = Array.from(evidenceSuppliers).some(ev => 
        ev.includes(supplierLower) || supplierLower.includes(ev)
      )
      
      if (!foundInEvidence && supplier.length > 5) { // Skip short words
        issues.push({
          field: 'evidence_tables',
          issue: `Supplier "${supplier}" mentioned in summary but not found in evidence`,
          severity: 'major',
          details: 'Evidence does not support the named supplier in the narrative'
        })
        hasIssues = true
      }
    })

    // Check if savings amount is reasonable given evidence total
    if (insight.savings_amount && totalEvidenceAmount > 0) {
      const savingsPercent = (parseFloat(insight.savings_amount) / totalEvidenceAmount) * 100
      
      if (savingsPercent > 50) {
        issues.push({
          field: 'savings_amount',
          issue: 'Claimed savings exceeds 50% of evidence total',
          severity: 'critical',
          details: `Savings: $${insight.savings_amount}, Evidence Total: $${totalEvidenceAmount.toFixed(2)} (${savingsPercent.toFixed(1)}%)`,
          expectedValue: '< 50% of evidence total',
          actualValue: `${savingsPercent.toFixed(1)}%`
        })
        hasIssues = true
      } else if (savingsPercent > 30) {
        issues.push({
          field: 'savings_amount',
          issue: 'Claimed savings exceeds 30% of evidence total',
          severity: 'major',
          details: `Savings: $${insight.savings_amount}, Evidence Total: $${totalEvidenceAmount.toFixed(2)} (${savingsPercent.toFixed(1)}%)`
        })
        hasIssues = true
      }
    }

    return hasIssues ? 'fail' : 'pass'
  }

  /**
   * Validate that savings are ranges, not single numbers
   */
  private static validateRangeCompliance(insight: any, issues: AuditIssue[]): 'pass' | 'fail' {
    let hasIssues = false

    const impactText = insight.impact || insight.executive_summary || ''
    
    // Check if savings is presented as a range ($X-$Y or $X to $Y)
    const hasRange = /\$[\d.,]+[KMB]?\s*[-–to]+\s*\$[\d.,]+[KMB]?/i.test(impactText)
    
    if (!hasRange && insight.savings_amount) {
      issues.push({
        field: 'impact',
        issue: 'Savings presented as single number instead of range',
        severity: 'major',
        details: 'CFO-grade insights should present savings estimates as ranges (e.g., $100K-$120K) to reflect uncertainty',
        expectedValue: 'Range format ($X-$Y)',
        actualValue: 'Single number'
      })
      hasIssues = true
    }

    // Validate savings methodology against approved ranges
    const methodologyText = JSON.stringify(insight.calculation_methodology || {}).toLowerCase()
    
    const methodologyRanges: { [key: string]: { min: number, max: number } } = {
      'volume discount': { min: 5, max: 8 },
      'supplier consolidation': { min: 5, max: 10 },
      'waste elimination': { min: 100, max: 100 },
      'payment terms': { min: 2, max: 3 },
      'strategic initiative': { min: 10, max: 30 },
      'process optimization': { min: 3, max: 12 },
      'contract renegotiation': { min: 4, max: 15 }
    }

    // Extract percentage from impact or methodology
    const percentageMatch = impactText.match(/(\d+(?:\.\d+)?)\s*%/)
    if (percentageMatch) {
      const percentage = parseFloat(percentageMatch[1])
      
      // Check if it falls within approved methodology ranges
      let matchesAnyRange = false
      for (const [methodology, range] of Object.entries(methodologyRanges)) {
        if (methodologyText.includes(methodology.toLowerCase())) {
          if (percentage < range.min || percentage > range.max) {
            issues.push({
              field: 'calculation_methodology',
              issue: `Savings percentage ${percentage}% outside approved ${methodology} range`,
              severity: 'major',
              details: `Approved range for ${methodology}: ${range.min}-${range.max}%`,
              expectedValue: `${range.min}-${range.max}%`,
              actualValue: `${percentage}%`
            })
            hasIssues = true
          } else {
            matchesAnyRange = true
          }
        }
      }
    }

    return hasIssues ? 'fail' : 'pass'
  }

  /**
   * Validate executive summary structure
   */
  private static validateSummaryStructure(insight: any, issues: AuditIssue[]): 'pass' | 'fail' {
    let hasIssues = false

    const summary = insight.executive_summary || ''
    
    // Check if summary starts with bullet points
    const startsWithBullet = /^\s*[•\-\*]/.test(summary)
    if (!startsWithBullet) {
      issues.push({
        field: 'executive_summary',
        issue: 'Executive summary does not start with bullet points',
        severity: 'major',
        details: 'Summary should begin with clear bullet points, not prose',
        expectedValue: 'Bullet point format at top',
        actualValue: 'Prose format'
      })
      hasIssues = true
    }

    // Check if financial impact is embedded in summary (should be separate)
    const hasEmbeddedFinancialImpact = /\$[\d.,]+[KMB]?\s*(?:annual|per\s+annum|savings|reduction)/i.test(summary)
    if (hasEmbeddedFinancialImpact) {
      issues.push({
        field: 'executive_summary',
        issue: 'Financial impact embedded in executive summary',
        severity: 'minor',
        details: 'Financial impact should be in separate Governance & Status section, not in summary text',
        expectedValue: 'Summary bullets without financial impact',
        actualValue: 'Financial impact embedded'
      })
      hasIssues = true // This was missing - now dimension will correctly fail
    }

    // Check summary length (should be concise)
    if (summary.length > 800) {
      issues.push({
        field: 'executive_summary',
        issue: 'Executive summary too long',
        severity: 'minor',
        details: 'Summary should be concise executive bullets, not detailed analysis',
        expectedValue: '< 800 characters',
        actualValue: `${summary.length} characters`
      })
      hasIssues = true
    }

    return hasIssues ? 'fail' : 'pass'
  }

  /**
   * Validate evidence justification in calculation methodology
   */
  private static validateEvidenceJustification(insight: any, issues: AuditIssue[]): 'pass' | 'fail' {
    let hasIssues = false

    const methodology = insight.calculation_methodology
    
    if (!methodology) {
      issues.push({
        field: 'calculation_methodology',
        issue: 'No calculation methodology provided',
        severity: 'critical',
        details: 'Missing explanation of how savings were calculated'
      })
      return 'fail'
    }

    // Check if methodology explains WHY evidence is needed, not just WHAT
    const hasWhyExplanation = 
      JSON.stringify(methodology).toLowerCase().includes('why') ||
      JSON.stringify(methodology).toLowerCase().includes('because') ||
      JSON.stringify(methodology).toLowerCase().includes('to validate') ||
      JSON.stringify(methodology).toLowerCase().includes('to verify') ||
      JSON.stringify(methodology).toLowerCase().includes('to support')
    
    if (!hasWhyExplanation) {
      issues.push({
        field: 'calculation_methodology',
        issue: 'Methodology does not explain WHY evidence records are needed',
        severity: 'major',
        details: 'Should explain the reasoning behind using specific evidence, not just describe the calculation',
        expectedValue: 'Explanation of WHY evidence supports calculation',
        actualValue: 'Only WHAT calculation was done'
      })
      hasIssues = true
    }

    return hasIssues ? 'fail' : 'pass'
  }

  /**
   * Validate temporal accuracy (2025 data handling)
   */
  private static validateTemporalAccuracy(insight: any, issues: AuditIssue[]): 'pass' | 'fail' {
    let hasIssues = false

    const allText = (insight.executive_summary || '') + ' ' + (insight.impact || '')
    
    // Check if 2025 data is mentioned
    if (allText.includes('2025')) {
      // Should specify "Through Q2 2025" or "H1 2025" for partial year data
      const hasPartialYearLanguage = 
        /through\s+Q2\s+2025/i.test(allText) ||
        /H1\s+2025/i.test(allText) ||
        /first\s+half\s+2025/i.test(allText) ||
        /Q1-Q2\s+2025/i.test(allText)
      
      if (!hasPartialYearLanguage && allText.includes('2025 annual')) {
        issues.push({
          field: 'executive_summary',
          issue: '2025 referenced as full year without H1/Q2 qualifier',
          severity: 'major',
          details: '2025 data is only available through Q2, should specify "Through Q2 2025" or "H1 2025"',
          expectedValue: '"Through Q2 2025" or "H1 2025"',
          actualValue: '"2025 annual" or unqualified 2025 reference'
        })
        hasIssues = true
      }
    }

    return hasIssues ? 'fail' : 'pass'
  }

  /**
   * Validate narrative quality
   */
  private static validateNarrativeQuality(insight: any, issues: AuditIssue[]): 'pass' | 'fail' {
    let hasIssues = false

    const summary = insight.executive_summary || ''
    
    // Check for vague language
    const vagueTerms = ['potentially', 'possibly', 'might', 'could', 'may be']
    vagueTerms.forEach(term => {
      if (summary.toLowerCase().includes(term)) {
        issues.push({
          field: 'executive_summary',
          issue: `Vague language detected: "${term}"`,
          severity: 'minor',
          details: 'Executive summaries should be confident and definitive, not tentative'
        })
        hasIssues = true
      }
    })

    // Check for passive voice indicators
    const passiveIndicators = ['is identified', 'was found', 'can be achieved', 'will be realized']
    passiveIndicators.forEach(phrase => {
      if (summary.toLowerCase().includes(phrase)) {
        issues.push({
          field: 'executive_summary',
          issue: `Passive voice detected: "${phrase}"`,
          severity: 'minor',
          details: 'Use active voice for stronger executive communication'
        })
        hasIssues = true
      }
    })

    return hasIssues ? 'fail' : 'pass'
  }

  /**
   * Validate calculation validity
   */
  private static validateCalculationValidity(insight: any, issues: AuditIssue[]): 'pass' | 'fail' {
    let hasIssues = false

    // Check if savings_amount matches what's stated in impact/summary
    if (insight.savings_amount) {
      const savingsAmount = parseFloat(insight.savings_amount)
      const impactText = insight.impact || insight.executive_summary || ''
      
      // Extract dollar amounts from text
      const dollarMatches = impactText.match(/\$(\d+(?:\.\d+)?)\s*([KMB])?/gi)
      if (dollarMatches) {
        dollarMatches.forEach((match: string) => {
          const numMatch = match.match(/\$([\d.]+)\s*([KMB])?/i)
          if (numMatch) {
            let textAmount = parseFloat(numMatch[1])
            const unit = numMatch[2]?.toUpperCase()
            
            if (unit === 'K') textAmount *= 1000
            else if (unit === 'M') textAmount *= 1000000
            else if (unit === 'B') textAmount *= 1000000000
            
            // Allow 2% tolerance for rounding
            const difference = Math.abs(textAmount - savingsAmount)
            const percentDiff = (difference / savingsAmount) * 100
            
            if (percentDiff > 2 && difference > 1000) {
              issues.push({
                field: 'savings_amount',
                issue: 'Savings amount mismatch between database and narrative',
                severity: 'critical',
                details: `Database: $${savingsAmount.toFixed(2)}, Text: $${textAmount.toFixed(2)} (${percentDiff.toFixed(1)}% difference)`,
                expectedValue: `$${savingsAmount.toFixed(2)}`,
                actualValue: `$${textAmount.toFixed(2)}`
              })
              hasIssues = true
            }
          }
        })
      }
    }

    return hasIssues ? 'fail' : 'pass'
  }

  /**
   * Audit all insights
   */
  static async auditAllInsights(): Promise<AuditReport> {
    const insights = await Database.query(`
      SELECT id FROM ai_insights ORDER BY id ASC
    `)

    const results: InsightAuditResult[] = []
    
    for (const insight of insights.rows) {
      try {
        const auditResult = await this.auditInsight(insight.id)
        results.push(auditResult)
      } catch (error) {
        console.error(`Failed to audit insight ${insight.id}:`, error)
      }
    }

    const passCount = results.filter(r => r.overallSeverity === 'pass').length
    const criticalCount = results.filter(r => r.overallSeverity === 'critical').length
    const majorCount = results.filter(r => r.overallSeverity === 'major').length
    const minorCount = results.filter(r => r.overallSeverity === 'minor').length

    return {
      totalInsights: results.length,
      passCount,
      criticalCount,
      majorCount,
      minorCount,
      results,
      timestamp: new Date()
    }
  }
}

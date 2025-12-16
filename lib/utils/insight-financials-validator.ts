/**
 * Insight Financials Validator - ENHANCED
 * 
 * PHASE 1A: Resolves critical issues:
 * #2, #8, #13, #17, #20, #25, #27, #33 - Savings/baseline reconciliation
 * #10, #23 - Confidence metric validation
 * 
 * Validates insight financial data integrity before PDF/export generation
 * Prevents $0 savings bugs by ensuring data is populated
 */

export interface FinancialValidation {
  isValid: boolean
  warnings: string[]
  errors: string[]
  hasSavingsAmount: boolean
  hasSavingsBounds: boolean
  hasBaseline: boolean
}

export interface FinancialIssue {
  type: 'savings_baseline_mismatch' | 'confidence_invalid' | 'spend_discrepancy' | 'negative_value' | 'calculation_error'
  severity: 'critical' | 'warning' | 'info'
  field: string
  message: string
  reportedValue: number | null
  expectedValue: number | null
  variancePercent: number | null
}

export interface FinancialReconciliation {
  field: string
  originalValue: number
  reconciledValue: number
  reason: string
}

export interface EnhancedFinancialValidation extends FinancialValidation {
  score: number
  issues: FinancialIssue[]
  reconciliations: FinancialReconciliation[]
}

const VARIANCE_THRESHOLD_PERCENT = 0.5
const MIN_CONFIDENCE = 0
const MAX_CONFIDENCE = 100

export class InsightFinancialsValidator {
  static validate(insight: any): FinancialValidation {
    const warnings: string[] = []
    const errors: string[] = []
    
    const savingsAmount = parseFloat(insight.savings_amount?.toString() || '0')
    const hasSavingsAmount = savingsAmount > 0
    if (!hasSavingsAmount) {
      warnings.push('savings_amount is null, zero, or missing')
    }
    
    const lowerBound = parseFloat(insight.savings_lower_bound?.toString() || '0')
    const upperBound = parseFloat(insight.savings_upper_bound?.toString() || '0')
    const hasSavingsBounds = lowerBound > 0 && upperBound > 0
    if (!hasSavingsBounds) {
      warnings.push('savings_lower_bound or savings_upper_bound missing')
    }
    
    const baseline = parseFloat(insight.annualized_baseline?.toString() || '0')
    const hasBaseline = baseline > 0
    if (!hasBaseline) {
      warnings.push('annualized_baseline is null, zero, or missing')
    }
    
    if (!hasSavingsAmount && !hasSavingsBounds) {
      errors.push('CRITICAL: No valid savings data - both savings_amount and bounds are missing')
    }
    
    return {
      isValid: errors.length === 0,
      warnings,
      errors,
      hasSavingsAmount,
      hasSavingsBounds,
      hasBaseline
    }
  }
  
  /**
   * Enhanced validation with reconciliation support
   * Addresses issues #2, #8, #10, #13, #17, #20, #23, #25, #27, #33
   */
  static validateEnhanced(insight: any): EnhancedFinancialValidation {
    const basicValidation = this.validate(insight)
    const issues: FinancialIssue[] = []
    const reconciliations: FinancialReconciliation[] = []
    
    const savingsAmount = parseFloat(insight.savings_amount?.toString() || '0')
    const baseline = parseFloat(insight.annualized_baseline?.toString() || '0')
    const confidence = parseFloat(insight.confidence?.toString() || '0')
    const eligibleSpend = parseFloat(insight.eligible_spend?.toString() || '0')
    
    // 1. Validate savings vs baseline relationship
    if (savingsAmount > 0 && baseline > 0) {
      const savingsPercent = (savingsAmount / baseline) * 100
      
      if (savingsAmount > baseline) {
        issues.push({
          type: 'savings_baseline_mismatch',
          severity: 'critical',
          field: 'savingsAmount',
          message: `Savings ($${formatCurrency(savingsAmount)}) exceeds baseline ($${formatCurrency(baseline)}) - impossible`,
          reportedValue: savingsAmount,
          expectedValue: baseline * 0.2,
          variancePercent: ((savingsAmount - baseline) / baseline) * 100
        })
        reconciliations.push({
          field: 'savings_amount',
          originalValue: savingsAmount,
          reconciledValue: baseline * 0.2,
          reason: 'Capped savings at 20% of baseline (exceeded baseline)'
        })
      } else if (savingsPercent > 50) {
        issues.push({
          type: 'savings_baseline_mismatch',
          severity: 'warning',
          field: 'savingsAmount',
          message: `Savings (${savingsPercent.toFixed(1)}%) exceeds 50% of baseline - verify calculation`,
          reportedValue: savingsAmount,
          expectedValue: null,
          variancePercent: savingsPercent
        })
      }
    }
    
    // 2. Validate confidence metric
    if (confidence < MIN_CONFIDENCE || confidence > MAX_CONFIDENCE) {
      issues.push({
        type: 'confidence_invalid',
        severity: 'critical',
        field: 'confidence',
        message: `Confidence ${confidence}% outside valid range (${MIN_CONFIDENCE}-${MAX_CONFIDENCE}%)`,
        reportedValue: confidence,
        expectedValue: Math.max(MIN_CONFIDENCE, Math.min(MAX_CONFIDENCE, confidence)),
        variancePercent: null
      })
      reconciliations.push({
        field: 'confidence',
        originalValue: confidence,
        reconciledValue: Math.max(MIN_CONFIDENCE, Math.min(MAX_CONFIDENCE, confidence)),
        reason: 'Clamped confidence to valid range'
      })
    }
    
    // 3. Cross-field audit: eligible spend vs baseline (Issue #27)
    if (eligibleSpend > 0 && baseline > 0) {
      const variance = Math.abs(eligibleSpend - baseline)
      const variancePercent = (variance / Math.max(eligibleSpend, baseline)) * 100
      
      if (variancePercent > 50) {
        issues.push({
          type: 'spend_discrepancy',
          severity: 'critical',
          field: 'eligibleSpend vs baseline',
          message: `Eligible spend ($${formatCurrency(eligibleSpend)}) differs ${variancePercent.toFixed(1)}% from baseline ($${formatCurrency(baseline)})`,
          reportedValue: eligibleSpend,
          expectedValue: baseline,
          variancePercent
        })
      }
    }
    
    // 4. Check for negative values
    if (savingsAmount < 0) {
      issues.push({
        type: 'negative_value',
        severity: 'critical',
        field: 'savings_amount',
        message: `Negative savings amount: $${formatCurrency(savingsAmount)}`,
        reportedValue: savingsAmount,
        expectedValue: Math.abs(savingsAmount),
        variancePercent: null
      })
      reconciliations.push({
        field: 'savings_amount',
        originalValue: savingsAmount,
        reconciledValue: Math.abs(savingsAmount),
        reason: 'Converted negative to absolute value'
      })
    }
    
    // Calculate score
    const criticalCount = issues.filter(i => i.severity === 'critical').length
    const warningCount = issues.filter(i => i.severity === 'warning').length
    const score = Math.max(0, 100 - (criticalCount * 20) - (warningCount * 5))
    
    return {
      ...basicValidation,
      isValid: basicValidation.isValid && criticalCount === 0,
      score,
      issues,
      reconciliations
    }
  }
  
  /**
   * Auto-reconcile and return corrected insight data
   */
  static reconcile(insight: any): any {
    const validation = this.validateEnhanced(insight)
    const reconciled = { ...insight }
    
    for (const rec of validation.reconciliations) {
      reconciled[rec.field] = rec.reconciledValue
    }
    
    return reconciled
  }
  
  static logValidation(insightId: number, validation: FinancialValidation): void {
    if (validation.warnings.length > 0) {
      console.warn(`[Insight ${insightId}] Financial validation warnings:`, validation.warnings)
    }
    if (validation.errors.length > 0) {
      console.error(`[Insight ${insightId}] Financial validation errors:`, validation.errors)
    }
  }
  
  /**
   * Generate markdown report of validation results
   */
  static generateReport(insightId: number, validation: EnhancedFinancialValidation): string {
    const lines: string[] = []
    lines.push(`## Financial Validation: Insight #${insightId}`)
    lines.push('')
    lines.push(`**Score:** ${validation.score}/100 | **Status:** ${validation.isValid ? '✅ Valid' : '❌ Issues Found'}`)
    lines.push('')
    
    if (validation.issues.length > 0) {
      lines.push('### Issues')
      const critical = validation.issues.filter(i => i.severity === 'critical')
      const warning = validation.issues.filter(i => i.severity === 'warning')
      
      if (critical.length > 0) {
        lines.push('**Critical:**')
        critical.forEach(i => lines.push(`- ${i.message}`))
      }
      if (warning.length > 0) {
        lines.push('**Warnings:**')
        warning.forEach(i => lines.push(`- ${i.message}`))
      }
      lines.push('')
    }
    
    if (validation.reconciliations.length > 0) {
      lines.push('### Reconciliations')
      validation.reconciliations.forEach(r => {
        lines.push(`- **${r.field}:** $${formatCurrency(r.originalValue)} → $${formatCurrency(r.reconciledValue)} (${r.reason})`)
      })
    }
    
    return lines.join('\n')
  }
}

function formatCurrency(amount: number): string {
  return Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

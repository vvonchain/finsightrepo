export interface InsightFinancialValidation {
  isValid: boolean
  issues: string[]
  warnings: string[]
}

interface FinancialInsight {
  id?: number | string
  savings_amount?: number | string | null
  savings_lower_bound?: number | string | null
  savings_upper_bound?: number | string | null
}

export function validateInsightFinancials(
  insight: FinancialInsight
): InsightFinancialValidation {
  const result: InsightFinancialValidation = {
    isValid: true,
    issues: [],
    warnings: [],
  }

  const savingsAmount = parseFloat(insight.savings_amount?.toString() || '0')
  const lowerBound = parseFloat(insight.savings_lower_bound?.toString() || '0')
  const upperBound = parseFloat(insight.savings_upper_bound?.toString() || '0')

  if (lowerBound === 0 && upperBound === 0) {
    return result
  }

  if (savingsAmount < lowerBound) {
    result.isValid = false
    result.issues.push('AMOUNT_TOO_LOW')
    result.warnings.push(
      `savings_amount ($${savingsAmount.toLocaleString()}) is below lower_bound ($${lowerBound.toLocaleString()})`
    )
  }

  if (savingsAmount > upperBound) {
    result.isValid = false
    result.issues.push('AMOUNT_TOO_HIGH')
    result.warnings.push(
      `savings_amount ($${savingsAmount.toLocaleString()}) is above upper_bound ($${upperBound.toLocaleString()})`
    )
  }

  return result
}

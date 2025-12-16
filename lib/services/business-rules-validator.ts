/**
 * Business Rules Validator
 * 
 * Validates cost savings insights against approved calculation methodologies
 * and business rules. This is the pre-validation layer that runs BEFORE
 * insight generation to ensure all claims follow CFO-approved ranges.
 */

export type MethodologyType = 
  | 'volume_discount'
  | 'supplier_consolidation'
  | 'waste_elimination'
  | 'payment_terms'
  | 'strategic_initiative'
  | 'process_optimization'
  | 'contract_renegotiation'
  | 'other'

export interface BusinessRule {
  methodology: MethodologyType
  minPercentage: number
  maxPercentage: number
  description: string
  examples: string[]
  typical: number
}

export interface ValidationResult {
  isValid: boolean
  confidence: number // 0-100
  methodology: MethodologyType | null
  detectedPercentage: number | null
  appliedRule: BusinessRule | null
  issues: string[]
  recommendations: string[]
  adjustedSavings?: number
}

/**
 * CFO-Approved Business Rules
 * Based on historical data and industry benchmarks
 */
export const BUSINESS_RULES: Record<MethodologyType, BusinessRule> = {
  volume_discount: {
    methodology: 'volume_discount',
    minPercentage: 5,
    maxPercentage: 8,
    typical: 6.5,
    description: 'Volume-based purchasing discounts from increased order quantities',
    examples: [
      'Consolidating multiple small orders into bulk purchases',
      'Annual volume commitments for tier pricing',
      'Multi-year contracts with volume escalators'
    ]
  },
  supplier_consolidation: {
    methodology: 'supplier_consolidation',
    minPercentage: 5,
    maxPercentage: 10,
    typical: 7.5,
    description: 'Savings from reducing supplier count and increasing spend per supplier',
    examples: [
      'Moving from 5 suppliers to 2 for same commodity',
      'Single-sourcing non-critical items',
      'Preferred supplier programs with volume commitments'
    ]
  },
  waste_elimination: {
    methodology: 'waste_elimination',
    minPercentage: 100,
    maxPercentage: 100,
    typical: 100,
    description: 'Complete elimination of unnecessary spending or redundant costs',
    examples: [
      'Canceling unused software licenses',
      'Eliminating duplicate vendor accounts',
      'Stopping obsolete service contracts'
    ]
  },
  payment_terms: {
    methodology: 'payment_terms',
    minPercentage: 0.5,
    maxPercentage: 1.5,
    typical: 1,
    description: 'Early payment discount capture optimization',
    examples: [
      'Capturing early payment discounts consistently',
      'Optimizing payment timing for maximum discount capture',
      'Improving discount capture rate from current levels'
    ]
  },
  strategic_initiative: {
    methodology: 'strategic_initiative',
    minPercentage: 10,
    maxPercentage: 30,
    typical: 20,
    description: 'Major strategic changes requiring significant organizational effort',
    examples: [
      'Switching to low-cost country sourcing',
      'Insourcing previously outsourced services',
      'Major process reengineering initiatives'
    ]
  },
  process_optimization: {
    methodology: 'process_optimization',
    minPercentage: 3,
    maxPercentage: 12,
    typical: 7,
    description: 'Efficiency improvements in procurement or operational processes',
    examples: [
      'Automating manual approval workflows',
      'Implementing e-procurement systems',
      'Standardizing purchase specifications'
    ]
  },
  contract_renegotiation: {
    methodology: 'contract_renegotiation',
    minPercentage: 4,
    maxPercentage: 15,
    typical: 8,
    description: 'Savings from renegotiating existing supplier contracts',
    examples: [
      'Market price adjustments based on commodity trends',
      'Competitive bidding for contract renewal',
      'Performance-based pricing adjustments'
    ]
  },
  other: {
    methodology: 'other',
    minPercentage: 0,
    maxPercentage: 50,
    typical: 10,
    description: 'Other methodologies not covered by standard rules',
    examples: [
      'Custom approaches requiring case-by-case review',
      'Novel cost reduction strategies',
      'Industry-specific opportunities'
    ]
  }
}

/**
 * Detect methodology type from insight title and description
 */
export function detectMethodology(
  title: string,
  description: string
): MethodologyType {
  const text = `${title} ${description}`.toLowerCase()

  const keywords: Record<MethodologyType, string[]> = {
    volume_discount: ['volume', 'bulk', 'quantity', 'tier pricing', 'volume discount'],
    supplier_consolidation: ['consolidat', 'reduce suppliers', 'fewer suppliers', 'single source'],
    waste_elimination: ['eliminat', 'cancel', 'unused', 'redundant', 'obsolete'],
    payment_terms: ['payment', 'early pay', 'discount', '2/10', 'net 30'],
    strategic_initiative: ['strategic', 'insourc', 'offshore', 'low-cost country', 'major change'],
    process_optimization: ['process', 'automat', 'efficiency', 'workflow', 'e-procurement'],
    contract_renegotiation: ['renegotiat', 'contract renewal', 'bid', 'market price'],
    other: []
  }

  for (const [methodology, terms] of Object.entries(keywords)) {
    if (terms.some(term => text.includes(term))) {
      return methodology as MethodologyType
    }
  }

  return 'other'
}

/**
 * Extract percentage from savings amount and baseline spend
 */
export function calculateSavingsPercentage(
  savingsAmount: number,
  baselineSpend: number
): number {
  if (!baselineSpend || baselineSpend === 0) return 0
  return (savingsAmount / baselineSpend) * 100
}

/**
 * Validate an insight against business rules
 */
export function validateInsight(params: {
  title: string
  description: string
  savingsAmount: number
  baselineSpend: number
  suggestedMethodology?: MethodologyType
}): ValidationResult {
  const { title, description, savingsAmount, baselineSpend, suggestedMethodology } = params

  const issues: string[] = []
  const recommendations: string[] = []

  // Detect methodology
  const detectedMethodology = suggestedMethodology || detectMethodology(title, description)
  const rule = BUSINESS_RULES[detectedMethodology]

  // Calculate percentage
  const percentage = calculateSavingsPercentage(savingsAmount, baselineSpend)

  // Validate percentage against rule
  let confidence = 100
  let isValid = true
  let adjustedSavings: number | undefined

  if (percentage < rule.minPercentage) {
    isValid = false
    confidence -= 30
    issues.push(
      `Savings percentage (${percentage.toFixed(1)}%) is below approved minimum (${rule.minPercentage}%) for ${rule.methodology}`
    )
    recommendations.push(
      `Consider using conservative estimate of ${rule.minPercentage}% or re-classify to different methodology`
    )
    adjustedSavings = baselineSpend * (rule.minPercentage / 100)
  } else if (percentage > rule.maxPercentage) {
    isValid = false
    confidence -= 40
    issues.push(
      `Savings percentage (${percentage.toFixed(1)}%) exceeds approved maximum (${rule.maxPercentage}%) for ${rule.methodology}`
    )
    recommendations.push(
      `Cap savings at ${rule.maxPercentage}% ($${Math.round(baselineSpend * (rule.maxPercentage / 100)).toLocaleString()}) or provide exceptional justification`
    )
    adjustedSavings = baselineSpend * (rule.maxPercentage / 100)
  } else {
    // Within range - calculate confidence based on proximity to typical
    const distanceFromTypical = Math.abs(percentage - rule.typical)
    const rangeSize = rule.maxPercentage - rule.minPercentage
    
    // Handle edge case where min === max (e.g., waste elimination at 100%)
    if (rangeSize === 0) {
      confidence = 100
    } else {
      const normalizedDistance = distanceFromTypical / rangeSize
      confidence = Math.max(70, 100 - Math.round(normalizedDistance * 30))
    }
  }

  // Additional validations
  if (!baselineSpend || baselineSpend <= 0) {
    isValid = false
    confidence = 0
    issues.push('Baseline spend is missing or invalid')
    recommendations.push('Provide valid baseline spend from historical transaction data')
  }

  if (!savingsAmount || savingsAmount <= 0) {
    isValid = false
    confidence = 0
    issues.push('Savings amount is missing or invalid')
    recommendations.push('Calculate savings amount from evidence data')
  }

  return {
    isValid,
    confidence,
    methodology: detectedMethodology,
    detectedPercentage: percentage,
    appliedRule: rule,
    issues,
    recommendations,
    adjustedSavings
  }
}

/**
 * Get recommended savings amount based on conservative business rules
 */
export function getConservativeSavings(
  baselineSpend: number,
  methodology: MethodologyType,
  useMinimum: boolean = true
): number {
  const rule = BUSINESS_RULES[methodology]
  const percentage = useMinimum ? rule.minPercentage : rule.typical
  return baselineSpend * (percentage / 100)
}

/**
 * Validate multiple insights in batch
 */
export function validateInsightBatch(
  insights: Array<{
    id: string
    title: string
    description: string
    savingsAmount: number
    baselineSpend: number
  }>
): Map<string, ValidationResult> {
  const results = new Map<string, ValidationResult>()
  
  for (const insight of insights) {
    const validation = validateInsight(insight)
    results.set(insight.id, validation)
  }
  
  return results
}

/**
 * Generate business rule compliance report
 */
export function generateComplianceReport(
  validationResults: Map<string, ValidationResult>
): {
  totalInsights: number
  validCount: number
  invalidCount: number
  averageConfidence: number
  methodologyBreakdown: Record<MethodologyType, number>
  commonIssues: string[]
} {
  const results = Array.from(validationResults.values())
  const validCount = results.filter(r => r.isValid).length
  const invalidCount = results.length - validCount
  const averageConfidence = results.reduce((sum, r) => sum + r.confidence, 0) / results.length

  const methodologyBreakdown: Record<string, number> = {}
  const issueFrequency: Record<string, number> = {}

  for (const result of results) {
    if (result.methodology) {
      methodologyBreakdown[result.methodology] = (methodologyBreakdown[result.methodology] || 0) + 1
    }
    
    for (const issue of result.issues) {
      issueFrequency[issue] = (issueFrequency[issue] || 0) + 1
    }
  }

  const commonIssues = Object.entries(issueFrequency)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([issue]) => issue)

  return {
    totalInsights: results.length,
    validCount,
    invalidCount,
    averageConfidence,
    methodologyBreakdown: methodologyBreakdown as Record<MethodologyType, number>,
    commonIssues
  }
}

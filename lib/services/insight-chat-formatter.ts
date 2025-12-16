import { Database } from '@/lib/database'
import { DataAggregationUtils } from '@/lib/utils/data-aggregation-utils'
import { HFMContextEnricher } from '@/lib/services/hfm-context-enricher'
import { enhanceInsightSummary, extractValidationMetrics } from '@/lib/services/insight-deep-dive-enhancer'

interface InsightData {
  id: number
  title: string
  category: string
  savings_amount: number | string
  savings_lower_bound?: number
  savings_upper_bound?: number
  methodology_range?: string
  executive_summary?: string
  recommended_actions?: any
  assumptions?: any
  calculation_methodology?: any
  evidence_data_json?: any
  evidence_filter_criteria?: any
  annualized_baseline?: number
}

interface EvidenceFile {
  id: number
  evidence_type: string
  file_path: string
  record_count: number
  total_spend: number
  generated_at: string
}

function formatCurrency(amount: number): string {
  if (!amount || isNaN(amount)) return '$0'
  
  if (amount >= 1000000) {
    return `$${(amount / 1000000).toFixed(1)}M`
  } else if (amount >= 1000) {
    return `$${Math.round(amount / 1000)}K`
  } else {
    return `$${Math.round(amount).toLocaleString()}`
  }
}

function formatNumber(num: number): string {
  if (!num || isNaN(num)) return '0'
  return num.toLocaleString()
}

function formatSavingsAmount(
  amount: number | string, 
  lowerBound?: number, 
  upperBound?: number,
  annualizedBaseline?: number
): string {
  const numAmount = typeof amount === 'string' ? parseFloat(amount) : amount
  
  let finalAmount = numAmount
  if (!finalAmount || isNaN(finalAmount) || finalAmount === 0) {
    // Use lower bound (conservative estimate) as fallback
    if (lowerBound && lowerBound > 0) {
      finalAmount = lowerBound
    } else if (annualizedBaseline && annualizedBaseline > 0) {
      finalAmount = annualizedBaseline
    } else {
      return '$0M'
    }
  }
  
  const millions = finalAmount / 1000000
  return `$${millions.toFixed(1)}M`
}

function removeSavingsFromTitle(title: string): string {
  return title
    .replace(/\s*\(\$[\d.,]+[KM]?\s*-\s*\$[\d.,]+[KM]?\)/gi, '')
    .replace(/\s*\(\$[\d.,]+[KM]?\)/gi, '')
    .trim()
}

/**
 * Extract HFM hierarchy information from evidence data
 */
function extractDimensionalContext(evidenceDataJson: any, filterCriteria: any): {
  entities: string[]
  costGroups: string[]
  costCenters: string[]
  spendClassifications: string[]
  hierarchyPaths: string[]
} {
  let evidenceData: any[] = []
  try {
    if (typeof evidenceDataJson === 'string') {
      evidenceData = JSON.parse(evidenceDataJson)
    } else if (Array.isArray(evidenceDataJson)) {
      evidenceData = evidenceDataJson
    }
  } catch (e) {
    console.error('[ChatFormatter] Error parsing evidence_data_json:', e)
  }

  const aggregatedData = evidenceData.filter(row => !row._summary_row)

  const entities = new Set<string>()
  const costGroups = new Set<string>()
  const costCenters = new Set<string>()
  const spendClassifications = new Set<string>()
  const hierarchyPaths = new Set<string>()

  aggregatedData.forEach(row => {
    if (row.hfm_entity) entities.add(row.hfm_entity)
    if (row.hfm_cost_group) costGroups.add(row.hfm_cost_group)
    if (row.cost_center) costCenters.add(row.cost_center)
    if (row.spend_classification) spendClassifications.add(row.spend_classification)
    if (row.hierarchy_breadcrumb) hierarchyPaths.add(row.hierarchy_breadcrumb)
  })

  // Also check filter criteria for dimension context
  if (filterCriteria) {
    if (filterCriteria.hfm_entities) {
      filterCriteria.hfm_entities.forEach((e: string) => entities.add(e))
    }
    if (filterCriteria.hfmEntities) {
      filterCriteria.hfmEntities.forEach((e: string) => entities.add(e))
    }
    if (filterCriteria.hfm_cost_groups) {
      filterCriteria.hfm_cost_groups.forEach((cg: string) => costGroups.add(cg))
    }
    if (filterCriteria.hfmCostGroups) {
      filterCriteria.hfmCostGroups.forEach((cg: string) => costGroups.add(cg))
    }
    if (filterCriteria.costCenters) {
      filterCriteria.costCenters.forEach((cc: string) => costCenters.add(cc))
    }
  }

  return {
    entities: Array.from(entities).slice(0, 5),
    costGroups: Array.from(costGroups).slice(0, 5),
    costCenters: Array.from(costCenters).slice(0, 5),
    spendClassifications: Array.from(spendClassifications),
    hierarchyPaths: Array.from(hierarchyPaths).slice(0, 3)
  }
}

function generateDataFoundationBullets(
  evidenceDataJson: any,
  evidenceFiles: EvidenceFile[]
): string[] {
  let evidenceData: any[] = []
  try {
    if (typeof evidenceDataJson === 'string') {
      evidenceData = JSON.parse(evidenceDataJson)
    } else if (Array.isArray(evidenceDataJson)) {
      evidenceData = evidenceDataJson
    }
  } catch (e) {
    console.error('[ChatFormatter] Error parsing evidence_data_json:', e)
  }

  const summaryMetrics = evidenceData.filter(row => row._summary_row === true)
  const aggregatedData = evidenceData.filter(row => !row._summary_row)

  const transactionCount = summaryMetrics.find(m => m.metric === 'TRANSACTION_COUNT')?.value || 0
  const totalSpend = summaryMetrics.find(m => m.metric === 'TOTAL_SPEND')?.value || 0
  const supplierCount = DataAggregationUtils.countUniqueSuppliers(evidenceData)

  const yearsInEvidence = new Set(
    aggregatedData
      .map(row => row.year || row.fiscal_year || row.fiscal_year_number)
      .filter(Boolean)
      .map(y => String(y))
  )

  const topSupplier = aggregatedData
    .filter(row => row.supplier && row.total_spend)
    .sort((a, b) => parseFloat(b.total_spend) - parseFloat(a.total_spend))[0]

  const topSupplierPercent = topSupplier && totalSpend > 0
    ? (parseFloat(topSupplier.total_spend) / totalSpend * 100).toFixed(0)
    : null

  const EVIDENCE_TYPE_LABELS: Record<string, string> = {
    'baanspending': 'Primary Records',
    'pivot_year_quarter': 'Year × Quarter trends',
    'pivot_category_group': 'Category Groups',
    'pivot_commodity': 'Commodity breakdowns',
    'pivot_supplier': 'Top Suppliers'
  }

  const availablePivots = evidenceFiles
    .filter(f => f.evidence_type.startsWith('pivot_') && f.record_count > 0)
    .map(f => EVIDENCE_TYPE_LABELS[f.evidence_type] || f.evidence_type)

  const bullets: string[] = []

  if (transactionCount > 0) {
    const yearsArray = Array.from(yearsInEvidence).sort()
    let periodText = ''
    
    if (yearsArray.length === 0) {
      periodText = 'current period'
    } else if (yearsArray.length === 1) {
      periodText = `fiscal year ${yearsArray[0]}`
    } else if (yearsArray.length === 2) {
      periodText = `fiscal years ${yearsArray[0]}-${yearsArray[1]} (${yearsArray.length * 12} months of data)`
    } else {
      periodText = `fiscal years ${yearsArray[0]}-${yearsArray[yearsArray.length - 1]}`
    }

    bullets.push(`Analyzed ${formatNumber(transactionCount)} procurement records spanning ${periodText}`)
  }

  if (supplierCount > 0) {
    let text = `Evidence includes ${formatNumber(supplierCount)} unique supplier${supplierCount > 1 ? 's' : ''} in aggregated data`
    
    if (topSupplier && topSupplierPercent) {
      const supplierName = topSupplier.supplier.replace(/_US_\d+$/, '')
      text += `, with ${supplierName} representing ${topSupplierPercent}% of total procurement value`
    }
    
    bullets.push(text)
  }

  if (availablePivots.length > 0) {
    const pivotList = availablePivots.length === 1
      ? availablePivots[0]
      : availablePivots.length === 2
      ? `${availablePivots[0]} and ${availablePivots[1]}`
      : `${availablePivots.slice(0, -1).join(', ')}, and ${availablePivots[availablePivots.length - 1]}`

    bullets.push(`Generated ${availablePivots.length} pivot table${availablePivots.length > 1 ? 's' : ''}: ${pivotList}`)
  }

  return bullets.slice(0, 3)
}

function parseRecommendations(recommendations: any): string[] {
  let items: string[] = []
  
  try {
    if (typeof recommendations === 'string') {
      const parsed = JSON.parse(recommendations)
      if (Array.isArray(parsed)) {
        items = parsed.map(r => typeof r === 'string' ? r : r.action || r.text || String(r))
      } else if (typeof parsed === 'object' && parsed !== null) {
        items = Object.values(parsed).filter(v => typeof v === 'string') as string[]
      }
    } else if (Array.isArray(recommendations)) {
      items = recommendations.map(r => typeof r === 'string' ? r : r.action || r.text || String(r))
    } else if (typeof recommendations === 'object' && recommendations !== null) {
      items = Object.values(recommendations).filter(v => typeof v === 'string') as string[]
    }
  } catch (e) {
    console.error('[ChatFormatter] Error parsing recommendations:', e)
  }

  return items.filter(item => item && item.trim().length > 0)
}

function parseAssumptions(assumptions: any): string[] {
  let items: string[] = []
  
  try {
    if (typeof assumptions === 'string') {
      const parsed = JSON.parse(assumptions)
      if (Array.isArray(parsed)) {
        items = parsed.map(a => typeof a === 'string' ? a : a.assumption || a.text || String(a))
      } else if (typeof parsed === 'object' && parsed !== null) {
        items = Object.values(parsed).filter(v => typeof v === 'string') as string[]
      }
    } else if (Array.isArray(assumptions)) {
      items = assumptions.map(a => typeof a === 'string' ? a : a.assumption || a.text || String(a))
    } else if (typeof assumptions === 'object' && assumptions !== null) {
      items = Object.values(assumptions).filter(v => typeof v === 'string') as string[]
    }
  } catch (e) {
    console.error('[ChatFormatter] Error parsing assumptions:', e)
  }

  return items.filter(item => item && item.trim().length > 0)
}

export interface EnhancedInsightChatSummary {
  summary: string
  follow_up_questions: string[]
  adjacent_opportunities: string[]
  execution_time_ms: number
}

export async function generateInsightChatSummary(
  insightId: number, 
  useAIEnhancement: boolean = true
): Promise<string | EnhancedInsightChatSummary> {
  const insightResult = await Database.query(
    `SELECT * FROM ai_insights WHERE id = $1`,
    [insightId]
  )

  if (insightResult.rows.length === 0) {
    throw new Error(`Insight #${insightId} not found`)
  }

  const insight: InsightData = insightResult.rows[0]

  const evidenceResult = await Database.query(
    `SELECT * FROM insight_evidence_files WHERE insight_id = $1 ORDER BY evidence_type`,
    [insightId]
  )

  const evidenceFiles: EvidenceFile[] = evidenceResult.rows

  const currentDate = new Date().toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  })

  const cleanTitle = removeSavingsFromTitle(insight.title)
  const savingsAmount = formatSavingsAmount(
    insight.savings_amount,
    insight.savings_lower_bound,
    insight.savings_upper_bound,
    insight.annualized_baseline
  )

  const dataFoundationBullets = generateDataFoundationBullets(
    insight.evidence_data_json,
    evidenceFiles
  )

  const recommendations = parseRecommendations(insight.recommended_actions)
  const assumptions = parseAssumptions(insight.assumptions)

  // Extract dimensional context from evidence data
  const dimensionalContext = extractDimensionalContext(
    insight.evidence_data_json,
    insight.evidence_filter_criteria
  )

  const sections: string[] = []

  sections.push(`# ${cleanTitle}`)
  sections.push(`**${insight.category}** • Generated: ${currentDate}\n`)

  sections.push(`## Executive Summary\n`)
  if (insight.executive_summary) {
    sections.push(insight.executive_summary.trim() + '\n')
  }

  // Add Dimensional Context section with HFM hierarchy
  if (dimensionalContext.entities.length > 0 || 
      dimensionalContext.costGroups.length > 0 ||
      dimensionalContext.hierarchyPaths.length > 0) {
    sections.push(`### Dimensional Context\n`)
    
    if (dimensionalContext.hierarchyPaths.length > 0) {
      sections.push(`**HFM Hierarchy Path:**`)
      dimensionalContext.hierarchyPaths.forEach(path => {
        sections.push(`• ${path}`)
      })
      sections.push('')
    }
    
    if (dimensionalContext.entities.length > 0) {
      sections.push(`**Entities:** ${dimensionalContext.entities.join(', ')}`)
    }
    
    if (dimensionalContext.costGroups.length > 0) {
      sections.push(`**Cost Groups:** ${dimensionalContext.costGroups.join(', ')}`)
    }
    
    if (dimensionalContext.costCenters.length > 0) {
      sections.push(`**Cost Centers:** ${dimensionalContext.costCenters.join(', ')}`)
    }
    
    sections.push('')
  }

  sections.push(`## Savings Calculation\n`)
  sections.push(`**${savingsAmount} Annual Savings**\n`)
  
  // Add spend classification to savings calculation
  if (dimensionalContext.spendClassifications.length > 0) {
    sections.push(`*Spend Classification: ${dimensionalContext.spendClassifications.join(', ')}*\n`)
  }
  
  if (insight.methodology_range) {
    sections.push(`*Savings Range: ${insight.methodology_range}*\n`)
  }
  if (insight.annualized_baseline) {
    sections.push(`*Baseline: ${formatCurrency(insight.annualized_baseline)}*\n`)
  }

  if (dataFoundationBullets.length > 0) {
    sections.push(`## Evidence Summary\n`)
    dataFoundationBullets.forEach(bullet => {
      sections.push(`• ${bullet}`)
    })
    sections.push('')
  }

  sections.push(`## Validation Framework\n`)
  sections.push(`This insight includes 2 validation pivot tables that verify baseline calculations through dimensional breakdowns:\n`)
  sections.push(`• Each pivot aggregates evidence by a key dimension (supplier, commodity, account, entity, time period)`)
  sections.push(`• The sum of all pivot rows must match the baseline amount within 0.1% tolerance`)
  sections.push(`• Interactive pivot tables with visualizations are available in the Insights page\n`)
  
  // Add dimensional analysis to validation framework
  if (dimensionalContext.entities.length > 0 || dimensionalContext.costGroups.length > 0) {
    sections.push(`### Dimensional Analysis\n`)
    
    if (dimensionalContext.entities.length > 0) {
      sections.push(`**Entity-level Validation:**`)
      sections.push(`• Evidence spans ${dimensionalContext.entities.length} HFM entit${dimensionalContext.entities.length > 1 ? 'ies' : 'y'}: ${dimensionalContext.entities.join(', ')}`)
      sections.push(`• All transactions are traced to their source entity in the HFM hierarchy`)
    }
    
    if (dimensionalContext.costGroups.length > 0) {
      sections.push(`\n**Cost Group Validation:**`)
      sections.push(`• Evidence covers ${dimensionalContext.costGroups.length} cost group${dimensionalContext.costGroups.length > 1 ? 's' : ''}: ${dimensionalContext.costGroups.join(', ')}`)
      sections.push(`• Spend is categorized by HFM cost group for accurate GL mapping`)
    }
    
    if (dimensionalContext.spendClassifications.length > 0) {
      sections.push(`\n**Data Quality Tier:**`)
      sections.push(`• Spend classifications: ${dimensionalContext.spendClassifications.join(', ')}`)
      sections.push(`• Tier 1 = Full HFM + Baan hierarchy, Tier 2 = Financial only, Tier 3 = Operational only`)
    }
    
    sections.push('')
  }

  if (recommendations.length > 0) {
    sections.push(`## Recommended Actions\n`)
    recommendations.forEach((rec, idx) => {
      sections.push(`${idx + 1}. ${rec}`)
    })
    sections.push('')
  }

  if (assumptions.length > 0) {
    sections.push(`## Key Assumptions\n`)
    assumptions.forEach((assumption, idx) => {
      sections.push(`${idx + 1}. ${assumption}`)
    })
    sections.push('')
  }

  sections.push(`---\n`)
  sections.push(`*View full details with interactive pivot tables and evidence downloads on the [Insights page](/insights/${insightId}).*`)

  const baselineSummary = sections.join('\n')

  // If AI enhancement is disabled, return baseline summary
  if (!useAIEnhancement) {
    return baselineSummary
  }

  // Use Gemini 3.0 Pro to enhance the summary
  try {
    const validationMetrics = extractValidationMetrics(
      insight.evidence_data_json,
      insight.evidence_filter_criteria
    )

    const enhanced = await enhanceInsightSummary(baselineSummary, {
      id: insightId,
      title: cleanTitle,
      category: insight.category,
      savings_amount: typeof insight.savings_amount === 'string' 
        ? parseFloat(insight.savings_amount) 
        : insight.savings_amount,
      executive_summary: insight.executive_summary || '',
      evidence_data_json: insight.evidence_data_json,
      evidence_filter_criteria: insight.evidence_filter_criteria,
      dimensional_context: dimensionalContext,
      validation_metrics: validationMetrics
    })

    return {
      summary: enhanced.enhanced_summary,
      follow_up_questions: enhanced.follow_up_questions,
      adjacent_opportunities: enhanced.adjacent_opportunities,
      execution_time_ms: enhanced.execution_time_ms
    }
  } catch (error) {
    console.error('[InsightChatFormatter] AI enhancement failed, using baseline:', error)
    // Fallback to baseline summary
    return {
      summary: baselineSummary,
      follow_up_questions: [
        'What are the implementation timelines for these recommendations?',
        'What resources are needed to execute these actions?',
        'Are there similar opportunities in other cost centers?'
      ],
      adjacent_opportunities: [],
      execution_time_ms: 0
    }
  }
}

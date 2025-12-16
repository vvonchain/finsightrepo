/**
 * Insight Deep Dive Enhancer
 * 
 * Uses Gemini 3.0 Pro Preview to enhance insight summaries with:
 * - Professional, CFO-grade language
 * - Information-dense content
 * - Highly personalized follow-up questions
 * - Adjacent opportunity identification
 */

import { google } from '@ai-sdk/google'
import { generateObject } from 'ai'
import { Database } from '@/lib/database'
import { z } from 'zod'

interface InsightContext {
  id: number
  title: string
  category: string
  savings_amount: number
  executive_summary: string
  evidence_data_json: any
  evidence_filter_criteria: any
  dimensional_context: {
    entities: string[]
    costGroups: string[]
    costCenters: string[]
    spendClassifications: string[]
    hierarchyPaths: string[]
  }
  validation_metrics: {
    transaction_count: number
    total_spend: number
    supplier_count: number
    time_period: string
  }
}

interface EnhancedInsightResponse {
  enhanced_summary: string
  follow_up_questions: string[]
  adjacent_opportunities: string[]
  execution_time_ms: number
}

export async function enhanceInsightSummary(
  baselineSummary: string,
  insightContext: InsightContext
): Promise<EnhancedInsightResponse> {
  const startTime = Date.now()

  // Format dimensional context with safe fallbacks
  const entitiesText = insightContext.dimensional_context.entities.length > 0 
    ? insightContext.dimensional_context.entities.join(', ') 
    : 'Multiple entities'
  const costGroupsText = insightContext.dimensional_context.costGroups.length > 0 
    ? insightContext.dimensional_context.costGroups.join(', ') 
    : 'Various cost groups'
  const spendClassText = insightContext.dimensional_context.spendClassifications.length > 0 
    ? insightContext.dimensional_context.spendClassifications.join(', ') 
    : 'Multiple classifications'
  const hierarchyText = insightContext.dimensional_context.hierarchyPaths.length > 0 
    ? insightContext.dimensional_context.hierarchyPaths.join(' | ') 
    : 'Organization-wide'

  const prompt = `You are a CFO-grade financial analyst providing executive insights on procurement savings opportunities.

TASK: Generate a comprehensive insight enhancement with three components:
1. Enhanced Summary: Professional, CFO-grade summary with actionable recommendations
2. Follow-up Questions: 5 highly specific, contextual questions for deeper analysis
3. Adjacent Opportunities: 3 related savings opportunities to explore

CURRENT SUMMARY:
${baselineSummary}

DIMENSIONAL CONTEXT:
- HFM Entities: ${entitiesText}
- Cost Groups: ${costGroupsText}
- Spend Classifications: ${spendClassText}
- Hierarchy Paths: ${hierarchyText}

VALIDATION METRICS:
- Transactions Analyzed: ${insightContext.validation_metrics.transaction_count.toLocaleString()}
- Total Spend: $${(insightContext.validation_metrics.total_spend / 1000000).toFixed(1)}M
- Unique Suppliers: ${insightContext.validation_metrics.supplier_count}
- Time Period: ${insightContext.validation_metrics.time_period}

ENHANCEMENT REQUIREMENTS FOR SUMMARY:
1. Keep the original structure (Executive Summary, Savings Calculation, Evidence Summary, etc.)
2. Make language more concise and executive-focused
3. Add quantitative metrics where possible
4. Emphasize ROI and business impact
5. Keep it brief (under 400 words total)
6. Use professional financial terminology
7. Highlight dimensional visibility improvements

FOLLOW-UP QUESTIONS REQUIREMENTS:
1. Reference specific dimensional data (entities, cost groups, suppliers)
2. Explore adjacent opportunities in the same hierarchy
3. Dive deeper into implementation details
4. Challenge assumptions or validate savings calculations
5. Identify related cost optimization areas
6. Sound natural and conversational, not templated
7. Be specific to THIS insight's context

ADJACENT OPPORTUNITIES REQUIREMENTS:
1. Identify opportunities in the same dimensional hierarchy
2. Suggest related procurement categories or supplier consolidation plays
3. Focus on high-impact, quick-win opportunities
4. Keep each opportunity to 1-2 sentences

Generate a structured response with all three components.`

  try {
    // SINGLE GEMINI CALL with structured JSON output
    const { object } = await generateObject({
      model: google('gemini-3.0-pro-preview'),
      schema: z.object({
        enhanced_summary: z.string().describe('The enhanced, CFO-grade summary with all original section headers preserved'),
        follow_up_questions: z.array(z.string()).length(5).describe('5 highly specific, contextual follow-up questions'),
        adjacent_opportunities: z.array(z.string()).min(0).max(3).describe('Up to 3 related savings opportunities to explore')
      }),
      prompt,
      temperature: 0.4
    })

    return {
      enhanced_summary: object.enhanced_summary.trim(),
      follow_up_questions: object.follow_up_questions,
      adjacent_opportunities: object.adjacent_opportunities,
      execution_time_ms: Date.now() - startTime
    }
  } catch (error) {
    console.error('[InsightEnhancer] Error enhancing summary:', error)
    
    // Generate fallback questions with safe handling of missing dimensional data
    const fallbackQuestions = generateFallbackQuestions(insightContext)
    
    // Fallback to baseline summary if enhancement fails
    return {
      enhanced_summary: baselineSummary,
      follow_up_questions: fallbackQuestions,
      adjacent_opportunities: [],
      execution_time_ms: Date.now() - startTime
    }
  }
}

/**
 * Generate fallback questions with safe handling of missing dimensional data
 */
function generateFallbackQuestions(context: InsightContext): string[] {
  // Calculate savings display with robust fallback to prevent "NaN" in questions
  // Try multiple sources: savings_amount -> validation_metrics.total_spend -> generic text
  let savingsDisplay: string
  
  if (Number.isFinite(context.savings_amount) && context.savings_amount > 0) {
    savingsDisplay = `$${(context.savings_amount / 1000000).toFixed(1)}M`
  } else if (Number.isFinite(context.validation_metrics?.total_spend) && context.validation_metrics.total_spend > 0) {
    savingsDisplay = `$${(context.validation_metrics.total_spend / 1000000).toFixed(1)}M`
  } else {
    savingsDisplay = 'this identified'
  }
  
  // Safe extraction of dimensional data with proper fallbacks
  const firstCostGroup = context.dimensional_context.costGroups.length > 0 
    ? context.dimensional_context.costGroups[0] 
    : null
  
  const otherEntities = context.dimensional_context.entities.length > 1
    ? context.dimensional_context.entities.slice(1, 3)
    : []
  
  const firstEntity = context.dimensional_context.entities.length > 0
    ? context.dimensional_context.entities[0]
    : null
  
  const questions: string[] = []
  
  // Question 1: Cost group comparison (safe)
  if (firstCostGroup) {
    questions.push(`How do these savings compare across other cost groups similar to ${firstCostGroup}?`)
  } else {
    questions.push(`How do these savings compare across different cost groups in the organization?`)
  }
  
  // Question 2: Supplier analysis (always safe, uses savingsDisplay)
  questions.push(`What are the top 3 suppliers contributing to ${savingsDisplay} opportunity?`)
  
  // Question 3: Entity replication (safe)
  if (otherEntities.length > 0) {
    questions.push(`Can we apply this same approach to ${otherEntities.join(' and ')}?`)
  } else if (firstEntity) {
    questions.push(`Can we replicate this approach across other entities beyond ${firstEntity}?`)
  } else {
    questions.push(`Can we apply this same approach to other business units or entities?`)
  }
  
  // Question 4: Implementation timeline (always safe, uses savingsDisplay)
  if (savingsDisplay.startsWith('$')) {
    questions.push(`What is the implementation timeline to realize these ${savingsDisplay} savings?`)
  } else {
    questions.push(`What is the implementation timeline to realize these savings?`)
  }
  
  // Question 5: Adjacent opportunities (safe)
  if (context.category) {
    questions.push(`Are there similar patterns in adjacent categories to ${context.category}?`)
  } else {
    questions.push(`Are there similar patterns in adjacent commodity categories or spend areas?`)
  }
  
  return questions
}

/**
 * Extract validation metrics from insight evidence data
 */
export function extractValidationMetrics(evidenceDataJson: any, evidenceFilterCriteria: any): {
  transaction_count: number
  total_spend: number
  supplier_count: number
  time_period: string
} {
  let evidenceData: any[] = []
  try {
    if (typeof evidenceDataJson === 'string') {
      evidenceData = JSON.parse(evidenceDataJson)
    } else if (Array.isArray(evidenceDataJson)) {
      evidenceData = evidenceDataJson
    }
  } catch (e) {
    console.error('[ValidationMetrics] Error parsing evidence_data_json:', e)
  }

  const summaryMetrics = evidenceData.filter(row => row._summary_row === true)
  const aggregatedData = evidenceData.filter(row => !row._summary_row)

  const transactionCount = summaryMetrics.find(m => m.metric === 'TRANSACTION_COUNT')?.value || 
    aggregatedData.reduce((sum, row) => sum + (row.transaction_count || 0), 0)
  
  const totalSpend = summaryMetrics.find(m => m.metric === 'TOTAL_SPEND')?.value || 
    aggregatedData.reduce((sum, row) => sum + (parseFloat(row.total_spend || row.reporting_total || 0)), 0)
  
  const suppliers = new Set(aggregatedData.map(row => row.supplier).filter(Boolean))
  
  const years = new Set(
    aggregatedData
      .map(row => row.year || row.fiscal_year || row.fiscal_year_number)
      .filter(Boolean)
      .map(y => String(y))
  )
  
  const yearsArray = Array.from(years).sort()
  let timePeriod = 'Unknown period'
  if (yearsArray.length === 1) {
    timePeriod = `FY${yearsArray[0]}`
  } else if (yearsArray.length === 2) {
    timePeriod = `FY${yearsArray[0]}-${yearsArray[1]} (24 months)`
  } else if (yearsArray.length > 2) {
    timePeriod = `FY${yearsArray[0]}-${yearsArray[yearsArray.length - 1]}`
  }

  return {
    transaction_count: transactionCount,
    total_spend: totalSpend,
    supplier_count: suppliers.size,
    time_period: timePeriod
  }
}

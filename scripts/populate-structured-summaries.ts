/**
 * Populate structured_summary for all existing insights
 * Run with: npx tsx scripts/populate-structured-summaries.ts
 */

import { Pool } from 'pg'
import { ContentQualityService } from '../lib/services/content-quality-service'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

interface StructuredSummary {
  title: string
  category: string
  tags: {
    hfmEntities: string[]
    hfmCostGroups: string[]
    suppliers: string[]
    commodities: string[]
    fiscalYears: number[]
  }
  businessContext: {
    description: string
    baseline: string
    savingsRange: string
    confidence: number
  }
  keyFindings: string[]
  recommendations: string[]
  exploratoryQuestions: string[]
  generatedAt: string
}

function formatCurrency(amount: number): string {
  if (!amount || isNaN(amount)) return '$0'
  if (amount >= 1000000) {
    return `$${(amount / 1000000).toFixed(1)}M`
  }
  return `$${Math.round(amount / 1000)}K`
}

// Bio lab products manufacturing context - industry-specific recommendation headings
const RECOMMENDATION_HEADINGS = [
  'Vendor Consolidation',
  'Contract Optimization', 
  'Process Automation',
  'Performance Metrics',
  'Strategic Sourcing',
  'Compliance Integration',
  'Quality Assurance',
  'Supply Chain Resilience',
  'Cost Transparency',
  'Continuous Improvement'
]

function formatRecommendation(rec: string, index: number): string {
  // Remove PRIORITY X: prefix if present
  let cleanRec = rec.replace(/^\*?\*?PRIORITY\s*\d+\*?\*?:\s*/i, '').trim()
  
  // Select appropriate heading based on recommendation content
  let heading = RECOMMENDATION_HEADINGS[index % RECOMMENDATION_HEADINGS.length]
  
  // Match heading to content keywords for bio lab manufacturing context
  const lowerRec = cleanRec.toLowerCase()
  if (lowerRec.includes('vendor') || lowerRec.includes('supplier') || lowerRec.includes('consolidat')) {
    heading = 'Vendor Consolidation'
  } else if (lowerRec.includes('contract') || lowerRec.includes('agreement') || lowerRec.includes('negotiat')) {
    heading = 'Contract Optimization'
  } else if (lowerRec.includes('automat') || lowerRec.includes('workflow') || lowerRec.includes('streamlin')) {
    heading = 'Process Automation'
  } else if (lowerRec.includes('metric') || lowerRec.includes('scorecard') || lowerRec.includes('review') || lowerRec.includes('track')) {
    heading = 'Performance Metrics'
  } else if (lowerRec.includes('sourc') || lowerRec.includes('catalog') || lowerRec.includes('preferred')) {
    heading = 'Strategic Sourcing'
  } else if (lowerRec.includes('complian') || lowerRec.includes('regulat') || lowerRec.includes('audit')) {
    heading = 'Compliance Integration'
  } else if (lowerRec.includes('quality') || lowerRec.includes('calibrat') || lowerRec.includes('validat')) {
    heading = 'Quality Assurance'
  } else if (lowerRec.includes('supply') || lowerRec.includes('inventory') || lowerRec.includes('backup')) {
    heading = 'Supply Chain Resilience'
  } else if (lowerRec.includes('cost') || lowerRec.includes('spend') || lowerRec.includes('budget')) {
    heading = 'Cost Transparency'
  } else if (lowerRec.includes('improv') || lowerRec.includes('governance') || lowerRec.includes('policy')) {
    heading = 'Continuous Improvement'
  }
  
  return `**${heading}:** ${cleanRec}`
}

function generateExploratoryQuestions(insight: any): string[] {
  const questions: string[] = []
  
  const hasMultipleYears = insight.time_period_years && insight.time_period_years.length > 1
  const supplier = insight.supplier_names?.[0] || ''
  const commodity = insight.commodity_names?.[0] || ''
  const hfmEntity = insight.hfm_entities?.[0] || ''
  const savingsLower = insight.savings_lower_bound || 0
  const savingsUpper = insight.savings_upper_bound || 0
  
  if (hasMultipleYears) {
    questions.push(`What's the year-over-year spend trend for this opportunity?`)
  } else {
    questions.push(`How does this quarter's spend compare to historical averages?`)
  }
  
  if (supplier) {
    questions.push(`What other commodities does ${supplier} supply and at what volumes?`)
  } else if (commodity) {
    questions.push(`Who are the top suppliers for ${commodity} and what are their price points?`)
  } else {
    questions.push(`What are the main cost drivers for this spend category?`)
  }
  
  if (savingsLower > 0 && savingsUpper > 0) {
    questions.push(`What actions would be needed to capture the full ${formatCurrency(savingsUpper)} savings potential?`)
  }
  
  if (hfmEntity) {
    questions.push(`How does ${hfmEntity}'s spend pattern compare to similar entities?`)
  } else {
    questions.push(`Which business units have the highest opportunity for cost reduction?`)
  }
  
  return questions.slice(0, 4)
}

async function generateAndSaveStructuredSummary(insightId: number): Promise<boolean> {
  try {
    const result = await pool.query(
      `SELECT 
        id, title, description, category, impact, status,
        savings_amount, savings_lower_bound, savings_upper_bound,
        annualized_baseline, confidence,
        key_findings, recommendations,
        hfm_entities, hfm_cost_groups, 
        suppliers, commodities,
        time_period_years
      FROM ai_insights
      WHERE id = $1`,
      [insightId]
    )
    
    if (result.rows.length === 0) {
      console.error(`[StructuredSummary] Insight ${insightId} not found`)
      return false
    }
    
    const insight = result.rows[0]
    
    const keyFindingsRaw = insight.key_findings || ''
    const keyFindingsArray = typeof keyFindingsRaw === 'string' 
      ? keyFindingsRaw.split('\n').map((l: string) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean)
      : keyFindingsRaw
    
    const recommendationsRaw = insight.recommendations || ''
    const recommendationsArray = typeof recommendationsRaw === 'string'
      ? recommendationsRaw.split('\n').map((l: string) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean)
      : recommendationsRaw
    
    let finalKeyFindings = keyFindingsArray.slice(0, 5)
    let finalRecommendations = recommendationsArray.slice(0, 5)
    
    if (finalKeyFindings.length < 5 || finalRecommendations.length < 5) {
      const generated = ContentQualityService.generateExecutiveSummary({
        title: insight.title,
        description: insight.description,
        category: insight.category,
        priority: insight.priority,
        impact: insight.impact,
        savings_amount: parseFloat(insight.savings_amount) || 0,
        source_data: null
      })
      
      const generatedBullets = generated.split('\n')
        .filter((l: string) => l.startsWith('•'))
        .map((l: string) => l.replace(/^•\s*/, '').trim())
      
      while (finalKeyFindings.length < 5 && generatedBullets.length > 0) {
        finalKeyFindings.push(generatedBullets.shift()!)
      }
      
      const generatedRecs = ContentQualityService.generateRecommendations({
        title: insight.title,
        description: insight.description,
        category: insight.category,
        priority: insight.priority,
        impact: insight.impact,
        savings_amount: parseFloat(insight.savings_amount) || 0,
        source_data: null
      })
      
      while (finalRecommendations.length < 5 && generatedRecs.length > 0) {
        const rec = generatedRecs.shift()!
        finalRecommendations.push(rec.action)
      }
    }
    
    const baseline = parseFloat(insight.annualized_baseline) || 0
    const savingsLower = parseFloat(insight.savings_lower_bound) || 0
    const savingsUpper = parseFloat(insight.savings_upper_bound) || 0
    
    const structuredSummary: StructuredSummary = {
      title: insight.title,
      category: insight.category || 'cost_optimization',
      tags: {
        hfmEntities: insight.hfm_entities || [],
        hfmCostGroups: insight.hfm_cost_groups || [],
        suppliers: insight.suppliers || [],
        commodities: insight.commodities || [],
        fiscalYears: insight.time_period_years || []
      },
      businessContext: {
        description: insight.description || '',
        baseline: formatCurrency(baseline),
        savingsRange: `${formatCurrency(savingsLower)} - ${formatCurrency(savingsUpper)}`,
        confidence: Math.round((parseFloat(insight.confidence) || 0.85) * 100)
      },
      keyFindings: finalKeyFindings.slice(0, 5),
      recommendations: finalRecommendations.slice(0, 5).map((rec: string, idx: number) => formatRecommendation(rec, idx)),
      exploratoryQuestions: generateExploratoryQuestions({
        ...insight,
        supplier_names: insight.suppliers,
        commodity_names: insight.commodities
      }),
      generatedAt: new Date().toISOString()
    }
    
    await pool.query(
      `UPDATE ai_insights SET structured_summary = $1, updated_at = NOW() WHERE id = $2`,
      [JSON.stringify(structuredSummary), insightId]
    )
    
    return true
  } catch (error) {
    console.error(`[StructuredSummary] Error for insight ${insightId}:`, error)
    return false
  }
}

async function main() {
  console.log('[PopulateSummaries] Starting...')
  
  const result = await pool.query(`SELECT id FROM ai_insights ORDER BY id`)
  
  let success = 0
  let failed = 0
  
  for (const row of result.rows) {
    const saved = await generateAndSaveStructuredSummary(row.id)
    if (saved) {
      success++
      console.log(`[StructuredSummary] Generated for insight ${row.id}`)
    } else {
      failed++
    }
  }
  
  console.log(`[PopulateSummaries] Complete!`)
  console.log(`  Success: ${success}`)
  console.log(`  Failed: ${failed}`)
  
  await pool.end()
  process.exit(failed > 0 ? 1 : 0)
}

main().catch(error => {
  console.error('[PopulateSummaries] Fatal error:', error)
  process.exit(1)
})

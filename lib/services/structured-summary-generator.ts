/**
 * Structured Summary Generator
 * Generates pre-computed insight summaries for chat display
 * Stored in ai_insights.structured_summary column
 */

import { Pool } from 'pg'
import { ContentQualityService } from './content-quality-service'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

export interface StructuredSummary {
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
  // Strip leading number if present (e.g., "1. " or "2. ")
  let cleanRec = rec.replace(/^\d+\.\s*/, '').trim()
  
  // Remove PRIORITY X: prefix if present
  cleanRec = cleanRec.replace(/^\*?\*?PRIORITY\s*\d+\*?\*?:\s*/i, '').trim()
  
  // Extract existing bold heading if present (e.g., "**Heading:** Content")
  // Note: Format is **Heading:** not **Heading**:
  const headingMatch = cleanRec.match(/^\*\*([^:]+):\*\*\s*(.+)$/)
  let heading: string
  let content: string
  
  if (headingMatch) {
    heading = headingMatch[1].trim()
    content = headingMatch[2].trim()
  } else {
    // No existing heading - infer from content
    content = cleanRec
    heading = RECOMMENDATION_HEADINGS[index % RECOMMENDATION_HEADINGS.length]
    
    // Match heading to content keywords for bio lab manufacturing context
    const lowerRec = content.toLowerCase()
    if (lowerRec.includes('vendor') || lowerRec.includes('supplier') || lowerRec.includes('consolidat')) {
      heading = 'Vendor Consolidation'
    } else if (lowerRec.includes('contract') || lowerRec.includes('agreement') || lowerRec.includes('negotiat')) {
      heading = 'Contract Optimization'
    } else if (lowerRec.includes('automat') || lowerRec.includes('workflow') || lowerRec.includes('streamlin') || lowerRec.includes('p-card') || lowerRec.includes('punch-out')) {
      heading = 'Process Automation'
    } else if (lowerRec.includes('metric') || lowerRec.includes('scorecard') || lowerRec.includes('review') || lowerRec.includes('track') || lowerRec.includes('dashboard')) {
      heading = 'Performance Metrics'
    } else if (lowerRec.includes('sourc') || lowerRec.includes('catalog') || lowerRec.includes('preferred')) {
      heading = 'Strategic Sourcing'
    } else if (lowerRec.includes('complian') || lowerRec.includes('regulat') || lowerRec.includes('audit') || lowerRec.includes('fda') || lowerRec.includes('gxp')) {
      heading = 'Compliance Integration'
    } else if (lowerRec.includes('quality') || lowerRec.includes('calibrat') || lowerRec.includes('validat') || lowerRec.includes('iso')) {
      heading = 'Quality Assurance'
    } else if (lowerRec.includes('supply') || lowerRec.includes('inventory') || lowerRec.includes('backup') || lowerRec.includes('vmi')) {
      heading = 'Supply Chain Resilience'
    } else if (lowerRec.includes('cost') || lowerRec.includes('spend') || lowerRec.includes('budget') || lowerRec.includes('benchmark')) {
      heading = 'Cost Transparency'
    } else if (lowerRec.includes('improv') || lowerRec.includes('governance') || lowerRec.includes('policy') || lowerRec.includes('training')) {
      heading = 'Continuous Improvement'
    }
  }
  
  // Return in numbered format
  return `${index + 1}. **${heading}:** ${content}`
}

interface KeyFindingsContext {
  baseline: number
  savingsLower: number
  savingsUpper: number
  supplier: string
  commodity: string
  hfmEntity: string
  years: number[]
}

function enrichKeyFindings(findings: string[], ctx: KeyFindingsContext): string[] {
  if (!findings || findings.length === 0) return findings
  
  const hasCurrencyAnnotation = (text: string): boolean => {
    return /\(\$[\d,.]+[KMB]?\s*(baseline|spend|savings|potential|range)/i.test(text) || 
           /\$[\d,.]+[KMB]?\s*-\s*\$[\d,.]+[KMB]?/.test(text)
  }
  
  return findings.map((finding, idx) => {
    let enriched = finding
    
    if (idx === 0 && ctx.baseline > 0 && !finding.includes('$') && !hasCurrencyAnnotation(finding)) {
      enriched = `${finding} (${formatCurrency(ctx.baseline)} baseline spend)`
    }
    
    if (idx === 1 && ctx.savingsLower > 0 && ctx.savingsUpper > 0 && !finding.includes('$') && !hasCurrencyAnnotation(finding)) {
      enriched = `${finding} (${formatCurrency(ctx.savingsLower)}-${formatCurrency(ctx.savingsUpper)} savings potential)`
    }
    
    if (ctx.supplier && finding.toLowerCase().includes('supplier') && !finding.includes(ctx.supplier)) {
      enriched = enriched.replace(/supplier/i, `supplier (${ctx.supplier})`)
    }
    
    if (ctx.commodity && finding.toLowerCase().includes('commodity') && !finding.includes(ctx.commodity)) {
      enriched = enriched.replace(/commodity/i, `commodity (${ctx.commodity})`)
    }
    
    if (ctx.years.length > 0 && !finding.match(/FY\d{4}|20\d{2}/)) {
      const yearStr = ctx.years.map(y => `FY${y}`).join('-')
      if (finding.toLowerCase().includes('period') || finding.toLowerCase().includes('year')) {
        enriched = enriched.replace(/period|year/i, `period (${yearStr})`)
      }
    }
    
    return enriched
  })
}

function generateExploratoryQuestions(insight: any): string[] {
  const questions: string[] = []
  
  const hasMultipleYears = insight.time_period_years && insight.time_period_years.length > 1
  const years = insight.time_period_years || []
  const supplier = insight.supplier_names?.[0] || ''
  const commodity = insight.commodity_names?.[0] || ''
  const hfmEntity = insight.hfm_entities?.[0] || ''
  const costGroup = insight.hfm_cost_groups?.[0] || ''
  const savingsLower = insight.savings_lower_bound || 0
  const savingsUpper = insight.savings_upper_bound || 0
  const baseline = insight.annualized_baseline || 0
  
  // Schema-validated queries that can be answered from baanspending, coupaspending, baan_coupa_matched
  
  // 1. Temporal query - always answerable
  if (hasMultipleYears && years.length >= 2) {
    questions.push(`Show me the quarterly spend breakdown for FY${years[0]} vs FY${years[1]}`)
  } else if (years.length > 0) {
    questions.push(`What's the quarterly spend trend for FY${years[0]}?`)
  }
  
  // 2. Supplier/Commodity specific queries
  if (supplier) {
    questions.push(`Show total spend by commodity for ${supplier} in the last 2 years`)
    if (baseline > 0) {
      questions.push(`What's ${supplier}'s spend by cost center?`)
    }
  } else if (commodity) {
    questions.push(`List top 10 suppliers for ${commodity} by total spend`)
    questions.push(`Show ${commodity} spend by fiscal quarter`)
  }
  
  // 3. Entity/Cost group queries (uses coupaspending)
  if (hfmEntity) {
    questions.push(`Compare ${hfmEntity} spend by cost group for current vs prior year`)
  } else if (costGroup) {
    questions.push(`Show ${costGroup} spending breakdown by HFM entity`)
  }
  
  // 4. Visualization query
  if (savingsLower > 0) {
    questions.push(`Visualize the evidence data for this savings opportunity`)
  } else {
    questions.push(`Show a chart of spend by top suppliers`)
  }
  
  // Ensure unique questions and limit to 4
  return [...new Set(questions)].slice(0, 4)
}

export async function generateStructuredSummary(insightId: number): Promise<StructuredSummary | null> {
  try {
    const result = await pool.query(
      `SELECT 
        id, title, description, category, status, impact,
        savings_amount, savings_lower_bound, savings_upper_bound,
        annualized_baseline, confidence,
        key_findings, recommendations,
        hfm_entities, hfm_cost_groups, 
        suppliers, commodities,
        time_period_years, insight_type,
        evidence_sql
      FROM ai_insights
      WHERE id = $1`,
      [insightId]
    )
    
    if (result.rows.length === 0) {
      console.error(`[StructuredSummary] Insight ${insightId} not found`)
      return null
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
    
    const baseline = parseFloat(insight.annualized_baseline) || 0
    const savingsLower = parseFloat(insight.savings_lower_bound) || 0
    const savingsUpper = parseFloat(insight.savings_upper_bound) || 0
    const supplier = insight.suppliers?.[0] || ''
    const commodity = insight.commodities?.[0] || ''
    const hfmEntity = insight.hfm_entities?.[0] || ''
    const years = insight.time_period_years || []
    
    let finalKeyFindings = enrichKeyFindings(keyFindingsArray.slice(0, 5), {
      baseline, savingsLower, savingsUpper, supplier, commodity, hfmEntity, years
    })
    let finalRecommendations = recommendationsArray.slice(0, 5)
    
    const derivedPriority = insight.status === 'approved' ? 'high' : 'medium'
    
    if (finalKeyFindings.length < 5 || finalRecommendations.length < 5) {
      const generated = ContentQualityService.generateExecutiveSummary({
        title: insight.title,
        description: insight.description,
        category: insight.category,
        priority: derivedPriority,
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
        priority: derivedPriority,
        impact: insight.impact,
        savings_amount: parseFloat(insight.savings_amount) || 0,
        source_data: null
      })
      
      while (finalRecommendations.length < 5 && generatedRecs.length > 0) {
        const rec = generatedRecs.shift()!
        finalRecommendations.push(rec.action)
      }
    }
    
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
        confidence: (() => {
          const rawConfidence = parseFloat(insight.confidence) || 0.85
          // Normalize: if value > 1, it's already a percentage; otherwise multiply by 100
          return rawConfidence > 1 ? Math.round(rawConfidence) : Math.round(rawConfidence * 100)
        })()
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
    
    return structuredSummary
  } catch (error) {
    console.error(`[StructuredSummary] Error generating for insight ${insightId}:`, error)
    return null
  }
}

export async function saveStructuredSummary(insightId: number, summary: StructuredSummary): Promise<boolean> {
  try {
    await pool.query(
      `UPDATE ai_insights SET structured_summary = $1, updated_at = NOW() WHERE id = $2`,
      [JSON.stringify(summary), insightId]
    )
    return true
  } catch (error) {
    console.error(`[StructuredSummary] Error saving for insight ${insightId}:`, error)
    return false
  }
}

export async function regenerateAllStructuredSummaries(): Promise<{ success: number; failed: number }> {
  try {
    const result = await pool.query(`SELECT id FROM ai_insights ORDER BY id`)
    
    let success = 0
    let failed = 0
    
    for (const row of result.rows) {
      const summary = await generateStructuredSummary(row.id)
      if (summary) {
        const saved = await saveStructuredSummary(row.id, summary)
        if (saved) {
          success++
          console.log(`[StructuredSummary] Generated for insight ${row.id}`)
        } else {
          failed++
        }
      } else {
        failed++
      }
    }
    
    return { success, failed }
  } catch (error) {
    console.error('[StructuredSummary] Error regenerating all:', error)
    return { success: 0, failed: -1 }
  }
}

export async function getStructuredSummary(insightId: number): Promise<StructuredSummary | null> {
  try {
    const result = await pool.query(
      `SELECT structured_summary FROM ai_insights WHERE id = $1`,
      [insightId]
    )
    
    if (result.rows.length === 0 || !result.rows[0].structured_summary) {
      const generated = await generateStructuredSummary(insightId)
      if (generated) {
        await saveStructuredSummary(insightId, generated)
        return generated
      }
      return null
    }
    
    return result.rows[0].structured_summary as StructuredSummary
  } catch (error) {
    console.error(`[StructuredSummary] Error getting for insight ${insightId}:`, error)
    return null
  }
}

/**
 * Insight Summary Service
 * Provides structured insight summaries for side panel display (no evidence)
 * Plus personalized exploratory queries and evidence manifest
 */

import { Pool } from 'pg'
import fs from 'fs'
import path from 'path'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
})

interface InsightSummary {
  id: number
  title: string
  category: string
  description: string
  annualizedBaseline: number
  savingsLowerBound: number
  savingsUpperBound: number
  keyFindings: string[]
  recommendations: string[]
  hfmEntities: string[]
  hfmCostGroups: string[]
  timePeriodYears: number[]
  insightType: string
  confidence: number
}

function generatePersonalizedQueries(insight: InsightSummary): string[] {
  const queries: string[] = []
  const id = insight.id
  const hasMultipleYears = insight.timePeriodYears && insight.timePeriodYears.length > 1
  
  // Query 1: Year-over-year analysis (if multi-year)
  if (hasMultipleYears) {
    queries.push(`Show me the fiscal year breakdown for Insight #${id} with 2023 vs 2024 spend comparison`)
  } else {
    queries.push(`Break down the spend by quarter for Insight #${id} using the approved evidence data`)
  }
  
  // Query 2: Top contributors (supplier, commodity, or cost center based on insight type)
  if (insight.category.includes('Supplier') || insight.category.includes('Vendor')) {
    queries.push(`What are the top 5 suppliers by spend for Insight #${id}? Show 2023 and 2024 totals`)
  } else if (insight.category.includes('Commodity') || insight.category.includes('Category')) {
    queries.push(`What are the top commodities by spend for Insight #${id}? Show year-over-year changes`)
  } else {
    queries.push(`What are the main cost drivers for Insight #${id}? Show the top 5 contributors`)
  }
  
  // Query 3: Savings projection
  queries.push(`Using the evidence data for Insight #${id}, explain how we calculated the $${Math.round(insight.savingsLowerBound / 1000)}K-$${Math.round(insight.savingsUpperBound / 1000)}K savings range`)
  
  // Query 4: Entity or cost group drill-down
  if (insight.hfmEntities && insight.hfmEntities.length > 0) {
    const entity = insight.hfmEntities[0]
    queries.push(`Show me transaction patterns for ${entity} in Insight #${id}`)
  } else if (insight.hfmCostGroups && insight.hfmCostGroups.length > 0) {
    const costGroup = insight.hfmCostGroups[0]
    queries.push(`Analyze the ${costGroup} cost group trends in Insight #${id}`)
  }
  
  return queries.filter(q => q).slice(0, 4) // Return top 4 personalized queries
}

function findEvidenceFiles(insightId: number): string[] {
  try {
    const evidenceDir = path.join(process.cwd(), 'evidence-approved')
    const files = fs.readdirSync(evidenceDir, { withFileTypes: true })
    
    const insightFolder = files.find(
      f => f.isDirectory() && f.name.startsWith(`insight_${insightId}_`)
    )
    
    if (!insightFolder) {
      return []
    }
    
    const folderPath = path.join(evidenceDir, insightFolder.name)
    const csvFiles = fs.readdirSync(folderPath)
      .filter(f => f.endsWith('.csv'))
      .map(f => `${insightFolder.name}/${f}`)
    
    return csvFiles
  } catch (error) {
    console.warn(`[InsightSummary] Could not read evidence files for insight ${insightId}:`, error)
    return []
  }
}

function parseTextArray(text: string | null): string[] {
  if (!text) return []
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && line !== '- ')
    .map(line => line.replace(/^-\s*/, ''))
}

export async function getStructuredInsightSummary(insightId: number) {
  try {
    // Fetch insight from database
    const result = await pool.query(
      `SELECT 
        id,
        title,
        category,
        description,
        annualized_baseline,
        savings_lower_bound,
        savings_upper_bound,
        key_findings,
        recommendations,
        hfm_entities,
        hfm_cost_groups,
        time_period_years,
        insight_type,
        confidence,
        evidence_sql
      FROM ai_insights
      WHERE id = $1
      LIMIT 1`,
      [insightId]
    )
    
    if (result.rows.length === 0) {
      return {
        success: false,
        error: `Insight #${insightId} not found`
      }
    }
    
    const row = result.rows[0]
    
    const insight: InsightSummary = {
      id: row.id,
      title: row.title,
      category: row.category,
      description: row.description || '',
      annualizedBaseline: parseFloat(row.annualized_baseline) || 0,
      savingsLowerBound: parseFloat(row.savings_lower_bound) || 0,
      savingsUpperBound: parseFloat(row.savings_upper_bound) || 0,
      keyFindings: parseTextArray(row.key_findings),
      recommendations: parseTextArray(row.recommendations),
      hfmEntities: row.hfm_entities || [],
      hfmCostGroups: row.hfm_cost_groups || [],
      timePeriodYears: row.time_period_years || [],
      insightType: row.insight_type || 'multi-year',
      confidence: parseFloat(row.confidence) || 85
    }
    
    // Generate personalized exploratory queries
    const personalizedQueries = generatePersonalizedQueries(insight)
    
    // Find available evidence files
    const evidenceFiles = findEvidenceFiles(insightId)
    
    // Return structured summary (no evidence summary or page links)
    return {
      success: true,
      summary: {
        id: insight.id,
        title: insight.title,
        category: insight.category,
        description: insight.description,
        baseline: insight.annualizedBaseline,
        savingsRange: {
          lower: insight.savingsLowerBound,
          upper: insight.savingsUpperBound,
          annual: `$${Math.round(insight.savingsLowerBound / 1000)}K - $${Math.round(insight.savingsUpperBound / 1000)}K`,
          threeYear: `$${Math.round((insight.savingsLowerBound * 3) / 1000)}K - $${Math.round((insight.savingsUpperBound * 3) / 1000)}K`
        },
        keyFindings: insight.keyFindings,
        recommendations: insight.recommendations,
        hfmEntities: insight.hfmEntities,
        hfmCostGroups: insight.hfmCostGroups,
        timePeriodYears: insight.timePeriodYears,
        insightType: insight.insightType,
        confidence: insight.confidence
      },
      personalizedQueries,
      evidenceFiles,
      evidenceSql: row.evidence_sql || null
    }
  } catch (error: any) {
    console.error('[InsightSummary] Error:', error)
    return {
      success: false,
      error: error.message
    }
  }
}

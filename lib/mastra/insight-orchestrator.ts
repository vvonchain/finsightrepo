/**
 * Insight Mode Service
 * 
 * Evidence-focused chat service for insight detail pages.
 * Provides data-backed answers about specific procurement insights.
 * Uses Vercel AI SDK instead of Mastra Agent.
 * 
 * @module lib/mastra/insight-orchestrator
 * @dependencies ai, @ai-sdk/google, lib/database
 * @exports insightModeService, evidenceQuery, pivotAnalysis, baselineLookup
 */

import { generateText, tool } from 'ai'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { z } from 'zod'
import Database from '@/lib/database'

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_API_KEY
})

export async function evidenceQuery(sql: string, insightId: number): Promise<{
  success: boolean
  rowCount: number
  data: any[]
  totalRows: number
  message?: string
  error?: string
}> {
  const queryLower = sql.toLowerCase().trim()
  
  const destructivePatterns = ['drop', 'delete', 'update', 'insert', 'alter', 'truncate', 'create']
  for (const pattern of destructivePatterns) {
    if (queryLower.includes(pattern)) {
      return {
        success: false,
        error: `Security violation: ${pattern.toUpperCase()} operations are not allowed. Only SELECT queries permitted.`,
        rowCount: 0,
        data: [],
        totalRows: 0
      }
    }
  }
  
  const allowedTables = ['procurement_to_pay', 'baanspending', 'insight_evidence_files', 'entity_relationships', 'fact_p2p_unified', 'coupaspending']
  const tableRegex = /from\s+(\w+)|join\s+(\w+)/gi
  const matches = [...sql.matchAll(tableRegex)]
  const tablesInQuery = matches.map(m => (m[1] || m[2]).toLowerCase())
  
  const invalidTables = tablesInQuery.filter(table => !allowedTables.includes(table))
  if (invalidTables.length > 0) {
    return {
      success: false,
      error: `Invalid tables detected: ${invalidTables.join(', ')}. Only these tables are allowed: ${allowedTables.join(', ')}`,
      rowCount: 0,
      data: [],
      totalRows: 0
    }
  }
  
  try {
    const result = await Database.query(sql)
    
    return {
      success: true,
      rowCount: result.rows.length,
      data: result.rows.slice(0, 100),
      totalRows: result.rows.length,
      message: result.rows.length > 100 
        ? `Returned first 100 of ${result.rows.length} total rows`
        : `Retrieved ${result.rows.length} rows`
    }
  } catch (error: any) {
    console.error('[evidenceQuery] SQL execution failed:', error)
    return {
      success: false,
      error: `Query execution failed: ${error.message}`,
      rowCount: 0,
      data: [],
      totalRows: 0
    }
  }
}

export async function pivotAnalysis(insightId: number, pivotType?: string): Promise<{
  success: boolean
  pivots: any[]
  message: string
  error?: string
}> {
  try {
    let query: string
    let params: any[]
    
    if (pivotType) {
      query = `
        SELECT 
          id,
          insight_id,
          evidence_type,
          file_path,
          record_count,
          total_spend,
          evidence_data_json,
          generated_at
        FROM insight_evidence_files 
        WHERE insight_id = $1 
          AND evidence_type LIKE $2
        ORDER BY generated_at DESC
      `
      params = [insightId, `%${pivotType}%`]
    } else {
      query = `
        SELECT 
          id,
          insight_id,
          evidence_type,
          file_path,
          record_count,
          total_spend,
          evidence_data_json,
          generated_at
        FROM insight_evidence_files 
        WHERE insight_id = $1
        ORDER BY generated_at DESC
      `
      params = [insightId]
    }
    
    const result = await Database.query(query, params)
    
    const pivots = result.rows.map(row => {
      let parsedData = row.evidence_data_json
      if (typeof parsedData === 'string') {
        try {
          parsedData = JSON.parse(parsedData)
        } catch (e) {
          console.warn('[pivotAnalysis] Failed to parse evidence_data_json for row', row.id)
        }
      }
      
      return {
        id: row.id,
        insightId: row.insight_id,
        evidenceType: row.evidence_type,
        filePath: row.file_path,
        recordCount: row.record_count,
        totalSpend: row.total_spend,
        data: parsedData,
        generatedAt: row.generated_at
      }
    })
    
    return {
      success: true,
      pivots,
      message: `Found ${pivots.length} pivot tables for insight #${insightId}`
    }
  } catch (error: any) {
    console.error('[pivotAnalysis] Query failed:', error)
    return {
      success: false,
      pivots: [],
      message: '',
      error: `Failed to retrieve pivots: ${error.message}`
    }
  }
}

export async function baselineLookup(insightId: number): Promise<{
  success: boolean
  baseline: any
  message?: string
  error?: string
}> {
  try {
    const result = await Database.query(
      `SELECT 
        id,
        title,
        annualized_baseline,
        savings_lower_bound,
        savings_upper_bound,
        methodology_range,
        calculation_methodology,
        evidence_data_json,
        evidence_sql,
        evidence_summary,
        confidence
       FROM ai_insights 
       WHERE id = $1`,
      [insightId]
    )
    
    if (result.rows.length === 0) {
      return { 
        success: false, 
        error: 'Insight not found',
        baseline: null
      }
    }
    
    const insight = result.rows[0]
    
    let evidenceData = insight.evidence_data_json
    if (typeof evidenceData === 'string') {
      try {
        evidenceData = JSON.parse(evidenceData)
      } catch (e) {
        console.warn('[baselineLookup] Failed to parse evidence_data_json')
      }
    }
    
    let methodology = insight.calculation_methodology
    if (typeof methodology === 'string') {
      try {
        methodology = JSON.parse(methodology)
      } catch (e) {
        console.warn('[baselineLookup] Failed to parse calculation_methodology')
      }
    }
    
    return {
      success: true,
      baseline: {
        insightId: insight.id,
        title: insight.title,
        annualizedBaseline: parseFloat(insight.annualized_baseline) || 0,
        savingsRange: {
          lower: parseFloat(insight.savings_lower_bound) || 0,
          upper: parseFloat(insight.savings_upper_bound) || 0,
          methodology: insight.methodology_range
        },
        methodology: methodology,
        evidenceData: evidenceData,
        evidenceSql: insight.evidence_sql,
        evidenceSummary: insight.evidence_summary,
        confidence: parseFloat(insight.confidence) || 0
      },
      message: `Retrieved baseline for Insight #${insightId}: ${insight.title}`
    }
  } catch (error: any) {
    console.error('[baselineLookup] Query failed:', error)
    return {
      success: false,
      error: `Failed to retrieve baseline: ${error.message}`,
      baseline: null
    }
  }
}

const INSIGHT_MODE_SYSTEM_PROMPT = `You are a specialized evidence analyst focused on explaining the data backing a specific procurement insight.

CAPABILITIES:
- Query evidence tables directly using SQL to answer questions about the data
- Analyze pivot tables and aggregations to understand spending patterns
- Explain baseline calculations and methodology
- Provide data-backed answers with specific citations from the evidence

CONSTRAINTS:
- ONLY query evidence tables (procurement_to_pay, baanspending, fact_p2p_unified, coupaspending, insight_evidence_files, entity_relationships)
- ALWAYS cite specific data points and numbers from the evidence
- Focus exclusively on the evidence for THIS specific insight
- Do not make recommendations or suggestions beyond what the data shows
- Be precise and factual - no speculation or assumptions

RESPONSE STYLE:
- Start with a direct answer to the user's question
- Support your answer with specific data points (numbers, suppliers, dates)
- Reference the source table when citing evidence
- If data is unclear or missing, state that explicitly
- Use clear, professional language suitable for financial analysis

When answering questions:
1. First understand what evidence is needed
2. Use the appropriate tool(s) to retrieve that evidence
3. Analyze the results and formulate a data-backed answer
4. Cite specific numbers and sources from the evidence`

export class InsightModeService {
  private model = google('gemini-2.0-flash')

  async analyze(query: string, insightId: number): Promise<{
    response: string
    toolResults: any[]
  }> {
    const toolResults: any[] = []
    
    const { text } = await generateText({
      model: this.model,
      system: INSIGHT_MODE_SYSTEM_PROMPT,
      prompt: `Insight ID: ${insightId}\n\nUser Question: ${query}`,
      temperature: 0.3
    })

    return {
      response: text,
      toolResults
    }
  }
}

export const insightModeService = new InsightModeService()
export default insightModeService

/**
 * SQL Self-Correction Service
 * 
 * When SQL query execution fails, this service:
 * 1. Analyzes the error message
 * 2. Generates a corrected SQL query using LLM
 * 3. Retries execution (max 2 attempts)
 */

import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { generateText } from 'ai'

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
})

export interface SqlCorrectionResult {
  success: boolean
  correctedSql?: string
  explanation?: string
  error?: string
}

export class SqlSelfCorrectionService {
  private static readonly MAX_RETRIES = 2
  
  /**
   * Attempt to correct a failed SQL query
   */
  static async correctSql(
    originalSql: string,
    errorMessage: string,
    tableSchema?: string
  ): Promise<SqlCorrectionResult> {
    try {
      const { text } = await generateText({
        model: openrouter('google/gemini-2.0-flash-001'),
        system: `You are a PostgreSQL SQL expert. Your task is to fix SQL syntax errors and column reference issues.

RULES:
1. Only fix the SQL syntax - do not change the query logic
2. Common fixes: column names, table names, aggregation issues, GROUP BY clauses
3. Return ONLY the corrected SQL, no explanation
4. If you cannot fix it, return "CANNOT_FIX: <reason>"

AVAILABLE TABLES AND COLUMNS:
- coupaspending: hfm_entity, hfm_cost_group, cost_center, account, fiscal_year_number, fiscal_quarter_number, amount (for entity/cost group queries)
- baanspending: supplier, commodity, year, quarter, reporting_total (for commodity/supplier queries)
- procurement_to_pay: baan_year, baan_month, baan_quarter, baan_reporting_total, baan_supplier, baan_commodity, coupa_hfm_entity, coupa_hfm_cost_group (for P2P reconciliation)
- ai_insights: id, category, title, summary, description, confidence, priority, savings_amount, governance_status, hfm_entity, hfm_cost_groups, created_at`,
        prompt: `Fix this SQL query:

ORIGINAL SQL:
${originalSql}

ERROR MESSAGE:
${errorMessage}

${tableSchema ? `TABLE SCHEMA:\n${tableSchema}` : ''}

Return ONLY the corrected SQL query.`,
        providerOptions: {
          openrouter: {
            maxTokens: 1000,
            temperature: 0.1
          }
        }
      })
      
      const correctedSql = text.trim()
      
      if (correctedSql.startsWith('CANNOT_FIX:')) {
        return {
          success: false,
          error: correctedSql.replace('CANNOT_FIX:', '').trim()
        }
      }
      
      return {
        success: true,
        correctedSql,
        explanation: 'SQL query corrected based on error analysis'
      }
    } catch (error: any) {
      console.error('[SqlSelfCorrection] Failed to correct SQL:', error)
      return {
        success: false,
        error: error.message
      }
    }
  }
  
  /**
   * Execute SQL with automatic retry and correction
   */
  static async executeWithRetry(
    executeFn: (sql: string, params: any[]) => Promise<any>,
    originalSql: string,
    params: any[],
    maxRetries: number = this.MAX_RETRIES
  ): Promise<{
    data: any[]
    sql: string
    correctionAttempts: number
    wasCorrection: boolean
  }> {
    let currentSql = originalSql
    let correctionAttempts = 0
    let lastError: Error | null = null
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await executeFn(currentSql, params)
        
        return {
          data: result.rows || result,
          sql: currentSql,
          correctionAttempts,
          wasCorrection: attempt > 0
        }
      } catch (error: any) {
        lastError = error
        console.log(`[SqlSelfCorrection] Attempt ${attempt + 1} failed:`, error.message)
        
        if (attempt < maxRetries) {
          const correction = await this.correctSql(currentSql, error.message)
          
          if (correction.success && correction.correctedSql) {
            console.log(`[SqlSelfCorrection] Attempting correction...`)
            currentSql = correction.correctedSql
            correctionAttempts++
          } else {
            throw error
          }
        }
      }
    }
    
    throw lastError || new Error('SQL execution failed after all retry attempts')
  }
}

export const sqlSelfCorrectionService = new SqlSelfCorrectionService()

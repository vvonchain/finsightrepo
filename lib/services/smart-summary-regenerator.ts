/**
 * Smart Summary Regenerator
 * 
 * Uses GPT-5 to regenerate executive summaries, deep dive questions,
 * and recommendations based on ACTUAL evidence data.
 */

import Database from '@/lib/database'
import { EvidenceValidator, EvidenceData } from './evidence-validator'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { generateText } from 'ai'

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
})

export interface RegeneratedContent {
  executiveSummary: string
  deepDiveQuestions: string[]
  recommendedActions: string[]
  assumptions: string[]
}

export class SmartSummaryRegenerator {
  /**
   * Regenerate all content for an insight based on evidence
   */
  static async regenerateInsightContent(
    insightId: number
  ): Promise<RegeneratedContent | null> {
    try {
      // Get insight data
      const insight = await Database.query(
        `SELECT 
          id, title, category, savings_amount, savings_percentage,
          evidence_data_json, evidence_tables, calculation_methodology
        FROM ai_insights WHERE id = $1`,
        [insightId]
      )

      if (insight.rows.length === 0) return null

      const insightData = insight.rows[0]
      const evidence = await EvidenceValidator.extractEvidenceData(insightId)

      if (!evidence) return null

      // Format evidence for GPT-5
      const evidenceSummary = this.formatEvidenceForGPT(insightData, evidence)

      // Generate new content using Gemini 3 Pro
      const { text } = await generateText({
        model: openrouter('google/gemini-3-pro-preview'),
        messages: [
          {
            role: 'system',
            content: `You are a CFO-grade financial analyst. Generate executive summaries and recommendations based ONLY on the actual evidence data provided. 

CRITICAL RULES:
1. Use ONLY suppliers, commodities, and amounts found in the evidence
2. All numbers must match the evidence exactly
3. Format currency as $XXK or $X.XM (not $X,XXX,XXX)
4. Do not invent or hallucinate any data
5. If the insight is about supplier X, do NOT mention supplier Y
6. Executive summary should be 3-5 concise bullet points
7. Each bullet should highlight key numbers in bold
8. Deep dive questions should ask specific questions about the data shown
9. Recommended actions should be concrete and actionable

Evidence data will always include:
- Suppliers involved
- Commodities/categories
- Actual transaction amounts
- Savings calculation methodology`
          },
          {
            role: 'user',
            content: `${evidenceSummary}

Generate:
1. Executive Summary (3-5 bullet points, highlight key numbers)
2. Deep Dive Questions (3-5 specific questions about this data)
3. Recommended Actions (3-5 concrete steps)
4. Assumptions (3-5 key assumptions)

Return as JSON:
{
  "executiveSummary": "• bullet 1\\n• bullet 2\\n• bullet 3",
  "deepDiveQuestions": ["question 1", "question 2", "question 3"],
  "recommendedActions": ["action 1", "action 2", "action 3"],
  "assumptions": ["assumption 1", "assumption 2", "assumption 3"]
}`
          }
        ],
        temperature: 0.3
      })

      // Parse response
      const jsonMatch = text.match(/\{[\s\S]*\}/)
      if (!jsonMatch) {
        console.error('Failed to parse GPT-5 response:', text)
        return null
      }

      const content = JSON.parse(jsonMatch[0])

      return {
        executiveSummary: content.executiveSummary,
        deepDiveQuestions: content.deepDiveQuestions || [],
        recommendedActions: content.recommendedActions || [],
        assumptions: content.assumptions || []
      }
    } catch (error) {
      console.error(`Error regenerating content for insight ${insightId}:`, error)
      return null
    }
  }

  /**
   * Format evidence data for GPT-5 prompt
   */
  private static formatEvidenceForGPT(insightData: any, evidence: EvidenceData): string {
    const calcMethodology = insightData.calculation_methodology || {}
    
    return `INSIGHT TITLE: ${insightData.title}
CATEGORY: ${insightData.category || 'Cost Savings'}

ACTUAL EVIDENCE DATA:
- Suppliers: ${evidence.suppliers.join(', ')}
- Commodities: ${evidence.commodities.join(', ')}
- Total Spend: ${this.formatCurrency(evidence.amounts.totalSpend)}
- Savings Amount: ${this.formatCurrency(evidence.amounts.savingsAmount)}
- Savings Percentage: ${evidence.amounts.savingsPercentage.toFixed(1)}%
- Transaction Count: ${evidence.transactionCount}
- Date Range: ${evidence.dateRange.start} to ${evidence.dateRange.end}

CALCULATION METHODOLOGY:
- Method: ${calcMethodology.method || 'Volume Discount'}
- Rate: ${calcMethodology.rate || evidence.amounts.savingsPercentage.toFixed(1)}%
- Formula: Baseline Spend × Discount Rate = Savings

CONTEXT:
- This is manufacturing overhead analytics
- Focus on procurement cost optimization
- Data from Baan and Coupa systems
- 2025 data is through Q2 only (H1 actuals)`
  }

  /**
   * Format currency
   */
  private static formatCurrency(amount: number): string {
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`
    } else if (amount >= 1000) {
      return `$${Math.round(amount / 1000)}K`
    } else {
      return `$${Math.round(amount)}`
    }
  }

  /**
   * Update insight in database with regenerated content
   */
  static async updateInsight(
    insightId: number,
    content: RegeneratedContent
  ): Promise<boolean> {
    try {
      await Database.query(
        `UPDATE ai_insights SET
          executive_summary = $1,
          deep_dive_questions = $2,
          recommended_actions = $3,
          assumptions = $4,
          updated_at = NOW()
        WHERE id = $5`,
        [
          content.executiveSummary,
          JSON.stringify(content.deepDiveQuestions),
          JSON.stringify(content.recommendedActions),
          JSON.stringify(content.assumptions),
          insightId
        ]
      )

      console.log(`✅ Updated insight #${insightId} with regenerated content`)
      return true
    } catch (error) {
      console.error(`Error updating insight #${insightId}:`, error)
      return false
    }
  }

  /**
   * Regenerate and update an insight
   */
  static async regenerateAndUpdate(insightId: number): Promise<boolean> {
    const content = await this.regenerateInsightContent(insightId)
    if (!content) return false

    return await this.updateInsight(insightId, content)
  }

  /**
   * Batch regenerate insights
   */
  static async batchRegenerate(insightIds: number[]): Promise<{
    success: number[]
    failed: number[]
  }> {
    const success: number[] = []
    const failed: number[] = []

    for (const id of insightIds) {
      console.log(`Processing insight #${id}...`)
      const result = await this.regenerateAndUpdate(id)
      
      if (result) {
        success.push(id)
      } else {
        failed.push(id)
      }

      // Rate limit: wait 1 second between API calls
      await new Promise(resolve => setTimeout(resolve, 1000))
    }

    return { success, failed }
  }
}

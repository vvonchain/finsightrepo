/**
 * CFO-Grade Insight Regenerator
 * 
 * Regenerates insights to meet CFO-grade standards:
 * - Savings as ranges (not single numbers)
 * - Restructured executive summaries (bullets at top, financial impact separate)
 * - Evidence justification in methodology (WHY, not just WHAT)
 * - All numbers consistent across database and narrative
 */

import { generateText } from 'ai'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import Database from '../database'

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
})

interface RangeEstimate {
  low: number
  high: number
  midpoint: number
  methodology: string
  confidenceLevel: string
}

export class CFOGradeRegenerator {
  /**
   * Calculate realistic range based on methodology and confidence
   */
  static calculateSavingsRange(
    baseAmount: number,
    methodology: string,
    evidenceQuality: number = 85
  ): RangeEstimate {
    // Methodology-based ranges (CFO-approved) - ALL capped at 15% max range
    const methodologyRanges: { [key: string]: { min: number, max: number } } = {
      'volume discount': { min: 5, max: 8 },
      'supplier consolidation': { min: 5, max: 10 },
      'waste elimination': { min: 7, max: 13 },
      'payment terms': { min: 2, max: 3 },
      'strategic initiative': { min: 8, max: 15 },
      'process optimization': { min: 3, max: 12 },
      'contract renegotiation': { min: 4, max: 15 },
      'other': { min: 3, max: 15 }
    }

    // Determine methodology type
    let selectedRange = methodologyRanges['other']
    for (const [key, range] of Object.entries(methodologyRanges)) {
      if (methodology.toLowerCase().includes(key)) {
        selectedRange = range
        break
      }
    }

    // Calculate variance based on evidence quality
    // High quality evidence (>80%) = tighter range
    // Lower quality evidence (<60%) = wider range
    const qualityMultiplier = evidenceQuality > 80 ? 0.8 : evidenceQuality > 60 ? 1.0 : 1.2
    
    // Base variance on methodology midpoint
    const methodologyMidpoint = (selectedRange.min + selectedRange.max) / 2
    let variance = (selectedRange.max - selectedRange.min) / 2 * qualityMultiplier

    // ENFORCE 15% MAX RANGE CONSTRAINT
    // Ensure the total range (variance * 2) never exceeds 15%
    const maxVariance = 7.5 // Half of 15% max range
    if (variance > maxVariance) {
      variance = maxVariance
    }

    // Calculate range
    const percentageLow = methodologyMidpoint - variance
    const percentageHigh = methodologyMidpoint + variance

    const low = Math.round(baseAmount * (1 - variance / 100))
    const high = Math.round(baseAmount * (1 + variance / 100))

    return {
      low,
      high,
      midpoint: baseAmount,
      methodology: methodology,
      confidenceLevel: evidenceQuality > 80 ? 'High (>80%)' : evidenceQuality > 60 ? 'Medium (60-80%)' : 'Lower (<60%)'
    }
  }

  /**
   * Regenerate a single insight to CFO-grade standards
   */
  static async regenerateInsight(insightId: number): Promise<boolean> {
    try {
      console.log(`\n🔄 Regenerating Insight #${insightId}...`)

      // Get current insight data
      const result = await Database.query(
        `SELECT 
          id, title, category, impact, savings_amount, savings_percentage,
          executive_summary, calculation_methodology, evidence_tables,
          recommendations, assumptions, deep_dive_questions
        FROM ai_insights
        WHERE id = $1`,
        [insightId]
      )

      if (result.rows.length === 0) {
        console.log(`❌ Insight #${insightId} not found`)
        return false
      }

      const insight = result.rows[0]

      // Calculate savings range
      const methodologyText = JSON.stringify(insight.calculation_methodology || {})
      const range = this.calculateSavingsRange(
        parseFloat(insight.savings_amount || 0),
        methodologyText,
        parseFloat(insight.confidence || 85)
      )

      console.log(`  💰 Savings Range: $${this.formatCurrency(range.low)} - $${this.formatCurrency(range.high)}`)

      // Extract evidence summary
      const evidenceSummary = this.extractEvidenceSummary(insight.evidence_tables)

      // Generate CFO-grade content with GPT-5
      const prompt = `You are a CFO-grade financial analyst. Regenerate this insight to meet executive standards.

CURRENT INSIGHT:
Title: ${insight.title}
Category: ${insight.category}
Current Summary: ${insight.executive_summary}

EVIDENCE DATA:
${evidenceSummary}

SAVINGS CALCULATION:
Base Amount: $${insight.savings_amount}
Range: $${this.formatCurrency(range.low)} - $${this.formatCurrency(range.high)} (${range.confidenceLevel} confidence)
Methodology: ${range.methodology}

REQUIREMENTS - CFO-GRADE STANDARDS:

1. EXECUTIVE SUMMARY (3-5 clear bullet points):
   - NO financial numbers or dollar amounts in bullets
   - Focus on business opportunity, timeline, and key insights
   - Use active, confident language (no "could", "possibly", "potentially")
   - Each bullet should be specific and actionable
   - Keep bullets concise (one sentence each)

2. FINANCIAL IMPACT (separate from summary):
   Format: "$${this.formatCurrency(range.low)}-$${this.formatCurrency(range.high)} annual savings"
   Include confidence level and methodology

3. CALCULATION METHODOLOGY:
   Must explain:
   - WHY these specific evidence records were selected
   - WHAT the calculation steps are
   - HOW the evidence supports the range estimate
   - Any assumptions or limitations

4. RECOMMENDATIONS (2-4 actionable items):
   - Specific next steps
   - Timeline for each action
   - Expected outcomes

5. ASSUMPTIONS (2-3 key assumptions):
   - Data quality limitations
   - Temporal considerations (2025 H1 actuals, H2 projected)
   - Business context

Generate ONLY valid JSON with this exact structure:
{
  "executive_summary": "• First bullet point\\n• Second bullet point\\n• Third bullet point",
  "financial_impact": "$${this.formatCurrency(range.low)}-$${this.formatCurrency(range.high)} annual savings (${range.confidenceLevel} confidence)",
  "calculation_methodology": {
    "why_this_evidence": "Explanation of WHY these records were selected",
    "calculation_steps": ["Step 1", "Step 2", "Step 3"],
    "how_evidence_supports_claim": "Detailed explanation",
    "assumptions": ["Assumption 1", "Assumption 2"]
  },
  "recommendations": ["Recommendation 1", "Recommendation 2", "Recommendation 3"],
  "assumptions": ["Key assumption 1", "Key assumption 2", "Key assumption 3"],
  "deep_dive_questions": ["Question 1?", "Question 2?", "Question 3?"]
}

CRITICAL: Use ONLY the actual evidence data provided. Do NOT hallucinate numbers, suppliers, or details.`

      const { text } = await generateText({
        model: openrouter('google/gemini-3-pro-preview'),
        messages: [
          {
            role: 'system',
            content: 'You are a CFO-grade financial analyst. Generate executive-ready insights with proper ranges, structured summaries, and evidence-backed claims. Output ONLY valid JSON.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        temperature: 0.3
      })

      // Parse response
      let regenerated
      try {
        // Extract JSON from response (handle markdown code blocks)
        const jsonMatch = text.match(/```json\s*([\s\S]*?)\s*```/) || text.match(/\{[\s\S]*\}/)
        const jsonText = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : text
        regenerated = JSON.parse(jsonText)
      } catch (e) {
        console.log(`❌ Failed to parse GPT-5 response: ${e}`)
        console.log(`Response: ${text.substring(0, 500)}...`)
        return false
      }

      // Update database
      await Database.query(
        `UPDATE ai_insights SET
          executive_summary = $1,
          impact = $2,
          calculation_methodology = $3,
          recommendations = $4,
          assumptions = $5,
          deep_dive_questions = $6,
          updated_at = NOW()
        WHERE id = $7`,
        [
          regenerated.executive_summary,
          regenerated.financial_impact,
          regenerated.calculation_methodology,
          JSON.stringify(regenerated.recommendations),
          JSON.stringify(regenerated.assumptions),
          JSON.stringify(regenerated.deep_dive_questions),
          insightId
        ]
      )

      console.log(`  ✅ Successfully regenerated insight #${insightId}`)
      return true

    } catch (error) {
      console.log(`  ❌ Error regenerating insight #${insightId}:`, error)
      return false
    }
  }

  /**
   * Extract summary from evidence tables
   */
  private static extractEvidenceSummary(evidenceTables: any): string {
    if (!evidenceTables || Object.keys(evidenceTables).length === 0) {
      return 'No evidence data available'
    }

    let summary = ''
    let recordCount = 0
    const suppliers = new Set<string>()
    const commodities = new Set<string>()
    let totalAmount = 0

    for (const [tableName, tableData] of Object.entries(evidenceTables)) {
      if (!tableData || !(tableData as any).data) continue

      const records = (tableData as any).data
      recordCount += records.length

      records.forEach((record: any) => {
        if (record.supplier) suppliers.add(record.supplier)
        if (record.commodity) commodities.add(record.commodity)
        if (record.reporting_total) totalAmount += parseFloat(record.reporting_total)
        if (record.total_spend) totalAmount += parseFloat(record.total_spend)
      })
    }

    summary += `Evidence Records: ${recordCount}\n`
    summary += `Unique Suppliers: ${suppliers.size}\n`
    if (suppliers.size > 0 && suppliers.size <= 5) {
      summary += `Top Suppliers: ${Array.from(suppliers).slice(0, 5).join(', ')}\n`
    }
    summary += `Unique Commodities: ${commodities.size}\n`
    summary += `Total Evidence Amount: $${this.formatCurrency(totalAmount)}\n`

    return summary
  }

  /**
   * Format currency for display
   */
  private static formatCurrency(amount: number): string {
    if (amount >= 1000000) {
      return `${(amount / 1000000).toFixed(1)}M`
    } else if (amount >= 1000) {
      return `${Math.round(amount / 1000)}K`
    } else {
      return `${Math.round(amount)}`
    }
  }

  /**
   * Batch regenerate insights
   */
  static async batchRegenerate(insightIds: number[], delayMs: number = 2000): Promise<{
    success: number
    failed: number
    details: { id: number, success: boolean }[]
  }> {
    const results = {
      success: 0,
      failed: 0,
      details: [] as { id: number, success: boolean }[]
    }

    for (let i = 0; i < insightIds.length; i++) {
      const id = insightIds[i]
      console.log(`\n[${i + 1}/${insightIds.length}] Processing insight #${id}`)

      const success = await this.regenerateInsight(id)
      
      if (success) {
        results.success++
      } else {
        results.failed++
      }

      results.details.push({ id, success })

      // Rate limiting: wait between API calls
      if (i < insightIds.length - 1) {
        await new Promise(resolve => setTimeout(resolve, delayMs))
      }
    }

    return results
  }
}

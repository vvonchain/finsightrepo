/**
 * Comprehensive Response Reviewer
 * Uses GPT-5.2-chat to analyze every aspect of AI responses:
 * - Words and tone
 * - Numbers and calculations
 * - Table selection accuracy
 * - Query routing correctness
 * - Response wording quality
 * - Business value and actionability
 */

import { generateObject } from 'ai'
import { z } from 'zod'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY || ''
})

export interface ReviewDimension {
  name: string
  score: number // 0-100
  issues: string[]
  suggestions: string[]
}

export interface ComprehensiveReviewResult {
  overallScore: number
  grade: string // A, B, C, D, F
  dimensions: {
    accuracy: ReviewDimension
    completeness: ReviewDimension
    formatting: ReviewDimension
    businessValue: ReviewDimension
    tone: ReviewDimension
    numbers: ReviewDimension
    tableSelection: ReviewDimension
    queryRouting: ReviewDimension
  }
  criticalIssues: string[]
  recommendations: string[]
  executiveSummary: string
}

const ReviewSchema = z.object({
  accuracy: z.object({
    score: z.number().min(0).max(100),
    issues: z.array(z.string()),
    suggestions: z.array(z.string())
  }),
  completeness: z.object({
    score: z.number().min(0).max(100),
    issues: z.array(z.string()),
    suggestions: z.array(z.string())
  }),
  formatting: z.object({
    score: z.number().min(0).max(100),
    issues: z.array(z.string()),
    suggestions: z.array(z.string())
  }),
  businessValue: z.object({
    score: z.number().min(0).max(100),
    issues: z.array(z.string()),
    suggestions: z.array(z.string())
  }),
  tone: z.object({
    score: z.number().min(0).max(100),
    issues: z.array(z.string()),
    suggestions: z.array(z.string())
  }),
  numbers: z.object({
    score: z.number().min(0).max(100),
    issues: z.array(z.string()),
    suggestions: z.array(z.string())
  }),
  tableSelection: z.object({
    score: z.number().min(0).max(100),
    issues: z.array(z.string()),
    suggestions: z.array(z.string())
  }),
  queryRouting: z.object({
    score: z.number().min(0).max(100),
    issues: z.array(z.string()),
    suggestions: z.array(z.string())
  }),
  criticalIssues: z.array(z.string()),
  recommendations: z.array(z.string()),
  executiveSummary: z.string()
})

export class ComprehensiveResponseReviewer {
  private model = openrouter('openai/gpt-4o-mini')

  async reviewResponse(params: {
    query: string
    response: string
    sqlExecuted?: string
    tableUsed?: string
    executionTimeMs?: number
    dataReturned?: any[]
    expectedIntent?: string
  }): Promise<ComprehensiveReviewResult> {
    const systemPrompt = `You are a CFO-grade quality assurance expert reviewing AI financial analytics responses.
Your role is to provide exhaustive, critical analysis of EVERY aspect of the response.

REVIEW DIMENSIONS:

1. ACCURACY (Data Correctness)
- Are all numbers accurate based on the data?
- Are calculations correct (percentages, totals, averages)?
- Are entity names spelled correctly?
- Are fiscal years and periods correctly labeled?

2. COMPLETENESS (Full Answer)
- Does the response fully answer the user's question?
- Are all relevant dimensions included (entity, cost group, time)?
- Is year-over-year comparison provided when applicable?
- Are both summary and detail levels present?

3. FORMATTING (Presentation)
- Is the response well-structured with clear headings?
- Are tables properly formatted?
- Are numbers formatted with commas and $ symbols?
- Is the hierarchy of information logical?

4. BUSINESS VALUE (Actionability)
- Does the response provide actionable insights?
- Are recommendations specific and grounded in data?
- Is strategic context provided?
- Are anomalies and opportunities highlighted?

5. TONE (Professional Communication)
- Is the language CFO-appropriate?
- Is it neutral and factual (no hyperbole)?
- Are findings presented professionally?
- Is confidence appropriately communicated?

6. NUMBERS (Numerical Integrity)
- Are all numbers properly formatted ($X,XXX,XXX)?
- Are percentages calculated correctly?
- Are comparisons (YoY, variance) accurate?
- Are totals consistent with line items?

7. TABLE SELECTION (Data Source)
- Was the correct source table used?
- coupaspending: For temporal, entity, cost group queries
- baanspending: For supplier, commodity queries
- baan_coupa_matched: For cross-dimensional (supplier + entity)
- Was the table appropriate for the query intent?

8. QUERY ROUTING (Intent Detection)
- Was the query intent correctly identified?
- Was the right handler/strategy used?
- Were filters correctly applied (year, quarter, entity)?
- Were aggregations appropriate?

Score each dimension 0-100 and provide specific issues and suggestions.`

    const userPrompt = `QUERY: "${params.query}"

RESPONSE:
${params.response}

${params.sqlExecuted ? `SQL EXECUTED: ${params.sqlExecuted}` : ''}
${params.tableUsed ? `TABLE USED: ${params.tableUsed}` : ''}
${params.executionTimeMs ? `EXECUTION TIME: ${params.executionTimeMs}ms` : ''}
${params.expectedIntent ? `EXPECTED INTENT: ${params.expectedIntent}` : ''}
${params.dataReturned ? `DATA ROWS RETURNED: ${params.dataReturned.length}` : ''}

Provide a comprehensive review of this response across all 8 dimensions.
Be critical and specific - identify every issue no matter how small.
CFO-grade analysis requires perfection.`

    try {
      const result = await generateObject({
        model: this.model,
        schema: ReviewSchema,
        system: systemPrompt,
        prompt: userPrompt
      })

      const review = result.object

      const dimensions = {
        accuracy: { name: 'Accuracy', ...review.accuracy },
        completeness: { name: 'Completeness', ...review.completeness },
        formatting: { name: 'Formatting', ...review.formatting },
        businessValue: { name: 'Business Value', ...review.businessValue },
        tone: { name: 'Tone', ...review.tone },
        numbers: { name: 'Numbers', ...review.numbers },
        tableSelection: { name: 'Table Selection', ...review.tableSelection },
        queryRouting: { name: 'Query Routing', ...review.queryRouting }
      }

      const scores = Object.values(dimensions).map(d => d.score)
      const overallScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      
      const grade = this.calculateGrade(overallScore)

      return {
        overallScore,
        grade,
        dimensions,
        criticalIssues: review.criticalIssues,
        recommendations: review.recommendations,
        executiveSummary: review.executiveSummary
      }
    } catch (error) {
      console.error('[ComprehensiveResponseReviewer] Error:', error)
      throw error
    }
  }

  private calculateGrade(score: number): string {
    if (score >= 90) return 'A'
    if (score >= 80) return 'B'
    if (score >= 70) return 'C'
    if (score >= 60) return 'D'
    return 'F'
  }

  formatReviewReport(review: ComprehensiveReviewResult): string {
    const lines: string[] = []
    
    lines.push('═══════════════════════════════════════════════════════════════')
    lines.push('              COMPREHENSIVE RESPONSE REVIEW REPORT              ')
    lines.push('═══════════════════════════════════════════════════════════════')
    lines.push('')
    lines.push(`OVERALL SCORE: ${review.overallScore}/100 (Grade: ${review.grade})`)
    lines.push('')
    lines.push('───────────────────────────────────────────────────────────────')
    lines.push('DIMENSION SCORES')
    lines.push('───────────────────────────────────────────────────────────────')
    
    for (const [key, dim] of Object.entries(review.dimensions)) {
      const bar = '█'.repeat(Math.floor(dim.score / 5)) + '░'.repeat(20 - Math.floor(dim.score / 5))
      lines.push(`${dim.name.padEnd(16)} ${bar} ${dim.score}/100`)
      
      if (dim.issues.length > 0) {
        lines.push(`  Issues:`)
        dim.issues.forEach(issue => lines.push(`    - ${issue}`))
      }
      if (dim.suggestions.length > 0) {
        lines.push(`  Suggestions:`)
        dim.suggestions.forEach(sugg => lines.push(`    + ${sugg}`))
      }
      lines.push('')
    }
    
    if (review.criticalIssues.length > 0) {
      lines.push('───────────────────────────────────────────────────────────────')
      lines.push('CRITICAL ISSUES')
      lines.push('───────────────────────────────────────────────────────────────')
      review.criticalIssues.forEach((issue, i) => lines.push(`${i + 1}. ${issue}`))
      lines.push('')
    }
    
    if (review.recommendations.length > 0) {
      lines.push('───────────────────────────────────────────────────────────────')
      lines.push('RECOMMENDATIONS')
      lines.push('───────────────────────────────────────────────────────────────')
      review.recommendations.forEach((rec, i) => lines.push(`${i + 1}. ${rec}`))
      lines.push('')
    }
    
    lines.push('───────────────────────────────────────────────────────────────')
    lines.push('EXECUTIVE SUMMARY')
    lines.push('───────────────────────────────────────────────────────────────')
    lines.push(review.executiveSummary)
    lines.push('')
    lines.push('═══════════════════════════════════════════════════════════════')
    
    return lines.join('\n')
  }
}

export const comprehensiveReviewer = new ComprehensiveResponseReviewer()

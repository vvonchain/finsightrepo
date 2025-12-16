/**
 * Insight Context Manager Service
 * 
 * Tracks the active insight being analyzed and provides formatted context
 * for LLM queries to maintain context retention during deep dive sessions.
 */

import Database from '@/lib/database'

export interface ActiveInsightContext {
  id: number
  title: string
  category: string
  executive_summary: string
  savings_amount?: number
  savings_lower_bound?: number
  savings_upper_bound?: number
  methodology_range?: string
  hfm_entity?: string
  hfm_cost_groups?: string[]
  recommendations?: any
  deep_dive_questions?: any
  assumptions?: any
  evidence_sql?: string
  evidence_summary?: string
  calculation_methodology?: any
  confidence_score?: number
  annualized_baseline?: number
  deep_dive_summary?: string
  created_at?: Date
  updated_at?: Date
}

export interface InsightContextPrompt {
  systemPrompt: string
  userContextPrefix: string
  suggestedQuestions: string[]
}

export class InsightContextManager {
  private static instance: InsightContextManager
  private activeInsights: Map<string, ActiveInsightContext> = new Map() // Key: conversationId
  
  private constructor() {}

  static getInstance(): InsightContextManager {
    if (!InsightContextManager.instance) {
      InsightContextManager.instance = new InsightContextManager()
    }
    return InsightContextManager.instance
  }

  /**
   * Track an active insight for a conversation
   */
  async trackActiveInsight(
    conversationId: string,
    insightId: number,
    insightData?: ActiveInsightContext
  ): Promise<ActiveInsightContext | null> {
    try {
      // If data is provided, use it directly
      if (insightData) {
        this.activeInsights.set(conversationId, insightData)
        console.log(`[InsightContext] Tracking insight #${insightId} for conversation ${conversationId}`)
        return insightData
      }

      // Otherwise, fetch from database
      const result = await Database.query(
        `SELECT 
          id, title, category, executive_summary,
          savings_amount, savings_lower_bound, savings_upper_bound,
          methodology_range, hfm_entity, hfm_cost_groups,
          recommendations, deep_dive_questions, assumptions,
          evidence_sql, evidence_summary, calculation_methodology,
          annualized_baseline, deep_dive_summary,
          created_at, updated_at
         FROM ai_insights
         WHERE id = $1`,
        [insightId]
      )

      if (result.rows.length === 0) {
        console.warn(`[InsightContext] Insight #${insightId} not found`)
        return null
      }

      const insight = result.rows[0] as ActiveInsightContext
      this.activeInsights.set(conversationId, insight)
      
      console.log(`[InsightContext] Tracking insight #${insightId}: "${insight.title}" for conversation ${conversationId}`)
      return insight
    } catch (error) {
      console.error('[InsightContext] Failed to track insight:', error)
      return null
    }
  }

  /**
   * Get the active insight for a conversation
   */
  getActiveInsightContext(conversationId: string): ActiveInsightContext | null {
    return this.activeInsights.get(conversationId) || null
  }

  /**
   * Clear the active insight for a conversation
   */
  clearActiveInsight(conversationId: string): void {
    this.activeInsights.delete(conversationId)
    console.log(`[InsightContext] Cleared insight context for conversation ${conversationId}`)
  }

  /**
   * Check if a conversation has an active insight
   */
  hasActiveInsight(conversationId: string): boolean {
    return this.activeInsights.has(conversationId)
  }

  /**
   * Build a formatted context prompt for the LLM
   */
  buildContextPrompt(conversationId: string): InsightContextPrompt | null {
    const insight = this.getActiveInsightContext(conversationId)
    
    if (!insight) {
      return null
    }

    // Build comprehensive system prompt
    const systemPrompt = this.buildSystemPrompt(insight)
    
    // Build user context prefix that gets added to each query
    const userContextPrefix = this.buildUserContextPrefix(insight)
    
    // Extract suggested questions
    const suggestedQuestions = this.extractSuggestedQuestions(insight)

    return {
      systemPrompt,
      userContextPrefix,
      suggestedQuestions
    }
  }

  /**
   * Build system-level context prompt
   */
  private buildSystemPrompt(insight: ActiveInsightContext): string {
    const parts: string[] = [
      `You are currently analyzing a specific insight from the user's financial analysis system.`,
      ``,
      `ACTIVE INSIGHT CONTEXT:`,
      `- Insight ID: #${insight.id}`,
      `- Title: ${insight.title}`,
      `- Category: ${insight.category}`,
      ``
    ]

    // Add executive summary
    if (insight.executive_summary) {
      parts.push(`EXECUTIVE SUMMARY:`)
      parts.push(insight.executive_summary.substring(0, 500))
      parts.push(``)
    }

    // Add financial metrics
    if (insight.savings_amount || insight.annualized_baseline) {
      parts.push(`KEY FINANCIAL METRICS:`)
      
      if (insight.savings_amount) {
        parts.push(`- Identified Savings: $${insight.savings_amount.toLocaleString()}`)
        
        if (insight.savings_lower_bound && insight.savings_upper_bound) {
          parts.push(`- Savings Range: $${insight.savings_lower_bound.toLocaleString()} - $${insight.savings_upper_bound.toLocaleString()}`)
        }
      }
      
      if (insight.annualized_baseline) {
        parts.push(`- Annualized Baseline: $${insight.annualized_baseline.toLocaleString()}`)
      }
      
      if (insight.confidence_score) {
        parts.push(`- Confidence Score: ${(insight.confidence_score * 100).toFixed(0)}%`)
      }
      
      parts.push(``)
    }

    // Add HFM entity context
    if (insight.hfm_entity) {
      parts.push(`HFM ENTITY CONTEXT:`)
      parts.push(`- Entity: ${insight.hfm_entity}`)
      
      if (insight.hfm_cost_groups && insight.hfm_cost_groups.length > 0) {
        parts.push(`- Cost Groups: ${insight.hfm_cost_groups.join(', ')}`)
      }
      
      parts.push(``)
    }

    // Add methodology if available
    if (insight.calculation_methodology) {
      parts.push(`METHODOLOGY:`)
      const methodology = typeof insight.calculation_methodology === 'string' 
        ? insight.calculation_methodology 
        : JSON.stringify(insight.calculation_methodology, null, 2)
      parts.push(methodology.substring(0, 300))
      parts.push(``)
    }

    // Add deep dive summary if available
    if (insight.deep_dive_summary) {
      parts.push(`DEEP DIVE SUMMARY:`)
      parts.push(insight.deep_dive_summary.substring(0, 400))
      parts.push(``)
    }

    // Add guidance for responses
    parts.push(`IMPORTANT INSTRUCTIONS:`)
    parts.push(`- All follow-up questions should be answered in the context of this specific insight`)
    parts.push(`- Reference the insight details when providing analysis`)
    parts.push(`- Use the evidence SQL and data associated with this insight when needed`)
    parts.push(`- If the user asks about "this insight" or "the insight", they mean Insight #${insight.id}: "${insight.title}"`)
    parts.push(`- Maintain focus on the specific suppliers, categories, or entities mentioned in this insight`)

    return parts.join('\n')
  }

  /**
   * Build user context prefix for queries
   */
  private buildUserContextPrefix(insight: ActiveInsightContext): string {
    return `[Analyzing Insight #${insight.id}: "${insight.title}"] `
  }

  /**
   * Extract suggested questions from insight
   */
  private extractSuggestedQuestions(insight: ActiveInsightContext): string[] {
    const questions: string[] = []

    // Add deep dive questions if available
    if (insight.deep_dive_questions) {
      try {
        const deepDiveQuestions = typeof insight.deep_dive_questions === 'string'
          ? JSON.parse(insight.deep_dive_questions)
          : insight.deep_dive_questions

        if (Array.isArray(deepDiveQuestions)) {
          questions.push(...deepDiveQuestions.slice(0, 5))
        }
      } catch (error) {
        console.warn('[InsightContext] Failed to parse deep_dive_questions:', error)
      }
    }

    // Add category-specific questions
    const category = insight.category?.toLowerCase() || ''
    
    if (category.includes('supplier') && questions.length < 3) {
      questions.push(`What are the top suppliers in this analysis?`)
      questions.push(`How has spending with these suppliers trended?`)
    }
    
    if (category.includes('commodity') && questions.length < 3) {
      questions.push(`What are the key cost drivers in this commodity category?`)
      questions.push(`How does this compare to industry benchmarks?`)
    }

    if (category.includes('cost') && questions.length < 3) {
      questions.push(`What is the implementation timeline for this cost reduction?`)
      questions.push(`What are the potential risks?`)
    }

    // Generic fallback questions
    if (questions.length < 3) {
      questions.push(`Can you provide more details about the evidence supporting this insight?`)
      questions.push(`What are the key assumptions behind this analysis?`)
      questions.push(`How confident should I be in these findings?`)
    }

    return questions.slice(0, 5)
  }

  /**
   * Get a summary of the active insight for display
   */
  getInsightSummary(conversationId: string): {
    id: number
    title: string
    category: string
    savingsAmount?: number
  } | null {
    const insight = this.getActiveInsightContext(conversationId)
    
    if (!insight) {
      return null
    }

    return {
      id: insight.id,
      title: insight.title,
      category: insight.category,
      savingsAmount: insight.savings_amount
    }
  }

  /**
   * Clear all active insights (for cleanup)
   */
  clearAll(): void {
    this.activeInsights.clear()
    console.log('[InsightContext] Cleared all active insights')
  }
}

// Export singleton instance
export const insightContextManager = InsightContextManager.getInstance()

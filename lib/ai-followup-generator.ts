import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { generateText } from 'ai'

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
})

export interface AIFollowUpContext {
  userQuery: string
  aiResponse: string
  recordCount?: number
  dataSource?: string
  queryType?: string
}

export class AIFollowUpGenerator {
  /**
   * Generate 3 context-aware exploratory questions using AI
   * Questions are tailored to what the user is actually asking about
   */
  async generateFollowUps(context: AIFollowUpContext): Promise<string[]> {
    const { userQuery, aiResponse, recordCount, dataSource, queryType } = context

    try {
      const { text } = await generateText({
        model: openrouter('google/gemini-3-pro-preview'),
        temperature: 0.7,
        messages: [
          {
            role: 'system',
            content: `You are a financial analyst assistant helping users explore manufacturing overhead data. 
            
Your task: Generate exactly 3 simple, personalized, and contextual follow-up questions based on the user's query and the AI's response.

CRITICAL RULES - Follow-up questions must be:
1. SIMPLE & DIRECT - Use everyday language, 8-12 words max per question
2. PERSONALIZED TO THE QUERY - Explore similar dimensions, entities, or time periods mentioned in the conversation
3. CONTEXTUAL - Take the user deeper into the current analysis, don't go broad
4. ACTIONABLE - Ask for specific visualizations, breakdowns, or comparisons

Examples of GOOD follow-ups (simple, contextual, personalized):
- User asked about "LEAsheville spending" → Good: "Show LEAsheville spending by quarter"
- User asked about "top commodities" → Good: "Show suppliers for the top commodity"
- User asked about "FY2024 trends" → Good: "Compare FY2024 vs FY2023"
- User asked about "Professional Services" → Good: "Show Professional Services by supplier"

Examples of BAD follow-ups (too broad, not contextual):
- "Identify cost reduction opportunities" ❌
- "Analyze spending patterns across all categories" ❌
- "What insights can we derive from this data?" ❌

Strategy: Look at specific entities, time periods, or dimensions mentioned in the query/response, then suggest exploring:
- Adjacent time periods (FY2024 → FY2023, Q1 → Q2)
- Drill-downs (Entity → Cost Centers, Commodity → Suppliers)
- Similar dimensions (One supplier → Top 5 suppliers)
- Visualizations (table → chart/trend)

Format: Return ONLY the 3 questions, one per line, without numbering or bullets.`
          },
          {
            role: 'user',
            content: `User asked: "${userQuery}"

AI responded: "${aiResponse.substring(0, 500)}"${aiResponse.length > 500 ? '...' : ''}

Context:
- Records returned: ${recordCount || 'N/A'}
- Data source: ${dataSource || 'N/A'}
- Query type: ${queryType || 'general'}

Generate 3 follow-up questions that would naturally help the user explore this topic further.`
          }
        ]
      })

      // Parse the response into 3 questions
      const questions = text
        .split('\n')
        .map(q => q.trim())
        .filter(q => q.length > 0 && !q.match(/^\d+[\.\)]/)) // Remove numbering if present
        .slice(0, 3) // Take first 3

      // Ensure we always return exactly 3 questions
      if (questions.length < 3) {
        console.warn('[AIFollowUpGenerator] Less than 3 questions generated, using fallbacks')
        return this.getFallbackQuestions(userQuery, queryType)
      }

      return questions
    } catch (error) {
      console.error('[AIFollowUpGenerator] Error generating follow-ups:', error)
      return this.getFallbackQuestions(userQuery, queryType)
    }
  }

  /**
   * Fallback questions based on query type
   * UPDATED: Simpler questions that produce working queries
   */
  private getFallbackQuestions(userQuery: string, queryType?: string): string[] {
    const queryLower = userQuery.toLowerCase()

    // Spending-related - simple drill-downs
    if (queryLower.includes('spend') || queryLower.includes('cost')) {
      return [
        'Show this by quarter',
        'Compare 2023 vs 2024',
        'Show top 5 suppliers'
      ]
    }

    // Supplier-related - adjacent dimensions
    if (queryLower.includes('supplier') || queryLower.includes('vendor')) {
      return [
        'Show this supplier by quarter',
        'What commodities do they supply?',
        'Compare 2023 vs 2024'
      ]
    }

    // Commodity-related - drill-downs
    if (queryLower.includes('commodity') || queryLower.includes('commodities')) {
      return [
        'Show top suppliers for this commodity',
        'Show spending by year',
        'Break down by quarter'
      ]
    }

    // Trend-related - temporal comparisons
    if (queryLower.includes('trend') || queryLower.includes('quarter')) {
      return [
        'Compare to last year',
        'Show by entity',
        'Show top 5 items'
      ]
    }

    // Entity-related - cost group and temporal
    if (queryLower.includes('entity') || queryLower.includes('entities') || queryLower.includes('leasheville')) {
      return [
        'Show by cost group',
        'Compare 2023 vs 2024',
        'Show by quarter'
      ]
    }

    // Default - simple, actionable
    return [
      'Show by entity',
      'Compare 2023 vs 2024',
      'Show top 5 suppliers'
    ]
  }
}

// Export singleton instance
export const aiFollowUpGenerator = new AIFollowUpGenerator()

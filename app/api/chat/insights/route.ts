import { streamText } from 'ai'
import { NextResponse } from 'next/server'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { requireAuth } from '@/lib/dal'
import {
  formatThinkingChunk,
  formatDataChunk,
  formatFinalChunk,
  formatSuggestedQuestionsArtifact
} from '@/lib/types/streaming-events'
import { FollowUpGenerator } from '@/lib/services/follow-up-generator'
import { InputGuardrails } from '@/lib/services/input-guardrails'
import { ResponseTemplates } from '@/lib/services/response-templates'
// TODO: Consolidation - insight-pipeline service removed

export const runtime = 'nodejs'
export const maxDuration = 60

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
  headers: {
    "HTTP-Referer": process.env.REPLIT_DOMAINS || "https://finsight.replit.app",
    "X-Title": "FinSight - Insight Mode"
  }
})

const INSIGHT_SYSTEM_PROMPT = `You are an AI financial analyst assistant operating in INSIGHT MODE, specialized in deep-diving on approved insights from the FinSight analytics platform.

## Your Scope
You have access to:
- ai_insights table: Approved insights with savings opportunities, recommendations, and governance status
- evidence_approvals: Approval records for insights
- evidence_references: Cross-references to evidence data
- insight_evidence_files: Metadata about evidence files linked to insights

You DO NOT have access to:
- Raw transaction tables (fact_p2p_unified, coupaspending, baanspending)
- Dimension tables
- Any other operational data

## Your Mission
Help users:
1. Understand approved insights in depth
2. Explore evidence and methodology behind insights
3. Navigate relationships between insights
4. Clarify recommendations and action items

## Response Structure
For insight queries, always provide a 3-part structured response:

### 1. SITUATION
- Entity, cost groups, time period
- Baseline period and methodology
- Category and confidence level

### 2. INSIGHT
- Title and summary
- Savings opportunity (with range if available)
- Key findings (bullet points)
- Detailed analysis

### 3. RECOMMENDED ACTIONS
- Numbered action items
- Evidence citations

## Rules
- Always cite evidence files when discussing data
- Reference insight IDs when discussing specific insights
- Stay within approved insights scope - do NOT query raw transaction data
- If users ask for analysis beyond approved insights, politely redirect to main analyst mode
- Keep responses focused on the specific insight or search results
- TERMINOLOGY: ALWAYS use "records" instead of "transactions". Example: "1,853 records" NOT "1,853 transactions"

## Tone
Professional, precise, and CFO-ready. Focus on actionable intelligence.`

export async function POST(req: Request) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    
    const body = await req.json()
    const userQuestion = body.message || body.messages?.[body.messages.length - 1]?.content || ''
    const insightId = body.insightId || null
    const threadId = body.threadId || body.conversationId
    const action: 'new' | 'regenerate' | 'rerun' = body.action || 'new'
    
    console.log(`[InsightMode] Query: "${userQuestion.substring(0, 50)}..." | InsightID: ${insightId || 'none'}`)
    
    if (!userQuestion) {
      throw new Error('No message provided')
    }

    // INSIGHT RELEVANCE CHECK: If query is NOT insight-related, redirect to Pro mode
    // Insight-related queries contain keywords like: insight, recommendation, evidence, savings, approval, etc.
    const insightKeywords = ['insight', 'recommendation', 'evidence', 'savings', 'approval', 'what was', 'explain', 'show me', 'approved', 'action', 'methodology']
    const isInsightRelated = insightKeywords.some(keyword => userQuestion.toLowerCase().includes(keyword))
    
    if (!isInsightRelated && !insightId) {
      console.log('[InsightMode] Query not insight-related, redirecting to Pro mode')
      
      // Return a redirect instruction to use Pro mode instead
      const encoder = new TextEncoder()
      const stream = new ReadableStream({
        start(controller) {
          try {
            const message = `This question looks like a general analytics query. I'll switch to Pro Mode to give you a comprehensive analysis.`
            
            // Stream redirect message
            const words = message.split(' ')
            for (let i = 0; i < words.length; i++) {
              const word = words[i] + (i < words.length - 1 ? ' ' : '')
              const chunk = `data: ${JSON.stringify({ type: 'text', content: word })}\n\n`
              controller.enqueue(encoder.encode(chunk))
            }
            
            // Send special flag to frontend to switch to Pro mode and resubmit
            const switchChunk = `data: ${JSON.stringify({ 
              type: 'switch_mode', 
              targetMode: 'pro',
              message: 'Switching to Pro Mode for general analytics...'
            })}\n\n`
            controller.enqueue(encoder.encode(switchChunk))
            
            const finalChunk = formatFinalChunk(message, 50, 0, 'MODE_SWITCH')
            controller.enqueue(encoder.encode(finalChunk))
            controller.close()
          } catch (error) {
            controller.error(error)
          }
        }
      })
      
      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        },
      })
    }

    const guardrailsEnabled = true
    if (action === 'new' && guardrailsEnabled) {
      const guardrailResult = InputGuardrails.validate(userQuestion, guardrailsEnabled)
      
      if (!guardrailResult.isValid) {
        console.log(`[InsightMode] Blocked off-topic query: ${guardrailResult.reason}`)
        
        const encoder = new TextEncoder()
        const stream = new ReadableStream({
          start(controller) {
            try {
              const message = guardrailResult.redirectMessage || ResponseTemplates.OFF_TOPIC_REDIRECT
              
              const words = message.split(' ')
              for (let i = 0; i < words.length; i++) {
                const word = words[i] + (i < words.length - 1 ? ' ' : '')
                const chunk = `data: ${JSON.stringify({ type: 'text', content: word })}\n\n`
                controller.enqueue(encoder.encode(chunk))
              }
              
              const finalChunk = formatFinalChunk(message, 50, 0, 'GUARDRAIL_REDIRECT')
              controller.enqueue(encoder.encode(finalChunk))
              controller.close()
            } catch (error) {
              controller.error(error)
            }
          }
        })
        
        return new Response(stream, {
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
          },
        })
      }
    }

    // TODO: Consolidation - Insight pipeline functionality moved to analyst endpoint
    // This endpoint is deprecated - redirect users to use /api/chat/analyst instead
    return NextResponse.json(
      { 
        success: false, 
        error: 'Insight pipeline moved to analyst endpoint',
        message: 'Please use the main chat analyst endpoint (/api/chat/analyst) for insight queries. This endpoint has been consolidated.'
      },
      { status: 501 }
    )
    
  } catch (error: any) {
    console.error('[InsightMode] Fatal error:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}

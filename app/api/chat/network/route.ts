/**
 * Network Chat Endpoint
 * 
 * Intelligent auto-routing chat endpoint using TypeScript services.
 * Routes queries to temporal or analytical services based on intent.
 * 
 * @module app/api/chat/network/route
 * @dependencies lib/mastra/network/query-network
 */

import { NextResponse } from 'next/server'
import { requireAuth } from '@/lib/dal'
import {
  formatThinkingChunk,
  formatToolCallChunk,
  formatDataChunk,
  formatFinalChunk
} from '@/lib/types/streaming-events'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 30

export async function POST(req: Request) {
  try {
    const session = await requireAuth()
    const userId = session.user.id
    
    const body = await req.json()
    const userQuestion = body.message || body.messages?.[body.messages.length - 1]?.content || ''
    const persona = body.persona || 'pro'
    const threadId = body.threadId || body.conversationId
    
    if (!userQuestion) {
      throw new Error('No message provided')
    }

    console.log(`[Network] Processing query: "${userQuestion.substring(0, 100)}"`)
    console.log(`[Network] Persona: ${persona}, ThreadId: ${threadId || 'none'}`)

    const yearMatch = userQuestion.match(/\b(2023|2024|2025)\b/)
    const year = yearMatch ? parseInt(yearMatch[1]) : undefined

    const startTime = Date.now()
    const encoder = new TextEncoder()
    
    const stream = new ReadableStream({
      async start(controller) {
        try {
          if (persona === 'pro') {
            const thinkingChunk = formatThinkingChunk(
              'routing',
              'ANALYSIS',
              `Analyzing query to select optimal service...`,
              `Checking for temporal keywords (monthly, quarterly, trend) vs analytical keywords (top, by, breakdown)`
            )
            controller.enqueue(encoder.encode(thinkingChunk))
          }

          const { executeQuery, detectQueryType } = await import('@/lib/mastra/network/query-network')
          
          const queryType = detectQueryType(userQuestion)
          console.log(`[Network] Detected query type: ${queryType}`)
          
          if (persona === 'pro') {
            const routingChunk = formatThinkingChunk(
              'routing',
              'REASONING',
              `Query classified as: ${queryType}`,
              `Routing to ${queryType === 'temporal' ? 'TemporalAnalysisService' : 'AnalyticalQueryService'}`
            )
            controller.enqueue(encoder.encode(routingChunk))
          }

          const result = await executeQuery(userQuestion, {
            persona: persona as 'quick' | 'pro' | 'insight',
            year,
            threadId
          })

          console.log(`[Network] Response length: ${result.text.length} chars, records: ${result.data.length}`)
          
          if (result.text.length < 100) {
            console.warn(`[Network] Short response detected, length: ${result.text.length}`)
          }

          if (result.data.length > 0) {
            const toolChunk = formatToolCallChunk(
              queryType === 'temporal' ? 'TemporalAnalysisService' : 'AnalyticalQueryService',
              'completed',
              { query: userQuestion, year },
              result.data.slice(0, 5)
            )
            controller.enqueue(encoder.encode(toolChunk))
          }

          const dataChunk = formatDataChunk(
            result.data.length,
            result.metadata.dataSource,
            result.data.slice(0, 5)
          )
          controller.enqueue(encoder.encode(dataChunk))

          const words = result.text.split(' ')
          for (let i = 0; i < words.length; i++) {
            const word = words[i] + (i < words.length - 1 ? ' ' : '')
            const textChunk = `data: ${JSON.stringify({ type: 'text', content: word })}\n\n`
            controller.enqueue(encoder.encode(textChunk))
            
            await new Promise(resolve => setTimeout(resolve, 5))
          }

          const duration = Date.now() - startTime
          const finalChunk = formatFinalChunk(
            result.text,
            duration,
            result.data.length,
            'NETWORK'
          )
          controller.enqueue(encoder.encode(finalChunk))

          controller.close()
        } catch (error: any) {
          console.error('[Network] Error:', error)
          
          const errorChunk = `data: ${JSON.stringify({ 
            type: 'error', 
            message: `Query execution error: ${error.message}` 
          })}\n\n`
          controller.enqueue(encoder.encode(errorChunk))
          
          controller.close()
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
  } catch (error: any) {
    console.error('[Network] Endpoint error:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}

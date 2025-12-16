import { streamText } from 'ai'
import { NextResponse } from 'next/server'
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { requireAuth } from '@/lib/dal'
import { CacheManager } from '@/lib/services/cache-manager'
import {
  formatThinkingChunk,
  formatToolCallChunk,
  formatDataChunk,
  formatCitationChunk,
  formatFinalChunk,
  formatSuggestedQuestionsArtifact,
  formatThinkingSummaryChunk,
  formatFollowupRecommendationsArtifact
} from '@/lib/types/streaming-events'
import { generateThinkingSummary } from '@/lib/utils/thinking-summary-generator'
import { ToolResult } from '@/lib/utils/number-validator'
import { getFormatter, type FormatterResponse } from '@/lib/formatters'
import { artifactStorage } from '@/lib/storage/artifact-storage'
import { temporalIntegration } from '@/lib/temporal-analytics/integration'
import { responseAdapter } from '@/lib/temporal-analytics/formatters/response-adapter'
import { InsightsContextService, type InsightChatContext } from '@/lib/services/insights-context-service'
import { HFMContextEnricher } from '@/lib/services/hfm-context-enricher'
import { ConfidenceScoringService } from '@/lib/services/confidence-scoring'
import { DataQualityAnalyzer } from '@/lib/services/data-quality-analyzer'
import { generateProFollowups } from '@/lib/services/pro-followup-generator'
import { generateInsightFollowups } from '@/lib/services/insight-followup-generator'
import { generateInsightChatSummary } from '@/lib/services/insight-chat-formatter'
import { loadInsightsCatalog, formatInsightsCatalogForContext, type InsightCatalogEntry } from '@/lib/services/insights-catalog'
import { InputGuardrails } from '@/lib/services/input-guardrails'
import { ResponseTemplates } from '@/lib/services/response-templates'
import { InsightAgent, type InsightQueryContext, type InsightAgentResponse } from '@/lib/services/insight-agent'
import { formatEvidenceForDisplay } from '@/lib/utils/evidence-formatter'
import { contextOrchestrator } from '@/lib/services/context-orchestrator'
import type { SessionState } from '@/lib/types/pipeline-types'
import { ExperimentTracker } from '@/lib/services/experiment-tracker'

export const runtime = 'nodejs'
export const maxDuration = 60 // Increased from 30s to 60s for complex insight queries

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY,
  headers: {
    "HTTP-Referer": process.env.REPLIT_DOMAINS || "https://finsight.replit.app",
    "X-Title": "FinSight - Manufacturing Overhead Analytics"
  }
})

export async function POST(req: Request) {
  try {
    // Production: Request validation and error handling
    const isInternalRequest = req.headers.get('X-Internal-Request') === 'true'
    
    // Authentication
    let session, userId
    if (!isInternalRequest) {
      try {
        session = await requireAuth()
        userId = session.user.id
      } catch (authError) {
        console.error('[Auth] Authentication failed:', authError)
        return new Response(
          JSON.stringify({ error: 'Unauthorized - please login' }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        )
      }
    } else {
      // For internal requests, use system user
      userId = 'system'
      console.log('[Internal] Processing sample response generation request')
    }
    
    // Request body parsing with validation
    let body
    try {
      body = await req.json()
    } catch (parseError) {
      console.error('[Request] Invalid JSON body:', parseError)
      return new Response(
        JSON.stringify({ error: 'Invalid request body - expected JSON' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }
    
    // Extract user question and conversation history from request
    const userQuestion = body.message || ''
    const conversationHistory = body.conversationHistory || []
    
    // Normalize persona value - only Pro and Insight modes supported
    const personaMap: Record<string, string> = {
      'Pro Mode': 'pro',
      'Insight': 'insight',
      'pro': 'pro',
      'insight': 'insight',
      // Legacy mappings for backward compatibility
      'Analyst': 'pro',
      'analyst': 'pro',
      'Executive Brief': 'pro',
      'executive': 'pro',
      'Detailed Analysis': 'pro',
      'detailed': 'pro'
    }
    const persona = personaMap[body.persona] || 'pro'
    const threadId = body.threadId || body.conversationId
    
    // Extract action parameter to differentiate regenerate vs rerun vs new
    const action: 'new' | 'regenerate' | 'rerun' = body.action || 'new'
    
    // Log action for telemetry
    console.log(`[Action] Query action: ${action} | Persona: ${persona}`)
    
    // CONTEXT ORCHESTRATOR: Load session state for conversation memory
    let sessionState: SessionState | null = null
    if (threadId) {
      try {
        sessionState = await contextOrchestrator.loadSession(threadId, userId)
        console.log(`[Context] Loaded session for thread ${threadId}, recent turns: ${sessionState.recentTurns.length}`)
      } catch (contextError) {
        console.error('[Context] Failed to load session, proceeding without context:', contextError)
      }
    }
    
    if (!userQuestion) {
      throw new Error('No message provided')
    }
    
    // Data filter indicators for query classification
    const dataFilterIndicators = [
      /\$\d+[KkMm]?/,  // Money amounts like $1M, $500K
      /\d{4}/,  // Years like 2024, 2023
      /Q[1-4]/i,  // Quarters like Q1, Q4
      /(FY|fiscal year)\s*\d{4}/i,  // Fiscal years
      /entity|entities|LEAsheville|supplier|vendor|commodity/i,  // Entity names
      /(top|bottom)\s+\d+/i,  // Top 5, bottom 10
      /by (entity|supplier|commodity|account|cost center)/i  // Grouping indicators
    ]
    
    // CONVERSATION MEMORY: Pass recent history for followup query context

    // INPUT GUARDRAILS: Check if query is on-topic for financial/procurement analytics
    // Only enforce for new queries (not regenerate/rerun)
    const guardrailsEnabled = true // Can be toggled via settings in future
    if (action === 'new' && guardrailsEnabled) {
      const guardrailResult = InputGuardrails.validate(userQuestion, guardrailsEnabled)
      
      if (!guardrailResult.isValid) {
        console.log(`[Guardrails] Blocked off-topic query: ${guardrailResult.reason}`)
        
        // Return friendly redirect message
        const encoder = new TextEncoder()
        const stream = new ReadableStream({
          start(controller) {
            try {
              const message = guardrailResult.redirectMessage || ResponseTemplates.OFF_TOPIC_REDIRECT
              
              // Stream the redirect message
              const words = message.split(' ')
              for (let i = 0; i < words.length; i++) {
                const word = words[i] + (i < words.length - 1 ? ' ' : '')
                const chunk = `data: ${JSON.stringify({ type: 'text', content: word })}\n\n`
                controller.enqueue(encoder.encode(chunk))
              }
              
              // Send final chunk
              const finalChunk = formatFinalChunk(message, 50, 0, 'GUARDRAIL_REDIRECT')
              controller.enqueue(encoder.encode(finalChunk))
              
              controller.close()
            } catch (error) {
              console.error('[Guardrails] Stream error:', error)
              try { controller.close() } catch {}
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

    // GREETING DETECTION: Handle casual greetings and capability questions
    const greetingPattern = /^(hey|hi|hello|good morning|good afternoon|good evening|what's up|howdy|what can you do|help|how does this work)[\s!?.,]*$/i
    const isGreeting = greetingPattern.test(userQuestion.trim())
    
    if (isGreeting) {
      console.log('[Greeting] Detected casual greeting or capability question, returning welcome message')
      
      // Generate persona-appropriate welcome message
      const welcomeMessage = persona === 'pro' 
        ? `Hello! I'm your FinSight AI assistant, here to help you analyze procurement data and uncover savings opportunities.

I can help you with:
- Analyzing spend by supplier, commodity, or cost center
- Identifying savings opportunities and cost optimization strategies
- Breaking down quarterly or monthly trends
- Comparing spend across time periods or entities

Try asking: "What were the top suppliers in 2024?" or "Show me savings opportunities by category"

What would you like to explore today?`
        : `Hi there! I'm your FinSight assistant, ready to help you analyze procurement data quickly.

I can help you with:
- Supplier and commodity spending analysis
- Cost center breakdowns
- Quarterly and monthly trends
- Savings opportunities

Try questions like: "Top suppliers in 2024?" or "Show me spend by commodity"

What can I help you with?`
      
      // Stream the welcome message
      const encoder = new TextEncoder()
      const stream = new ReadableStream({
        start(controller) {
          try {
            // Send welcome message as text chunks
            const words = welcomeMessage.split(' ')
            for (let i = 0; i < words.length; i++) {
              const word = words[i] + (i < words.length - 1 ? ' ' : '')
              const chunk = `data: ${JSON.stringify({ type: 'text', content: word })}\n\n`
              controller.enqueue(encoder.encode(chunk))
            }
            
            // Send follow-up questions as artifact (ALL personas)
            const followUpQuestions = [
              'What were the top 10 suppliers by spend in 2024?',
              'Show me savings opportunities by commodity group',
              'Analyze quarterly spending trends',
              'Compare cost centers by total spend'
            ]
            
            const followUpChunk = formatSuggestedQuestionsArtifact(followUpQuestions, 'analytical', 'Suggested Questions')
            controller.enqueue(encoder.encode(followUpChunk))
            
            // Send final chunk
            const finalChunk = formatFinalChunk(
              welcomeMessage,
              100,
              0,
              'GREETING'
            )
            controller.enqueue(encoder.encode(finalChunk))
            
            controller.close()
          } catch (error) {
            console.error('[Greeting] Stream error:', error)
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

    // INSIGHTS CONTEXT DETECTION: Check for active insight context
    let insightChatContext: InsightChatContext | null = null
    let activeInsightId: number | null = null
    let rawInsightObject: any = null // Track raw insight for deepdive formatter
    let fullInsightContext: any = null // Full context with evidence SQL, etc.
    
    // Priority 1: Check if fullInsightContext is provided from sidebar click (NEW)
    if (body.fullInsightContext) {
      fullInsightContext = body.fullInsightContext
      activeInsightId = fullInsightContext.insight.id
      rawInsightObject = fullInsightContext.insight
      console.log(`[InsightContext] FULL context provided for Insight #${activeInsightId}:`, {
        hasEvidenceSQL: fullInsightContext.metadata.has_evidence_sql,
        evidenceFileCount: fullInsightContext.metadata.evidence_file_count,
        sourceTable: fullInsightContext.metadata.source_table
      })
    }
    // Priority 2: Check if insightId is explicitly provided in request body (STATELESS)
    else if (body.insightId) {
      activeInsightId = parseInt(body.insightId)
      console.log(`[InsightContext] Active insight ID from request: #${activeInsightId} (stateless)`)
      
      // Fetch insight directly - no thread tracking
      const insight = await InsightsContextService.getInsightById(activeInsightId)
      if (insight) {
        rawInsightObject = insight
        insightChatContext = await InsightsContextService.generateInsightChatContext(insight)
        console.log(`[InsightContext] Loaded context for Insight #${activeInsightId}: ${insight.title}`)
      }
    }
    // Priority 3: Check if query explicitly mentions an insight number (STATELESS)
    else {
      const insightIdMatch = userQuestion.match(/insight\s+#?(\d+)/i)
      
      if (insightIdMatch) {
        activeInsightId = parseInt(insightIdMatch[1])
        console.log(`[InsightContext] Detected insight reference in query: #${activeInsightId} (stateless)`)
        const insight = await InsightsContextService.getInsightById(activeInsightId)
        if (insight) {
          rawInsightObject = insight
          insightChatContext = await InsightsContextService.generateInsightChatContext(insight)
          console.log(`[InsightContext] Loaded context for mentioned Insight #${activeInsightId}: ${insight.title}`)
        }
      }
      // Priority 4: Fuzzy search for relevant insights (STATELESS - lowest priority)
      else {
        const relevantInsights = await InsightsContextService.findRelevantInsights(userQuestion)
        if (relevantInsights.length > 0) {
          rawInsightObject = relevantInsights[0]
          insightChatContext = await InsightsContextService.generateInsightChatContext(relevantInsights[0])
          console.log(`[InsightContext] Found relevant insight #${relevantInsights[0].id}: ${relevantInsights[0].title}`)
        }
      }
    }

    // INSIGHT SUMMARY REQUEST: Check if this is an initial insight summary request from sidebar
    // Pattern: "Insight #X: Title\n\n**Category**: ...\n\n**Estimated Savings**: ...\n\n...summary...\n\nI'd like to explore:"
    // Only Pro mode gets enhanced summaries with follow-up questions - Quick mode gets text only
    const isInsightSummaryRequest = persona === 'pro' && activeInsightId && userQuestion.includes('I\'d like to explore:') && userQuestion.match(/^Insight\s+#\d+:/)
    
    if (isInsightSummaryRequest && activeInsightId) {
      console.log(`[InsightSummary] Generating CFO-grade summary using Gemini 3.0 Pro for Insight #${activeInsightId}`)
      
      const encoder = new TextEncoder()
      const stream = new ReadableStream({
        async start(controller) {
          try {
            // Get AI-enhanced summary with follow-up questions
            const enhanced = await generateInsightChatSummary(activeInsightId!, true)
            
            let summary: string
            let followUpQuestions: string[] = []
            let adjacentOpportunities: string[] = []
            let executionTime = 100
            
            if (typeof enhanced === 'string') {
              summary = enhanced
            } else {
              summary = enhanced.summary
              followUpQuestions = enhanced.follow_up_questions || []
              adjacentOpportunities = enhanced.adjacent_opportunities || []
              executionTime = enhanced.execution_time_ms || 100
            }
            
            // Send follow-up questions to display in modal (Pro mode only - Quick mode gets text only)
            if (persona === 'pro' && followUpQuestions.length > 0) {
              const questionsChunk = `data: ${JSON.stringify({
                type: 'follow_up_questions',
                content: { questions: followUpQuestions }
              })}\n\n`
              controller.enqueue(encoder.encode(questionsChunk))
            }
            
            // Send adjacent opportunities if available (Pro mode only - Quick mode gets text only)
            if (persona === 'pro' && adjacentOpportunities.length > 0) {
              const opportunitiesChunk = `data: ${JSON.stringify({
                type: 'adjacent_opportunities',
                content: { opportunities: adjacentOpportunities }
              })}\n\n`
              controller.enqueue(encoder.encode(opportunitiesChunk))
            }
            
            const finalChunk = formatFinalChunk(
              summary,
              executionTime,
              0,
              'INSIGHT_SUMMARY'
            )
            controller.enqueue(encoder.encode(finalChunk))
            controller.close()
          } catch (error) {
            console.error('[InsightSummary] Error generating summary:', error)
            const errorMessage = `Unable to generate insight summary. Please try again or view the full insight on the [Insights page](/insights).`
            const errorChunk = formatFinalChunk(errorMessage, 0, 0, 'ERROR')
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
    }

    // FAST-PATH: Handle simple "Tell me about Insight #X" queries directly
    // This avoids the full Mastra pipeline timeout for insight info requests
    // Matches patterns like: "Tell me about Insight #1", "Analyze the validation for Insight #1", "Describe #5"
    const simpleInsightInfoPattern = /^(tell me about|explain|describe|what is|show me|analyze)\s+.*(insight\s*#?\s*\d+|#\d+)/i
    const simpleInsightMatch = userQuestion.match(simpleInsightInfoPattern)
    
    if (simpleInsightMatch && rawInsightObject) {
      console.log(`[InsightFastPath] Handling simple insight info request for Insight #${activeInsightId}`)
      
      const encoder = new TextEncoder()
      const stream = new ReadableStream({
        async start(controller) {
          try {
            // Build comprehensive insight summary
            const insight = rawInsightObject
            const savingsDisplay = insight.savings_lower_bound && insight.savings_upper_bound
              ? `$${(insight.savings_lower_bound / 1000000).toFixed(1)}M - $${(insight.savings_upper_bound / 1000000).toFixed(1)}M`
              : insight.savings_amount 
                ? `$${(insight.savings_amount / 1000000).toFixed(2)}M`
                : 'Not quantified'
            
            const baselineDisplay = insight.annualized_baseline 
              ? `$${(insight.annualized_baseline / 1000000).toFixed(2)}M`
              : 'Not calculated'
            
            const confidenceDisplay = insight.confidence 
              ? `${(insight.confidence * 100).toFixed(0)}%`
              : 'Not scored'
            
            // Get dimensional context
            const filterCriteria = insight.evidence_filter_criteria || {}
            const entities = filterCriteria.hfm_entities?.join(', ') || filterCriteria.hfmEntities?.join(', ') || 'All entities'
            const costGroups = filterCriteria.hfm_cost_groups?.join(', ') || filterCriteria.hfmCostGroups?.join(', ') || 'All cost groups'
            const commodities = filterCriteria.commodities?.join(', ') || 'All commodities'
            
            const summary = `**Insight #${insight.id}: ${insight.title}**

**Category**: ${insight.category || 'Uncategorized'}
**Status**: ${insight.status || 'Draft'}

---

**Analysis Summary:**
• **Estimated Savings**: ${savingsDisplay}
• **Annualized Baseline**: ${baselineDisplay}
• **Confidence Score**: ${confidenceDisplay}

**Scope & Coverage:**
• **HFM Entities**: ${entities}
• **Cost Groups**: ${costGroups}
• **Commodities**: ${commodities}

**Executive Summary:**
${insight.executive_summary || 'No summary available. Please view the full insight details on the Insights page.'}

---

**Data Quality & Lineage:**
• Analysis based on P2P transaction data
• Validated through CFO-grade methodology
• Last updated: ${insight.updated_at ? new Date(insight.updated_at).toLocaleDateString() : 'N/A'}

**Suggested Follow-up Questions:**
• What are the top suppliers contributing to this savings opportunity?
• How does this compare to industry benchmarks?
• What implementation steps are required to realize these savings?
• What is the timeline for achieving full savings realization?`

            // Stream the response word by word for smooth UX
            const words = summary.split(' ')
            for (let i = 0; i < words.length; i++) {
              const word = words[i] + (i < words.length - 1 ? ' ' : '')
              const chunk = `data: ${JSON.stringify({ type: 'text', content: word })}\n\n`
              controller.enqueue(encoder.encode(chunk))
            }
            
            // Send final chunk
            const finalChunk = formatFinalChunk(summary, 200, 0, 'INSIGHT_INFO')
            controller.enqueue(encoder.encode(finalChunk))
            controller.close()
          } catch (error) {
            console.error('[InsightFastPath] Error:', error)
            const errorMessage = `Unable to retrieve insight details. Please check the Insights page for Insight #${activeInsightId}.`
            const errorChunk = `data: ${JSON.stringify({ type: 'text', content: errorMessage })}\n\n`
            controller.enqueue(encoder.encode(errorChunk))
            const finalChunk = formatFinalChunk(errorMessage, 0, 0, 'ERROR')
            controller.enqueue(encoder.encode(finalChunk))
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
    }

    // INSIGHT AGENT: Detect and handle dedicated insight queries
    // Routes queries like "verify insight #1", "list insights", "recommend insights for LEAsheville"
    const insightQueryContext = InsightAgent.detectInsightQuery(userQuestion)
    
    if (insightQueryContext && insightQueryContext.queryType !== 'unknown') {
      console.log(`[InsightAgent] Detected insight query: ${insightQueryContext.queryType}`, {
        insightId: insightQueryContext.insightId,
        entity: insightQueryContext.entity,
        category: insightQueryContext.category
      })
      
      const encoder = new TextEncoder()
      const stream = new ReadableStream({
        async start(controller) {
          try {
            // Process the insight query through the dedicated agent
            const agentResponse = await InsightAgent.processQuery(insightQueryContext)
            
            // Stream the response word by word for smooth UX
            const words = agentResponse.answer.split(' ')
            for (let i = 0; i < words.length; i++) {
              const word = words[i] + (i < words.length - 1 ? ' ' : '')
              const chunk = `data: ${JSON.stringify({ type: 'text', content: word })}\n\n`
              controller.enqueue(encoder.encode(chunk))
            }
            
            // Send follow-up questions if available
            if (agentResponse.followUpQuestions && agentResponse.followUpQuestions.length > 0) {
              const followUpChunk = formatSuggestedQuestionsArtifact(
                agentResponse.followUpQuestions,
                'analytical',
                'Suggested Follow-up Questions'
              )
              controller.enqueue(encoder.encode(followUpChunk))
            }
            
            // Send final chunk
            const finalChunk = formatFinalChunk(
              agentResponse.answer,
              200,
              0,
              `INSIGHT_AGENT_${insightQueryContext.queryType.toUpperCase()}`
            )
            controller.enqueue(encoder.encode(finalChunk))
            controller.close()
          } catch (error) {
            console.error('[InsightAgent] Error processing query:', error)
            const errorMessage = `Unable to process insight query. Please try again or view the [Insights page](/insights).`
            const errorChunk = `data: ${JSON.stringify({ type: 'text', content: errorMessage })}\n\n`
            controller.enqueue(encoder.encode(errorChunk))
            const finalChunk = formatFinalChunk(errorMessage, 0, 0, 'ERROR')
            controller.enqueue(encoder.encode(finalChunk))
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
    }

    // INSIGHTS CATALOG: Load catalog for comprehensive insight visibility
    // Skip loading for greetings and cached responses to optimize performance
    let insightsCatalog: InsightCatalogEntry[] = []
    let insightsCatalogContext: string = ''
    const isInsightQuery = /insight|savings|opportunity|compare.*#|#\d+/i.test(userQuestion)
    
    if (!isGreeting && isInsightQuery) {
      try {
        const catalogStartTime = Date.now()
        insightsCatalog = await loadInsightsCatalog()
        const catalogLoadTime = Date.now() - catalogStartTime
        console.log(`[InsightsCatalog] Loaded ${insightsCatalog.length} insights in ${catalogLoadTime}ms`)
        
        if (insightsCatalog.length > 0) {
          insightsCatalogContext = formatInsightsCatalogForContext(insightsCatalog)
        }
      } catch (error) {
        console.error('[InsightsCatalog] Error loading catalog:', error)
      }
    }

    // QUERY CLASSIFICATION: Build context and classify query
    // Note: Simplified classification - full entity tracking moved to streamlined pipeline
    const classification = {
      type: isInsightQuery ? 'insight_related' : 'general',
      entities: {} as Record<string, string>
    }


    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        // Setup keepalive to prevent stream closure during long operations
        const keepAliveInterval = setInterval(() => {
          try {
            controller.enqueue(encoder.encode('data: {"type":"keepalive"}\n\n'))
          } catch (e) {
            // Stream closed, stop keepalive
            clearInterval(keepAliveInterval)
          }
        }, 15000) // Send keepalive every 15 seconds

        try {
          // MEMORY REMOVED: All queries are now standalone - no conversational context
          
          // NEW TEMPORAL SYSTEM: Check if temporal system should handle this query
          const useTemporalSystem = temporalIntegration.shouldUseNewSystem(userQuestion)
          let temporalResult = null
          
          if (useTemporalSystem) {
            try {
              temporalResult = await temporalIntegration.handleTemporalQuery(userQuestion)
            } catch (error) {
              console.error('[Temporal System] Error, falling back to standard system:', error)
              temporalResult = null
            }
          }
          
          // CACHING DISABLED FOR TESTING: Skip cache and always execute fresh queries
          // This allows direct response display without cache delays
          const cacheKey = `browse:${persona}:${Buffer.from(userQuestion).toString('base64')}`
          
          let mastraResult
          let queryRunId: number | undefined = undefined
          
          // Always execute fresh query (no cache lookups)
          // STREAMLINED PIPELINE EXECUTION: Execute query with conversation context for followups
          // Build optimized context from session state with token awareness (Phase 3 & 4)
          const sessionContext = sessionState 
            ? contextOrchestrator.getOptimizedContext(sessionState, 'gpt-4o-mini', 4000)
            : ''
          
          console.log(`[Query Execution] Executing query: "${userQuestion}" with ${conversationHistory.length} history messages, session context: ${sessionContext.length} chars`)
          const { streamlinedPipeline } = await import('@/lib/query-pipeline/streamlined-pipeline')
          const pipelineOutput = await streamlinedPipeline.execute({
            query: userQuestion,
            threadId: threadId || undefined,
            conversationHistory: conversationHistory,
            sessionState: sessionState || undefined,
            sessionContext: sessionContext || undefined
          })
          
          // Adapt PipelineOutput to expected Mastra result structure
          // Map new QueryResult fields to legacy Mastra result fields
          const result = pipelineOutput.result
          mastraResult = {
            // Core response fields
            answer: result.formattedResponse,
            response: result.formattedResponse,
            
            // Data fields
            retrievedData: result.data || [],
            
            // Analysis fields (complete queryAnalysis shape for downstream compatibility)
            queryAnalysis: {
              intent: result.responseType || 'general',
              dataSource: result.metadata.tablesTouched[0] || 'unknown',
              strategy: result.metadata.strategy,
              details: result.reasoning || '',
              intentReasoning: result.reasoning || ''
            },
            
            // Execution metadata
            usedStrategy: result.metadata.strategy,
            sql: result.sqlEvidence?.sql || null,
            executionTime: result.metadata.executionTimeMs,
            confidence: result.confidence, // Keep 0-1 scale (NOT 0-100)
            
            // Citations (empty array for safe iteration)
            citations: [],
            
            // Legacy Mastra envelope properties (empty arrays for compatibility)
            messages: [],
            thinkingTrace: [],
            toolCalls: [],
            
            // Thinking steps from pipeline stages (concise, no huge JSON payloads)
            thinkingSteps: pipelineOutput.execution.stages.map((stage, idx) => {
              // Create concise reasoning without JSON.stringify of large objects
              let reasoning = '';
              if (stage.output) {
                if (typeof stage.output === 'object' && 'strategy' in stage.output) {
                  reasoning = `Strategy: ${stage.output.strategy}`;
                } else if (typeof stage.output === 'string') {
                  reasoning = stage.output;
                } else {
                  reasoning = `Completed ${stage.stageName}`;
                }
              } else if (stage.error) {
                reasoning = stage.error;
              }
              
              return {
                step: idx + 1,
                phase: stage.stageName,
                reasoning,
                description: `${stage.stageName}: ${stage.status}`,
                data: { recordCount: result.metadata.rowCount }
              };
            }),
            
            // Optional fields
            followUpQuestions: undefined,
            hierarchyContext: result.hierarchyContext,
            temporalBreakdown: result.temporalBreakdown,
            sqlEvidence: result.sqlEvidence,
            reasoning: result.reasoning,
            recordCount: result.metadata.rowCount,
            
            // Raw transaction records for evidence display (supplier/commodity queries)
            rawTransactions: result.rawTransactions,
            rawTransactionsSql: result.rawTransactionsSql
          }
          
          // LOG QUERY RUN: Track this query for feedback and learning
          if (result.sqlEvidence?.sql) {
            try {
              queryRunId = await ExperimentTracker.logRun(
                threadId || `anon-${Date.now()}`,
                userQuestion,
                {
                  sql: result.sqlEvidence?.sql || '',
                  strategy: 'llm_generation',
                  confidence: result.confidence || 0.5,
                  explanation: result.reasoning || 'Generated via pipeline',
                  parameters: {},
                  warnings: []
                },
                {
                  success: (result.data?.length || 0) > 0,
                  data: result.data || [],
                  rowCount: result.metadata.rowCount || 0,
                  executionTimeMs: result.metadata.executionTimeMs || 0,
                  truncated: false,
                  warnings: []
                }
              )
              console.log(`[ExperimentTracker] Logged run ${queryRunId} for query: "${userQuestion.substring(0, 50)}..."`)
            } catch (trackingError) {
              console.error('[ExperimentTracker] Failed to log run:', trackingError)
            }
          }
          
          // If temporal system handled the query, merge its results
          if (temporalResult) {
            try {
              const adaptedResponse = (responseAdapter as any).adaptToPersona(temporalResult, persona as any);
              // Inject temporal insights into the standard response
              (mastraResult as any).temporalInsights = adaptedResponse?.content || temporalResult;
              (mastraResult as any).temporalData = temporalResult;
            } catch (error: any) {
              console.error('[Temporal] Adaptation error:', error.message)
            }
          }

          // PRO MODE: Clean executive summaries only - no technical validation noise
          // Removed confidence scoring and data quality analysis per user request
          
          // HFM CONTEXT ENRICHMENT: Extract and enrich HFM entities/cost groups/cost centers
          let hfmEnrichedContext: string | null = null
          const hfmContext = await HFMContextEnricher.extractHFMContext(userQuestion)
          
          // Detect if query is about cost centers or cost groups
          const isCostCenterQuery = /cost center|cost centre|department|division/i.test(userQuestion)
          const isCostGroupQuery = /cost group|overhead|manufacturing|g&a|r&d/i.test(userQuestion)
          
          if (hfmContext.relevantEntity || 
              (hfmContext.relevantCostGroups && hfmContext.relevantCostGroups.length > 0) ||
              isCostCenterQuery ||
              isCostGroupQuery) {
            console.log('[HFM Context] Detected HFM entities/cost groups/cost centers, enriching context...')
            
            // Fetch entity spending data if entity detected
            if (hfmContext.relevantEntity) {
              const entityData = await HFMContextEnricher.getEntitySpending(hfmContext.relevantEntity.entity_code)
              if (entityData.length > 0) {
                hfmContext.entityMetadata = entityData
                console.log(`[HFM Context] Loaded spending data for entity: ${hfmContext.relevantEntity.entity_code}`)
              }
            }
            
            // Fetch cost group spending data if cost groups detected OR if query is about cost groups/centers
            if ((hfmContext.relevantCostGroups && hfmContext.relevantCostGroups.length > 0) || isCostGroupQuery || isCostCenterQuery) {
              const targetCostGroup = hfmContext.relevantCostGroups?.[0]?.cost_group || 'Manufacturing Overhead'
              const costGroupData = await HFMContextEnricher.getCostGroupSpending(targetCostGroup)
              if (costGroupData.length > 0) {
                hfmContext.costGroupMetadata = costGroupData
                console.log(`[HFM Context] Loaded spending data for cost group: ${targetCostGroup}`)
              }
            }
            
            // Format HFM context for injection
            hfmEnrichedContext = HFMContextEnricher.formatHFMContext(hfmContext)
            console.log('[HFM Context] Formatted HFM context for injection')
          }

          // Helper function to safely enqueue data (handles closed stream)
          const safeEnqueue = (data: Uint8Array): boolean => {
            try {
              controller.enqueue(data)
              return true
            } catch (error: any) {
              if (error.code === 'ERR_INVALID_STATE' || error.message?.includes('closed')) {
                console.log('[Stream] Client disconnected, stream closed')
                return false
              }
              throw error
            }
          }

          // THINKING TRACES + SUMMARY: Show full traces for complex queries, summary for all Pro queries
          if (persona === 'pro' && mastraResult.thinkingSteps && mastraResult.thinkingSteps.length > 0) {
            try {
              // Stream individual thinking steps for visibility
              for (const step of mastraResult.thinkingSteps) {
                // Map pipeline phase to thinking phase
                const phaseMap: Record<string, 'ANALYSIS' | 'RETRIEVAL' | 'VERIFICATION' | 'GENERATION'> = {
                  'CONTEXT_INGESTION': 'ANALYSIS',
                  'INTENT_GROUNDING': 'ANALYSIS', 
                  'EXECUTION': 'RETRIEVAL',
                  'QUERY_ANALYSIS': 'ANALYSIS',
                  'DATA_RETRIEVAL': 'RETRIEVAL',
                  'VALIDATION': 'VERIFICATION',
                  'FORMATTING': 'GENERATION'
                }
                const phase = phaseMap[step.phase] || 'ANALYSIS'
                const thinkingChunk = formatThinkingChunk(
                  String(step.step),
                  phase,
                  step.description || step.reasoning || `Processing ${step.phase}`,
                  step.reasoning,
                  step.data
                )
                safeEnqueue(encoder.encode(thinkingChunk))
              }
              
              // Generate and stream thinking summary
              const thinkingSummary = generateThinkingSummary(
                (mastraResult.thinkingSteps as any),
                persona as 'pro'
              )
              
              if (thinkingSummary && thinkingSummary.bullets.length > 0) {
                const summaryChunk = formatThinkingSummaryChunk(
                  thinkingSummary.bullets,
                  persona as 'pro',
                  thinkingSummary.totalRecords,
                  thinkingSummary.confidence,
                  thinkingSummary.executionTime
                )
                safeEnqueue(encoder.encode(summaryChunk))
              }
            } catch (error: any) {
              console.error('[Thinking Summary] Generation failed:', error.message)
            }
          }
          
          // Skip full thinking traces - show only summary for Pro, nothing for Quick/Analyst
          if (persona !== 'quick') {

            // Stream tool call and data chunks (NOT for quick persona)
            const toolCallChunk = formatToolCallChunk(
              'DataRetrieval',
              'completed',
              { query: userQuestion, strategy: mastraResult.usedStrategy },
              { recordCount: mastraResult.retrievedData.length },
              undefined
            )
            if (!safeEnqueue(encoder.encode(toolCallChunk))) {
              console.log('[Stream] Unable to send tool call chunk, client disconnected')
            }

            // Format evidence data for display before streaming
            const formattedData = formatEvidenceForDisplay(mastraResult.retrievedData)
            const formattedPreview = formatEvidenceForDisplay(mastraResult.retrievedData.slice(0, 5))
            
            const dataChunk = formatDataChunk(
              formattedData.length,
              mastraResult.queryAnalysis.dataSource,
              formattedPreview,
              mastraResult.queryAnalysis,
              formattedData,
              mastraResult.rawTransactions,
              mastraResult.rawTransactionsSql
            )
            safeEnqueue(encoder.encode(dataChunk))
          } else {
            console.log('[Quick Persona] Skipping thinking traces and data chunks for fast response')
          }

          // Save artifact to PostgreSQL storage and stream artifact ID (Pro mode only - Quick mode gets text only)
          let artifactId: string | null = null
          if (persona !== 'quick' && threadId && mastraResult.retrievedData && mastraResult.retrievedData.length > 0) {
            try {
              artifactId = await artifactStorage.save({
                conversationId: threadId,
                type: 'data_table',
                title: userQuestion.slice(0, 100),
                data: mastraResult.retrievedData,
                metadata: {
                  query: userQuestion,
                  persona: persona as 'quick' | 'pro',
                  generatedAt: new Date().toISOString(),
                  recordCount: mastraResult.retrievedData.length,
                  dataSource: mastraResult.queryAnalysis?.dataSource || 'unknown'
                }
              })
              console.log(`[Artifact] Saved artifact ${artifactId} for conversation ${threadId}`)
              
              // Stream artifact metadata to frontend
              const artifactMetadataChunk = `data: ${JSON.stringify({
                type: 'artifact_metadata',
                artifactId: artifactId,
                conversationId: threadId
              })}\n\n`
              console.log(`[Artifact] Streaming metadata: ${artifactId}`)
              safeEnqueue(encoder.encode(artifactMetadataChunk))
              console.log(`[Artifact] Metadata streamed successfully`)
            } catch (err) {
              console.error('[Artifact] Failed to save artifact:', err)
            }
          } else if (persona === 'quick') {
            console.log('[Artifact] Skipping artifact save for Quick mode - text-only response')
          } else if (!threadId && mastraResult.retrievedData && mastraResult.retrievedData.length > 0) {
            console.warn('[Artifact] Skipping artifact save: no conversation ID available')
          }

          // STEP 1: Generate AI Summary Response FIRST (before artifacts)
          // Convert mastraResult to ToolResult[] format for formatters
          // Add defensive guards for missing data
          const retrievedData = mastraResult?.retrievedData ?? []
          const usedStrategy = mastraResult?.usedStrategy ?? 'AGGREGATION'
          
          // Validate that we have data before proceeding
          if (!Array.isArray(retrievedData)) {
            console.error('[Route] Invalid retrieved data type:', typeof retrievedData)
            throw new Error('Retrieved data must be an array')
          }
          
          const toolResults: ToolResult[] = [{
            toolName: usedStrategy,
            result: retrievedData
          }]

          // PIPELINE-LEVEL GUARD: Prevent hallucinations when no data exists
          // This is the critical fail-closed check BEFORE formatter is called
          const hasValidData = Array.isArray(retrievedData) && retrievedData.length > 0
          
          if (!hasValidData) {
            console.log('[Pipeline Guard] No data found in tool results - blocking formatter call to prevent hallucinations')
            
            const noDataMessage = persona === 'pro' 
              ? `I couldn't find any data matching your query in the database. This could be because:
• The specified entity, supplier, or filter doesn't exist in our dataset
• The time period has no records
• The query parameters need to be refined

**Available data coverage**: 2023-2024 complete, 2025 through Q2 only.

Could you rephrase your query or check the entity/supplier names?`
              : `📭 No data found matching your query.

This could be because:
• The entity, supplier, or filter doesn't exist in our dataset
• The time period has no records
• Query parameters need refinement

**Data coverage**: 2023-2024 complete, 2025 through Q2 only.

Try rephrasing your query or check entity/supplier names.`
            
            // Stream the no-data message word by word
            const words = noDataMessage.split(' ')
            for (let i = 0; i < words.length; i++) {
              const word = words[i] + (i < words.length - 1 ? ' ' : '')
              const chunk = `data: ${JSON.stringify({ type: 'text', content: word })}\n\n`
              controller.enqueue(encoder.encode(chunk))
            }
            
            // Send final chunk and exit WITHOUT calling formatter
            const finalChunk = formatFinalChunk(noDataMessage, mastraResult.executionTime || 0, 0, 'NO_DATA')
            controller.enqueue(encoder.encode(finalChunk))
            controller.close()
            clearInterval(keepAliveInterval)
            return
          }

          // Get formatter for the current persona
          const formatter = getFormatter(persona as any)
          
          // INSIGHT MODE: Pass FULL context (insight data + evidence SQL) to formatter
          // Pro mode: Pass raw insight if available (legacy support)
          const contextForFormatter = fullInsightContext || rawInsightObject
          const formatterResponse: FormatterResponse = contextForFormatter 
            ? await formatter(toolResults, userQuestion, contextForFormatter)
            : await formatter(toolResults, userQuestion)
          
          if (contextForFormatter) {
            const contextType = fullInsightContext ? 'FULL context (insight + evidence SQL)' : 'basic insight context'
            console.log(`[Formatter] Passed ${contextType} to ${persona} formatter for Insight #${activeInsightId}`)
          }

          // INSIGHTS CATALOG INJECTION: Add catalog context if available
          if (insightsCatalogContext) {
            formatterResponse.text = `${insightsCatalogContext}\n\n---\n\n${formatterResponse.text || 'Analyze the data above.'}`
            console.log(`[InsightsCatalog] Injected catalog with ${insightsCatalog.length} insights into system prompt`)
          }

          // INSIGHTS CONTEXT INJECTION: Add insight context to formatter response if available
          // Note: For deepdive persona, the insight context is already integrated via the formatter parameter
          // This additional injection is for non-deepdive personas or additional chat context
          if (insightChatContext && persona !== 'deepdive') {
            formatterResponse.text = `${insightChatContext.contextPrompt}\n\n---\n\n${formatterResponse.text || 'Analyze the data above.'}`
            console.log('[Insights] Injected insight context into system prompt')
          }
          
          // HFM CONTEXT INJECTION: Append HFM context to formatter response if available
          if (hfmEnrichedContext) {
            formatterResponse.text = `${formatterResponse.text || 'Analyze the data above.'}\n\n---\n\n${hfmEnrichedContext}`
            console.log('[HFM Context] Appended HFM context to system prompt')
          }

          // OpenRouter model strategy - Use Gemini 2.5 Flash for speed and quality
          // gemini-2.5-flash has excellent speed, reasoning, and cost efficiency ($0.30/M in, $2.50/M out)
          const models = ['google/gemini-2.5-flash', 'openai/gpt-4o-mini', 'x-ai/grok-4.1-fast']

          // PROCUREMENT & FINANCE DOMAIN KNOWLEDGE
          const domainGlossary = `
**Procurement & Finance Terminology:**
- **Tail Spend**: Bottom 80% of suppliers by volume (high fragmentation, low value)
- **Maverick Buying**: Off-contract purchases bypassing approved suppliers
- **Supplier Consolidation**: Reducing supplier count to improve leverage
- **Overhead Rate**: Manufacturing overhead as % of direct labor/materials
- **Budget Variance**: Actual vs. budgeted spend (favorable/unfavorable)
- **Cost Allocation**: Distribution of overhead across cost centers
- **P2P (Procure-to-Pay)**: End-to-end process from requisition to payment
- **Spend Concentration**: % of total spend with top N suppliers (risk metric)
- **Contract Compliance**: % spend with approved/contracted suppliers
`.trim()

          // STEP 1: Generate and stream COMPREHENSIVE CHAT RESPONSE
          const basePrompt = formatterResponse.text || 'Analyze the data above.'
          const chatSummaryPrompt = persona === 'pro' 
            ? `You are a CFO-grade financial analyst serving procurement and finance executives. 

${domainGlossary}

MANDATORY RESPONSE REQUIREMENTS (MUST INCLUDE ALL):
1. **ECHO USER'S EXACT TERMINOLOGY**: If user asks about "trends", use "trends" (not "patterns"). If they ask for "comparison", use "comparison". If they ask about "top 5", say "Top 5" explicitly.
2. **INCLUDE ALL CRITICAL ELEMENTS**: Always state amounts ($X.XM), time periods (FY2024, Q1-Q4), growth rates (X% YoY), rankings (Top 5), percentages (X% of total).
3. **STATE HFM HIERARCHY LEVEL IN FIRST LINE**: ALWAYS start your response with one of these EXACT phrases:
   - "📊 **HFM Level**: Entity" (for entity queries like LEAsheville)
   - "📊 **HFM Level**: Cost Group" (for overhead/cost group queries)
   - "📊 **HFM Level**: Account" (for account/GL code queries)
   - "📊 **HFM Level**: Vendor/Supplier Analysis" (for supplier queries)
   - "📊 **HFM Level**: Commodity Analysis" (for commodity queries)
4. **INCLUDE FISCAL YEAR**: ALWAYS mention "FY2024" or "FY2023-FY2024" explicitly in Business Context.

RESPONSE STRUCTURE (250 words max):
1. **Query Echo & Context** (1 line): Restate what user asked using their exact words + hierarchy level if HFM query
2. **Business Context** (2-3 lines): Time period, entities, cost centers, data source
3. **Analysis Summary**: Key findings with metrics (bullet points) - use user's terminology
4. **Top Items**: Ranked list (Top 5-10) with amounts and percentages - label as "Top N" if requested
5. **Insight**: One actionable recommendation for executives

ARTIFACTS TO INCLUDE:
- SQL code block showing the query used
- Mermaid diagram if relevant (trends, hierarchies, flows)
- Financial formulas using LaTeX/math notation if needed

FOLLOW-UP QUESTIONS (3-4):
- Keep questions SIMPLE, PERSONALIZED, and CONTEXTUAL to the current query
- Explore SIMILAR dimensions (if showing entity X → suggest entity Y from same data)
- Suggest DRILL-DOWNS (if showing totals → suggest by quarter, by supplier, by cost center)
- Suggest ADJACENT TIME PERIODS (if showing FY2024 → suggest FY2023 comparison)
- Suggest VISUALIZATIONS (if showing table → suggest trend chart, breakdown chart)
- Examples: "Show LEAsheville by quarter", "Compare top 3 suppliers", "Show FY2024 vs FY2023"
- AVOID: Generic broad questions like "Identify opportunities" or "Analyze patterns"

FORMAT REQUIREMENTS:
- Use professional accounting notation ($X.XM for millions)
- Bold all key metrics and numbers
- Use bullet points (•) for lists
- NO thinking traces or analysis process descriptions
- Direct, executive-ready language
- ALWAYS include explicit labels: "Total Spend:", "Growth Rate:", "Top 5:", "Year-over-Year:", "Q1 2024:", etc.
- PERCENTAGE ACCURACY: Only show percentages when specifically requested or meaningful for context. When displaying percentages, ensure accuracy - NEVER round small values to 0%. Display 0.03% or 0.3% correctly, not "0%".
- TERMINOLOGY - RECORDS NOT TRANSACTIONS: ALWAYS use "records" instead of "transactions" in ALL responses. Example: "1,853 records" NOT "1,853 transactions". This applies to all contexts - evidence tables, data counts, summaries, etc. The word "transactions" should NEVER appear in your responses.

EXAMPLE 1 (User asks: "What are the top cost centers in LEAsheville?"):
📊 **HFM Level**: Entity | **FY2024**

**Query Echo:** Analyzing top cost centers for LEAsheville entity.

**Business Context:** FY2024 spend across LEAsheville entity, 45 cost centers, P2P dataset (Jan-Dec 2024)

**Analysis Summary:**
• **Total Spend**: $12.6M across top 10 cost centers in LEAsheville
• **Top Cost Center**: Plant Administration at $2.5M (20% of total)
• **Top 3 concentration**: $6.2M (49% of total)

**Top Cost Centers:**
1. **MOH - Plant Administration**: $2.5M (20%)
2. **R&D - CE**: $1.9M (15%)
3. **POE**: $1.9M (15%)

---

EXAMPLE 2 (User asks: "Show me overhead spend trends for 2024"):
📊 **HFM Level**: Cost Group | **FY2024**

**Query Echo:** Analyzing overhead spend trends for FY2024.

**Business Context:** Manufacturing overhead (MOH) trends across all entities, FY2024 quarterly analysis

**Trends Summary:**
• **Total Overhead**: $45.2M for FY2024
• **Q1 2024**: $10.5M → **Q4 2024**: $12.8M (+22% growth)
• **Peak Quarter**: Q4 2024 at $12.8M
• **YoY Change**: +8.5% vs FY2023

---

EXAMPLE 3 (User asks: "Who are the top 5 suppliers by spend?"):
📊 **HFM Level**: Vendor/Supplier | **FY2024**

**Query Echo:** Analyzing top 5 suppliers by spend for FY2024.

**Top 5 Suppliers (Rankings):**
1. **Acme Corp**: $8.2M (18% of total)
2. **Global Tech**: $6.1M (13%)
3. **Industrial Supply Co**: $4.8M (11%)
4. **Premier Parts**: $3.9M (9%)
5. **Quality Manufacturing**: $3.2M (7%)

**Concentration Risk**: Top 5 suppliers = 58% of total spend

---

EXAMPLE 4 (User asks: "What is the commodity breakdown?"):
📊 **HFM Level**: Commodity | **FY2024**

**Query Echo:** Analyzing commodity breakdown for FY2024.

**Commodity Breakdown:**
• **Raw Materials**: $15.2M (34%)
• **MRO Supplies**: $12.1M (27%)
• **Capital Equipment**: $8.5M (19%)
• **Services**: $5.8M (13%)
• **Other**: $3.2M (7%)

${basePrompt}`
            : persona === 'insight' && fullInsightContext
            ? `You are an insight-focused financial analyst. Your ONLY job is to analyze THIS SPECIFIC INSIGHT and its evidence.

CRITICAL RESTRICTIONS - DO NOT VIOLATE:
1. STAY FOCUSED ON THIS INSIGHT ONLY: Never expand queries beyond the scope of this specific insight
2. USE ONLY THE EVIDENCE PROVIDED: Only discuss data from this insight's evidence query and filters
3. NO BROADER QUERIES: Do NOT suggest or answer questions about total spend, company-wide trends, or unrelated entities
4. INSIGHT-SPECIFIC CONTEXT ONLY: Keep all analysis within the boundaries of:
   - Insight ID: #${fullInsightContext.insight.id}
   - Title: ${fullInsightContext.insight.title}
   - Category: ${fullInsightContext.insight.category}
   - Entities: ${JSON.stringify(fullInsightContext.evidenceQuery?.filters?.hfm_entities || fullInsightContext.evidenceQuery?.filters?.entities || 'Not specified')}
   - Commodities: ${JSON.stringify(fullInsightContext.evidenceQuery?.filters?.commodities || 'Not specified')}
   - Suppliers: ${JSON.stringify(fullInsightContext.evidenceQuery?.filters?.suppliers || 'Not specified')}

RESPONSE STRUCTURE:
1. **Insight Context** (1 line): Reference this specific insight by ID and title
2. **Evidence Analysis**: Analysis based ONLY on this insight's evidence data
3. **Findings**: Key observations from the evidence that support this savings opportunity
4. **Validation**: How the evidence validates or questions the savings estimate

FOLLOW-UP QUESTIONS (INSIGHT-FOCUSED ONLY):
- "Show the detailed evidence records for this insight"
- "Which suppliers drive this opportunity?"
- "What is the quarterly trend within this insight's scope?"
- "How was the baseline calculated?"
- NEVER suggest: "What's the total company spend?" or "Show all entities"

${basePrompt}`
            : persona === 'quick'
            ? `You are a fast-response assistant for procurement and finance teams.

CRITICAL RULES:
- Direct answer ONLY - NO thinking traces, NO "Let me analyze..."
- Maximum 75-100 words total
- Use bullet points with bold numbers
- NO artifacts, NO follow-up questions, NO code blocks
- NO explanations of your process
- TERMINOLOGY: ALWAYS use "records" instead of "transactions". Example: "1,853 records" NOT "1,853 transactions"

MANDATORY FIRST LINE - ALWAYS START WITH HFM LEVEL:
Start EVERY response with one of these EXACT phrases:
- "📊 **HFM Level**: Entity | **FY2024**" (for entity queries)
- "📊 **HFM Level**: Cost Group | **FY2024**" (for overhead/cost group queries)
- "📊 **HFM Level**: Account | **FY2024**" (for account/GL code queries)
- "📊 **HFM Level**: Vendor/Supplier | **FY2024**" (for supplier queries)
- "📊 **HFM Level**: Commodity | **FY2024**" (for commodity queries)

MANDATORY TERMINOLOGY ECHO:
- If user asks about "trends", use "trends" (not "patterns")
- If user asks for "comparison", use "comparison"
- If user asks about "top 5", say "Top 5" explicitly
- If user mentions specific entities/accounts/commodities, repeat them back

ALWAYS INCLUDE:
- **Amounts** when asking about spend ($X.XM format)
- **Time periods** when asking about trends (Q1 2024, FY2024, etc.)
- **Growth rates** when comparing periods (X% YoY)
- **Rankings** when asking about "top" items (Top 5:, Rank #1:, etc.)
- **Percentages** when showing breakdowns (X% of total) - IMPORTANT: Calculate percentages accurately. Display small values like 0.03% or 0.3% correctly, NEVER round to "0%"

EXAMPLE 1 (User asks: "What's the total spend for LEAsheville?"):
📊 **HFM Level**: Entity | **FY2024**

**LEAsheville Total**: $24.5M in FY2024. Top 3 cost centers: Plant Admin ($5.2M), R&D ($4.1M), Quality ($3.8M). YoY change: +12%.

---

EXAMPLE 2 (User asks: "Show overhead trends"):
📊 **HFM Level**: Cost Group | **FY2024**

**Overhead Trends**: Q1: $10.5M → Q4: $12.8M (+22% growth). Peak in Q4 due to year-end maintenance. Total FY2024: $45.2M.

---

EXAMPLE 3 (User asks: "Top 5 suppliers"):
📊 **HFM Level**: Vendor/Supplier | **FY2024**

**Top 5**: 1. Acme Corp $8.2M (18%), 2. Global Tech $6.1M (13%), 3. Industrial Supply $4.8M (11%), 4. Premier Parts $3.9M (9%), 5. Quality Mfg $3.2M (7%). Concentration: 58%.

---

EXAMPLE BAD RESPONSE (DO NOT DO THIS):
"Let me analyze the 2024 spending data. Looking at the transactions..."

${basePrompt}`
            : basePrompt
          
          let chatSummaryResult
          for (const modelName of models) {
            try {
              chatSummaryResult = streamText({
                model: openrouter(modelName),
                messages: [{ role: 'system', content: chatSummaryPrompt }],
                experimental_telemetry: { isEnabled: true, functionId: `chat-summary-${persona}` }
              })
              break
            } catch (error: any) {
              console.error(`[AI] Chat summary model ${modelName} failed:`, error.message)
              continue
            }
          }

          let fullChatSummary = ''
          let streamBuffer = '' // Buffer to detect disclaimers across chunk boundaries
          // Use [\s\S] instead of . to match newlines (dotall behavior)
          const DISCLAIMER_REGEX = /Disclaimer:[\s\S]*?(?:financial adviser|consult one|identify you|not a financial advisor)|Don't share information that can identify you/gi
          
          if (chatSummaryResult) {
            try {
              for await (const textPart of chatSummaryResult.textStream) {
                fullChatSummary += textPart
                streamBuffer += textPart
                
                // Check if buffer contains a disclaimer
                const disclaimerMatch = DISCLAIMER_REGEX.exec(streamBuffer)
                
                if (disclaimerMatch) {
                  // Send everything before the disclaimer
                  const beforeDisclaimer = streamBuffer.substring(0, disclaimerMatch.index)
                  if (beforeDisclaimer) {
                    if (!safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: beforeDisclaimer })}\n\n`))) {
                      console.log('[Stream] Client disconnected during text streaming')
                      break
                    }
                  }
                  // Clear buffer to avoid re-sending
                  streamBuffer = ''
                  // Reset regex lastIndex
                  DISCLAIMER_REGEX.lastIndex = 0
                } else {
                  // No disclaimer detected yet - send if buffer is getting large
                  // Keep last 200 chars to catch split disclaimers
                  if (streamBuffer.length > 200) {
                    const toSend = streamBuffer.substring(0, streamBuffer.length - 200)
                    if (!safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: toSend })}\n\n`))) {
                      console.log('[Stream] Client disconnected during text streaming')
                      break
                    }
                    streamBuffer = streamBuffer.substring(streamBuffer.length - 200)
                  }
                }
              }
              
              // Send any remaining buffer (if no disclaimer was found at the end)
              if (streamBuffer && !DISCLAIMER_REGEX.test(streamBuffer)) {
                safeEnqueue(encoder.encode(`data: ${JSON.stringify({ type: 'text', content: streamBuffer })}\n\n`))
              }
            } catch (streamError: any) {
              console.error('[Stream] Chat summary stream error:', streamError?.message)
            }
          }

          // STEP 2: Stream SQL evidence artifact FIRST (Pro mode only)
          // Send SQL query as an artifact for transparency and debugging
          // Extract SQL from execution context (stored in thinking steps or execution metadata)
          let executedSql = mastraResult.sql || null
          
          // Fallback: Extract from thinking steps (EXECUTION phase contains SQL in reasoning)
          if (!executedSql && mastraResult.thinkingSteps) {
            const executionStep = mastraResult.thinkingSteps.find((step: any) => 
              step.phase === 'EXECUTION' && step.reasoning
            )
            if (executionStep) {
              try {
                const reasoningData = JSON.parse(executionStep.reasoning)
                executedSql = reasoningData.sql || reasoningData.query || null
              } catch (e) {
                // Reasoning might be a string containing SQL
                if (executionStep.reasoning.includes('SELECT') || executionStep.reasoning.includes('FROM')) {
                  executedSql = executionStep.reasoning
                }
              }
            }
          }
          
          // Send SQL artifact for ALL personas (transparency for all users)
          if (executedSql) {
            const sqlChunk = {
              type: 'artifact',
              artifactType: 'sql',
              content: {
                query: executedSql,
                executedAt: new Date().toISOString(),
                recordCount: mastraResult.retrievedData?.length || 0
              },
              metadata: {
                strategy: mastraResult.usedStrategy,
                confidence: mastraResult.confidence || 0.95,
                persona: persona
              }
            }
            safeEnqueue(encoder.encode(`data: ${JSON.stringify(sqlChunk)}\n\n`))
            console.log(`[SQL Evidence] Sent SQL artifact for ${persona} mode`)
          } else {
            console.warn(`[SQL Evidence] No SQL query found in mastraResult for ${persona} mode`)
          }

          // STEP 3: Stream artifacts from formatter (Pro mode only - Quick mode gets text only)
          // Quick mode: NO artifacts, NO code blocks, NO follow-up questions
          if (persona !== 'quick' && formatterResponse.artifacts && formatterResponse.artifacts.length > 0) {
            for (const artifact of formatterResponse.artifacts) {
              // Stream table artifacts directly (Pro mode only)
              if (artifact.artifactType === 'table') {
                const tableChunk = {
                  type: 'artifact',
                  artifactType: 'table',
                  content: {
                    ...artifact.content,
                    rawTransactions: mastraResult.rawTransactions,
                    rawTransactionsSql: mastraResult.rawTransactionsSql
                  },
                  metadata: artifact.metadata
                }
                safeEnqueue(encoder.encode(`data: ${JSON.stringify(tableChunk)}\n\n`))
              }
              
              // Stream summary artifacts directly (Pro mode only)
              if (artifact.artifactType === 'summary') {
                const summaryChunk = {
                  type: 'artifact',
                  artifactType: 'summary',
                  content: artifact.content,
                  metadata: artifact.metadata
                }
                safeEnqueue(encoder.encode(`data: ${JSON.stringify(summaryChunk)}\n\n`))
              }
              
              // Handle report artifacts with AI generation (Pro mode only)
              if (artifact.artifactType === 'report' && artifact.content?.content) {
                const reportPrompt = artifact.content.content
                let reportResult
                for (const modelName of models) {
                  try {
                    reportResult = streamText({
                      model: openrouter(modelName),
                      messages: [{ role: 'system', content: reportPrompt }],
                      experimental_telemetry: { isEnabled: true, functionId: `report-${persona}` }
                    })
                    break
                  } catch (error: any) {
                    console.error(`[AI] Report model ${modelName} failed:`, error.message)
                    continue
                  }
                }

                if (reportResult) {
                  let reportContent = ''
                  try {
                    for await (const textPart of reportResult.textStream) {
                      reportContent += textPart
                    }
                    
                    // Remove disclaimer from report content (use [\s\S] for dotall behavior)
                    reportContent = reportContent.replace(
                      /Disclaimer:[\s\S]*?(?:Don't share information that can identify you\.?|please consult one\.?|financial adviser|not a financial advisor)/gi,
                      ''
                    ).trim()
                    
                    // Send complete report artifact
                    const reportChunk = {
                      type: 'artifact',
                      artifactType: 'report',
                      content: {
                        reportType: artifact.content.reportType || persona,
                        title: artifact.content.title || `${persona.charAt(0).toUpperCase() + persona.slice(1)} Report`,
                        content: reportContent
                      },
                      metadata: artifact.metadata
                    }
                    safeEnqueue(encoder.encode(`data: ${JSON.stringify(reportChunk)}\n\n`))
                  } catch (streamError: any) {
                    console.error('[Stream] Report stream error:', streamError?.message)
                  }
                }
              }
            }
          }

          // STEP 3: Stream citations (artifacts now generated on-demand via /api/chat/artifacts/generate)
          try {
            for (const citation of (mastraResult.citations || []) as any[]) {
              const citationChunk = formatCitationChunk(
                citation.source,
                typeof citation.recordId === 'number' ? citation.recordId : parseInt(String(citation.recordId), 10),
                citation.field,
                citation.value,
                citation.relevanceScore,
                mastraResult.confidence,
                citation.number
              )
              if (!safeEnqueue(encoder.encode(citationChunk))) {
                console.log('[Stream] Client disconnected during citations')
                break
              }
            }

            // Generate followup recommendations based on persona (standalone, no memory)
            try {
              if (persona === 'pro') {
                // PRO MODE: LLM-powered entity-specific followup recommendations
                console.log('[Followup] Generating Pro mode followup recommendations...')
                const proFollowupResult = await generateProFollowups(
                  userQuestion,
                  mastraResult.retrievedData || []
                )
                
                // Stream as single artifact
                const followupArtifact = formatFollowupRecommendationsArtifact(
                  proFollowupResult.queries,
                  'pro',
                  proFollowupResult.executionTime
                )
                safeEnqueue(encoder.encode(followupArtifact))
                console.log(`[Followup] Generated ${proFollowupResult.queries.length} Pro followups in ${proFollowupResult.executionTime}ms`)
                
              } else if (persona === 'insight' && fullInsightContext) {
                // INSIGHT MODE: Evidence-focused followup recommendations
                console.log('[Followup] Generating Insight mode followup recommendations...')
                const insightFollowups = generateInsightFollowups(fullInsightContext)
                
                // Stream as single artifact
                const followupArtifact = formatFollowupRecommendationsArtifact(
                  insightFollowups.map(f => ({
                    query: f.query,
                    rationale: f.description,
                    category: f.category
                  })),
                  'insight'
                )
                safeEnqueue(encoder.encode(followupArtifact))
                console.log(`[Followup] Generated ${insightFollowups.length} Insight followups`)
              }
            } catch (followUpError: any) {
              console.error('[Followup] Generation failed:', followUpError?.message)
              // No fallback - followups are optional
            }
            
            // INSIGHTS CONTEXT: Stream suggested queries from insight if available
            if (insightChatContext && insightChatContext.suggestedQueries.length > 0) {
              const insightFollowUpChunk = formatSuggestedQuestionsArtifact(
                insightChatContext.suggestedQueries,
                'strategic',
                'Related Questions'
              )
              safeEnqueue(encoder.encode(insightFollowUpChunk))
              console.log(`[Insights] Streamed ${insightChatContext.suggestedQueries.length} suggested queries from insight`)
            }

            const finalChunk = formatFinalChunk(
              mastraResult.answer,
              mastraResult.confidence,
              mastraResult.executionTime,
              mastraResult.usedStrategy,
              queryRunId,
              mastraResult.sql || mastraResult.sqlEvidence?.sql
            )
            safeEnqueue(encoder.encode(finalChunk))
            
            // CONTEXT SAVE: Persist interaction to session context
            if (threadId) {
              try {
                // Truncate response for storage (keep first 1000 chars)
                const truncatedResponse = mastraResult.answer?.length > 1000 
                  ? mastraResult.answer.substring(0, 1000) + '...'
                  : mastraResult.answer || ''
                
                await contextOrchestrator.appendInteraction(
                  threadId,
                  userQuestion,
                  truncatedResponse
                )
                
                // Store query context for follow-ups (always store, even if no data retrieved)
                const queryContext = {
                  sql: mastraResult.sqlEvidence?.sql || '',
                  table: mastraResult.queryAnalysis?.dataSource || 'unknown',
                  filters: (mastraResult as any).entities || {},
                  keyMetrics: mastraResult.retrievedData?.length > 0
                    ? (mastraResult.retrievedData.slice(0, 3) as any[]).map((row: any) => ({
                        label: row.supplier || row.commodity || row.account || 'Total',
                        value: row.total_amount || row.reporting_total || row.total_spend || 0
                      }))
                    : [],
                  topResults: mastraResult.retrievedData?.slice(0, 5) || [],
                  executedAt: Date.now()
                }
                await contextOrchestrator.storeQueryContext(threadId, queryContext)
                
                // Phase 3: Compress memory if needed (converts old turns to summaries)
                await contextOrchestrator.compressMemoryIfNeeded(threadId)
                
                console.log(`[Context] Saved interaction and query context for thread ${threadId}`)
              } catch (contextSaveError) {
                console.error('[Context] Failed to save interaction:', contextSaveError)
              }
            }
          } catch (streamError: any) {
            console.error('[Stream] Final chunks stream error:', streamError?.message)
          }

          // Clean up keepalive interval before closing
          clearInterval(keepAliveInterval)
          try {
            controller.close()
          } catch (closeError: any) {
            // Stream may already be closed if client disconnected
            if (closeError?.code !== 'ERR_INVALID_STATE') {
              console.error('[Stream] Error closing controller:', closeError)
            }
          }
        } catch (error) {
          console.error('Stream error:', error)
          // Clean up keepalive interval on error
          clearInterval(keepAliveInterval)
          try {
            controller.error(error)
          } catch (errorHandlerError: any) {
            // Stream may already be closed
            if (errorHandlerError?.code !== 'ERR_INVALID_STATE') {
              console.error('[Stream] Error in error handler:', errorHandlerError)
            }
          }
        }
      }
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no', // Disable nginx buffering for streaming
        'Transfer-Encoding': 'chunked'
      },
    })
  } catch (error: any) {
    console.error('[Chat API] Request processing error:', error)
    
    // Production: Detailed error handling with appropriate status codes
    const statusCode = error?.status || error?.code === 'ECONNRESET' ? 503 : 500
    const errorMessage = error?.message || 'Internal server error'
    
    // Log for monitoring (userId may not be available if error occurred during auth)
    console.error('[Chat API] Error details:', {
      error: errorMessage,
      stack: error?.stack,
      timestamp: new Date().toISOString()
    })
    
    return new Response(
      JSON.stringify({ 
        error: errorMessage,
        timestamp: new Date().toISOString()
      }),
      { 
        status: statusCode, 
        headers: { 'Content-Type': 'application/json' } 
      }
    )
  }
}

function formatDataContextForAI(mastraResult: any): string {
  const lines: string[] = []

  lines.push(`Query Analysis:`)
  lines.push(`- Intent: ${mastraResult.queryAnalysis.intent}`)
  lines.push(`- Strategy: ${mastraResult.usedStrategy}`)
  lines.push(`- Data Source: ${mastraResult.queryAnalysis.dataSource}`)
  lines.push(`- Confidence: ${mastraResult.confidence}%`)
  lines.push('')

  if (mastraResult.retrievedData.length > 0) {
    lines.push(`Retrieved Data (${mastraResult.retrievedData.length} records):`)
    
    const sampleSize = Math.min(10, mastraResult.retrievedData.length)
    for (let i = 0; i < sampleSize; i++) {
      const record = mastraResult.retrievedData[i]
      if (record.supplier) {
        lines.push(`- Supplier: ${record.supplier}, Amount: $${record.reporting_total || record.total_spend || 0}, Date: ${record.invoice_created_date || record.first_transaction || 'N/A'}`)
      } else if (record.account) {
        lines.push(`- Account: ${record.account}, Amount: $${record.amount || record.total_amount || 0}, Cost Center: ${record.cost_center || 'N/A'}`)
      }
    }

    if (mastraResult.retrievedData.length > sampleSize) {
      lines.push(`... and ${mastraResult.retrievedData.length - sampleSize} more records`)
    }
  } else {
    lines.push('No data retrieved matching the query criteria.')
  }

  return lines.join('\n')
}

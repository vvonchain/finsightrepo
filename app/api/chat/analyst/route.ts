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
  formatThinkingSummaryChunk
} from '@/lib/types/streaming-events'
import { generateThinkingSummary } from '@/lib/utils/thinking-summary-generator'
import { ToolResult } from '@/lib/utils/number-validator'
import { getFormatter, type FormatterResponse } from '@/lib/formatters'
import { artifactStorage } from '@/lib/storage/artifact-storage'
import { temporalIntegration } from '@/lib/temporal-analytics/integration'
import { responseAdapter } from '@/lib/temporal-analytics/formatters/response-adapter'
import { aiFollowUpGenerator } from '@/lib/ai-followup-generator'
import { InsightsContextService, type InsightChatContext } from '@/lib/services/insights-context-service'
import { insightContextManager } from '@/lib/services/insight-context-manager'
import { HFMContextEnricher } from '@/lib/services/hfm-context-enricher'
import { ConfidenceScoringService } from '@/lib/services/confidence-scoring'
import { DataQualityAnalyzer } from '@/lib/services/data-quality-analyzer'
import { FollowUpGenerator } from '@/lib/services/follow-up-generator'
import { generateInsightChatSummary } from '@/lib/services/insight-chat-formatter'
import { loadInsightsCatalog, formatInsightsCatalogForContext, type InsightCatalogEntry } from '@/lib/services/insights-catalog'
import { InputGuardrails } from '@/lib/services/input-guardrails'
import { ResponseTemplates } from '@/lib/services/response-templates'
import { formatEvidenceForDisplay } from '@/lib/utils/evidence-formatter'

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
    // Check if this is an internal request (for sample response generation)
    const isInternalRequest = req.headers.get('X-Internal-Request') === 'true'
    
    let session, userId
    if (!isInternalRequest) {
      session = await requireAuth()
      userId = session.user.id
    } else {
      // For internal requests, use system user
      userId = 'system'
      console.log('[Internal] Processing sample response generation request')
    }
    
    const body = await req.json()
    
    // Handle both old format (messages array) and new format (message + conversationHistory)
    const userQuestion = body.message || body.messages?.[body.messages.length - 1]?.content || ''
    
    // Normalize persona value (frontend sends "Quick Mode", backend expects "quick")
    const personaMap: Record<string, string> = {
      'Quick Mode': 'quick',
      'Pro Mode': 'pro',
      'Insight': 'insight',
      'Deep Dive': 'deepdive',
      'quick': 'quick',
      'pro': 'pro',
      'insight': 'insight',
      'deepdive': 'deepdive',
      // Legacy mappings for backward compatibility
      'Quick Answer': 'quick',
      'Analyst': 'pro',
      'analyst': 'pro',
      'Executive Brief': 'pro',
      'executive': 'pro',
      'Detailed Analysis': 'pro',
      'detailed': 'pro',
      'Data Ops': 'quick',
      'dataops': 'quick'
    }
    const persona = personaMap[body.persona] || 'pro'
    const threadId = body.threadId || body.conversationId
    
    // Extract action parameter to differentiate regenerate vs rerun vs new
    const action: 'new' | 'regenerate' | 'rerun' = body.action || 'new'
    
    // Log action for telemetry
    console.log(`[Action] Query action: ${action} | Persona: ${persona}`)
    
    if (!userQuestion) {
      throw new Error('No message provided')
    }
    
    // CONVERSATIONAL QUERY DETECTION: Identify clarification/strategic questions vs data queries
    // These patterns indicate the user is asking about methodology, not requesting new data
    // CRITICAL: Only trigger if (a) conversation history exists AND (b) no data filters detected
    const conversationalPatterns = [
      /^what (specific )?criteria (are|were) (we|you) (using|evaluating)/i,
      /^how (do|did) (we|you) (determine|decide|choose|select)/i,
      /^what (is|was) (the|your) (methodology|approach|process)/i,
      /^can you (explain|clarify|elaborate on|tell me more about)/i,
      /^what does (that|this) mean/i,
      /^why (are|were) (we|you) (targeting|focusing|prioritizing)/i
    ]
    
    // Data filter indicators - if present, this is a data query, not conversational
    const dataFilterIndicators = [
      /\$\d+[KkMm]?/,  // Money amounts like $1M, $500K
      /\d{4}/,  // Years like 2024, 2023
      /Q[1-4]/i,  // Quarters like Q1, Q4
      /(FY|fiscal year)\s*\d{4}/i,  // Fiscal years
      /entity|entities|LEAsheville|supplier|vendor|commodity/i,  // Entity names
      /(top|bottom)\s+\d+/i,  // Top 5, bottom 10
      /by (entity|supplier|commodity|account|cost center)/i  // Grouping indicators
    ]
    
    const hasDataFilters = dataFilterIndicators.some(pattern => pattern.test(userQuestion))
    const matchesConversationalPattern = conversationalPatterns.some(pattern => pattern.test(userQuestion))
    const hasConversationHistory = body.messages && body.messages.length > 1
    
    // CRITICAL GUARDRAIL: Check if previous assistant response contained actual data
    // Only allow conversational mode if prior response was data-bearing (not just greetings/errors)
    const hasPriorDataResponse = body.messages && body.messages.some((msg: any) => 
      msg.role === 'assistant' && msg.content && (
        msg.content.includes('Data Source:') ||  // Has data source footer
        msg.content.includes('**Analysis Summary:**') ||  // Has data analysis
        msg.content.length > 200  // Substantial response (not just greeting)
      )
    )
    
    // Only treat as conversational if:
    // 1. Matches conversational pattern
    // 2. Has conversation history with prior data-bearing assistant response
    // 3. Doesn't contain data filters
    const isConversationalQuery = matchesConversationalPattern && hasPriorDataResponse && !hasDataFilters
    
    if (matchesConversationalPattern && hasDataFilters) {
      console.log('[Conversational] Pattern match but data filters detected - routing to data query')
    }
    
    if (matchesConversationalPattern && !hasPriorDataResponse) {
      console.log('[Conversational] Pattern match but no prior data response - routing to data query for safety')
    }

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
    
    // Priority 1: Check if insightId is explicitly provided in request body (from Deep Dive mode)
    if (body.insightId && threadId) {
      activeInsightId = parseInt(body.insightId)
      console.log(`[InsightContext] Active insight ID from request: #${activeInsightId}`)
      
      // Track this insight for the conversation
      const trackedInsight = await insightContextManager.trackActiveInsight(threadId, activeInsightId)
      
      if (trackedInsight) {
        rawInsightObject = trackedInsight
        insightChatContext = await InsightsContextService.generateInsightChatContext(trackedInsight)
        console.log(`[InsightContext] Tracked and loaded context for Insight #${activeInsightId}: ${trackedInsight.title}`)
      }
    }
    // Priority 2: Check if there's an existing active insight for this conversation
    else if (threadId && insightContextManager.hasActiveInsight(threadId)) {
      const activeInsight = insightContextManager.getActiveInsightContext(threadId)
      if (activeInsight) {
        activeInsightId = activeInsight.id
        rawInsightObject = activeInsight
        insightChatContext = await InsightsContextService.generateInsightChatContext(activeInsight)
        console.log(`[InsightContext] Using tracked insight #${activeInsightId}: ${activeInsight.title}`)
      }
    }
    // Priority 3: Check if query explicitly mentions an insight number
    else {
      const insightIdMatch = userQuestion.match(/insight\s+#?(\d+)/i)
      
      if (insightIdMatch) {
        activeInsightId = parseInt(insightIdMatch[1])
        console.log(`[InsightContext] Detected insight reference in query: #${activeInsightId}`)
        const insight = await InsightsContextService.getInsightById(activeInsightId)
        if (insight) {
          rawInsightObject = insight
          insightChatContext = await InsightsContextService.generateInsightChatContext(insight)
          console.log(`[InsightContext] Loaded context for mentioned Insight #${activeInsightId}: ${insight.title}`)
          
          // Track this insight for future queries in this conversation
          if (threadId) {
            await insightContextManager.trackActiveInsight(threadId, activeInsightId, insight)
          }
        }
      }
      // Priority 4: Fuzzy search for relevant insights (lowest priority)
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
          // CONVERSATIONAL QUERY HANDLING: Detect if this is a strategic/clarification question
          // If so, use LLM to answer based on conversation history instead of querying database
          if (isConversationalQuery && threadId) {
            console.log('[Conversational] Detected strategic/clarification question - using conversation context')
            
            // Get conversation history
            const conversationHistory = body.messages || []
            const previousContext = conversationHistory.slice(0, -1).map((msg: any) => 
              `${msg.role}: ${msg.content}`
            ).join('\n\n')
            
            // Use LLM to answer based on previous context
            const { generateText } = await import('ai')
            const { openai } = await import('@ai-sdk/openai')
            
            const conversationalResponse = await generateText({
              model: openai('gpt-4o-mini'),
              messages: [
                {
                  role: 'system',
                  content: `You are a CFO-grade financial analyst. The user is asking a clarification or strategic question about a previous response. Answer based on the conversation history provided.
                  
Be concise and reference specific data points from the previous analysis. If the previous response mentioned vendors, suppliers, criteria, or methodology, explain those details clearly.`
                },
                {
                  role: 'user',
                  content: `Previous conversation:\n${previousContext}\n\nUser's question: ${userQuestion}`
                }
              ],
              temperature: 0.7
            })
            
            // Add transparency footer to indicate this is based on conversation, not new data
            const footerNote = '\n\n---\n\n*Note: This response is based on the previous conversation context. No new database query was executed.*'
            const fullResponse = conversationalResponse.text + footerNote
            
            // Stream the conversational response
            const words = fullResponse.split(' ')
            for (let i = 0; i < words.length; i++) {
              const word = words[i] + (i < words.length - 1 ? ' ' : '')
              const chunk = `data: ${JSON.stringify({ type: 'text', content: word })}\n\n`
              controller.enqueue(encoder.encode(chunk))
            }
            
            // Send final chunk
            const finalChunk = formatFinalChunk(fullResponse, 100, 0, 'CONVERSATIONAL')
            controller.enqueue(encoder.encode(finalChunk))
            controller.close()
            clearInterval(keepAliveInterval)
            return
          }
          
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
          
          // Always execute fresh query (no cache lookups)
          // STREAMLINED PIPELINE EXECUTION: Execute query with detected params enrichment
          console.log(`[Query Execution] Executing query: "${userQuestion}"`)
          const { streamlinedPipeline } = await import('@/lib/query-pipeline/streamlined-pipeline')
          const pipelineOutput = await streamlinedPipeline.execute({
            query: userQuestion,
            threadId: threadId || undefined,
            conversationHistory: body.messages || []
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
            recordCount: result.metadata.rowCount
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

          // THINKING SUMMARY ONLY: Show concise summary, not full traces
          if (persona === 'pro' && mastraResult.thinkingSteps && mastraResult.thinkingSteps.length > 0) {
            try {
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
              formattedData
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
          
          // DEEPDIVE FORMATTER: Pass raw insight object as 3rd parameter for CFO-grade context integration
          // For other personas, the third parameter is optional and will be undefined
          const formatterResponse: FormatterResponse = rawInsightObject 
            ? await formatter(toolResults, userQuestion, rawInsightObject)
            : await formatter(toolResults, userQuestion)
          
          if (rawInsightObject) {
            console.log(`[Formatter] Passed insight context to ${persona} formatter for Insight #${activeInsightId}`)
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

          // OpenRouter model strategy - Use GPT-4o Mini for reliability
          // gpt-4o-mini has best balance of speed, quality, and rate limits
          const models = ['openai/gpt-4o-mini', 'x-ai/grok-4.1-fast', 'google/gemini-flash-1.5']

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
                  content: artifact.content,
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

            // Generate follow-up questions based on persona
            try {
              if (persona === 'pro') {
                // PRO MODE: Use intelligent follow-up generator with data-driven suggestions
                const proFollowUps = FollowUpGenerator.generate(
                  userQuestion,
                  mastraResult.retrievedData || [],
                  mastraResult.queryAnalysis
                )
                
                if (proFollowUps && proFollowUps.length > 0) {
                  // Send as artifact instead of inline text
                  const questions = proFollowUps.map(s => s.question)
                  const followUpChunk = formatSuggestedQuestionsArtifact(
                    questions,
                    'strategic',
                    'Recommended Follow-up Questions'
                  )
                  safeEnqueue(encoder.encode(followUpChunk))
                }
              } else {
                // QUICK MODE: Use simple AI-generated follow-ups
                const aiFollowUpQuestions = await aiFollowUpGenerator.generateFollowUps({
                  userQuery: userQuestion,
                  aiResponse: fullChatSummary || 'No response generated',
                  recordCount: mastraResult.retrievedData?.length ?? 0,
                  dataSource: mastraResult.queryAnalysis?.dataSource ?? 'unknown',
                  queryType: mastraResult.queryAnalysis?.intent ?? 'general'
                })
                
                if (aiFollowUpQuestions && aiFollowUpQuestions.length > 0) {
                  const followUpChunk = formatSuggestedQuestionsArtifact(
                    aiFollowUpQuestions,
                    'analytical',
                    'Suggested Questions'
                  )
                  safeEnqueue(encoder.encode(followUpChunk))
                }
              }
            } catch (followUpError: any) {
              console.error('[Follow-up] Generation failed:', followUpError?.message)
              // Fallback to original follow-up questions if generation fails
              if ((mastraResult as any).followUpQuestions) {
                const followUpChunk = formatSuggestedQuestionsArtifact(
                  (mastraResult as any).followUpQuestions.questions,
                  (mastraResult as any).followUpQuestions.category,
                  'Suggested Questions'
                )
                safeEnqueue(encoder.encode(followUpChunk))
              }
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
              mastraResult.usedStrategy
            )
            safeEnqueue(encoder.encode(finalChunk))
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
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    })
  } catch (error) {
    console.error('Analyst chat error:', error)
    return new Response(
      JSON.stringify({ error: 'Failed to process analyst request' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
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
